#!/usr/bin/env python3
"""Split Leben.mp3 and Leben.mp4 with FFmpeg using the agreed timing plan.

Place this script beside the source files and run it with Python 3. FFmpeg
must be available on PATH. Outputs go into ./segments. Existing segment files
are skipped; new outputs use stream copy and are not re-encoded.

Timing note: this plan is provisional and has not been verified against
subtitle boundaries. With stream copy, MP4 video cuts may land on nearby
keyframes rather than the exact requested millisecond.
"""

from pathlib import Path
import shutil
import subprocess
import sys


HERE = Path(__file__).resolve().parent
OUTPUT_DIR = HERE / "segments"
SOURCES = (HERE / "Leben.mp3", HERE / "Leben.mp4")

# (start, end), in HH:MM:SS.mmm format. This plan is provisional.
SEGMENTS = (
    ("00:02:18.260", "00:05:35.880"),
    ("00:05:36.000", "00:09:27.880"),
    ("00:09:27.880", "00:09:29.880"),
    #("00:27:14.000", "00:38:03.000"),
    #("00:38:03.000", "00:48:52.000"),
    #("00:48:52.000", "00:59:41.000"),
    #("00:59:41.000", "01:10:30.000"),
    #("01:10:30.000", "01:17:42.920"),
)


def to_seconds(timestamp: str) -> float:
    """Convert HH:MM:SS.mmm to seconds."""
    hours, minutes, seconds = timestamp.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def filename_time(timestamp: str) -> str:
    """Make a timestamp safe and readable in a filename."""
    return timestamp.replace(":", "-")


def split_source(ffmpeg: str, source: Path) -> tuple[int, int]:
    """Create missing segments for one source; return (created, skipped)."""
    created = skipped = 0
    extension = source.suffix.lower()

    for number, (start, end) in enumerate(SEGMENTS, start=1):
        duration = to_seconds(end) - to_seconds(start)
        if duration <= 0:
            raise ValueError(f"Invalid range: {start} to {end}")

        output = OUTPUT_DIR / (
            f"segment_{number:02d}_{filename_time(start)}_to_"
            f"{filename_time(end)}{extension}"
        )
        if output.exists():
            print(f"Skipping existing file: {output.name}")
            skipped += 1
            continue

        command = [
            ffmpeg,
            "-hide_banner",
            "-loglevel", "error",
            "-ss", start,
            "-i", str(source),
            "-t", f"{duration:.3f}",
        ]
        if extension == ".mp3":
            command.extend(["-map", "0:a:0", "-vn", "-c:a", "copy"])
        else:
            command.extend(["-map", "0:v:0", "-map", "0:a?", "-c", "copy"])
        command.extend(["-n", str(output)])

        print(f"Writing {output.relative_to(HERE)}")
        try:
            subprocess.run(command, check=True)
        except subprocess.CalledProcessError as exc:
            print(f"FFmpeg failed while creating {output.name} (exit {exc.returncode}).", file=sys.stderr)
            return created, skipped
        created += 1

    return created, skipped


def main() -> int:
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        print("Error: FFmpeg was not found on PATH.", file=sys.stderr)
        return 1

    missing = [source.name for source in SOURCES if not source.is_file()]
    if missing:
        print("Error: missing input file(s): " + ", ".join(missing), file=sys.stderr)
        print(f"Place both source files beside this script: {HERE}", file=sys.stderr)
        return 1

    print("Timing plan: PROVISIONAL (not verified against subtitle boundaries).")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    total_created = total_skipped = 0
    for source in SOURCES:
        print(f"\nSplitting {source.name}:")
        created, skipped = split_source(ffmpeg, source)
        total_created += created
        total_skipped += skipped
        if created + skipped != len(SEGMENTS):
            return 1

    print(f"\nDone: created {total_created} files; skipped {total_skipped} existing files.")
    print(f"Output folder: {OUTPUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
