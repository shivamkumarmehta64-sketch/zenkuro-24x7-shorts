"""Headless ComfyUI HTTP/API client with retry-twice semantics and VRAM cleanup."""

from __future__ import annotations

import copy
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


def inject_workflow_params(template: dict[str, Any], params: dict[str, Any]) -> dict[str, Any]:
    """Recursively substitute exact '{{KEY}}' placeholders with typed Python values."""
    graph = copy.deepcopy(template)
    graph.pop("_comment", None)

    def _walk(node: Any) -> Any:
        if isinstance(node, dict):
            return {k: _walk(v) for k, v in node.items()}
        if isinstance(node, list):
            return [_walk(v) for v in node]
        if isinstance(node, str) and node.startswith("{{") and node.endswith("}}"):
            key = node[2:-2]
            if key in params:
                return params[key]
        if isinstance(node, str):
            out = node
            for k, v in params.items():
                token = "{{" + k + "}}"
                if token in out:
                    out = out.replace(token, str(v))
            return out
        return node

    return _walk(graph)


class ComfyUIClient:
    """Minimal stdlib-compatible client for ComfyUI's headless /prompt API."""

    def __init__(self, base_url: str = "http://127.0.0.1:8188", timeout_sec: int = 900):
        self.base_url = base_url.rstrip("/")
        self.timeout_sec = timeout_sec

    def _request_json(self, path: str, payload: dict | None = None) -> dict:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if data is not None else {}
        req = urllib.request.Request(f"{self.base_url}{path}", data=data, headers=headers)
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def health_check(self) -> bool:
        try:
            self._request_json("/system_stats")
            return True
        except Exception:
            return False

    def free_vram(self) -> None:
        """Ask ComfyUI to unload cached models between stages (essential on T4 16GB)."""
        try:
            self._request_json("/free", {"unload_models": True, "free_memory": True})
        except Exception:
            pass

    def upload_image(self, local_path: Path, remote_name: str | None = None, overwrite: bool = True) -> str:
        """Upload a local PNG/JPG into ComfyUI's input/ folder via POST /upload/image."""
        if not local_path.is_file():
            raise FileNotFoundError(f"Cannot upload missing image to ComfyUI: {local_path}")
        filename = remote_name or local_path.name
        boundary = f"----ZenkuroBoundary{int(time.time() * 1000)}"
        content = local_path.read_bytes()
        parts = [
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="overwrite"\r\n\r\n'
            f"{'true' if overwrite else 'false'}\r\n",
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="image"; filename="{filename}"\r\n'
            f"Content-Type: image/png\r\n\r\n",
        ]
        body = (
            "".join(parts).encode("utf-8")
            + content
            + f"\r\n--{boundary}--\r\n".encode("utf-8")
        )
        req = urllib.request.Request(
            f"{self.base_url}/upload/image",
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return str(data.get("name", filename))

    def queue_prompt(self, workflow: dict[str, Any]) -> str:
        res = self._request_json("/prompt", {"prompt": workflow})
        if "prompt_id" not in res:
            raise RuntimeError(f"ComfyUI rejected prompt: {res}")
        return str(res["prompt_id"])

    def wait_for_outputs(self, prompt_id: str, poll_sec: float = 2.0) -> list[dict[str, str]]:
        deadline = time.time() + self.timeout_sec
        while time.time() < deadline:
            hist = self._request_json(f"/history/{prompt_id}")
            entry = hist.get(prompt_id)
            if entry:
                status = entry.get("status", {})
                if status.get("status_str") == "error":
                    raise RuntimeError(f"ComfyUI job {prompt_id} failed: {status}")
                files: list[dict[str, str]] = []
                for node_out in (entry.get("outputs") or {}).values():
                    for key in ("images", "gifs", "videos"):
                        for item in node_out.get(key) or []:
                            files.append(
                                {
                                    "filename": item["filename"],
                                    "subfolder": item.get("subfolder", ""),
                                    "type": item.get("type", "output"),
                                }
                            )
                if files:
                    return files
            time.sleep(poll_sec)
        raise TimeoutError(f"Timed out waiting for ComfyUI job {prompt_id} after {self.timeout_sec}s")

    def download_output(self, item: dict[str, str], dest_path: Path) -> Path:
        query = urllib.parse.urlencode(
            {
                "filename": item["filename"],
                "subfolder": item.get("subfolder", ""),
                "type": item.get("type", "output"),
            }
        )
        url = f"{self.base_url}/view?{query}"
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(url, str(dest_path))
        return dest_path

    def run_with_retries(
        self,
        workflow: dict[str, Any],
        dest_path: Path,
        max_retries: int = 2,
        seed_offset_step: int = 101,
    ) -> Path:
        """Execute a ComfyUI workflow, retrying failures up to max_retries (default: 2)."""
        last_err: Exception | None = None
        for attempt in range(max_retries + 1):
            wf = copy.deepcopy(workflow)
            if attempt > 0:
                for node in wf.values():
                    if isinstance(node, dict) and "seed" in (node.get("inputs") or {}):
                        node["inputs"]["seed"] = int(node["inputs"]["seed"]) + attempt * seed_offset_step
                self.free_vram()
            try:
                prompt_id = self.queue_prompt(wf)
                files = self.wait_for_outputs(prompt_id)
                return self.download_output(files[0], dest_path)
            except Exception as exc:
                last_err = exc
                print(f"[ComfyUI] attempt {attempt + 1}/{max_retries + 1} failed: {exc}")
        raise RuntimeError(f"ComfyUI job failed after {max_retries + 1} attempts: {last_err}")


def load_workflow(name: str) -> dict[str, Any]:
    path = Path(__file__).resolve().parent / "comfy_workflows" / name
    return json.loads(path.read_text(encoding="utf-8"))
