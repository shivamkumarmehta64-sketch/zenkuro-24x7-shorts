"""Step 5: Music (ACE-Step 1.5), procedural SFX, Kokoro TTS narration, and faster-whisper captions."""

from __future__ import annotations

import json
import math
import os
import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path
from typing import Any

from pipeline.library_manager import LibraryManager

ROOT = Path(__file__).resolve().parent.parent
KOKORO_SCRIPT = ROOT / "bot" / "kokoro_tts.py"
LIBROSA_SCRIPT = ROOT / "studio" / "librosa_beat_sync.py"

# Deterministic procedural SFX presets (original synthesis, zero copyright risk).
SFX_PRESETS: dict[str, dict[str, Any]] = {
    "impact_slam": {"duration": 0.45, "freq_start": 160, "freq_end": 36, "noise": 0.55},
    "sub_bass_drop": {"duration": 0.85, "freq_start": 110, "freq_end": 28, "noise": 0.1},
    "whoosh_fast": {"duration": 0.32, "freq_start": 900, "freq_end": 180, "noise": 0.8},
    "whoosh_heavy": {"duration": 0.55, "freq_start": 520, "freq_end": 95, "noise": 0.75},
    "energy_charge": {"duration": 0.9, "freq_start": 140, "freq_end": 620, "noise": 0.25},
    "energy_hum": {"duration": 1.2, "freq_start": 95, "freq_end": 102, "noise": 0.08},
    "energy_surge": {"duration": 0.75, "freq_start": 220, "freq_end": 880, "noise": 0.4},
    "fire_burst": {"duration": 0.6, "freq_start": 320, "freq_end": 85, "noise": 0.9},
    "crystal_spawn": {"duration": 0.5, "freq_start": 1600, "freq_end": 950, "noise": 0.2},
    "glass_shatter": {"duration": 0.55, "freq_start": 2800, "freq_end": 620, "noise": 0.95},
    "stone_skid": {"duration": 0.7, "freq_start": 480, "freq_end": 120, "noise": 0.88},
    "wind_tension": {"duration": 1.4, "freq_start": 240, "freq_end": 310, "noise": 0.65},
}


def synthesize_sfx_wav(name: str, out_path: Path, seed: int = 1337, sample_rate: int = 44100) -> float:
    """Synthesize a clean original SFX cue using pure Python stdlib (CC0/original)."""
    preset = SFX_PRESETS.get(name, SFX_PRESETS["impact_slam"])
    dur = float(preset["duration"])
    f0 = float(preset["freq_start"])
    f1 = float(preset["freq_end"])
    noise_amt = float(preset["noise"])
    n_samples = max(1, int(dur * sample_rate))

    # Deterministic LCG PRNG for reproducible SFX texture.
    state = (seed + sum(ord(c) for c in name) * 997) & 0xFFFFFFFF

    def _rand_signed() -> float:
        nonlocal state
        state = (1664525 * state + 1013904223) & 0xFFFFFFFF
        return (state / 0x7FFFFFFF) - 1.0

    out_path.parent.mkdir(parents=True, exist_ok=True)
    phase = 0.0
    frames = bytearray()
    for i in range(n_samples):
        t = i / sample_rate
        ratio = t / dur
        freq = f0 + (f1 - f0) * ratio
        phase += 2.0 * math.pi * freq / sample_rate
        env = math.sin(math.pi * min(1.0, ratio / 0.08)) if ratio < 0.08 else math.exp(-3.8 * (ratio - 0.08))
        tone = math.sin(phase) * (1.0 - 0.5 * noise_amt)
        nz = _rand_signed() * noise_amt * 0.7
        val = max(-1.0, min(1.0, (tone + nz) * env * 0.85))
        frames.extend(struct.pack("<h", int(val * 32767)))

    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(frames))
    return dur


def ensure_sfx_assets(
    sfx_names: list[str],
    library: LibraryManager,
    seed_base: int = 1000,
    dry_run: bool = False,
) -> dict[str, Path]:
    """Reuse existing SFX from library/ before synthesizing new WAV files."""
    resolved: dict[str, Path] = {}
    for idx, name in enumerate(sorted(set(sfx_names))):
        prompt = f"procedural anime fight sfx: {name}"
        existing = library.find_reusable(kind="sfx", prompt=prompt, reuse_tag=f"sfx_{name}")
        if existing:
            resolved[name] = library.library_dir / existing["file"]
            print(f"[Library] REUSE sfx '{name}' -> {existing['file']}")
            continue

        target = library.library_dir / "sfx" / f"{name}.wav"
        if dry_run:
            resolved[name] = target
            print(f"[Library] DRY-RUN would synthesize sfx '{name}' -> {target.name}")
            continue

        dur = synthesize_sfx_wav(name, target, seed=seed_base + idx * 17)
        library.register(
            kind="sfx",
            file_path=target,
            prompt=prompt,
            seed=seed_base + idx * 17,
            model="zenkuro_procedural_synth_v1",
            license_name="CC0-1.0 (original procedural synthesis)",
            duration_sec=dur,
            reuse_tag=f"sfx_{name}",
        )
        resolved[name] = target
        print(f"[Library] GENERATED sfx '{name}' ({dur:.2f}s) -> registered in manifest")
    return resolved


def synthesize_music_bed(out_path: Path, bpm: int = 138, duration_sec: float = 8.0, seed: int = 70001, sample_rate: int = 44100) -> float:
    """Synthesize a clean original BPM-locked kick+bass backing bed (CC0-1.0) for smoke tests."""
    beat_sec = 60.0 / max(60, min(200, bpm))
    n_samples = max(1, int(duration_sec * sample_rate))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bass_freqs = (55.0, 55.0, 65.41, 49.0)  # A1, A1, C2, G1 dark pulse
    phase_kick = 0.0
    phase_bass = 0.0
    frames = bytearray()
    for i in range(n_samples):
        t = i / sample_rate
        beat_idx = int(t / beat_sec)
        bt = t - beat_idx * beat_sec
        kick_freq = 135.0 * math.exp(-bt * 18.0) + 40.0
        phase_kick += 2.0 * math.pi * kick_freq / sample_rate
        kick = math.sin(phase_kick) * math.exp(-bt * 9.5) * 0.65

        sub_idx = int(t / (beat_sec * 2)) % len(bass_freqs)
        phase_bass += 2.0 * math.pi * bass_freqs[sub_idx] / sample_rate
        env_bass = 0.25 + 0.15 * math.exp(-bt * 5.0)
        bass = math.tanh(math.sin(phase_bass) * 1.8) * env_bass

        val = max(-0.95, min(0.95, kick + bass))
        frames.extend(struct.pack("<h", int(val * 32767)))

    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(frames))
    return float(duration_sec)


def ensure_music_track(
    music_cfg: dict[str, Any],
    library: LibraryManager,
    dry_run: bool = False,
    allow_synth_music: bool = False,
) -> Path:
    """Reuse existing ACE-Step 1.5 track from library/ or generate a new instrumental."""
    prompt = str(music_cfg["prompt"])
    bpm = int(music_cfg["bpm"])
    dur = float(music_cfg["duration_sec"])
    seed = int(music_cfg["seed"])
    reuse_tag = music_cfg.get("reuse_tag")

    existing = library.find_reusable(
        kind="music",
        prompt=prompt,
        reuse_tag=reuse_tag,
        min_duration_sec=dur * 0.9,
    )
    if existing:
        path = library.library_dir / existing["file"]
        print(f"[Library] REUSE music -> {existing['file']}")
        return path

    safe_tag = (reuse_tag or f"track_{seed}").replace("/", "_")
    target = library.library_dir / "music" / f"{safe_tag}.wav"
    if dry_run:
        print(f"[Library] DRY-RUN would generate ACE-Step 1.5 music ({bpm} bpm, {dur:.0f}s) -> {target.name}")
        return target

    model_name = "ACE-Step-1.5"
    license_name = "MIT"
    ace_cmd = os.environ.get("ACE_STEP_CMD")
    if ace_cmd:
        target.parent.mkdir(parents=True, exist_ok=True)
        cmd = [
            *ace_cmd.split(),
            "--prompt", prompt,
            "--duration", str(int(dur)),
            "--seed", str(seed),
            "--bpm", str(bpm),
            "--output", str(target),
        ]
        subprocess.run(cmd, check=True)
    elif allow_synth_music:
        synthesize_music_bed(target, bpm=bpm, duration_sec=dur, seed=seed)
        model_name = "zenkuro_procedural_beat_v1"
        license_name = "CC0-1.0 (original procedural synthesis)"
        print(f"[Library] GENERATED synth beat bed ({bpm} bpm, {dur:.0f}s) -> {target.name}")
    else:
        raise RuntimeError(
            "No reusable music track found in library/ and ACE_STEP_CMD is not configured. "
            "Run the Colab GPU notebook (colab/zenkuro_fight_gpu.ipynb) to generate original "
            "ACE-Step 1.5 music into library/music/, or pass --allow-synth-music for a smoke test."
        )

    library.register(
        kind="music",
        file_path=target,
        prompt=prompt,
        seed=seed,
        model=model_name,
        license_name=license_name,
        duration_sec=dur,
        reuse_tag=reuse_tag,
        bpm=bpm,
    )
    return target


def detect_beats(music_path: Path, out_json: Path, fps: int = 30, dry_run: bool = False) -> dict[str, Any]:
    """Run existing studio/librosa_beat_sync.py kick-band tracker (30-180 Hz)."""
    if dry_run or not music_path.is_file() or not LIBROSA_SCRIPT.is_file():
        beats = {
            "schemaVersion": 1,
            "engine": "synthetic_bpm_grid",
            "fps": fps,
            "bpm": 144.0,
            "beatTimesSec": [round(i * (60.0 / 144.0), 4) for i in range(120)],
        }
        out_json.parent.mkdir(parents=True, exist_ok=True)
        out_json.write_text(json.dumps(beats, indent=2) + "\n", encoding="utf-8")
        return beats

    subprocess.run(
        [sys.executable, str(LIBROSA_SCRIPT), str(music_path), "--fps", str(fps), "--out", str(out_json)],
        check=True,
    )
    return json.loads(out_json.read_text(encoding="utf-8"))


def synthesize_narration_lines(
    narration_cfg: dict[str, Any] | None,
    out_dir: Path,
    dry_run: bool = False,
) -> list[dict[str, Any]]:
    """Generate narration clips via existing bot/kokoro_tts.py (kokoro-onnx INT8, Apache-2.0)."""
    if not narration_cfg or not (narration_cfg.get("lines") or []):
        return []

    voice = str(narration_cfg.get("voice", "am_adam"))
    speed = float(narration_cfg.get("speed", 1.08))
    results: list[dict[str, Any]] = []
    out_dir.mkdir(parents=True, exist_ok=True)

    for idx, line in enumerate(narration_cfg["lines"]):
        wav_path = out_dir / f"line_{idx:02d}.wav"
        item = {"start_sec": float(line["start_sec"]), "text": str(line["text"]), "wav": str(wav_path)}
        if dry_run:
            results.append(item)
            continue
        subprocess.run(
            [
                sys.executable,
                str(KOKORO_SCRIPT),
                "--text", item["text"],
                "--voice", voice,
                "--speed", str(speed),
                "--out", str(wav_path),
            ],
            check=True,
        )
        results.append(item)
    return results


def _ass_timestamp(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = sec % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def generate_ass_captions(
    audio_path: Path | None,
    narration_lines: list[dict[str, Any]],
    out_ass: Path,
    whisper_model: str = "small.en",
    compute_type: str = "int8",
    dry_run: bool = False,
) -> Path:
    """Create vertical safe-zone ASS captions using faster-whisper (with narration fallback)."""
    segments: list[tuple[float, float, str]] = []

    if not dry_run and audio_path and audio_path.is_file():
        try:
            from faster_whisper import WhisperModel

            model = WhisperModel(whisper_model, device="auto", compute_type=compute_type)
            raw_segments, _ = model.transcribe(str(audio_path), word_timestamps=True)
            for seg in raw_segments:
                txt = seg.text.strip()
                if txt:
                    segments.append((float(seg.start), float(seg.end), txt))
        except Exception as exc:
            print(f"[Captions] faster-whisper unavailable ({exc}); falling back to script timings")

    if not segments:
        for line in narration_lines:
            start = float(line["start_sec"])
            txt = str(line["text"]).strip()
            dur = max(1.6, min(3.8, len(txt.split()) * 0.34))
            segments.append((start, start + dur, txt))

    header = "\n".join([
        "[Script Info]",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Zenkuro,DejaVu Sans,68,&H00FFFFFF,&H002CC6FF,&H00000000,&H80000000,-1,0,0,0,100,100,1,0,1,6,2,2,90,90,460,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ])
    lines = [header]
    for start, end, text in segments:
        clean = text.replace("\n", " ").strip()
        if len(clean) > 28:
            words = clean.split()
            chunks: list[str] = []
            buf: list[str] = []
            for w in words:
                if len(" ".join(buf + [w])) > 28 and buf:
                    chunks.append(" ".join(buf))
                    buf = [w]
                else:
                    buf.append(w)
            if buf:
                chunks.append(" ".join(buf))
            clean = r"\N".join(chunks[:2])
        lines.append(f"Dialogue: 0,{_ass_timestamp(start)},{_ass_timestamp(end)},Zenkuro,,0,0,0,,{clean}")

    out_ass.parent.mkdir(parents=True, exist_ok=True)
    out_ass.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return out_ass
