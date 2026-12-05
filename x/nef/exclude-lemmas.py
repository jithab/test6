#!/usr/bin/env python3
"""Filter vocabulary JSON files in this directory.

Run this after generating article JSON. Only lemmas 4–12 characters long
are retained. Add any further excluded lemmas to EXCLUDED_LEMMAS.
"""

import json
from pathlib import Path


EXCLUDED_LEMMAS = {"sein", "haben", "können"}
MIN_LEMMA_LENGTH = 4
MAX_LEMMA_LENGTH = 12
DATA_DIR = Path(__file__).resolve().parent / "json"


def filter_words(value):
    """Recursively remove word records whose lemma is excluded."""
    if isinstance(value, dict):
        cleaned = {}
        removed = 0
        for key, child in value.items():
            cleaned[key], child_removed = filter_words(child)
            removed += child_removed
        return cleaned, removed

    if isinstance(value, list):
        filtered = []
        removed = 0
        for item in value:
            if (
                isinstance(item, dict)
                and isinstance(item.get("word"), str)
                and (
                    item["word"].casefold() in EXCLUDED_LEMMAS
                    or not MIN_LEMMA_LENGTH <= len(item["word"]) <= MAX_LEMMA_LENGTH
                )
            ):
                removed += 1
                continue
            cleaned, child_removed = filter_words(item)
            filtered.append(cleaned)
            removed += child_removed
        return filtered, removed

    return value, 0


def main():
    for path in sorted(DATA_DIR.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            print(f"Skipped {path.name}: {error}")
            continue

        cleaned, removed = filter_words(data)
        if removed:
            path.write_text(
                json.dumps(cleaned, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
            print(f"{path.name}: removed {removed} excluded word record(s)")


if __name__ == "__main__":
    main()
