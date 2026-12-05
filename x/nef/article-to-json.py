#!/usr/bin/env python3
"""Build this project's vocabulary JSON from a cleaned article text file.

Requires spaCy and a German model, for example:
    python -m spacy download de_core_news_sm

Example:
    python article-to-json.py article.txt --title "Article title" --output json/article.json

This local script only extracts lemmas and sentence references. The meaning
and IPA fields are left blank for ChatGPT to supply when finalizing the JSON.
"""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import spacy


# Lemmas in this set are skipped by the extractor.
EXCLUDED_LEMMAS = {"sein", "haben", "können"}
MIN_LEMMA_LENGTH = 4
MAX_LEMMA_LENGTH = 12
MIN_SENTENCE_FREQUENCY = 4

# KI is a common noun abbreviation, although the model may tag it as PROPN.
COMMON_NOUN_OVERRIDES = {"KI"}

GROUP_ORDER = {"noun": 0, "verb": 1, "adjective": 2, "adverb": 3}


def sentence_texts(text, nlp):
    return [sent.text.strip() for sent in nlp(text).sents if sent.text.strip()]


def lemma_for(token, group):
    lemma = token.lemma_.strip()
    if not lemma or lemma == "-PRON-":
        return None
    if group == "noun":
        if lemma.upper() in COMMON_NOUN_OVERRIDES:
            return lemma.upper()
        return lemma[0].upper() + lemma[1:]
    return lemma.lower()


def extract_entries(sentences, nlp):
    sentence_ids = defaultdict(set)
    docs = nlp.pipe(sentences)
    for sentence_index, doc in enumerate(docs):
        for token in doc:
            if token.is_space or token.is_punct:
                continue

            if token.ent_type_ and token.text.upper() not in COMMON_NOUN_OVERRIDES:
                continue

            if token.pos_ == "NOUN":
                group = "noun"
            elif token.pos_ == "PROPN":
                if token.text.upper() not in COMMON_NOUN_OVERRIDES:
                    continue
                group = "noun"
            elif token.pos_ in {"VERB", "AUX"}:
                group = "verb"
            elif token.pos_ == "ADJ":
                group = "adjective"
            elif token.pos_ == "ADV":
                group = "adverb"
            else:
                continue

            word = lemma_for(token, group)
            if not word or not MIN_LEMMA_LENGTH <= len(word) <= MAX_LEMMA_LENGTH:
                continue
            if word.casefold() in EXCLUDED_LEMMAS:
                continue
            sentence_ids[(group, word)].add(sentence_index)

    entries = []
    for (group, word), indices in sentence_ids.items():
        if len(indices) < MIN_SENTENCE_FREQUENCY:
            continue
        entries.append({
            "group": group,
            "word": word,
            "meaning": "",
            "sentences": sorted(indices),
            "ipa": "",
        })

    return sorted(
        entries,
        key=lambda entry: (
            GROUP_ORDER[entry["group"]],
            entry["word"].casefold(),
        ),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Cleaned article text file")
    parser.add_argument("--title", required=True, help="Article title")
    parser.add_argument("--output", required=True, type=Path, help="Output JSON path")
    parser.add_argument("--model", default="de_core_news_sm", help="spaCy German model")
    args = parser.parse_args()

    nlp = spacy.load(args.model)
    text = args.source.read_text(encoding="utf-8")
    sentences = sentence_texts(text, nlp)

    data = {
        "title": args.title,
        "entries": extract_entries(sentences, nlp),
        "articleSentences": [{"de": sentence, "en": ""} for sentence in sentences],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(data['entries'])} vocabulary entries from {len(sentences)} sentences to {args.output}")


if __name__ == "__main__":
    main()
