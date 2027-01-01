#!/usr/bin/env python3
"""Build a one-sentence-per-chapter German study EPUB from articleSentences JSON."""

from __future__ import annotations

import argparse
import json
import uuid
import zipfile
from datetime import datetime, timezone
from html import escape
from pathlib import Path

CONTAINER_XML = '''<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>'''

CSS = '''body { font-family: serif; line-height: 1.5; margin: 5%; }
.german { font-size: 1.2em; font-weight: bold; margin: 0 0 .45em; }
.english { font-size: 1.05em; margin: 0 0 1.5em; }
.vocabulary { margin: .3em 0; }
.word { font-weight: bold; }
.grammar { margin-top: 1.5em; white-space: pre-wrap; }
'''


def _text(value: object, where: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{where} must be a non-empty string")
    return value


def _sentence_entries(data: object) -> tuple[str, list[dict]]:
    if not isinstance(data, dict):
        raise ValueError("JSON root must be an object")
    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        title = "German study sentences"
    entries = data.get("articleSentences")
    if not isinstance(entries, list) or not entries:
        raise ValueError("JSON must contain a non-empty 'articleSentences' array")
    for i, item in enumerate(entries, 1):
        if not isinstance(item, dict):
            raise ValueError(f"articleSentences[{i - 1}] must be an object")
        _text(item.get("de"), f"sentence {i} de")
        _text(item.get("en"), f"sentence {i} en")
        words = item.get("words", [])
        if not isinstance(words, list):
            raise ValueError(f"sentence {i} words must be an array")
        for j, word in enumerate(words, 1):
            if not isinstance(word, dict):
                raise ValueError(f"sentence {i} word {j} must be an object")
            for key in ("word", "ipa", "meaning"):
                _text(word.get(key), f"sentence {i} word {j} {key}")
    return title.strip(), entries


def _page(title: str, item: dict, number: int) -> str:
    german = escape(item["de"])
    english = escape(item["en"])
    bits = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<html xmlns="http://www.w3.org/1999/xhtml" lang="en">',
        '<head><meta charset="UTF-8"/>',
        f'<title>{escape(title)} — sentence {number}</title>',
        '<link rel="stylesheet" type="text/css" href="style.css"/></head>',
        '<body>',
        f'<p class="german" lang="de"><strong>{german}</strong></p>',
        f'<p class="english" lang="en">{english}</p>',
    ]
    for word in item.get("words", []):
        bits.append(
            '<p class="vocabulary"><strong class="word">'
            f'{escape(word["word"])}</strong> — {escape(word["ipa"])} — '
            f'{escape(word["meaning"])}</p>'
        )
    grammar = item.get("grammar")
    if grammar:
        if isinstance(grammar, list):
            grammar = "\n".join(str(part) for part in grammar)
        elif isinstance(grammar, dict):
            grammar = "\n".join(f"{k}: {v}" for k, v in grammar.items())
        bits.append(f'<p class="grammar">{escape(str(grammar))}</p>')
    bits.extend(['</body></html>'])
    return "\n".join(bits)


def generate_epub(input_file: str | Path, output_file: str | Path | None = None) -> Path:
    source = Path(input_file).expanduser()
    data = json.loads(source.read_text(encoding="utf-8"))
    title, entries = _sentence_entries(data)
    target = Path(output_file).expanduser() if output_file else source.with_suffix(".epub")
    target.parent.mkdir(parents=True, exist_ok=True)
    book_id = f"urn:uuid:{uuid.uuid4()}"
    modified = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    manifest = [
        '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
        '<item id="css" href="style.css" media-type="text/css"/>',
    ]
    spine = []
    nav_links = []
    page_files = []
    for i, item in enumerate(entries, 1):
        filename = f"sentence-{i:03}.xhtml"
        page_files.append((f"EPUB/{filename}", _page(title, item, i)))
        manifest.append(f'<item id="s{i}" href="{filename}" media-type="application/xhtml+xml"/>')
        spine.append(f'<itemref idref="s{i}"/>')
        nav_links.append(f'<li><a href="{filename}">Sentence {i}</a></li>')

    nav = ('<?xml version="1.0" encoding="UTF-8"?>'
           '<html xmlns="http://www.w3.org/1999/xhtml" '
           'xmlns:epub="http://www.idpf.org/2007/ops" lang="en">'
           f'<head><title>{escape(title)}</title></head><body>'
           '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>'
           + "".join(nav_links) + '</ol></nav></body></html>')
    opf = ('<?xml version="1.0" encoding="UTF-8"?>'
           '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" '
           'unique-identifier="book-id" xml:lang="en">'
           '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">'
           f'<dc:identifier id="book-id">{book_id}</dc:identifier>'
           f'<dc:title>{escape(title)}</dc:title><dc:language>de</dc:language>'
           f'<meta property="dcterms:modified">{modified}</meta>'
           '</metadata><manifest>' + "".join(manifest) + '</manifest>'
           '<spine>' + "".join(spine) + '</spine></package>')

    with zipfile.ZipFile(target, "w") as zf:
        zf.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        zf.writestr("META-INF/container.xml", CONTAINER_XML)
        zf.writestr("EPUB/package.opf", opf)
        zf.writestr("EPUB/nav.xhtml", nav)
        zf.writestr("EPUB/style.css", CSS)
        for name, content in page_files:
            zf.writestr(name, content, compress_type=zipfile.ZIP_DEFLATED)
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input_json", type=Path, help="JSON with title and articleSentences")
    parser.add_argument("output_epub", nargs="?", type=Path,
                        help="optional output path (default: beside the input JSON)")
    args = parser.parse_args()
    output = generate_epub(args.input_json, args.output_epub)
    print(f"Created {output}")


if __name__ == "__main__":
    main()
