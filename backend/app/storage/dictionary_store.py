"""The dictionary (the four consoles, R7: docs/requirements/aui-v1.md, The dictionary): one file for the whole install,
%APPDATA%\\Scriblr\\dictionary.json, beside presets.json. An admin keeps it on AUI > Configuration > Dictionary; Review reads it to choose a word, its
phrase and its clause in a sentence (frontend/src/lib/sentenceParts.ts).

It holds the parts of speech, the words (each with the parts it can be), the phrase types (the parts that make each, with how many times each may
come) and the clause rules (the marks and the words a clause begins at). A new install starts with the starter English set (dictionary_seed.py).
"""

from __future__ import annotations

import re
import threading
from datetime import datetime
from pathlib import Path
from typing import Callable, Literal

from pydantic import BaseModel, Field, field_validator

from . import project_store
from .dictionary_seed import CONJUNCTIONS, PARTS, PHRASES, PUNCTUATION, seed_words
from .schema import utcnow

DICTIONARY_VERSION = 1
MAX_WORDS = 50_000
MAX_PARTS = 40
MAX_PHRASES = 40
MAX_SLOTS = 8
MAX_MARKS = 20
MAX_CONJUNCTIONS = 120

_lock = threading.RLock()
_WORD = re.compile(r"^[^\s]{1,40}$")
_ID = re.compile(r"^[A-Za-z][A-Za-z0-9_-]{0,39}$")


class DictionaryError(ValueError):
    """What was sent does not fit the dictionary; the message says what."""


class PartOfSpeech(BaseModel):
    id: str
    name: str


class PhraseSlot(BaseModel):
    parts: list[str] = Field(default_factory=list)
    # one: exactly once; optional: once or not at all (?); many: any number, none too (*).
    repeat: Literal["one", "optional", "many"] = "one"


class PhraseType(BaseModel):
    id: str
    name: str
    # Where the phrase stands: anywhere, before the sentence's first verb (a subject) or after it (an object).
    position: Literal["any", "beforeVerb", "afterVerb"] = "any"
    slots: list[PhraseSlot] = Field(default_factory=list)


class ClauseRules(BaseModel):
    punctuation: list[str] = Field(default_factory=list)
    conjunctions: list[str] = Field(default_factory=list)


class Dictionary(BaseModel):
    schemaVersion: int = DICTIONARY_VERSION
    parts: list[PartOfSpeech] = Field(default_factory=list)
    words: dict[str, list[str]] = Field(default_factory=dict)
    phrases: list[PhraseType] = Field(default_factory=list)
    clauses: ClauseRules = Field(default_factory=ClauseRules)
    updatedAt: datetime | None = None


class DictionaryRules(BaseModel):
    """The rules an admin saves at once: the parts of speech, the phrase types and the clause rules."""

    parts: list[PartOfSpeech] = Field(default_factory=list)
    phrases: list[PhraseType] = Field(default_factory=list)
    clauses: ClauseRules = Field(default_factory=ClauseRules)

    @field_validator("parts")
    @classmethod
    def _parts(cls, value: list[PartOfSpeech]) -> list[PartOfSpeech]:
        if not value or len(value) > MAX_PARTS:
            raise ValueError(f"the dictionary needs 1 to {MAX_PARTS} parts of speech")
        return value


def normalize_word(word: str) -> str:
    """The key a word is kept under: trimmed and lower case (curly apostrophes made straight)."""
    return word.strip().replace("’", "'").lower()


def _path(root: Path) -> Path:
    return root / "dictionary.json"


def default_dictionary() -> Dictionary:
    return Dictionary(
        parts=[PartOfSpeech(id=i, name=n) for i, n in PARTS],
        words=seed_words(),
        phrases=[PhraseType.model_validate(p) for p in PHRASES],
        clauses=ClauseRules(punctuation=list(PUNCTUATION), conjunctions=list(CONJUNCTIONS)),
        updatedAt=utcnow(),
    )


def load(root: Path) -> Dictionary:
    with _lock:
        path = _path(root)
        if not path.exists():
            dictionary = default_dictionary()
            save(root, dictionary)
            return dictionary
        return project_store._read_shard(path, Dictionary)


def save(root: Path, dictionary: Dictionary) -> None:
    project_store._write_shard(root, _path(root), dictionary)


def _mutate(root: Path, change: Callable[[Dictionary], None]) -> Dictionary:
    with _lock:
        dictionary = load(root)
        change(dictionary)
        dictionary.updatedAt = utcnow()
        save(root, dictionary)
        return dictionary


def _check_parts(parts: list[str], known: set[str]) -> list[str]:
    out: list[str] = []
    for p in parts:
        if p not in known:
            raise DictionaryError(f"no part of speech is called {p!r}")
        if p not in out:
            out.append(p)
    return out


def set_word(root: Path, word: str, parts: list[str]) -> Dictionary:
    """Give a word its parts of speech (in order of likelihood); with none, the word is taken out."""
    key = normalize_word(word)
    if not _WORD.match(key):
        raise DictionaryError("a word is 1 to 40 characters, with no spaces")

    def change(d: Dictionary) -> None:
        checked = _check_parts(parts, {p.id for p in d.parts})
        if not checked:
            d.words.pop(key, None)
            return
        if key not in d.words and len(d.words) >= MAX_WORDS:
            raise DictionaryError(f"the dictionary holds at most {MAX_WORDS} words")
        d.words[key] = checked

    return _mutate(root, change)


def remove_word(root: Path, word: str) -> Dictionary:
    key = normalize_word(word)

    def change(d: Dictionary) -> None:
        d.words.pop(key, None)

    return _mutate(root, change)


def set_rules(root: Path, rules: DictionaryRules) -> Dictionary:
    """Save the parts of speech, the phrase types and the clause rules. A part taken out is taken off every word too."""
    ids: list[str] = []
    for p in rules.parts:
        if not _ID.match(p.id) or not p.name.strip():
            raise DictionaryError("each part of speech needs an id (letters and digits) and a name")
        if p.id in ids:
            raise DictionaryError(f"two parts of speech have the id {p.id!r}")
        ids.append(p.id)
    known = set(ids)
    if len(rules.phrases) > MAX_PHRASES:
        raise DictionaryError(f"the dictionary holds at most {MAX_PHRASES} phrase types")
    phrase_ids: set[str] = set()
    for ph in rules.phrases:
        if not _ID.match(ph.id) or not ph.name.strip():
            raise DictionaryError("each phrase type needs an id and a name")
        if ph.id in phrase_ids:
            raise DictionaryError(f"two phrase types have the id {ph.id!r}")
        phrase_ids.add(ph.id)
        if not 1 <= len(ph.slots) <= MAX_SLOTS:
            raise DictionaryError(f"{ph.name} needs 1 to {MAX_SLOTS} parts")
        for slot in ph.slots:
            if not slot.parts:
                raise DictionaryError(f"each part of {ph.name} names at least one part of speech")
            slot.parts = _check_parts(slot.parts, known)
        if all(s.repeat != "one" for s in ph.slots):
            raise DictionaryError(f"{ph.name} needs at least one part that is always there")
    marks = [m.strip() for m in rules.clauses.punctuation if m.strip()]
    words = [normalize_word(w) for w in rules.clauses.conjunctions if w.strip()]
    if len(marks) > MAX_MARKS or len(words) > MAX_CONJUNCTIONS:
        raise DictionaryError(f"the clause rules hold at most {MAX_MARKS} marks and {MAX_CONJUNCTIONS} words")
    if any(len(m) > 3 for m in marks) or any(not _WORD.match(w) for w in words):
        raise DictionaryError("a clause mark is 1 to 3 characters, a clause word 1 to 40 with no spaces")

    def change(d: Dictionary) -> None:
        d.parts = [PartOfSpeech(id=p.id, name=p.name.strip()) for p in rules.parts]
        d.phrases = [ph.model_copy(update={"name": ph.name.strip()}) for ph in rules.phrases]
        d.clauses = ClauseRules(punctuation=list(dict.fromkeys(marks)), conjunctions=list(dict.fromkeys(words)))
        for word, parts in list(d.words.items()):
            kept = [p for p in parts if p in known]
            if kept:
                d.words[word] = kept
            else:
                del d.words[word]

    return _mutate(root, change)


def reset(root: Path) -> Dictionary:
    """Put the starter English set back (every word and rule the admin changed goes)."""
    with _lock:
        dictionary = default_dictionary()
        save(root, dictionary)
        return dictionary
