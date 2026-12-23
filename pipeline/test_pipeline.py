"""Unit tests for the Zenkuro Fight Shorts pipeline (zero GPU / network required)."""

from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.audio_engine import ensure_sfx_assets, generate_ass_captions, synthesize_sfx_wav
from pipeline.comfy_client import inject_workflow_params, load_workflow
from pipeline.library_manager import LibraryManager
from pipeline.policy import check_episode_policy, check_positive_text
from pipeline.postprocess import build_shot_video_filter, snap_to_nearest_beat
from pipeline.run_episode import build_parser, run_pipeline, select_gpu_profile
from pipeline.validate_episode import load_episode, validate_episode_dict

ROOT = Path(__file__).resolve().parent.parent


class TestZenkuroFightPipeline(unittest.TestCase):
    def test_sample_5s_episode_valid(self) -> None:
        ep = load_episode(ROOT / "episodes" / "ep000_test_5s_shot.yaml")
        ok, errors, summary = validate_episode_dict(ep)
        self.assertTrue(ok, f"Unexpected errors: {errors}")
        self.assertEqual(summary["mode"], "test_5s")
        self.assertEqual(summary["shot_count"], 1)
        self.assertEqual(summary["total_duration_sec"], 5.0)

    def test_sample_full_episode_valid(self) -> None:
        ep = load_episode(ROOT / "episodes" / "ep001_ember_vs_frost.yaml")
        ok, errors, summary = validate_episode_dict(ep)
        self.assertTrue(ok, f"Unexpected errors: {errors}")
        self.assertEqual(summary["mode"], "episode")
        self.assertGreaterEqual(summary["total_duration_sec"], 30.0)
        self.assertLessEqual(summary["total_duration_sec"], 45.0)

    def test_policy_blocks_franchise_artist_and_gore(self) -> None:
        self.assertTrue(check_positive_text("prompt", "Naruto fighting in a courtyard"))
        self.assertTrue(check_positive_text("prompt", "anime hero by makoto shinkai"))
        self.assertTrue(check_positive_text("prompt", "heavy blood splatter gore clash"))
        self.assertEqual(
            check_positive_text("prompt", "original armored duelist sparks flying across stone"),
            [],
        )

    def test_policy_allows_gore_terms_in_negative_tags(self) -> None:
        ep = load_episode(ROOT / "episodes" / "ep000_test_5s_shot.yaml")
        self.assertIn("gore", ep["style"]["negative_tags"])
        self.assertEqual(check_episode_policy(ep), [])

    def test_validator_catches_unknown_character_and_bad_duration(self) -> None:
        ep = copy.deepcopy(load_episode(ROOT / "episodes" / "ep000_test_5s_shot.yaml"))
        ep["shots"][0]["characters"] = ["missing_hero"]
        ep["shots"][0]["duration_sec"] = 9.0
        ok, errors, _ = validate_episode_dict(ep)
        self.assertFalse(ok)
        joined = "\n".join(errors)
        self.assertIn("unknown character id", joined)
        self.assertIn("test_5s", joined)

    def test_library_reuse_before_generate(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            lib = LibraryManager(Path(tmp))
            wav_path = Path(tmp) / "sfx" / "impact_slam.wav"
            dur = synthesize_sfx_wav("impact_slam", wav_path, seed=123)
            self.assertGreater(dur, 0.2)
            self.assertTrue(wav_path.is_file())

            lib.register(
                kind="sfx",
                file_path=wav_path,
                prompt="procedural anime fight sfx: impact_slam",
                seed=123,
                model="zenkuro_procedural_synth_v1",
                license_name="CC0-1.0",
                duration_sec=dur,
                reuse_tag="sfx_impact_slam",
            )
            found = lib.find_reusable(
                kind="sfx",
                prompt="procedural anime fight sfx: impact_slam",
                reuse_tag="sfx_impact_slam",
            )
            self.assertIsNotNone(found)
            assert found is not None
            self.assertEqual(found["seed"], 123)
            self.assertEqual(found["license"], "CC0-1.0")
            self.assertTrue(found["sha256"])

            resolved = ensure_sfx_assets(["impact_slam"], lib, dry_run=False)
            self.assertEqual(resolved["impact_slam"], wav_path)

    def test_comfy_workflow_injection(self) -> None:
        tpl = load_workflow("keyframe_animagine_ip_cn.json")
        wf = inject_workflow_params(
            tpl,
            {
                "CHECKPOINT_NAME": "animagine-xl-4.0-opt.safetensors",
                "POSITIVE_PROMPT": "ember dash",
                "NEGATIVE_PROMPT": "gore",
                "WIDTH": 832,
                "HEIGHT": 1216,
                "CHARACTER_REF_IMAGE": "kairo.png",
                "IP_ADAPTER_WEIGHT": 0.72,
                "POSE_REF_IMAGE": "dash.png",
                "CONTROLNET_STRENGTH": 0.65,
                "SEED": 42,
                "STEPS": 26,
                "OUTPUT_PREFIX": "zenkuro/test",
            },
        )
        self.assertNotIn("_comment", wf)
        self.assertEqual(wf["4"]["inputs"]["width"], 832)
        self.assertEqual(wf["11"]["inputs"]["seed"], 42)
        self.assertNotIn("{{", json.dumps(wf))

    def test_gpu_profile_selection(self) -> None:
        name_t4, _ = select_gpu_profile(vram_gb=15)
        name_l4, _ = select_gpu_profile(vram_gb=24)
        name_a100, _ = select_gpu_profile(vram_gb=40)
        name_cpu, _ = select_gpu_profile(vram_gb=None)
        self.assertEqual(name_t4, "colab_t4_16gb")
        self.assertEqual(name_l4, "colab_l4_24gb")
        self.assertEqual(name_a100, "colab_a100_40gb")
        self.assertEqual(name_cpu, "cpu_only")

    def test_beat_snap_and_ffmpeg_filter(self) -> None:
        self.assertAlmostEqual(snap_to_nearest_beat(1.42, [1.0, 1.5, 2.0]), 1.5)
        self.assertAlmostEqual(snap_to_nearest_beat(1.0, [1.6, 2.0], max_shift_sec=0.2), 1.0)
        flt = build_shot_video_filter(
            {
                "duration_sec": 3.0,
                "fx": {"shake": 0.8, "flash": 0.7},
                "speed_ramp": {"enabled": True, "impact_at_ratio": 0.5, "slow_factor": 0.5},
            }
        )
        self.assertIn("scale=1080:1920", flt)
        self.assertIn("eq=brightness=", flt)
        self.assertIn("setpts=", flt)

    def test_ass_caption_generation_and_dry_run_pipeline(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ass = generate_ass_captions(
                None,
                [{"start_sec": 0.2, "text": "Watch the spark ignite before the clash."}],
                Path(tmp) / "caps.ass",
                dry_run=True,
            )
            txt = ass.read_text(encoding="utf-8")
            self.assertIn("PlayResX: 1080", txt)
            self.assertIn("PlayResY: 1920", txt)
            self.assertIn("Dialogue: 0,", txt)

            parser = build_parser()
            args = parser.parse_args(
                [str(ROOT / "episodes" / "ep000_test_5s_shot.yaml"), "--mode", "test-5s", "--dry-run", "--out-dir", tmp]
            )
            code = run_pipeline(args)
            self.assertEqual(code, 0)
            manifest = json.loads((Path(tmp) / "ep000_test_5s_shot" / "artifact" / "artifact_manifest.json").read_text())
            self.assertFalse(manifest["auto_publish"])
            self.assertTrue(manifest["dry_run"])

    def test_synth_music_and_real_ffmpeg_render(self) -> None:
        import shutil
        import subprocess
        from pipeline.audio_engine import ensure_music_track
        from pipeline.postprocess import assemble_episode_mp4

        ep = load_episode(ROOT / "episodes" / "ep000_test_5s_shot.yaml")
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            lib = LibraryManager(t / "lib")
            music_p = ensure_music_track(ep["music"], lib, dry_run=False, allow_synth_music=True)
            self.assertTrue(music_p.is_file())
            # Calling a second time must reuse the exact manifest entry.
            music_p2 = ensure_music_track(ep["music"], lib, dry_run=False, allow_synth_music=False)
            self.assertEqual(music_p, music_p2)

            if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
                self.skipTest("ffmpeg/ffprobe not installed")

            src = t / "raw_shot.mp4"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-f", "lavfi", "-i", "color=c=#1F1F28:s=576x1024:d=5:r=24",
                    "-vf", "drawbox=x=120:y=320:w=336:h=336:color=#E6522C@0.9:t=fill",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", str(src),
                ],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            sfx_map = ensure_sfx_assets(ep["shots"][0]["sfx"], lib, dry_run=False)
            ass = generate_ass_captions(None, ep["narration"]["lines"], t / "caps.ass", dry_run=True)
            out_mp4 = t / "out.mp4"
            out_thumb = t / "thumb.png"
            assemble_episode_mp4(
                episode=ep,
                shot_clips=[src],
                music_path=music_p,
                sfx_map=sfx_map,
                narration_items=[],
                beats_data={"beatTimesSec": [0.43, 0.87, 1.3, 1.74, 2.17, 2.61, 3.04, 3.48, 3.91, 4.35]},
                ass_path=ass,
                out_mp4=out_mp4,
                out_thumb=out_thumb,
                dry_run=False,
            )
            self.assertTrue(out_mp4.is_file())
            self.assertTrue(out_thumb.is_file())
            probe = json.loads(
                subprocess.check_output([
                    "ffprobe", "-v", "error",
                    "-show_entries", "stream=codec_name,width,height,sample_aspect_ratio,r_frame_rate,channels,sample_rate:format=duration",
                    "-of", "json", str(out_mp4),
                ]).decode()
            )
            v = next(s for s in probe["streams"] if s["codec_name"] == "h264")
            a = next(s for s in probe["streams"] if s["codec_name"] == "aac")
            self.assertEqual((v["width"], v["height"]), (1080, 1920))
            self.assertEqual(v["sample_aspect_ratio"], "1:1")
            self.assertEqual(v["r_frame_rate"], "30/1")
            self.assertEqual(a["channels"], 2)
            self.assertEqual(str(a["sample_rate"]), "48000")
            self.assertAlmostEqual(float(probe["format"]["duration"]), 5.0, delta=0.1)

    def test_episode_assets_exist_and_t4_gguf_swap(self) -> None:
        for ep_name in ("ep000_test_5s_shot.yaml", "ep001_ember_vs_frost.yaml"):
            ep = load_episode(ROOT / "episodes" / ep_name)
            for ch in ep["characters"]:
                self.assertTrue((ROOT / ch["reference_image"]).is_file(), f"Missing {ch['reference_image']}")
            for shot in ep["shots"]:
                if shot.get("pose_ref"):
                    self.assertTrue((ROOT / shot["pose_ref"]).is_file(), f"Missing {shot['pose_ref']}")

        with tempfile.TemporaryDirectory() as tmp:
            args = build_parser().parse_args([
                str(ROOT / "episodes" / "ep000_test_5s_shot.yaml"),
                "--mode", "test-5s",
                "--dry-run",
                "--gpu-profile", "colab_t4_16gb",
                "--out-dir", tmp,
            ])
            self.assertEqual(run_pipeline(args), 0)
            wf = json.loads((Path(tmp) / "ep000_test_5s_shot" / "raw_clips" / "shot_01.workflow.json").read_text())
            self.assertEqual(wf["1"]["class_type"], "UnetLoaderGGUF")
            self.assertEqual(wf["1"]["inputs"]["unet_name"], "Wan2.2-TI2V-5B-Q4_K_M.gguf")


if __name__ == "__main__":
    unittest.main()
