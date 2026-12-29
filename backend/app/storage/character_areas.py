"""A character's areas (R3; docs/requirements/characters-maps-items.md, section 13): the general areas (fieldsets) and the specific areas (fields)
every project's Character element holds, built in and locked. The frontend's list (lib/sheet/areas.ts) is the same one: a test there reads this file.

An area of a look (`look` is true) is a part of how the character is drawn: its plotpoints are written from the look. An area of words holds
plotpoints the writer writes. An area "holds" from where its plotpoint is placed until it changes ("on"), or only where it is placed ("here").
"""

from __future__ import annotations

import re
from typing import NamedTuple, Optional

from .schema import ELEMENT_NODE_PREFIX, PLOT_FIELDSET_NAME_MAX, PlotCustomFieldDef, PlotFieldSet

CHARACTER_NODE_ID = f"{ELEMENT_NODE_PREFIX}character"

# (id, name), in order. An id is its name's slug, as a field of the admin's card of that name would get.
SETS = [
    ("body", "Body"), ("face", "Face"), ("hair", "Hair"), ("clothes", "Clothes"), ("accessories", "Accessories"), ("pose-and-emotion", "Pose and emotion"),
    ("identity", "Identity"), ("personality", "Personality"), ("background", "Background"), ("manner", "Manner"), ("story", "Story"), ("inventory", "Inventory"),
]


class Area(NamedTuple):
    id: str
    set: str
    name: str
    look: bool = False
    hold: str = "on"


AREAS = [
    Area("build", "body", "Build", True), Area("height", "body", "Height", True), Area("age", "body", "Age", True), Area("skin", "body", "Skin", True),
    Area("limbs", "body", "Limbs", True), Area("in-words", "body", "In words"),
    Area("face-shape", "face", "Face shape", True), Area("eyes", "face", "Eyes", True), Area("brows", "face", "Brows", True), Area("nose", "face", "Nose", True),
    Area("mouth", "face", "Mouth", True), Area("ears", "face", "Ears", True), Area("marks", "face", "Marks", True),
    Area("hairstyle", "hair", "Hairstyle", True, "here"), Area("hair-colour", "hair", "Hair colour", True), Area("facial-hair", "hair", "Facial hair", True, "here"),
    Area("top", "clothes", "Top", True, "here"), Area("bottoms", "clothes", "Bottoms", True, "here"), Area("dress", "clothes", "Dress", True, "here"),
    Area("outerwear", "clothes", "Outerwear", True, "here"), Area("shoes", "clothes", "Shoes", True, "here"), Area("style", "clothes", "Style"),
    Area("accessories", "accessories", "Accessories", True, "here"),
    Area("stance", "pose-and-emotion", "Stance", True, "here"), Area("emotion", "pose-and-emotion", "Emotion", True, "here"),
    Area("role", "identity", "Role"), Area("occupation", "identity", "Occupation"), Area("in-a-sentence", "identity", "In a sentence"),
    Area("personality", "personality", "Personality"), Area("what-they-want", "personality", "What they want"), Area("why-they-want-it", "personality", "Why they want it"),
    Area("what-they-fear", "personality", "What they fear"), Area("their-flaw", "personality", "Their flaw"), Area("their-strength", "personality", "Their strength"),
    Area("history", "background", "History"),
    Area("voice", "manner", "Voice"), Area("bearing", "manner", "Bearing"),
    Area("arc", "story", "Arc"), Area("life-events", "story", "Life events"),
    Area("belongings", "inventory", "Belongings"),
]
AREA_IDS = tuple(a.id for a in AREAS)

# Where a profile's texts of before go: the profile's field -> the area.
PROFILE_AREAS = {
    "role": "role", "occupation": "occupation", "summary": "in-a-sentence",
    "personality": "personality", "goal": "what-they-want", "motivation": "why-they-want-it", "fear": "what-they-fear", "flaw": "their-flaw", "strength": "their-strength",
    "background": "history", "voice": "voice", "bearing": "bearing",
    "appearance": "in-words", "height": "height", "build": "build", "skin": "skin", "hair": "hairstyle", "eyes": "eyes", "face": "face-shape", "style": "style",
    "marks": "marks",
}


def set_id(set_slug: str) -> str:
    return f"{CHARACTER_NODE_ID}-s-{set_slug}"


def field_id(area: str) -> str:
    return f"{CHARACTER_NODE_ID}-f-{area}"


def builtin_parts() -> tuple[list[PlotCustomFieldDef], list[PlotFieldSet]]:
    """The Character element's own fieldsets and fields, locked, in order."""
    sets = [PlotFieldSet(id=set_id(s), name=name[:PLOT_FIELDSET_NAME_MAX], locked=True) for s, name in SETS]
    defs = [PlotCustomFieldDef(id=field_id(a.id), name=a.name, setId=set_id(a.set), locked=True, shows=a.id if a.look else None) for a in AREAS]
    return defs, sets


# ---------------------------------------------------------------------------
# A text of before as plotpoints: nothing is cut. A plotpoint's title holds TITLE_MAX characters and its body BODY_MAX (the frontend's
# plotFields.ts cuts at those), so a longer text becomes several plotpoints, cut at paragraph and sentence ends.
# ---------------------------------------------------------------------------

TITLE_MAX = 50
BODY_MAX = 255
_SENTENCE_END = re.compile(r"(?<=[.!?;:])\s+")


def _by_words(text: str, limit: int) -> list[str]:
    out: list[str] = []
    line = ""
    for word in text.split():
        while len(word) > limit:  # one "word" longer than a plotpoint holds: cut where it must be
            if line:
                out.append(line)
                line = ""
            out.append(word[:limit])
            word = word[limit:]
        if not word:
            continue
        if line and len(line) + 1 + len(word) > limit:
            out.append(line)
            line = word
        else:
            line = f"{line} {word}" if line else word
    if line:
        out.append(line)
    return out


def pieces(text: str, limit: int = BODY_MAX) -> list[str]:
    """`text` in pieces of at most `limit` characters: a paragraph each, a long paragraph by its sentences, a long sentence by its words."""
    out: list[str] = []
    for paragraph in re.split(r"\n\s*\n|\r?\n", text or ""):
        paragraph = " ".join(paragraph.split())
        if not paragraph:
            continue
        if len(paragraph) <= limit:
            out.append(paragraph)
            continue
        line = ""
        for sentence in _SENTENCE_END.split(paragraph):
            for part in ([sentence] if len(sentence) <= limit else _by_words(sentence, limit)):
                if line and len(line) + 1 + len(part) > limit:
                    out.append(line)
                    line = part
                else:
                    line = f"{line} {part}" if line else part
        if line:
            out.append(line)
    return out


def title_of(piece: str, limit: int = TITLE_MAX) -> str:
    """A plotpoint's title for a piece of text: the piece when it fits, else its first words and an ellipsis."""
    if len(piece) <= limit:
        return piece
    head = _by_words(piece, limit - 1)[0].rstrip(" ,;:.-")
    return f"{head}\u2026"


def as_points(text: str) -> list[tuple[str, str]]:
    """A text as (title, body) pairs: a piece that fits a title has no body; a longer one is its own body under its first words."""
    out: list[tuple[str, str]] = []
    for piece in pieces(text):
        out.append((piece, "") if len(piece) <= TITLE_MAX else (title_of(piece), piece))
    return out


def area_of_field(field: Optional[str]) -> Optional[str]:
    """The built-in area a field id is, if it is one."""
    prefix = f"{CHARACTER_NODE_ID}-f-"
    if field and field.startswith(prefix) and field[len(prefix):] in AREA_IDS:
        return field[len(prefix):]
    return None
