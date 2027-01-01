#!/usr/bin/env python3
"""Create a German WebVTT subtitle file from an audio file using OpenAI Whisper."""

from __future__ import annotations

import argparse
from pathlib import Path
import sys


def vtt_timestamp(seconds: float) -> str:
    """Format seconds as a WebVTT timestamp, rounding to milliseconds."""
    total_ms = max(0, round(seconds * 1000))
    hours, remainder = divmod(total_ms, 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    whole_seconds, milliseconds = divmod(remainder, 1000)
    return f"{hours:02}:{minutes:02}:{whole_seconds:02}.{milliseconds:03}"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Transcribe German audio to a WebVTT (.vtt) subtitle file."
    )
    parser.add_argument("audio", type=Path, help="Input audio file, for example Leben.mp3")
    parser.add_argument(
        "-o", "--output", type=Path,
        help="Output .vtt path (default: beside the audio file with the same name)",
    )
    parser.add_argument(
        "--model", default="turbo",
        help="Whisper model (default: turbo; use medium or small for less memory)",
    )
    args = parser.parse_args()

    audio = args.audio.expanduser().resolve()
    if not audio.is_file():
        parser.error(f"Audio file not found: {audio}")
    output = args.output.expanduser().resolve() if args.output else audio.with_suffix(".vtt")
    if output.suffix.lower() != ".vtt":
        parser.error("Output filename must end in .vtt")

    try:
        import whisper
    except ImportError:
        print(
            "Could not import OpenAI Whisper in this Python environment. "
            "Run this script with the Python interpreter where Whisper is installed.",
            file=sys.stderr,
        )
        return 1

    print(f"Loading {args.model} model; the first run downloads it.", flush=True)
    model = whisper.load_model(args.model)
    result = model.transcribe(
        str(audio),
        language="de",
        task="transcribe",
        verbose=False,
    )

    output.parent.mkdir(parents=True, exist_ok=True)
    segments = result.get("segments", [])
    with output.open("w", encoding="utf-8", newline="\n") as vtt:
        vtt.write("WEBVTT\n\n")
        count = 0
        for segment in segments:
            text = segment.get("text", "").strip()
            if not text:
                continue
            count += 1
            vtt.write(
                f"{count}\n"
                f"{vtt_timestamp(segment['start'])} --> {vtt_timestamp(segment['end'])}\n"
                f"{text}\n\n"
            )

    print(f"Detected language: {result.get('language', 'unknown')}")
    print(f"Wrote {count} cues to: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
