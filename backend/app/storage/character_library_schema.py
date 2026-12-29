"""The character creator's library (WUI slices C2 to C5): one stretchable base body, the parts drawn on it, the palettes, the poses and the expressions.

App-level, like the map shapes: `character-library.json` in the app data folder, seeded from `app/seed/character_library.json` (the starter set Claude draws,
written by the front end's `npm run creator-seed`). The figure is drawn front on in its own units (x from 0 to 200 with the middle at 100, y down from the
crown); a part's points are in the frame of a body area (u across, v along), so the renderer (front end, `writer/characters/creator/render.ts`) can stretch and
pose it. Mirrored in `frontend/src/api/types.ts` (Creator*). Like the rest of the storage, a bad value is repaired or dropped, never refused.
"""

import math
import re
from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

CREATOR_AREAS = ("head", "neck", "torso", "upperArm", "foreArm", "hand", "thigh", "shin", "foot")
CREATOR_SLOTS = ("skin", "hair", "eyes", "lips", "cloth1", "cloth2", "cloth3", "accent", "metal", "white", "dark")
CREATOR_CATEGORIES = ("body", "head", "ears", "eyes", "brows", "nose", "mouth", "marks", "facialHair", "hair", "top", "bottom", "dress", "outer", "shoes", "accessory")
CREATOR_LIMBS = ("upperArm", "foreArm", "hand", "thigh", "shin", "foot")
CREATOR_MAX_PARTS = 3000
# Shapes in one part: a hairstyle of braids is a few hundred (each link of a braid its own).
CREATOR_MAX_SHAPES = 400
CREATOR_MAX_POINTS = 600
CREATOR_MAX_SWATCHES = 60
CREATOR_MAX_ITEMS = 2000
# The parts the renderer makes itself (FG3).
CREATOR_MADE = ("hand",)
# (FG4) A garment's cloth by its weight, where hanging cloth hangs from, and the joints a shape can be drawn by the turn of.
CREATOR_CLOTHS = ("thin", "medium", "heavy")
CREATOR_HANG_FROM = ("bust", "hips")
CREATOR_JOINTS = ("shoulder", "elbow", "wrist", "hip", "knee", "ankle")
# (FG5) A garment made from what it covers keeps what it was made from: its kind, and its choices by name (each a short word: the front end's
# `creator/garment.ts` has the lists), how far it flares, and a top's hood or a pair of trousers' pockets.
CREATOR_GARMENT_KINDS = ("top", "trousers", "skirt", "dress", "outer")
CREATOR_GARMENT_CHOICES = ("neck", "sleeve", "hem", "len", "leg", "fit", "collar")
_CHOICE = re.compile(r"^[a-z]{1,12}$")
# An item kind id, as the admin's list keeps them (storage/schema.py, ItemKind).
_ITEM_KIND = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
CREATOR_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,80}$")
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
# How far outside its area a point may be (a hem, a hairstyle's length, a cap), in the area's units.
_REACH = 40.0
# How many landmarks a point may follow.
_MAX_FOLLOW = 6


def _num(value: Any, default: float = 0.0, lo: float = -1e6, hi: float = 1e6) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return default
    return max(lo, min(hi, float(value)))


def _name(value: Any, default: str) -> str:
    text = value.strip()[:60] if isinstance(value, str) else ""
    return text or default


def _models(value: Any, model: type[BaseModel], limit: int, key: Optional[str] = "id") -> list:
    """The items of a list that read as the model (the rest dropped), each `key` once (a part by its id, a palette by its slot; shapes have none), at most `limit`."""
    out: list = []
    seen: set[str] = set()
    for raw in value if isinstance(value, list) else []:
        try:
            item = model.model_validate(raw)
        except Exception:  # noqa: BLE001 - one bad item never sets the rest aside
            continue
        mark = getattr(item, key, None) if key else None
        if mark is not None:
            if mark in seen:
                continue
            seen.add(mark)
        out.append(item)
        if len(out) >= limit:
            break
    return out


def _ids(value: Any, limit: int) -> list[str]:
    out: list[str] = []
    for i in value if isinstance(value, list) else []:
        if isinstance(i, str) and CREATOR_ID.match(i) and i not in out:
            out.append(i)
        if len(out) >= limit:
            break
    return out


def _point_list(value: Any) -> list[list[float]]:
    """The points that read as [u, v] or [u, v, 1] (a corner), each held within reach, at most CREATOR_MAX_POINTS."""
    out: list[list[float]] = []
    for p in value if isinstance(value, list) else []:
        if not isinstance(p, list) or len(p) < 2:
            continue
        u, v = _num(p[0], math.nan, -_REACH, _REACH), _num(p[1], math.nan, -_REACH, _REACH)
        if math.isnan(u) or math.isnan(v):
            continue
        out.append([u, v, 1] if len(p) > 2 and p[2] == 1 else [u, v])
    return out[:CREATOR_MAX_POINTS]


class CreatorShape(BaseModel):
    points: list[list[float]] = Field(default_factory=list)
    tone: Literal["base", "shadow"] = "base"
    slot: Optional[str] = None
    z: Optional[float] = None
    # Pinned points by index: {"area", "u", "v"}, {"landmark", "du", "dv"}, or {"follow": {landmark: weight}} (C5b: the point stays where it is drawn and moves by
    # the weighted sum of those landmarks' moves in the expression, so a brow or a lip bends rather than slides).
    pins: dict[str, dict[str, Any]] = Field(default_factory=dict)
    side: Optional[Literal["R", "L"]] = None
    # Else the part's area: a garment is one part with shapes on the torso, the arms and the legs.
    area: Optional[str] = None
    # What the admin calls it in the editor (a shadow "Down the right side"); none for most.
    name: Optional[str] = None
    # (FG4) Cloth. `hug`: a line between two of its points runs along the body (across: a point outside the body's edge keeps its room, one inside its share
    # of the width; along: through a limb's joints), so a garment is a few points on any body. `hang`: how far it hangs from the widest place above (0 to 1),
    # from the bust or the hips; `flare`: how much further out it stands for each unit it falls below there. `shaded`: its band of shadow is made, not drawn.
    # `drape`: a fold of hanging cloth, starting where the cloth comes off the body. `when`: drawn only while a joint is turned so far from hanging
    # ({"joint", "from", "to"} in degrees).
    hug: bool = False
    hang: Optional[float] = None
    hangFrom: Optional[str] = None
    flare: Optional[float] = None
    shaded: bool = False
    drape: bool = False
    when: Optional[dict[str, Any]] = None
    # (R2) `clip`: kept inside another shape of its part (by its place in the part's shapes) while the eyes look aside: an iris inside its eye's white.
    # `tint`: a colour of its own laid over its slot's by `mix` ({"color", "mix"}; a mix of 1 or none: all of it): a blush, a tear.
    clip: Optional[int] = None
    tint: Optional[dict[str, Any]] = None

    @field_validator("clip", mode="before")
    @classmethod
    def _clip(cls, value: Any) -> Any:
        return value if isinstance(value, int) and not isinstance(value, bool) and 0 <= value < CREATOR_MAX_SHAPES else None

    @field_validator("tint", mode="before")
    @classmethod
    def _tint(cls, value: Any) -> Any:
        if not isinstance(value, dict) or not isinstance(value.get("color"), str) or not _HEX.match(value["color"]):
            return None
        out: dict[str, Any] = {"color": value["color"].lower()}
        if isinstance(value.get("mix"), (int, float)) and not isinstance(value.get("mix"), bool):
            out["mix"] = _num(value["mix"], 1, 0, 1)
        return out

    @field_validator("hug", "shaded", "drape", mode="before")
    @classmethod
    def _flag(cls, value: Any) -> Any:
        return value is True

    @field_validator("hang", "flare", mode="before")
    @classmethod
    def _share(cls, value: Any) -> Any:
        n = _num(value, 0, 0, 1)
        return n if n > 0 else None

    @field_validator("hangFrom", mode="before")
    @classmethod
    def _hang_from(cls, value: Any) -> Any:
        return value if value in CREATOR_HANG_FROM else None

    @field_validator("when", mode="before")
    @classmethod
    def _when(cls, value: Any) -> Any:
        if not isinstance(value, dict) or value.get("joint") not in CREATOR_JOINTS:
            return None
        ends = {key: (None if value.get(key) is None else _num(value.get(key), 0, 0, 180)) for key in ("from", "to")}
        if ends["from"] is None and ends["to"] is None:
            return None
        return {"joint": value["joint"], **ends}

    @field_validator("points", mode="before")
    @classmethod
    def _points(cls, value: Any) -> Any:
        return _point_list(value)

    @field_validator("name", mode="before")
    @classmethod
    def _shape_name(cls, value: Any) -> Any:
        text = value.strip()[:40] if isinstance(value, str) else ""
        return text or None

    @field_validator("tone", mode="before")
    @classmethod
    def _tone(cls, value: Any) -> Any:
        return value if value in ("base", "shadow") else "base"

    @field_validator("slot", mode="before")
    @classmethod
    def _slot(cls, value: Any) -> Any:
        return value if value in CREATOR_SLOTS else None

    @field_validator("z", mode="before")
    @classmethod
    def _z(cls, value: Any) -> Any:
        return None if value is None else _num(value, 0, -1000, 1000)

    @field_validator("side", mode="before")
    @classmethod
    def _side(cls, value: Any) -> Any:
        return value if value in ("R", "L") else None

    @field_validator("area", mode="before")
    @classmethod
    def _area(cls, value: Any) -> Any:
        return value if value in CREATOR_AREAS else None

    @field_validator("pins", mode="before")
    @classmethod
    def _pins(cls, value: Any) -> Any:
        out: dict[str, dict[str, Any]] = {}
        for key, pin in (value or {}).items() if isinstance(value, dict) else []:
            if not isinstance(key, str) or not key.isdigit() or not isinstance(pin, dict):
                continue
            if pin.get("area") in CREATOR_AREAS:
                out[key] = {"area": pin["area"], "u": _num(pin.get("u"), 0, -_REACH, _REACH), "v": _num(pin.get("v"), 0, -_REACH, _REACH)}
            elif isinstance(pin.get("landmark"), str) and CREATOR_ID.match(pin["landmark"]):
                out[key] = {"landmark": pin["landmark"], "du": _num(pin.get("du"), 0, -_REACH, _REACH), "dv": _num(pin.get("dv"), 0, -_REACH, _REACH)}
            elif isinstance(pin.get("follow"), dict):
                follow = {lm: _num(w, 0, 0, 1) for lm, w in list(pin["follow"].items())[:_MAX_FOLLOW] if isinstance(lm, str) and CREATOR_ID.match(lm)}
                follow = {lm: w for lm, w in follow.items() if w > 0}
                if follow:
                    out[key] = {"follow": follow}
        return out


class CreatorPart(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Part"
    category: str
    area: str
    paired: bool = False
    z: float = 0
    slot: str = "skin"
    shapes: list[CreatorShape] = Field(default_factory=list)
    # (FG3) A part the renderer makes itself, with or without shapes of its own: "hand", a palm and five fingers bent as the pose's hand shape says.
    made: Optional[str] = None
    # (FG4) A garment's cloth, by its weight; none for what is not cloth.
    cloth: Optional[str] = None
    # (FG5) What a garment made from what it covers was made from, while its shapes are as the makers left them (the editor makes it again when a
    # choice changes, and forgets this when a point is moved by hand).
    garment: Optional[dict[str, Any]] = None
    # (R2) A passing mark (a blush, tears, a drop of sweat): an emotion brings it; it is not a tile of the writer's and the dice leaves it.
    passing: bool = False

    @field_validator("passing", mode="before")
    @classmethod
    def _passing(cls, value: Any) -> Any:
        return value is True

    @field_validator("made", mode="before")
    @classmethod
    def _made(cls, value: Any) -> Any:
        return value if value in CREATOR_MADE else None

    @field_validator("cloth", mode="before")
    @classmethod
    def _cloth(cls, value: Any) -> Any:
        return value if value in CREATOR_CLOTHS else None

    @field_validator("garment", mode="before")
    @classmethod
    def _garment(cls, value: Any) -> Any:
        if not isinstance(value, dict) or value.get("kind") not in CREATOR_GARMENT_KINDS:
            return None
        out: dict[str, Any] = {"kind": value["kind"]}
        for key in CREATOR_GARMENT_CHOICES:
            choice = value.get(key)
            if isinstance(choice, str) and _CHOICE.match(choice):
                out[key] = choice
        if value.get("flare") is not None:
            out["flare"] = _num(value.get("flare"), 0, 0, 1)
        for key in ("hood", "cargo"):
            if value.get(key) is True:
                out[key] = True
        return out

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Part")

    @field_validator("category")
    @classmethod
    def _category(cls, value: str) -> str:
        if value not in CREATOR_CATEGORIES:
            raise ValueError("unknown category")
        return value

    @field_validator("area")
    @classmethod
    def _area(cls, value: str) -> str:
        if value not in CREATOR_AREAS:
            raise ValueError("unknown area")
        return value

    @field_validator("paired", mode="before")
    @classmethod
    def _paired(cls, value: Any) -> Any:
        return value is True

    @field_validator("z", mode="before")
    @classmethod
    def _z(cls, value: Any) -> Any:
        return _num(value, 0, -1000, 1000)

    @field_validator("slot", mode="before")
    @classmethod
    def _slot(cls, value: Any) -> Any:
        return value if value in CREATOR_SLOTS else "skin"

    @field_validator("shapes", mode="before")
    @classmethod
    def _shapes(cls, value: Any) -> Any:
        return [s for s in _models(value, CreatorShape, CREATOR_MAX_SHAPES, key=None) if len(s.points) >= 3]


class CreatorSwatch(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Colour"
    color: str

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Colour")

    @field_validator("color", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        if not isinstance(value, str) or not _HEX.match(value):
            raise ValueError("not a colour")
        return value.lower()


class CreatorPalette(BaseModel):
    slot: str
    swatches: list[CreatorSwatch] = Field(default_factory=list)

    @field_validator("slot")
    @classmethod
    def _slot(cls, value: str) -> str:
        if value not in CREATOR_SLOTS:
            raise ValueError("unknown slot")
        return value

    @field_validator("swatches", mode="before")
    @classmethod
    def _swatches(cls, value: Any) -> Any:
        return _models(value, CreatorSwatch, CREATOR_MAX_SWATCHES)


# (R2) An emotion's poses and faces are poses and expressions too, so there is room for many.
CREATOR_MAX_POSES = 600


def _angles(value: Any, lo: float, hi: float) -> dict[str, float]:
    out: dict[str, float] = {}
    for key, n in (value or {}).items() if isinstance(value, dict) else []:
        if isinstance(key, str) and re.match(r"^(shoulder|elbow|wrist|hip|knee|ankle)[LR]$", key):
            out[key] = _num(n, 0, lo, hi)
    return out


# How a pose moves the trunk (FG1), each with its range: the tilt of the shoulders' line and of the hips' line, the lean above the waist and the head's own tilt
# in degrees, the body's shift to a side in the figure's units.
# (R2) `raise`: both shoulders raised (a shrug) or dropped (a slump).
CREATOR_TORSO_MOVES = {"shoulders": 30.0, "hips": 30.0, "lean": 40.0, "shift": 60.0, "head": 45.0, "raise": 1.5}
# (R2) Emotions: poses and expressions are grouped by emotion, each at a level (0 to 9) and in a variation (A to Z); a pose says which areas it takes in.
CREATOR_EMOTION_AREAS = ("arms", "hands", "legs")
CREATOR_MAX_EMOTIONS = 100
CREATOR_MAX_MARKS = 8
_VARIATION = re.compile(r"^[A-Z]$")


def _level(value: Any) -> Optional[int]:
    return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and value == int(value) and 0 <= value <= 9 else None


def _of_emotion(data: Any) -> Any:
    """A pose's or an expression's emotion, level and variation: all three, or none of them (a stance, a plain face)."""
    if not isinstance(data, dict):
        return data
    emotion, level, variation = data.get("emotion"), _level(data.get("level")), data.get("variation")
    whole = isinstance(emotion, str) and CREATOR_ID.match(emotion) and level is not None and isinstance(variation, str) and _VARIATION.match(variation)
    return {**data, "emotion": emotion if whole else None, "level": level if whole else None, "variation": variation if whole else None}
# The limbs a pose can bring in front of the body.
CREATOR_FRONT_LIMBS = ("armL", "armR", "legL", "legR")


# A hand shape (FG3): how far each joint of a hand is bent, in degrees, each within what a hand can do. A finger: its knuckle (`mcp`), the two hinges after it
# (`pip`, `dip`) and its spread. The thumb: swung out sideways (`out`) and out of the palm (`fwd`), its two joints (`mcp`, `ip`), and its bend turned on to face
# the fingers (`twist`). `cup`: how far the palm is cupped (0 to 1).
CREATOR_FINGERS = ("index", "middle", "ring", "little")
CREATOR_FINGER_JOINTS = {"mcp": (-30.0, 100.0), "pip": (-10.0, 120.0), "dip": (-10.0, 90.0), "spread": (-30.0, 30.0)}
CREATOR_THUMB_JOINTS = {"out": (-20.0, 90.0), "fwd": (-20.0, 100.0), "mcp": (-20.0, 80.0), "ip": (-30.0, 100.0), "twist": (-180.0, 180.0)}
CREATOR_MAX_HANDS = 200
# How a pose turns a hand to the viewer: about its own length, and its fingertips toward the viewer (degrees each way).
CREATOR_HAND_TURN = 180.0
CREATOR_HAND_TIP = 85.0


def _joints(value: Any, ranges: dict[str, tuple[float, float]]) -> dict[str, float]:
    given = value if isinstance(value, dict) else {}
    return {key: _num(given.get(key), 0, lo, hi) for key, (lo, hi) in ranges.items()}


class CreatorHandShape(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Hand"
    # (A digit left out is one with every joint straight, so a hand shape is always whole.)
    thumb: dict[str, float] = Field(default_factory=dict, validate_default=True)
    index: dict[str, float] = Field(default_factory=dict, validate_default=True)
    middle: dict[str, float] = Field(default_factory=dict, validate_default=True)
    ring: dict[str, float] = Field(default_factory=dict, validate_default=True)
    little: dict[str, float] = Field(default_factory=dict, validate_default=True)
    cup: float = 0

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Hand")

    @field_validator("thumb", mode="before")
    @classmethod
    def _thumb(cls, value: Any) -> Any:
        return _joints(value, CREATOR_THUMB_JOINTS)

    @field_validator(*CREATOR_FINGERS, mode="before")
    @classmethod
    def _finger(cls, value: Any) -> Any:
        return _joints(value, CREATOR_FINGER_JOINTS)

    @field_validator("cup", mode="before")
    @classmethod
    def _cup(cls, value: Any) -> Any:
        return _num(value, 0, 0, 1)


class CreatorPoseHand(BaseModel):
    """A pose's hand: its shape (a hand shape's id), how it is turned to the viewer (none: as its arm lies), and whether it is tucked under the arms in front."""

    shape: str = Field(pattern=CREATOR_ID.pattern)
    turn: Optional[float] = None
    tip: Optional[float] = None
    under: bool = False

    @field_validator("turn", mode="before")
    @classmethod
    def _turn(cls, value: Any) -> Any:
        return None if value is None else _num(value, 0, -CREATOR_HAND_TURN, CREATOR_HAND_TURN)

    @field_validator("tip", mode="before")
    @classmethod
    def _tip(cls, value: Any) -> Any:
        return None if value is None else _num(value, 0, -CREATOR_HAND_TIP, CREATOR_HAND_TIP)

    @field_validator("under", mode="before")
    @classmethod
    def _under(cls, value: Any) -> Any:
        return value is True


class CreatorPose(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Pose"
    angles: dict[str, float] = Field(default_factory=dict)
    reach: dict[str, float] = Field(default_factory=dict)
    # The trunk's moves, and the limbs in front of the body; a pose from before has neither and draws as it did.
    torso: dict[str, float] = Field(default_factory=dict)
    front: dict[str, bool] = Field(default_factory=dict)
    # (FG3) Each hand's shape ("L", "R"); a hand left out is at rest.
    hands: dict[str, CreatorPoseHand] = Field(default_factory=dict)
    # (R2) A pose of an emotion (else a stance): the emotion, its level and its variation, and the areas it takes in.
    emotion: Optional[str] = None
    level: Optional[int] = None
    variation: Optional[str] = None
    areas: list[str] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _emotion(cls, data: Any) -> Any:
        return _of_emotion(data)

    @field_validator("areas", mode="before")
    @classmethod
    def _areas(cls, value: Any) -> Any:
        return [a for a in CREATOR_EMOTION_AREAS if a in value] if isinstance(value, list) else []

    @field_validator("hands", mode="before")
    @classmethod
    def _hands(cls, value: Any) -> Any:
        out: dict[str, CreatorPoseHand] = {}
        for side, raw in (value or {}).items() if isinstance(value, dict) else []:
            if side not in ("L", "R"):
                continue
            try:
                out[side] = CreatorPoseHand.model_validate(raw)
            except Exception:  # noqa: BLE001 - one bad hand never sets the pose aside
                continue
        return out

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Pose")

    @field_validator("angles", mode="before")
    @classmethod
    def _angles(cls, value: Any) -> Any:
        return _angles(value, -360, 360)

    @field_validator("reach", mode="before")
    @classmethod
    def _reach(cls, value: Any) -> Any:
        return _angles(value, 0, 2)

    @field_validator("torso", mode="before")
    @classmethod
    def _torso(cls, value: Any) -> Any:
        out: dict[str, float] = {}
        for key, n in (value or {}).items() if isinstance(value, dict) else []:
            if key in CREATOR_TORSO_MOVES:
                amount = _num(n, 0, -CREATOR_TORSO_MOVES[key], CREATOR_TORSO_MOVES[key])
                # (The head's own tilt of nothing is kept: it holds the head upright where it would follow the shoulders and the lean.)
                if amount != 0 or (key == "head" and isinstance(n, (int, float)) and not isinstance(n, bool)):
                    out[key] = amount
        return out

    @field_validator("front", mode="before")
    @classmethod
    def _front(cls, value: Any) -> Any:
        return {key: True for key, on in (value or {}).items() if key in CREATOR_FRONT_LIMBS and on is True} if isinstance(value, dict) else {}


class CreatorExpression(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Expression"
    moves: dict[str, list[float]] = Field(default_factory=dict)
    # (R2) The head's own tilt to a side (degrees) and its nod (the features move down the head, as a share of its height); the passing marks it
    # brings (parts' ids); and its emotion, level and variation (else a plain face).
    tilt: Optional[float] = None
    nod: Optional[float] = None
    marks: list[str] = Field(default_factory=list)
    emotion: Optional[str] = None
    level: Optional[int] = None
    variation: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def _emotion(cls, data: Any) -> Any:
        return _of_emotion(data)

    @field_validator("tilt", mode="before")
    @classmethod
    def _tilt(cls, value: Any) -> Any:
        n = _num(value, 0, -45, 45)
        return n if n != 0 else None

    @field_validator("nod", mode="before")
    @classmethod
    def _nod(cls, value: Any) -> Any:
        n = _num(value, 0, -0.1, 0.1)
        return n if n != 0 else None

    @field_validator("marks", mode="before")
    @classmethod
    def _marks(cls, value: Any) -> Any:
        return _ids(value, CREATOR_MAX_MARKS)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Expression")

    @field_validator("moves", mode="before")
    @classmethod
    def _moves(cls, value: Any) -> Any:
        out: dict[str, list[float]] = {}
        for key, m in (value or {}).items() if isinstance(value, dict) else []:
            if isinstance(key, str) and CREATOR_ID.match(key) and isinstance(m, list) and len(m) == 2:
                out[key] = [_num(m[0], 0, -2, 2), _num(m[1], 0, -2, 2)]
        return out


class CreatorEmotion(BaseModel):
    """An emotion: its name, and its three words for its low, middle and high levels (annoyed, angry, furious)."""

    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Emotion"
    words: list[str] = Field(default_factory=list)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Emotion")

    @field_validator("words", mode="before")
    @classmethod
    def _words(cls, value: Any) -> Any:
        words = [" ".join(w.split())[:40] if isinstance(w, str) else "" for w in (value if isinstance(value, list) else [])][:3]
        return words + [""] * (3 - len(words))


class CreatorStation(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    f: float
    half: float


class CreatorLimbWidth(BaseModel):
    id: str = Field(pattern=CREATOR_ID.pattern)
    v: float
    half: float
    # A side's own half width where the limb's two sides differ (FG1); else both are `half`.
    outer: Optional[float] = None
    inner: Optional[float] = None


class CreatorLimb(BaseModel):
    length: float = Field(gt=0)
    widths: list[CreatorLimbWidth] = Field(min_length=1)


class CreatorHead(BaseModel):
    top: float
    chin: float
    half: float = Field(gt=0)


class CreatorNeck(BaseModel):
    f: float
    half: float = Field(gt=0)


class CreatorJointPlace(BaseModel):
    u: float
    f: float


class CreatorBody(BaseModel):
    """The average adult standing: the head's frame, the body below the chin, the widths down the torso and along each limb, the shoulder and hip joints and
    the face's landmarks. A body that does not read is not repaired: the library then falls back to the seed."""

    head: CreatorHead
    below: float = Field(gt=0)
    neck: CreatorNeck
    torso: list[CreatorStation] = Field(min_length=1)
    shoulder: CreatorJointPlace
    hip: CreatorJointPlace
    limbs: dict[str, CreatorLimb]
    landmarks: dict[str, list[float]] = Field(default_factory=dict)

    @field_validator("limbs")
    @classmethod
    def _limbs(cls, value: dict[str, CreatorLimb]) -> dict[str, CreatorLimb]:
        if any(limb not in value for limb in CREATOR_LIMBS):
            raise ValueError("a limb is missing")
        return {k: value[k] for k in CREATOR_LIMBS}

    @field_validator("landmarks", mode="before")
    @classmethod
    def _landmarks(cls, value: Any) -> Any:
        out: dict[str, list[float]] = {}
        for key, p in (value or {}).items() if isinstance(value, dict) else []:
            if isinstance(key, str) and CREATOR_ID.match(key) and isinstance(p, list) and len(p) == 2:
                out[key] = [_num(p[0], 0, -5, 5), _num(p[1], 0, -5, 5)]
        return out


class CreatorItemShape(BaseModel):
    """A shape of an item's picture: points on its square (0 to 1 across and down), the item's colour or a fixed one (`color`), as its base or its shadow, and
    a name in the editor (C4d: "Glass", "Flame")."""

    points: list[list[float]] = Field(default_factory=list)
    tone: Literal["base", "shadow"] = "base"
    color: Optional[str] = None
    name: Optional[str] = None

    @field_validator("name", mode="before")
    @classmethod
    def _shape_name(cls, value: Any) -> Any:
        text = value.strip()[:40] if isinstance(value, str) else ""
        return text or None

    @field_validator("points", mode="before")
    @classmethod
    def _points(cls, value: Any) -> Any:
        return _point_list(value)

    @field_validator("tone", mode="before")
    @classmethod
    def _tone(cls, value: Any) -> Any:
        return value if value in ("base", "shadow") else "base"

    @field_validator("color", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        return value.lower() if isinstance(value, str) and _HEX.match(value) else None


class CreatorItemPicture(BaseModel):
    """An item's picture (C2d): its kind (one of the admin's item kinds), the colours a writer picks from (the first its own) and its shapes."""

    id: str = Field(pattern=CREATOR_ID.pattern)
    name: str = "Item"
    kind: str = "other"
    colors: list[str] = Field(default_factory=list)
    shapes: list[CreatorItemShape] = Field(default_factory=list)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _name(value, "Item")

    @field_validator("kind", mode="before")
    @classmethod
    def _kind(cls, value: Any) -> Any:
        text = value.strip().lower() if isinstance(value, str) else ""
        return text if _ITEM_KIND.match(text) else "other"

    @field_validator("colors", mode="before")
    @classmethod
    def _colors(cls, value: Any) -> Any:
        out: list[str] = []
        for c in value if isinstance(value, list) else []:
            if isinstance(c, str) and _HEX.match(c) and c.lower() not in out:
                out.append(c.lower())
        return out[:CREATOR_MAX_SWATCHES]

    @field_validator("shapes", mode="before")
    @classmethod
    def _shapes(cls, value: Any) -> Any:
        return [s for s in _models(value, CreatorItemShape, CREATOR_MAX_SHAPES, key=None) if len(s.points) >= 3]


class CharacterLibrary(BaseModel):
    schemaVersion: int = 1
    seedVersion: int = 0
    body: CreatorBody
    parts: list[CreatorPart] = Field(default_factory=list)
    palettes: list[CreatorPalette] = Field(default_factory=list)
    poses: list[CreatorPose] = Field(default_factory=list)
    # (FG3) The hand shapes poses choose from.
    hands: list[CreatorHandShape] = Field(default_factory=list)
    expressions: list[CreatorExpression] = Field(default_factory=list)
    # (R2) The emotions poses and expressions are grouped by, in the order writers see them.
    emotions: list[CreatorEmotion] = Field(default_factory=list)
    items: list[CreatorItemPicture] = Field(default_factory=list)

    @field_validator("emotions", mode="before")
    @classmethod
    def _emotions(cls, value: Any) -> Any:
        return _models(value, CreatorEmotion, CREATOR_MAX_EMOTIONS)

    @field_validator("hands", mode="before")
    @classmethod
    def _hands(cls, value: Any) -> Any:
        return _models(value, CreatorHandShape, CREATOR_MAX_HANDS)

    @field_validator("items", mode="before")
    @classmethod
    def _items(cls, value: Any) -> Any:
        return _models(value, CreatorItemPicture, CREATOR_MAX_ITEMS)

    @field_validator("parts", mode="before")
    @classmethod
    def _parts(cls, value: Any) -> Any:
        return _models(value, CreatorPart, CREATOR_MAX_PARTS)

    @field_validator("palettes", mode="before")
    @classmethod
    def _palettes(cls, value: Any) -> Any:
        return _models(value, CreatorPalette, len(CREATOR_SLOTS), key="slot")

    @field_validator("poses", mode="before")
    @classmethod
    def _poses(cls, value: Any) -> Any:
        return _models(value, CreatorPose, CREATOR_MAX_POSES)

    @field_validator("expressions", mode="before")
    @classmethod
    def _expressions(cls, value: Any) -> Any:
        return _models(value, CreatorExpression, CREATOR_MAX_POSES)


# ---- the admin's changes (C4) ----
# The admin's editor keeps its changes over the starter set, not a copy of it: the parts and item pictures they added or changed (each whole), and the ids of
# the ones they took out. Published changes are what writers draw with; the draft holds the changes not published yet, over those. So a newer starter set
# (a later build) comes in under the admin's changes without a merge.


ITEM_KINDS_MAX = 60


class ItemKind(BaseModel):
    """A kind of item in the admin's list (weapon, tool, ...): its id, which items keep, and the name writers see."""

    id: str = Field(min_length=1, max_length=40, pattern=r"^[a-z0-9][a-z0-9-]{0,39}$")
    name: str = Field(min_length=1, max_length=60)


def item_kind_list(value: Any) -> list[ItemKind]:
    """The kinds of a list that read as one, the first of each id, at most ITEM_KINDS_MAX; one that does not read is dropped."""
    out: list[ItemKind] = []
    seen: set[str] = set()
    for item in value if isinstance(value, list) else []:
        try:
            kind = ItemKind.model_validate(item)
        except ValueError:
            continue
        if kind.id not in seen:
            seen.add(kind.id)
            out.append(kind)
    return out[:ITEM_KINDS_MAX]


class CreatorLayer(BaseModel):
    """A layer of the admin's changes: parts, item pictures, poses, hand shapes (FG5) and expressions added or changed (by id; one listed again replaces it)
    and the ids of those taken out; and the list of item kinds writers choose from, in order (C4d; none: as it was)."""

    parts: list[CreatorPart] = Field(default_factory=list)
    items: list[CreatorItemPicture] = Field(default_factory=list)
    poses: list[CreatorPose] = Field(default_factory=list)
    expressions: list[CreatorExpression] = Field(default_factory=list)
    hands: list[CreatorHandShape] = Field(default_factory=list)
    emotions: list[CreatorEmotion] = Field(default_factory=list)
    removedParts: list[str] = Field(default_factory=list)
    removedItems: list[str] = Field(default_factory=list)
    removedPoses: list[str] = Field(default_factory=list)
    removedExpressions: list[str] = Field(default_factory=list)
    removedHands: list[str] = Field(default_factory=list)
    removedEmotions: list[str] = Field(default_factory=list)
    kinds: Optional[list[ItemKind]] = None

    @field_validator("emotions", mode="before")
    @classmethod
    def _emotions(cls, value: Any) -> Any:
        return _models(value, CreatorEmotion, CREATOR_MAX_EMOTIONS)

    @field_validator("removedEmotions", mode="before")
    @classmethod
    def _removed_emotions(cls, value: Any) -> Any:
        return _ids(value, CREATOR_MAX_EMOTIONS)

    @field_validator("kinds", mode="before")
    @classmethod
    def _kinds(cls, value: Any) -> Any:
        # A list that keeps no kind is no list: writers can always choose one.
        return (item_kind_list(value) or None) if value is not None else None

    @field_validator("poses", mode="before")
    @classmethod
    def _poses(cls, value: Any) -> Any:
        return _models(value, CreatorPose, CREATOR_MAX_POSES)

    @field_validator("expressions", mode="before")
    @classmethod
    def _expressions(cls, value: Any) -> Any:
        return _models(value, CreatorExpression, CREATOR_MAX_POSES)

    @field_validator("removedPoses", "removedExpressions", mode="before")
    @classmethod
    def _removed_moves(cls, value: Any) -> Any:
        return _ids(value, CREATOR_MAX_POSES)

    @field_validator("hands", mode="before")
    @classmethod
    def _hands(cls, value: Any) -> Any:
        return _models(value, CreatorHandShape, CREATOR_MAX_HANDS)

    @field_validator("removedHands", mode="before")
    @classmethod
    def _removed_hands(cls, value: Any) -> Any:
        return _ids(value, CREATOR_MAX_HANDS)

    @field_validator("parts", mode="before")
    @classmethod
    def _parts(cls, value: Any) -> Any:
        return _models(value, CreatorPart, CREATOR_MAX_PARTS)

    @field_validator("items", mode="before")
    @classmethod
    def _items(cls, value: Any) -> Any:
        return _models(value, CreatorItemPicture, CREATOR_MAX_ITEMS)

    @field_validator("removedParts", mode="before")
    @classmethod
    def _removed_parts(cls, value: Any) -> Any:
        return _ids(value, CREATOR_MAX_PARTS)

    @field_validator("removedItems", mode="before")
    @classmethod
    def _removed_items(cls, value: Any) -> Any:
        return _ids(value, CREATOR_MAX_ITEMS)


class CreatorEdits(BaseModel):
    """`character-library-edits.json`: the admin's published changes and their draft, and when they last published."""

    schemaVersion: int = 1
    published: CreatorLayer = Field(default_factory=CreatorLayer)
    draft: CreatorLayer = Field(default_factory=CreatorLayer)
    publishedAt: Optional[datetime] = None

    @field_validator("published", "draft", mode="before")
    @classmethod
    def _layer(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, CreatorLayer)) else {}


# ---- a character's look (C3) ----
# How many parts a look may choose in one category (accessories and marks are several), and how many parts may have a colour of their own.
CREATOR_LOOK_MAX_PARTS = 12
CREATOR_LOOK_MAX_TINTS = 40
CREATOR_AGES = ("infant", "toddler", "child", "teen", "young", "adult", "middle", "older", "elderly")


def _hex_or_none(value: Any) -> Optional[str]:
    return value.lower() if isinstance(value, str) and _HEX.match(value) else None


# Where a body carries its weight, and its stature (FG2).
CREATOR_SITS = ("even", "middle", "hips", "chestHips", "top")
CREATOR_STATURES = ("average", "shortLimbed", "small")


# A limb that ends (FG7): where, what is in its place (an arm's devices and a leg's are not the same), what is done with its cloth, and its end. `R` and `L`
# are the sides of the picture.
CREATOR_LOOK_LIMBS = ("armR", "armL", "legR", "legL")
CREATOR_LIMB_PLACES = ("end", "below", "joint", "above", "root")
CREATOR_ARM_DEVICES = ("none", "shaped", "mechanical", "hook")
CREATOR_LEG_DEVICES = ("none", "shaped", "mechanical", "pylon", "blade", "peg")
CREATOR_LIMB_CLOTHS = ("short", "pinned", "hanging", "knotted")
CREATOR_LIMB_ENDS = ("plain", "scar", "nubs")


class CreatorLookLimb(BaseModel):
    """A limb that ends: one of five places along it, the device in its place (none: nothing), the device's colour (none: its usual one), what is done with a
    sleeve or a trouser leg, and the end itself."""

    at: str = "below"
    device: str = "none"
    colour: Optional[str] = None
    cloth: str = "short"
    end: str = "plain"

    @field_validator("colour", mode="before")
    @classmethod
    def _colour(cls, value: Any) -> Any:
        return _hex_or_none(value)

    @field_validator("cloth", mode="before")
    @classmethod
    def _cloth(cls, value: Any) -> Any:
        return value if value in CREATOR_LIMB_CLOTHS else "short"

    @field_validator("end", mode="before")
    @classmethod
    def _end(cls, value: Any) -> Any:
        return value if value in CREATOR_LIMB_ENDS else "plain"


class CreatorBodySliders(BaseModel):
    """The writer's sliders: height, build and chest from -1 to 1, an age of the list, and each width from 0.7 to 1.3 of the average. FG2 adds the body's real
    lines: its height in centimetres and its weight from -1 to 2 (a look from before has neither: its `height` and `build` are read in their place), where the
    weight sits, the muscle from 0 to 1, the legs for the height, how far along a pregnancy is, and the stature."""

    height: float = 0.0
    build: float = 0.0
    chest: float = 0.0
    age: str = "adult"
    cm: Optional[float] = None
    weight: Optional[float] = None
    sits: str = "even"
    muscle: float = 0.0
    legs: float = 1.0
    pregnant: float = 0.0
    stature: str = "average"
    neck: float = 1.0
    shoulders: float = 1.0
    waist: float = 1.0
    hips: float = 1.0
    thighs: float = 1.0
    calves: float = 1.0
    # (FG7) The limbs that end: a limb not named is whole.
    limbs: dict[str, CreatorLookLimb] = Field(default_factory=dict)

    @field_validator("limbs", mode="before")
    @classmethod
    def _limbs(cls, value: Any) -> Any:
        # A limb that is not one of the four, or that ends nowhere of the five places, is whole; a device that is not its kind of limb's is none.
        out: dict[str, Any] = {}
        if not isinstance(value, dict):
            return out
        for key in CREATOR_LOOK_LIMBS:
            raw = value.get(key)
            raw = raw.model_dump() if isinstance(raw, CreatorLookLimb) else raw
            if not isinstance(raw, dict) or raw.get("at") not in CREATOR_LIMB_PLACES:
                continue
            devices = CREATOR_ARM_DEVICES if key.startswith("arm") else CREATOR_LEG_DEVICES
            out[key] = {**raw, "device": raw.get("device") if raw.get("device") in devices else "none"}
        return out

    @field_validator("height", "build", "chest", mode="before")
    @classmethod
    def _signed(cls, value: Any) -> Any:
        return _num(value, 0.0, -1, 1)

    @field_validator("neck", "shoulders", "waist", "hips", "thighs", "calves", mode="before")
    @classmethod
    def _width(cls, value: Any) -> Any:
        return _num(value, 1.0, 0.7, 1.3)

    @field_validator("age", mode="before")
    @classmethod
    def _age(cls, value: Any) -> Any:
        return value if value in CREATOR_AGES else "adult"

    @field_validator("cm", mode="before")
    @classmethod
    def _cm(cls, value: Any) -> Any:
        return None if value is None or isinstance(value, bool) or not isinstance(value, (int, float)) else _num(value, 170.0, 40, 260)

    @field_validator("weight", mode="before")
    @classmethod
    def _weight(cls, value: Any) -> Any:
        return None if value is None or isinstance(value, bool) or not isinstance(value, (int, float)) else _num(value, 0.0, -1, 2)

    @field_validator("sits", mode="before")
    @classmethod
    def _sits(cls, value: Any) -> Any:
        return value if value in CREATOR_SITS else "even"

    @field_validator("stature", mode="before")
    @classmethod
    def _stature(cls, value: Any) -> Any:
        return value if value in CREATOR_STATURES else "average"

    @field_validator("muscle", "pregnant", mode="before")
    @classmethod
    def _share(cls, value: Any) -> Any:
        return _num(value, 0.0, 0, 1)

    @field_validator("legs", mode="before")
    @classmethod
    def _legs(cls, value: Any) -> Any:
        return _num(value, 1.0, 0.9, 1.1)


class CreatorLook(BaseModel):
    """A character's look from the creator: the sliders, the parts chosen in each category (ids of the library; none listed = none of that category, a category
    left out = its default), the colour of each slot, a colour of their own for some parts (a garment's), the card's tile, the pose and the expression. An id the
    library does not have is kept (the renderer leaves it out), so a look from a newer library still reads."""

    body: CreatorBodySliders = Field(default_factory=CreatorBodySliders)
    parts: dict[str, list[str]] = Field(default_factory=dict)
    colours: dict[str, str] = Field(default_factory=dict)
    partColours: dict[str, str] = Field(default_factory=dict)
    tile: str = ""
    pose: str = "standing"
    expression: str = "neutral"
    # (R2) The emotion shown ({"id", "level", "variation"}): with one, `pose` is the stance it is laid over; with none, the look draws as before.
    emotion: Optional[dict[str, Any]] = None

    @field_validator("emotion", mode="before")
    @classmethod
    def _emotion(cls, value: Any) -> Any:
        if not isinstance(value, dict):
            return None
        eid, level, variation = value.get("id"), _level(value.get("level")), value.get("variation")
        if not isinstance(eid, str) or not CREATOR_ID.match(eid) or level is None:
            return None
        return {"id": eid, "level": level, "variation": variation if isinstance(variation, str) and _VARIATION.match(variation) else "A"}

    @field_validator("body", mode="before")
    @classmethod
    def _body(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, CreatorBodySliders)) else {}

    @field_validator("parts", mode="before")
    @classmethod
    def _parts(cls, value: Any) -> Any:
        out: dict[str, list[str]] = {}
        for cat, ids in (value or {}).items() if isinstance(value, dict) else []:
            if cat not in CREATOR_CATEGORIES or not isinstance(ids, list):
                continue
            kept: list[str] = []
            for i in ids:
                if isinstance(i, str) and CREATOR_ID.match(i) and i not in kept:
                    kept.append(i)
                if len(kept) >= CREATOR_LOOK_MAX_PARTS:
                    break
            out[cat] = kept
        return out

    @field_validator("colours", mode="before")
    @classmethod
    def _colours(cls, value: Any) -> Any:
        out: dict[str, str] = {}
        for slot, c in (value or {}).items() if isinstance(value, dict) else []:
            hexed = _hex_or_none(c)
            if slot in CREATOR_SLOTS and hexed:
                out[slot] = hexed
        return out

    @field_validator("partColours", mode="before")
    @classmethod
    def _part_colours(cls, value: Any) -> Any:
        out: dict[str, str] = {}
        for pid, c in (value or {}).items() if isinstance(value, dict) else []:
            hexed = _hex_or_none(c)
            if isinstance(pid, str) and CREATOR_ID.match(pid) and hexed:
                out[pid] = hexed
            if len(out) >= CREATOR_LOOK_MAX_TINTS:
                break
        return out

    @field_validator("tile", mode="before")
    @classmethod
    def _tile(cls, value: Any) -> Any:
        return _hex_or_none(value) or ""

    @field_validator("pose", mode="before")
    @classmethod
    def _pose(cls, value: Any) -> Any:
        return value if isinstance(value, str) and CREATOR_ID.match(value) else "standing"

    @field_validator("expression", mode="before")
    @classmethod
    def _expression(cls, value: Any) -> Any:
        return value if isinstance(value, str) and CREATOR_ID.match(value) else "neutral"


def creator_look_or_none(value: Any) -> Any:
    """A look read from a character or a state: a dict that reads as one, else none (not captured)."""
    if isinstance(value, CreatorLook):
        return value
    if not isinstance(value, dict):
        return None
    try:
        return CreatorLook.model_validate(value)
    except Exception:  # noqa: BLE001 - a look that does not read is none, never a refusal
        return None
