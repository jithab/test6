#!/usr/bin/env python3
"""Create one video clip per WebVTT cue from a numbered segment.

Usage:
    python3 split_vtt_videos.py SEGMENT_NUMBER

The matching segment MP4 and VTT are read from ./segments. VTT timestamps are
relative to that MP4. Clips are written to ./segments/segments_<number> and
re-encoded so their boundaries closely match the subtitle times.
"""

from decimal import Decimal, InvalidOperation
from pathlib import Path
import re
import shutil
import subprocess
import sys


HERE = Path(__file__).resolve().parent
SEGMENTS_DIR = HERE / "segments"
TIMESTAMP_RE = re.compile(r"(?P<start>(?:\d{2}:)?\d{2}:\d{2}\.\d{3})\s+-->\s+(?P<end>(?:\d{2}:)?\d{2}:\d{2}\.\d{3})")


def parse_timestamp(value: str) -> Decimal:
    """Parse a WebVTT timestamp as exact seconds."""
    parts = value.split(":")
    if len(parts) == 2:
        hours = 0
        minutes, seconds = parts
    elif len(parts) == 3:
        hours, minutes, seconds = parts
    else:
        raise ValueError(f"Invalid WebVTT timestamp: {value}")
    try:
        return Decimal(hours) * 3600 + Decimal(minutes) * 60 + Decimal(seconds)
    except InvalidOperation as exc:
        raise ValueError(f"Invalid WebVTT timestamp: {value}") from exc


def seconds_arg(value: Decimal) -> str:
    return f"{value:.3f}"


def filename_timestamp(value: str) -> str:
    if value.count(":") == 1:
        value = "00:" + value
    return value.replace(":", "-")


def probe_duration(ffprobe: str, path: Path) -> Decimal:
    result = subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=True, capture_output=True, text=True,
    )
    return Decimal(result.stdout.strip())


def read_cues(path: Path) -> list[tuple[int, str, str, Decimal, Decimal]]:
    cues = []
    text = path.read_text(encoding="utf-8-sig")
    for match in TIMESTAMP_RE.finditer(text):
        start_label = match.group("start")
        end_label = match.group("end")
        start = parse_timestamp(start_label)
        end = parse_timestamp(end_label)
        if end <= start:
            raise ValueError(f"Invalid cue range: {start_label} --> {end_label}")
        cues.append((len(cues) + 1, start_label, end_label, start, end))
    if not cues:
        raise ValueError(f"No subtitle cues with timestamps found in {path}")
    return cues


def main() -> int:
    if len(sys.argv) != 2:
        print(f"Usage: {Path(sys.argv[0]).name} SEGMENT_NUMBER", file=sys.stderr)
        return 2
    try:
        segment_number = int(sys.argv[1])
    except ValueError:
        print("Error: segment number must be a positive integer.", file=sys.stderr)
        return 2
    if segment_number < 1:
        print("Error: segment number must be a positive integer.", file=sys.stderr)
        return 2

    ffmpeg = shutil.which("ffmpeg")
    ffprobe = shutil.which("ffprobe")
    if ffmpeg is None or ffprobe is None:
        print("Error: both ffmpeg and ffprobe must be available on PATH.", file=sys.stderr)
        return 1

    prefix = f"segment_{segment_number:02d}_"
    vtts = sorted(SEGMENTS_DIR.glob(prefix + "*.vtt"))
    if len(vtts) != 1:
        print(f"Error: expected one VTT matching {prefix}*.vtt in {SEGMENTS_DIR}; found {len(vtts)}.", file=sys.stderr)
        return 1
    vtt = vtts[0]
    source = vtt.with_suffix(".mp4")
    if not source.is_file():
        print(f"Error: matching segment MP4 not found: {source}", file=sys.stderr)
        return 1

    try:
        cues = read_cues(vtt)
        duration = probe_duration(ffprobe, source)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"Error reading subtitle or media duration: {exc}", file=sys.stderr)
        return 1

    last_cue_end = max(cue[4] for cue in cues)
    if last_cue_end > duration + Decimal("0.050"):
        print(
            f"Error: VTT ends at {last_cue_end}s but {source.name} is "
            f"{duration}s. No clips were created.",
            file=sys.stderr,
        )
        return 1

    output_dir = SEGMENTS_DIR / f"segments_{segment_number}"
    output_dir.mkdir(parents=True, exist_ok=True)
    print(f"Using {source.name} and {vtt.name} ({len(cues)} subtitle cues).")
    print(f"Writing clips to {output_dir}")

    for cue_number, start_label, end_label, start, end in cues:
        output = output_dir / (
            f"segment_{segment_number:02d}_subtitle_{cue_number:03d}_"
            f"{filename_timestamp(start_label)}_to_"
            f"{filename_timestamp(end_label)}.mp4"
        )
        command = [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
            "-ss", seconds_arg(start),
            "-i", str(source),
            "-t", seconds_arg(end - start),
            "-map", "0:v:0", "-map", "0:a?",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
            "-c:a", "aac", "-b:a", "192k",
            "-movflags", "+faststart",
            str(output),
        ]
        print(f"Creating cue {cue_number}/{len(cues)}: {output.name}", flush=True)
        try:
            subprocess.run(command, check=True)
        except subprocess.CalledProcessError as exc:
            print(f"FFmpeg failed on cue {cue_number} (exit {exc.returncode}).", file=sys.stderr)
            return exc.returncode or 1

    print(f"Done: created {len(cues)} subtitle video clips in {output_dir}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
