#!/usr/bin/env python3
"""
ZENKURO Lightweight kokoro-onnx Neural Voice Synthesizer (Zero PyTorch, Zero Edge-TTS)
Usage: python3 bot/kokoro_tts.py --text "..." --voice am_adam --out output/voice.wav
Model paths read from KOKORO_MODEL_PATH / KOKORO_VOICES_PATH, defaulting to:
  ~/.cache/kokoro/kokoro-v1.0.int8.onnx
  ~/.cache/kokoro/voices-v1.0.bin
"""
import argparse
import os
import sys

DEFAULT_MODEL_PATH = os.path.expanduser("~/.cache/kokoro/kokoro-v1.0.int8.onnx")
DEFAULT_VOICES_PATH = os.path.expanduser("~/.cache/kokoro/voices-v1.0.bin")


def main():
    parser = argparse.ArgumentParser(description="Synthesize speech using lightweight kokoro-onnx")
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", default="am_adam")
    parser.add_argument("--speed", type=float, default=1.06)
    parser.add_argument("--lang", default="en-us")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    text = " ".join(args.text.split()).strip()
    if not text:
        print("Empty text passed to kokoro_tts.py", file=sys.stderr)
        sys.exit(1)

    model_path = os.path.expanduser(os.environ.get("KOKORO_MODEL_PATH", DEFAULT_MODEL_PATH))
    voices_path = os.path.expanduser(os.environ.get("KOKORO_VOICES_PATH", DEFAULT_VOICES_PATH))

    if not os.path.isfile(model_path):
        print(f"Missing Kokoro ONNX model file: {model_path}", file=sys.stderr)
        sys.exit(2)
    if not os.path.isfile(voices_path):
        print(f"Missing Kokoro voices file: {voices_path}", file=sys.stderr)
        sys.exit(3)

    try:
        from kokoro_onnx import Kokoro
        import soundfile
    except ImportError as exc:
        print(f"kokoro-onnx or soundfile not installed: {exc}", file=sys.stderr)
        sys.exit(4)

    kokoro = Kokoro(model_path, voices_path)
    samples, sr = kokoro.create(text, voice=args.voice, speed=args.speed, lang=args.lang)
    if samples is None or len(samples) == 0:
        print("kokoro-onnx returned zero audio samples", file=sys.stderr)
        sys.exit(5)

    soundfile.write(args.out, samples, sr)
    print(f"kokoro-onnx synthesized {len(samples) / float(sr):.2f}s WAV using voice={args.voice}")


if __name__ == "__main__":
    main()
