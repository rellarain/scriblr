from datetime import datetime, timezone
from typing import Annotated, Any, Literal, Optional

import colorsys
import math
import re

from pydantic import BaseModel, BeforeValidator, Field, PrivateAttr, SerializerFunctionWrapHandler, field_validator, model_serializer, model_validator

from .character_library_schema import CreatorLook, creator_look_or_none
from .schedule_schema import SchedulePlan

SCHEMA_VERSION = 2
# The version of the project.json file as a whole (ProjectFile.schemaVersion), which a build refuses to write over when the file is newer than it
# knows (see project_store). 2: one file per project; 3: plot clusters; 4: tree history as sparse keyframes and deltas (tree_pack);
# 5: a book's paragraph indent in spaces (PreviewFormat.paragraphIndentSpaces) instead of em.
# 6: the Schedule console: faceted activity (events, daily and monthly totals, a 28-day slot profile), revision flags and the planner.
# 7: maps by level with biome shapes (MapDoc.mapFormat 2); the painted cells of older maps traced into biome shapes once (map_trace).
# 8: symbols turned into marker shapes once (MapDoc.mapFormat 3, map_markers); shapes may have more rings (holes), a rough edge and a library kind.
# 9: the mannequin figures dropped with the old character designer (2026-12-04): a character's and its states' `figure`, `sceneLooks` and the project's and editions'
#    `figureModels` are no longer read, so the first save leaves them out (the file of the earlier format is kept beside it, project.json.v8.bak).
# 10: items back in v1 (2026-12-04): a holding names `holders` (one or more characters, a place or another item) where it named one `holder`, and may have an `amount`;
#     an item may be `counted` and have `states`. An older holding's `holder` is read into `holders`, and the first save writes the new shape (project.json.v9.bak kept).
# 11: the four consoles (2026-12-09): a plotpoint is placed only on a scene or a moment (one on a chapter or an act moves to its first scene,
#     story_rules), a series or an arc takes no plotlines (dropped when read), a pin is on a sentence (PlotPlacement.sentenceIndex; an old
#     paragraph pin is its paragraph's first sentence) and a revision flag may be on a plot or outline node (scope "node").
# 12: the Writer as a bookcase (2026-12-20; bookcase_rules.py): plotpoints on chapters or their lowest used level, arcs with plotlines, scenes and
#     moments with titles only, a scene's typed place linked to the Setting plotline of its name, the cast and items of a scene as plotpoints, pins,
#     footnotes and reactions as marks on the text, and milestones, processes and exercises as checklists (the file as it was is
#     kept beside it, project.json.v11.bak).
# 13: the global Schedule (2026-12-21, GS9): a project's plan (`plan`, schedule_schema.py): lanes, phases with milestones, repeats and shared ends,
#     and items of seven kinds; the older `planner` is brought into it once when read (schedule_rules.py; the file as it was is kept beside it,
#     project.json.v12.bak), and what it held to use again goes into the writer's library. The planner itself is kept, as it was.
# 14: Setting as a tree of places (2026-12-23, ST3; docs/requirements/setting-timeline-v1.md; setting_places.py): Setting's categories,
#     subcategories, clusters and plotlines are places (PlotNode kind "place", each at a map level, with a map of its own whose outline is a
#     shape on its parent's map, MapShape.outlineOf), the named places on today's maps are places too, and the names waiting in Places to sort
#     are linked to places (the file as it was is kept beside it, project.json.v13.bak, or .v12.bak for a file from before the Schedule's).
# 15: elevation by contour shapes and spot heights (2026-12-23, ST8; docs/requirements/setting-timeline-v1.md): a biome shape can be a contour
#     (MapShape.contour: its height, or a spot height), and a map has a contour step (MapDoc.heightStep). The heights set on areas before (raise,
#     lower, set) are turned into contours and spot heights when a map is opened in the app; the file as it was is kept beside it, project.json.v14.bak.
# 16: time systems as calendars and the Timeline element (2026-12-23, ST9; docs/requirements/setting-timeline-v1.md; time_rules.py): a system's units
#     hold so many of the next (named ones each their own length), with leap rules, weekdays, a length in the project's base unit, an anchor to
#     another system, a precision and an id's pattern; every time carries its system (TimeMoment: a scene's `time`, a chapter's or a book's `times`,
#     a plotpoint's `time`, a span's ends, a Time field's answers), and a book no longer picks one. A file from before has its systems filled in as
#     on Earth (a clock unit becomes hours and minutes; the standard calendar becomes the Gregorian), its scenes' times given their book's system, and
#     its links made anchors; the file as it was is kept beside it, project.json.v15.bak.
# 17: things in time (2026-12-24, ST10; map_versions.py): what is set at a point of the story (a map change, a door's state, a journey stop, a
#     character's state, arc stage, relationship change or life event, an item's holding or state) can be at a moment instead (`time`); whole-map
#     versions are folded into the changes of their first map's shapes at their points and removed; a place's span is its outline's Built and Gone
#     changes. The file as it was is kept beside it, project.json.v16.bak.
# 18: the Writer as a desk (2026-12-26; docs/requirements/wui-v1.md, The Writer as a desk; desk_rules.py). Its fields are here from
#     roadmap D1, optional and unread by the bookcase: a level's status in the desk's words, a loose scene, who knows of a placed plotpoint, the
#     placeholder, set-up and payoff marks, a note's title, a pass's filter and done marks, the guide, the page's parts, and where the writing stopped.
#     The upgrade (a hand-set status in the new words, awareness as who knows, four reactions, notes on passages and the Scratchpad's jottings as
#     flags) is written and tested, and runs when the desk is turned on (D12), which is when this number goes up.
# 19: the character's sheet (2026-12-28, R3; docs/requirements/characters-maps-items.md 13; character_rules.py, character_areas.py). The
#     Character element holds the built-in areas (fieldsets and fields, a look's field saying which part of a look it `shows`); a plotpoint of a
#     character has a `trait` (its form, whether it follows the look, the parts the story states, a lock by hand, how long it holds); a state is a
#     form (a name, whether it stands outside the story, and its `changes` by area in place of a whole copy of the look, which is still read); a
#     character has a birth date; a relationship is kept on both characters with each one's word (`back`, `pair`); a project hides areas
#     (settings.characterAreasOff). A file from before has its profile's texts, possessions, arc stages and life events made plotpoints of their
#     areas (a long text as several, nothing cut), its other names made keywords, and its relationships given their other end; the file as it
#     was is kept beside it, project.json.v18.bak.
PROJECT_FILE_VERSION = 19
# The version the character's sheet came in (character_rules.py).
SHEET_FILE_VERSION = 19
# The version the desk's rules brought in (desk_rules.py; turned on 2026-12-26, roadmap D12).
DESK_FILE_VERSION = 18
# The version that brought the bookcase's rules in (bookcase_rules.py).
BOOKCASE_FILE_VERSION = 12
# The version that brought the global Schedule's plan in (schedule_rules.py).
SCHEDULE_FILE_VERSION = 13
# The version that made time systems calendars (time_rules.py).
TIME_FILE_VERSION = 16
# The version that folded map versions into shape changes (map_versions.py).
VERSIONS_FILE_VERSION = 17
# The version that made Setting a tree of places (setting_places.py).
SETTING_FILE_VERSION = 14


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# A level colour (OutlineNode.themeHue, ProjectSettings.themeHue, PlotNode.hue) is a hue in degrees, 0 to 360
# (0 and 360 are both red; mirrors the frontend's theme/bookColors.ts). Every colour has the same saturation and
# lightness (the active time-of-day zone's own, kept readable for the hue). Earlier schemes are converted once on
# load (see project_store): hueScheme 1 held a plain hue 0-360 plus swatches 361-364 (brown, black, gray, white);
# hueScheme 2 packed a brightness in as well and had a desaturated band (-360..0) and neutral stops (+-721..723);
# hueScheme 3 kept the brightness only (1..360 base, 361..720 lighter, -720..-361 darker). Neither the neutrals
# nor the brightnesses exist any more: a lighter or darker colour is now its plain hue.
MIN_LEVEL_HUE = 0
MAX_LEVEL_HUE = 360
# How far (degrees either side of its parent's hue) a level's colour may sit, as the user picks it: one of these. None = the level's own default
# (book 90, arc 60, chapter 30, category 90, subcategory 60, cluster 30; the project 360). A child's range is held to its parent's.
HUE_RANGE_OPTIONS = (30, 60, 90, 120, 180, 360)


def _hue_range_or_none(value: Optional[int]) -> Optional[int]:
    """A stored hue range that is not one of the options is read as none (the default) rather than dropping the node that holds it."""
    return value if value in HUE_RANGE_OPTIONS else None
# The longest name a project can be given when it is renamed (the Writer's Name field stops at the same length).
PROJECT_TITLE_MAX = 100
# The longest description of a project (the Shelf level's Summary tile, SL1; the field stops at the same length).
PROJECT_DESCRIPTION_MAX = 2000
HUE_SCHEME = 4

_HEX_COLOR = re.compile(r"^#?([0-9a-fA-F]{6})$")
_DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def hex_to_hue(value: Optional[str]) -> Optional[int]:
    """Hue (0-359 degrees) of a #rrggbb colour, or None if it is not one."""
    match = _HEX_COLOR.match((value or "").strip())
    if not match:
        return None
    digits = match.group(1)
    r, g, b = (int(digits[i:i + 2], 16) / 255 for i in (0, 2, 4))
    hue, _lightness, _saturation = colorsys.rgb_to_hls(r, g, b)
    return round(hue * 360) % 360


# Structural depth, shallowest first. Nesting is flexible: a node's parent
# may be any node of a strictly shallower kind, not necessarily the adjacent
# one (e.g. a scene may nest directly under a book, skipping arc/chapter).
# "series" is optional (a book need not have one); "book" and "chapter" are
# the only two required/non-toggleable levels (see ProjectSettings.outlineLevels).
OutlineNodeKind = Literal["series", "book", "arc", "chapter", "act", "scene", "moment"]
OUTLINE_KIND_ORDER: list[OutlineNodeKind] = ["series", "book", "arc", "chapter", "act", "scene", "moment"]
REQUIRED_OUTLINE_LEVELS: list[OutlineNodeKind] = ["book", "chapter"]
# How far a chapter has come, in order.
# How far a chapter has come, said by hand. The bookcase says idea, outlined, drafted, revised (a chapter's). The desk says it of any level that
# holds text, in its own words: empty, sketched, drafted, revised, done. Both read until the desk is turned on, when desk_rules.py turns the first
# two into the desk's (LEGACY_UNIT_STATUS).
ChapterStatus = Literal["idea", "outlined", "drafted", "revised", "empty", "sketched", "done"]
UNIT_STATUSES: tuple[str, ...] = ("empty", "sketched", "drafted", "revised", "done")
LEGACY_UNIT_STATUS = {"idea": "empty", "outlined": "sketched"}

# Plot tree: (element) -> category -> subcategory -> cluster -> plotline -> plotpoint, mirroring the
# outline tree's flat-list-with-parentId shape. Plotpoints are the leaf/
# content unit and may be assigned to a moment (and, optionally, a specific
# paragraph within that moment's draft) in the outline tree.
# A "place" is a node of the Setting element (ST3, setting-timeline-v1.md): Setting is a tree of places, not of categories and plotlines; each place
# is at a map level (`level`) and has a map of its own (`mapId`), and its parent is a shallower place (or none: the top, under the element).
PlotNodeKind = Literal["element", "category", "subcategory", "cluster", "plotline", "place", "plotpoint"]
# The element a category belongs to (the Shelf level's Plot elements, SL3): the six the admin sets up, and Custom, the writer's own.
# ST9: Timeline, the eighth, shows the others in time order and holds the time systems; nothing is written under it.
PlotElement = Literal["character", "items", "setting", "timeline", "style", "conflict", "theme", "custom"]
PLOT_ELEMENTS: tuple[str, ...] = ("character", "items", "setting", "timeline", "style", "conflict", "theme", "custom")
# Each element is a plot node of its own (the plot elements as a level, PE1; wui-v1.md): kind "element", at the top, one for each of the seven in
# every project (storage/plot_elements.py keeps them), titled with its name. It holds the element's description, keywords, fields, fieldsets
# and values; a category keeps its `element`, and its element's node is the next one up in its chain of fields and values.
ELEMENT_LABELS: dict[str, str] = {
    "character": "Character", "items": "Items", "setting": "Setting", "timeline": "Timeline", "style": "Style", "conflict": "Conflict", "theme": "Theme",
    "custom": "Custom",
}
ELEMENT_NODE_PREFIX = "el-"
# What a writer may add under an admin's locked node (SL4): plotlines, and clusters when the admin allows them.
WriterAddKind = Literal["cluster", "plotline"]
PLOT_KIND_ORDER: list[PlotNodeKind] = ["category", "subcategory", "cluster", "plotline", "plotpoint"]

# The levels of a map, from the largest to the smallest: what a map holds (a dimension its universes, a star system its planets, a nation its
# states ...). They are the levels of the Setting element too (ST3): every place is at one, and a place's child is at a deeper one (the next level
# down by default). `kind` was the map's only classification before levels; a map without a level gets the one its kind becomes.
MapLevel = Literal["dimensional", "intergalactic", "galactic", "planetary", "continental", "national", "regional", "local", "architectural", "interior"]
MAP_LEVELS: tuple[str, ...] = (
    "dimensional", "intergalactic", "galactic", "planetary", "continental", "national", "regional", "local", "architectural", "interior",
)
# The hue each level of Setting starts with (a new place takes its level's; ProjectSettings.settingLevelHues sets a project's own): the largest
# cool, the smallest warm. The frontend's settingLevels.ts holds the same table.
# The Setting levels a new project starts with (R0 FX3: from the world down): a world, a region, a town, a building and a room. The other five are
# switched on at the Setting element; a project from before keeps the levels it has. The frontend's settingLevels.ts holds the same list.
NEW_PROJECT_SETTING_LEVELS: tuple[str, ...] = ("planetary", "regional", "local", "architectural", "interior")

SETTING_LEVEL_HUES: dict[str, int] = {
    "dimensional": 280, "intergalactic": 250, "galactic": 225, "planetary": 200, "continental": 170,
    "national": 140, "regional": 110, "local": 75, "architectural": 40, "interior": 10,
}


class ProjectManifest(BaseModel):
    outline: str = "outline/tree.json"
    plot: str = "brainstorm/plot.json"
    draftMoments: list[str] = Field(default_factory=list)
    revisionChapters: list[str] = Field(default_factory=list)


class ProjectPriority(BaseModel):
    id: str
    label: str
    order: int


class ProjectRoutine(BaseModel):
    id: str
    label: str
    # 0=Monday .. 6=Sunday
    daysOfWeek: list[int] = Field(default_factory=list)
    targetWordCount: Optional[int] = None


# How wide one space is in each of the preview's font families, as a fraction of the font size: the paragraph indent is a number of
# spaces, drawn as that many times this width. The frontend (previewFormat.ts, SPACE_EM) has the same table.
SPACE_EM = {"serif": 0.25, "sans": 0.28, "mono": 0.6}
MAX_INDENT_SPACES = 16


PageSize = Literal["5x8", "5.25x8", "5.5x8.5", "6x9", "a5", "a4", "letter"]
RunningHead = Literal["none", "author", "title", "chapter"]


class PageSetup(BaseModel):
    """The desk's Read view: the page a text is set on. Margins are in inches; none = what the size gives."""

    size: PageSize = "5.5x8.5"
    marginInside: Optional[float] = Field(default=None, ge=0.25, le=2.5)
    marginOutside: Optional[float] = Field(default=None, ge=0.25, le=2.5)
    marginTop: Optional[float] = Field(default=None, ge=0.25, le=2.5)
    marginBottom: Optional[float] = Field(default=None, ge=0.25, le=2.5)
    # How a chapter opens.
    chapterNewPage: bool = True
    chapterSink: Literal["top", "third", "half"] = "third"
    chapterHead: Literal["number-title", "number", "title"] = "number-title"
    dropCap: bool = False
    # The line at the top of a left and a right page, and where the page number goes.
    runningLeft: RunningHead = "author"
    runningRight: RunningHead = "title"
    pageNumber: Literal["none", "foot-centre", "foot-outside", "head-outside"] = "foot-centre"


class BookMatter(BaseModel):
    """The desk's Read view: a book's front and back pages, each switched on and, where it has words of its own, filled in."""

    titlePage: bool = False
    copyright: bool = False
    copyrightText: str = Field(default="", max_length=2000)
    dedication: bool = False
    dedicationText: str = Field(default="", max_length=2000)
    contents: bool = False
    about: bool = False
    aboutText: str = Field(default="", max_length=4000)


class PreviewFormat(BaseModel):
    """How a book's chapters are laid out in the Draft level's preview (all optional: the defaults
    are the preview's own look). Sizes are bounded so a bad value cannot make the page unreadable."""

    fontFamily: Literal["serif", "sans", "mono"] = "serif"
    fontSize: int = Field(default=17, ge=10, le=32)  # px
    fontStyle: Literal["normal", "italic"] = "normal"
    fontWeight: Literal["normal", "bold"] = "normal"
    textAlign: Literal["left", "justify"] = "justify"
    lineSpacing: float = Field(default=1.65, ge=1.0, le=3.0)  # multiple of the font size
    paragraphIndentSpaces: int = Field(default=0, ge=0, le=MAX_INDENT_SPACES)  # the width of this many spaces in the font
    paragraphSpacing: float = Field(default=0.0, ge=0.0, le=3.0)  # em between paragraphs
    # The desk's Read view: the page and the front and back pages; none = the defaults (and no front or back pages).
    page: Optional[PageSetup] = None
    matter: Optional[BookMatter] = None

    @model_validator(mode="before")
    @classmethod
    def _indent_in_em(cls, data):
        """Before format 5 the indent was `paragraphIndent`, in em (0 to 4): it becomes the same width in spaces of the book's font."""
        if isinstance(data, dict) and "paragraphIndent" in data:
            data = dict(data)
            em = data.pop("paragraphIndent")
            if "paragraphIndentSpaces" not in data:
                width = SPACE_EM.get(data.get("fontFamily", "serif"), SPACE_EM["serif"])
                # A value that is not a number is passed on as it is, for the field to refuse.
                data["paragraphIndentSpaces"] = int(em / width + 0.5) if isinstance(em, (int, float)) and not isinstance(em, bool) else em
        return data


# A project's time systems: how a scene's Time is structured and ordered. A
# system is an ordered list of units, largest to smallest (e.g. Year > Month >
# Day > Time of day, or Week > Day). A unit is a number ("Day"), a named list
# ("Month": January..December, "Season") or a clock time (minutes after
# midnight). A scene stores one value per unit (any may be absent) and scenes
# sort by comparing units in order. Standard date & time is the default.
TimeUnitKind = Literal["number", "named", "clock"]

MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


TIME_MAX_UNITS = 12
TIME_MAX_HOLDS = 1_000_000
TIME_MAX_NAMES = 400
TIME_MAX_LEAPS = 8
TIME_PATTERN_MAX = 120


class TimeUnit(BaseModel):
    id: str
    label: str
    # "clock" (minutes after midnight) is only read from before ST9: the upgrade makes it hours and minutes.
    kind: TimeUnitKind = "number"
    # Only for kind == "named": the names, in order (a value is an index into them).
    names: list[str] = Field(default_factory=list)
    # ST9: how many of the next smaller unit one of it holds (none on the smallest); a named unit's names can each hold their own number (`lengths`,
    # January 31, February 28), the rest `holds`.
    holds: Optional[int] = Field(default=None, ge=1, le=TIME_MAX_HOLDS)
    lengths: list[int] = Field(default_factory=list)
    # ST9: the number a count of it starts at inside the one above (days and months at 1, hours and minutes at 0); the largest counts on from it
    # both ways (years can be negative). A named unit counts its names.
    start: int = Field(default=1, ge=-1_000_000_000, le=1_000_000_000)

    @field_validator("lengths", mode="before")
    @classmethod
    def _lengths(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return []
        return [v if isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= TIME_MAX_HOLDS else 1 for v in value][:TIME_MAX_NAMES]

    @field_validator("names", mode="before")
    @classmethod
    def _names(cls, value: Any) -> Any:
        return [str(v)[:40] for v in value][:TIME_MAX_NAMES] if isinstance(value, list) else []


# ST9: a leap rule: the unit `unit` (its name `name`, for a named unit; every value of it when none) holds `add` more of the next smaller unit when
# the count of the larger unit `per` is a multiple of `every`, unless it is one of `skip` too (and then still when it is one of `keep`): the
# Gregorian February gains a day every 4 years, but not every 100, though every 400.
class TimeLeap(BaseModel):
    unit: str
    name: Optional[int] = Field(default=None, ge=0, lt=TIME_MAX_NAMES)
    add: int = Field(default=1, ge=-TIME_MAX_HOLDS, le=TIME_MAX_HOLDS)
    per: str
    every: int = Field(default=4, ge=1, le=1_000_000)
    skip: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    keep: Optional[int] = Field(default=None, ge=1, le=1_000_000)


# ST9: weekdays: a cycle of names running over a unit (the day), worked out from one known moment (`at`) and the name it has (`index`).
class TimeCycle(BaseModel):
    unit: str
    names: list[str] = Field(default_factory=list)
    at: dict[str, int] = Field(default_factory=dict)
    index: int = Field(default=0, ge=0, lt=TIME_MAX_NAMES)

    @field_validator("names", mode="before")
    @classmethod
    def _names(cls, value: Any) -> Any:
        return [str(v)[:40] for v in value][:TIME_MAX_NAMES] if isinstance(value, list) else []


# ST9: where a system meets another: its moment `at` is that system's moment `equals` ("Venus 1/1/1 is Earth 3/4/1884"); the unit lengths do the
# rest. The first system anchors the others.
class TimeAnchor(BaseModel):
    system: str
    at: dict[str, int] = Field(default_factory=dict)
    equals: dict[str, int] = Field(default_factory=dict)


# ST9: a point in time: its system and one value per unit (a named unit's is an index into its names), down to the system's precision (a time
# from before ST9 can stop sooner).
class TimeMoment(BaseModel):
    system: str
    values: dict[str, int] = Field(default_factory=dict)


# ST10: something set at a point of the story (`at`, an outline chapter or scene) can be at a moment instead (`time`): its own time wins over its
# point's. Written lean: no `time` when it has none.
class AtTime(BaseModel):
    time: Optional[TimeMoment] = None

    @field_validator("time", mode="before")
    @classmethod
    def _time(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, TimeMoment)) else None

    @model_serializer(mode="wrap")
    def _lean_time(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if isinstance(data, dict) and data.get("time") is None:
            data.pop("time", None)
        return data


# ST9: a span (a plotline's or a place's life, a building standing): a start and an end, each a moment or none.
class TimeSpan(BaseModel):
    start: Optional[TimeMoment] = None
    end: Optional[TimeMoment] = None


# ST10: an era on the Timeline (a reign, a war): a named span, its start and end in one calendar, drawn as a band over every lane; eras may overlap.
TIMELINE_MAX_ERAS = 60


class TimeEra(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    name: str = Field(default="", max_length=80)
    start: TimeMoment
    end: Optional[TimeMoment] = None
    hue: Optional[int] = Field(default=None, ge=0, le=360)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return value.strip()[:80] if isinstance(value, str) else ""

    @field_validator("hue", mode="before")
    @classmethod
    def _hue(cls, value: Any) -> Any:
        return round(value) % 361 if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) else None


# A time system's link to another of the project's (the Outline console's Time systems tile, SL7): its largest unit's value `at` is the other's
# largest unit's value `equals`, and one step of the one is one step of the other ("Year 412 is 1871"). The Timeline uses it to put chapters dated in
# linked systems in one order. Only the largest units are linked; a link to a system the project no longer has is dropped.
class TimeLink(BaseModel):
    systemId: str
    at: int
    equals: int


class TimeSystem(BaseModel):
    id: str
    name: str
    units: list[TimeUnit] = Field(default_factory=list, max_length=TIME_MAX_UNITS)
    # Before ST9 (read into `anchor` by the upgrade).
    link: Optional[TimeLink] = None
    # ST9: where it meets another system; how many of the project's base unit (`ProjectSettings.timeBase`) one of its smallest unit is; the smallest
    # unit a moment is told apart by (none: its smallest); the id's pattern (`{day}/{month}/{year}`; empty: its units in order); leap rules; weekdays.
    anchor: Optional[TimeAnchor] = None
    baseLength: float = Field(default=1.0, gt=0, le=1e12)
    precision: Optional[str] = None
    pattern: str = Field(default="", max_length=TIME_PATTERN_MAX)
    leaps: list[TimeLeap] = Field(default_factory=list, max_length=TIME_MAX_LEAPS)
    cycle: Optional[TimeCycle] = None

    @model_validator(mode="after")
    def _units_known(self) -> "TimeSystem":
        ids = [u.id for u in self.units]
        if self.precision is not None and self.precision not in ids:
            self.precision = None
        self.leaps = [x for x in self.leaps if x.unit in ids and x.per in ids and ids.index(x.per) <= ids.index(x.unit)]
        if self.cycle is not None and self.cycle.unit not in ids:
            self.cycle = None
        return self


def drop_dangling_links(systems: list[TimeSystem]) -> list[TimeSystem]:
    """The systems, each link or anchor to itself or to a system not among them removed."""
    ids = {s.id for s in systems}
    out = []
    for s in systems:
        if s.link is not None and (s.link.systemId == s.id or s.link.systemId not in ids):
            s = s.model_copy(update={"link": None})
        if s.anchor is not None and (s.anchor.system == s.id or s.anchor.system not in ids):
            s = s.model_copy(update={"anchor": None})
        out.append(s)
    return out


GREGORIAN_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def gregorian_system(system_id: str = "standard", name: str = "Standard date & time") -> TimeSystem:
    """The Gregorian calendar (ST9): years of twelve months of their own lengths, February a day longer every 4 years but not every 100 (though
    every 400), days of 24 hours of 60 minutes, weekdays (1 January 2000 was a Saturday), told apart to the day, its smallest unit (the minute) a
    sixtieth of an hour."""
    return TimeSystem(
        id=system_id,
        name=name,
        units=[
            TimeUnit(id="year", label="Year", kind="number", holds=12, start=1),
            TimeUnit(id="month", label="Month", kind="named", names=list(MONTH_NAMES), holds=30, lengths=list(GREGORIAN_LENGTHS), start=1),
            TimeUnit(id="day", label="Day", kind="number", holds=24, start=1),
            TimeUnit(id="hour", label="Hour", kind="number", holds=60, start=0),
            TimeUnit(id="minute", label="Minute", kind="number", start=0),
        ],
        baseLength=1 / 60,
        precision="day",
        pattern="",
        leaps=[TimeLeap(unit="month", name=1, add=1, per="year", every=4, skip=100, keep=400)],
        cycle=TimeCycle(unit="day", names=list(WEEKDAY_NAMES), at={"year": 2000, "month": 0, "day": 1}, index=5),
    )


def default_time_systems() -> list[TimeSystem]:
    return [gregorian_system()]


class ProjectSettings(BaseModel):
    wordCountTarget: Optional[int] = None
    bookCountTarget: Optional[int] = None
    bookWordCountTarget: Optional[int] = None
    chapterWordCountTarget: Optional[int] = None
    priorities: list[ProjectPriority] = Field(default_factory=list)
    routines: list[ProjectRoutine] = Field(default_factory=list)
    # Which structural levels this project uses, and in what order. Governs
    # what kind a new node gets when created via Tab (child)/Enter (sibling)
    # in the Plan UI -- new nodes no longer have their kind picked manually.
    # A subset of OUTLINE_KIND_ORDER/PLOT_KIND_ORDER, in the same relative
    # order; "book" and "chapter" (see REQUIRED_OUTLINE_LEVELS) and "category"
    # are always included as the required levels.
    outlineLevels: list[OutlineNodeKind] = Field(default_factory=lambda: list(OUTLINE_KIND_ORDER))
    plotLevels: list[PlotNodeKind] = Field(default_factory=lambda: list(PLOT_KIND_ORDER))
    # Which levels render as visible headings in Read mode. Independent of
    # outlineLevels (which governs what kinds exist at all) -- "chapter" is
    # always included here since Read mode navigates at the chapter level.
    readLevels: list[OutlineNodeKind] = Field(default_factory=lambda: list(OUTLINE_KIND_ORDER))
    # The project's calendars (see TimeSystem; ST9: on the Timeline element). Every time carries its system.
    timeSystems: list[TimeSystem] = Field(default_factory=default_time_systems)
    # ST9: the unit every system's smallest unit is measured in, so systems can be compared ("hours used to define earth days and venus days").
    timeBase: str = Field(default="hour", max_length=40)
    # What the project is about, in the writer's words (the Shelf level's Summary tile, SL1). A file from before it reads as no description.
    description: str = Field(default="", max_length=PROJECT_DESCRIPTION_MAX)
    # The project's own colour (a hue code, see MIN_LEVEL_HUE), the root of the Writer's level colours:
    # a book sits within its own range of it (OutlineNode.hueRange, 90 until another is chosen), an arc within its range of
    # its book and a chapter within its range of its arc (the OutlineNode.themeHue of each). None = the active theme's own
    # colour (plus 120 degrees: the default), unless hueInherit says it follows the app theme's hue.
    themeHue: Optional[int] = Field(default=None, ge=MIN_LEVEL_HUE, le=MAX_LEVEL_HUE)
    # The project's colour follows the app theme's hue (it has no "none" for that: None in themeHue is the default, the theme's plus 120).
    hueInherit: bool = False
    # How the project's text looks while it is drafted and read, unless a book has its own (OutlineNode.previewFormat); None = the defaults.
    draftFormat: Optional[PreviewFormat] = None
    # Quotes, dashes and ellipses made as they are typed; misspelt words marked.
    smartTyping: bool = True
    spelling: bool = True
    # How far (degrees either side of the app theme's hue) the project's colour may sit; one of HUE_RANGE_OPTIONS, None = 360.
    hueRange: Optional[int] = None
    # The Setting element's levels in use (ST3): the levels a new place is offered at, in MAP_LEVELS order (a level a place is at stays in use). Not
    # every level is needed; none at all reads as every one.
    settingLevels: list[MapLevel] = Field(default_factory=lambda: list(MAP_LEVELS))
    # The hue a level's new place starts with, where the project has its own (none: SETTING_LEVEL_HUES).
    settingLevelHues: dict[str, int] = Field(default_factory=dict)
    # The desk: the structure guide laid over the project's books (a built-in one's id, one of the writer's own, or an admin's); none = no guide.
    guideId: Optional[str] = Field(default=None, max_length=80)
    # R3: the areas of a character this project does not use (ids of the Character element's fieldsets and fields), hidden from its sheets.
    characterAreasOff: list[str] = Field(default_factory=list)

    @field_validator("characterAreasOff", mode="before")
    @classmethod
    def _areas_off(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            if isinstance(item, str) and item and len(item) <= 120 and item not in out:
                out.append(item)
        return out[:200]

    @field_validator("hueRange")
    @classmethod
    def _hue_range_is_an_option(cls, value: Optional[int]) -> Optional[int]:
        return _hue_range_or_none(value)

    @field_validator("settingLevels", mode="before")
    @classmethod
    def _known_levels(cls, value: Any) -> Any:
        wanted = {v for v in value if v in MAP_LEVELS} if isinstance(value, list) else set()
        return [lv for lv in MAP_LEVELS if lv in wanted] or list(MAP_LEVELS)

    @field_validator("settingLevelHues", mode="before")
    @classmethod
    def _level_hues(cls, value: Any) -> Any:
        if not isinstance(value, dict):
            return {}
        return {
            k: v for k, v in value.items()
            if k in MAP_LEVELS and isinstance(v, int) and not isinstance(v, bool) and MIN_LEVEL_HUE <= v <= MAX_LEVEL_HUE
        }

    @field_validator("timeSystems")
    @classmethod
    def _links_point_at_systems(cls, value: list[TimeSystem]) -> list[TimeSystem]:
        return drop_dangling_links(value)


class ProjectIndex(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    projectId: str
    title: str
    createdAt: datetime
    updatedAt: datetime
    settings: ProjectSettings = Field(default_factory=ProjectSettings)
    manifest: ProjectManifest = Field(default_factory=ProjectManifest)
    # A Learning course's project (LUI L5): made when the learner enrols in a writing course, for its practice. It takes no shelf of the plan's until it
    # is shelved, once the course is complete (UUI U7's rule). Every other project is on a shelf.
    courseId: Optional[str] = None
    shelved: bool = True


# The kinds of flag, on a draft passage, on the project, or on an outline or plot node (WUI v1). Before it there were four kinds: "edit" is
# now "change" and "delete" is "remove", so a file or a request in the old names still reads, and is written back in the new ones.
LEGACY_FLAG_TYPES = {"edit": "change", "delete": "remove"}
FlagType = Annotated[
    Literal["review", "add", "remove", "merge", "change", "simplify", "expand"],
    BeforeValidator(lambda v: LEGACY_FLAG_TYPES.get(v, v) if isinstance(v, str) else v),
]


class NodeFlag(BaseModel):
    type: FlagType
    note: str = ""


class OutlineNode(BaseModel):
    id: str
    kind: OutlineNodeKind
    parentId: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def _old_free_text_time(cls, data: Any) -> Any:
        """A scene's free-text `time` from long ago (before time systems) is dropped, not refused: `time` is a moment now (ST9)."""
        if isinstance(data, dict) and "time" in data and not (data["time"] is None or isinstance(data["time"], dict)):
            data = {k: v for k, v in data.items() if k != "time"}
        return data
    order: int
    title: str
    synopsis: str = ""
    # Set only on "moment" nodes: the moment IS the writing/draftRef unit, so
    # this is always equal to the node's own id once a draft has been
    # created for it. Kept as an explicit field (rather than assuming
    # id === draftRef) so a moment can exist in the outline before any draft
    # content is written.
    draftRef: Optional[str] = None
    # Flags this item for revision (review/edit/add/delete), with an optional note.
    flag: Optional[NodeFlag] = None
    # The following three fields are set only on "book" nodes -- stored
    # generically on OutlineNode by the same convention as draftRef (moment-
    # only) rather than a separate book model, since books are still plain
    # OutlineNodes structurally.
    color: Optional[str] = None
    # The Writer's level colours: `themeHue` is also set on series, arcs and chapters (each
    # within its range, `hueRange`, of its parent's hue: a series of the project's, a book of
    # its series' (the project's outside any series), an arc of its book's, a chapter of its
    # arc's or book's; none = the parent's hue). On a book it is
    # the book's one colour (0-360): the cover / spine colour, and the tint of the book's
    # editors' surfaces and active items. A legacy hex `color` becomes the theme hue.
    # (Books used to have a second, accent hue; files that still carry one load fine and
    # drop it when next saved.)
    themeHue: Optional[int] = Field(default=None, ge=MIN_LEVEL_HUE, le=MAX_LEVEL_HUE)
    # How far (degrees either side of its parent's hue) this colour may sit: one of HUE_RANGE_OPTIONS, None = the kind's default.
    hueRange: Optional[int] = None

    @field_validator("hueRange")
    @classmethod
    def _hue_range_is_an_option(cls, value: Optional[int]) -> Optional[int]:
        return _hue_range_or_none(value)

    chapterCountTarget: Optional[int] = None
    # Set on a "series": how many books it is to have.
    bookCountTarget: Optional[int] = Field(default=None, ge=1)
    # The plotlines that matter to a book, an arc or a chapter. They go down to what is inside it; `plotlineOffIds` (an arc's or a chapter's) are
    # the ones from above that do not matter here.
    plotlineIds: list[str] = Field(default_factory=list)
    plotlineOffIds: list[str] = Field(default_factory=list)
    # A book's total word goal (it drives the spine's width and fill), or a chapter's own (none = an estimate from its book's, word_goals.py).
    wordCountGoal: Optional[int] = None
    # How far a chapter has come, when the writer has said so by hand (none = worked out).
    status: Optional[ChapterStatus] = None
    # Set only on "book" nodes: the rest of the outline to fill (with chapterCountTarget), and whether the book's goals have dates
    # (Book details: "Goals without dates", the default, or "Deadlines").
    sceneCountTarget: Optional[int] = Field(default=None, ge=1)
    momentCountTarget: Optional[int] = Field(default=None, ge=1)
    goalsDated: bool = False
    # Set on "book" and "arc" nodes: the day it is to be done by (YYYY-MM-DD), for a book whose goals have dates. Kept when the book
    # goes back to goals without dates, so the dates come back with "Deadlines".
    dueDate: Optional[str] = None

    @field_validator("dueDate", mode="before")
    @classmethod
    def _due_date_is_a_day(cls, value: Any) -> Optional[str]:
        if value is None or value == "":
            return None
        if not isinstance(value, str) or not _DAY.match(value):
            raise ValueError("dueDate must be a day, YYYY-MM-DD")
        datetime.strptime(value, "%Y-%m-%d")
        return value

    # Before ST9, set only on "book" nodes: which of the project's time systems this book's scenes used (None = the project's first). Read by the
    # upgrade (time_rules.py), which gives each time its system; no longer used.
    timeSystemId: Optional[str] = None
    # Set only on "book" nodes: the layout of its chapters in the preview (None = the defaults).
    previewFormat: Optional[PreviewFormat] = None
    # Set only on "scene" nodes: a scene is described by where and when it
    # happens and what happens, rather than by a title/synopsis. Same
    # convention as the book-only fields above (generic OutlineNode, unused
    # elsewhere). `timeValue` is one number per unit of the book's time system
    # (clock = minutes after midnight, named = index into the names); units
    # left blank are absent. The UI highlights whichever of these changed from
    # the previous scene in outline order. (The old free-text `time` is gone:
    # it is dropped when a tree is next saved.)
    location: str = ""
    # Before ST9 (read into `time` by the upgrade, then empty).
    timeValue: dict[str, int] = Field(default_factory=dict)
    # ST9: a scene's time, in any of the project's systems.
    time: Optional[TimeMoment] = None
    # Where it happens: plotlines of the Setting element, one on a scene, any number on a chapter or a book (theirs beside their scenes').
    # `location` is a scene's typed place that is none of them yet.
    placeIds: list[str] = Field(default_factory=list)
    # A chapter's or a book's own times, beside its scenes' (before ST9: `timeValues`, read into `times` by the upgrade, then empty).
    timeValues: list[dict[str, int]] = Field(default_factory=list)
    times: list[TimeMoment] = Field(default_factory=list, max_length=50)
    action: str = ""
    # When the node was created (None on nodes made before this existed: the UI
    # falls back to the project's own creation date).
    createdAt: Optional[datetime] = None
    # Set only on the one "moment" placed for free drafting (writing without
    # acts or scenes). Never numbered; sorts first. It sits directly under a
    # chapter (the chapter's free draft), under a book (the book's, not tied to
    # its chapters) or, while the project has no outline, at the root (the
    # project's). Its draft shard is keyed by its parent's id, or by its own id
    # at the root. In the bookcase (2026-12) it is the text of whatever has no
    # lower level: a book, a chapter, an act or a scene writes in its free draft
    # (an act's or a scene's is keyed by the chapter's id). Once its parent has
    # lower levels of its own, what is left in it is loose text to place.
    freeDraft: bool = False
    # The desk: a scene (or the lowest level in use) written with no place in a book yet. It sits at the root or under its book, is listed under
    # Loose scenes, and is left out of numbering, word goals and exports until it is put into a chapter.
    loose: bool = False

    @model_validator(mode="after")
    def _no_plotlines_on_a_series(self) -> "OutlineNode":
        # Books, arcs and chapters say which plotlines matter to them; a series' are dropped.
        if self.kind == "series" and self.plotlineIds:
            self.plotlineIds = []
        return self

    @model_validator(mode="after")
    def _theme_hue_from_legacy_color(self) -> "OutlineNode":
        # Books picked one of 20 hex colours before hues existed: keep the colour
        # family by turning the hex into the theme hue.
        if self.themeHue is None:
            hue = hex_to_hue(self.color)
            if hue is not None:
                # A base hue (0 degrees is 360 here: 0 itself is not a hue code).
                self.themeHue = hue or 360
        return self


class OutlineTree(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    nodes: list[OutlineNode] = Field(default_factory=list)


# The longest name of a fieldset, and the most a node can have (the Writer's Plot editor and the presets console stop at the same limits).
PLOT_FIELDSET_NAME_MAX = 30
PLOT_MAX_FIELDSETS = 20
PLOT_MAX_PLACEMENTS = 100
PLOT_MAX_LINKS = 100
# The longest label of an option of a choice field, and the most a field can have.
PLOT_OPTION_LABEL_MAX = 30
PLOT_MAX_OPTIONS = 20
# The kinds of field other than the usual one (a list of plotpoints, which is what a field without a kind is).
# ST9: "time": each answer is a moment (a plotpoint of the node with `time`), one or several (`many`).
PlotFieldKind = Literal["multi", "dropdown", "text", "time"]
_FIELD_KINDS = ("multi", "dropdown", "text", "time")


class PlotFieldOption(BaseModel):
    """One choice of a multi-select or dropdown field. An answer (a plotpoint with this `optionId`) is titled with its label."""

    id: str
    label: str = ""

    @field_validator("label", mode="before")
    @classmethod
    def _cut_label(cls, value: Any) -> Any:
        # Cut, not refused: a label too long must not set the whole plot aside.
        return value[:PLOT_OPTION_LABEL_MAX] if isinstance(value, str) else value


class PlotCustomFieldDef(BaseModel):
    id: str
    name: str
    # The fieldset (a PlotFieldSet of the same node) this field is listed under; None = a loose field, outside any set.
    setId: Optional[str] = None
    # What the field holds. None (or "points") = a list of plotpoints, the usual field. "multi" = any of its options, "dropdown" = one of
    # them, "text" = a short text; the answer of each plotline (and of the node that defines the field) is then a plotpoint of that node.
    # A kind this version does not know reads as the usual one, so a field never sets the whole plot aside.
    kind: Optional[PlotFieldKind] = None
    # The choices of a "multi" or "dropdown" field, in order (empty otherwise).
    options: list[PlotFieldOption] = Field(default_factory=list)
    # ST9, a "time" field: several moments (Visits), not one (Born).
    many: bool = False
    # R3, on the Character element's built-in fields: the part of a look this area is (an id of character_areas.AREAS), whose plotpoints are
    # written from the look. None = an area of words.
    shows: Optional[str] = Field(default=None, max_length=40)

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        # (`many` and `shows` are written only when they are set, so a field from before reads and writes as it was.)
        data = handler(self)
        if isinstance(data, dict) and not self.many:
            data.pop("many", None)
        if isinstance(data, dict) and not self.shows:
            data.pop("shows", None)
        return data
    # The admin's (PE3, on an element node only): put in from the admin's published card for the element (storage/plot_elements.py), shown and
    # answered but never changed by the writer.
    locked: bool = False

    @field_validator("kind", mode="before")
    @classmethod
    def _known_kind(cls, value: Any) -> Any:
        return value if value in _FIELD_KINDS else None

    @field_validator("options", mode="before")
    @classmethod
    def _few_distinct_options(cls, value: Any) -> Any:
        # The first of two options with one id stays; the surplus past the limit is cut, not refused.
        if not isinstance(value, list):
            return value
        seen: set[Any] = set()
        kept: list[Any] = []
        for item in value:
            key = item.get("id") if isinstance(item, dict) else getattr(item, "id", None)
            if key in seen:
                continue
            seen.add(key)
            kept.append(item)
        return kept[:PLOT_MAX_OPTIONS]


class PlotFieldSet(BaseModel):
    """A named group of the fields a node defines. A set shows on every plotline under the node, as its fields do."""

    id: str
    name: str = ""
    # The admin's (PE3, on an element node only), as a field's `locked` is.
    locked: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def _cut_name(cls, value: Any) -> Any:
        # Cut, not refused: a name too long must not set the whole plot aside.
        return value[:PLOT_FIELDSET_NAME_MAX] if isinstance(value, str) else value


PlotAwareness = Literal["front", "back", "mid", "off"]


class PlotPlacement(BaseModel):
    """One place a plotpoint (a value of a field) is put in the outline: a chapter, act, scene or moment. A plotpoint can have many, each
    standing alone (its own awareness and paragraph); it is placed once it has at least one."""

    id: str
    # The outline node it is put on (the backend treats it as an opaque id).
    targetId: str
    # Which paragraph (0-indexed, split on blank lines) of the moment's draft this placement is anchored to. Like CommentAnchor below, a
    # fragile, unreconciled anchor -- clamp out-of-range indices to the last paragraph rather than erroring.
    paragraphIndex: Optional[int] = None
    # Which sentence (0-indexed) of that paragraph the placement is pinned to (the four consoles, R1: a pin is on a sentence). A pin from before
    # sentences is its paragraph's first sentence.
    sentenceIndex: Optional[int] = Field(default=None, ge=0)
    # Set only on a placement on a moment: what the audience and the characters know of it. front = both, back = the audience only, mid =
    # the characters only, off = neither.
    awareness: Optional[PlotAwareness] = None
    # The desk: awareness as two plain answers, on a placement at the lowest level in use. None = not said yet, read from `awareness` (front and
    # back: the reader knows; front and mid: the characters know; none of it said: both know). `knownBy` is which characters (their plot node ids),
    # picked from those named in the scene; empty with `charactersKnow` = the characters, none picked out.
    readerKnows: Optional[bool] = None
    charactersKnow: Optional[bool] = None
    knownBy: list[str] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def _pin_on_a_sentence(self) -> "PlotPlacement":
        if self.paragraphIndex is not None and self.sentenceIndex is None:
            self.sentenceIndex = 0
        return self


PLOT_TRAIT_PARTS = 12


class PlotTrait(BaseModel):
    """What a plotpoint of a character's sheet says of itself (R3): the form it belongs to, and how it stands in the story."""

    # The form (a CharacterState's id) in which the area has this; "" = the first form, the character's own look.
    form: str = Field(default="", max_length=40)
    # It follows the look: its title and body are written from what was picked, not typed.
    made: bool = False
    # The parts of the area the story states (a tick each); None = every part.
    stated: Optional[list[str]] = None
    # Locked by hand: rolls leave it alone; readers' versions do not count it.
    lock: bool = False
    # How long it holds where it is placed, when not as its area does: "on" = until it changes, "here" = only where it is placed.
    holds: Optional[Literal["on", "here"]] = None

    @field_validator("form", mode="before")
    @classmethod
    def _form(cls, value: Any) -> Any:
        return value[:40] if isinstance(value, str) else ""

    @field_validator("stated", mode="before")
    @classmethod
    def _stated(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return None
        out: list[str] = []
        for item in value:
            if isinstance(item, str) and item and item[:40] not in out:
                out.append(item[:40])
        return out[:PLOT_TRAIT_PARTS]

    @field_validator("holds", mode="before")
    @classmethod
    def _holds(cls, value: Any) -> Any:
        return value if value in ("on", "here") else None


class PlotNode(BaseModel):
    id: str
    kind: PlotNodeKind
    parentId: Optional[str] = None
    order: int
    title: str
    # The description: a plotpoint's body text, and the description of a category, subcategory or cluster (a plot preset's description fills it).
    body: str = ""
    # Set only on "plotpoint" nodes: the moment (outline node id) this
    # plotpoint is assigned to, if any.
    assignedMomentId: Optional[str] = None
    # Set only on "plotpoint" nodes, and only meaningful alongside
    # assignedMomentId: which paragraph (0-indexed, split on blank lines)
    # within that moment's draft body this plotpoint is anchored to. Like
    # CommentAnchor below, this is a fragile, unreconciled anchor -- clamp
    # out-of-range indices to the last paragraph rather than erroring.
    # (Both are the way a plotpoint was placed once, before it could be placed many times: they are read into `placements` when a plot
    # is loaded, and stored empty.)
    assignedParagraphIndex: Optional[int] = None
    # Set only on "plotpoint" nodes that are a live mirror of a plotline's
    # custom field value: the PlotCustomFieldDef.id it mirrors. Used to find
    # the existing mirror plotpoint idempotently on every keystroke rather
    # than creating duplicates. None for ordinary, manually-created plotpoints.
    sourceFieldId: Optional[str] = None
    # Set only on "category", "subcategory" or "cluster" nodes: custom field definitions
    # that plotlines within this category/subcategory/cluster can fill in.
    customFieldDefs: list[PlotCustomFieldDef] = Field(default_factory=list)
    # The fieldsets this node defines (on a category, subcategory, cluster or plotline), in order: named groups its fields can be listed
    # under (PlotCustomFieldDef.setId). Absent in a plot saved before there were fieldsets.
    customFieldSets: list[PlotFieldSet] = Field(default_factory=list, max_length=PLOT_MAX_FIELDSETS)
    # Set only on "plotline" nodes: values for the parent category's custom
    # fields, keyed by PlotCustomFieldDef.id.
    customFieldValues: dict[str, str] = Field(default_factory=dict)
    # Keywords/phrases connected to this node (set on a category, subcategory, cluster or plotline).
    keywords: list[str] = Field(default_factory=list)
    # Flags this item for revision (review/edit/add/delete), with an optional note.
    flag: Optional[NodeFlag] = None
    # Set only on "category", "subcategory" and "cluster" nodes: the colour hue (0-360). A
    # category is drawn with the theme's saturation/brightness, a subcategory or cluster with
    # the accent's and kept within 60 degrees of its category's hue. None = the
    # app theme's hue (categories) or the parent's hue (subcategories, clusters).
    hue: Optional[int] = Field(default=None, ge=MIN_LEVEL_HUE, le=MAX_LEVEL_HUE)
    # How far (degrees either side of its parent's hue) the colour may sit: one of HUE_RANGE_OPTIONS, None = the kind's default.
    hueRange: Optional[int] = None

    @field_validator("hueRange")
    @classmethod
    def _hue_range_is_an_option(cls, value: Optional[int]) -> Optional[int]:
        return _hue_range_or_none(value)

    # Set only on "plotpoint" nodes, which are the values of fields: the
    # PlotCustomFieldDef.id (defined on a category, subcategory, cluster or plotline)
    # this value belongs to. None on plotpoints saved before fields had values;
    # the client moves those into a "Default" plotline field on load.
    fieldId: Optional[str] = None
    # Set only on a plotpoint that is a plotline's reference to a value defined
    # on its category or subcategory: the id of that original value. Its title
    # is then read from the original; its body is the plotline's own description
    # of it, read after the original's. Each plotline assigns its own reference
    # to its own chapters.
    refId: Optional[str] = None
    # Set only on a plotpoint placed on a moment, before placements had an awareness each; read into the placement like assignedMomentId.
    awareness: Optional[PlotAwareness] = None
    # Set only on a plotpoint that is an answer to a "multi" or "dropdown" field: the option (PlotFieldOption.id of that field) it answers
    # with. Its title is the option's label. (The answer to a "text" field is a plotpoint whose title is the text.)
    optionId: Optional[str] = None
    # Set only on "plotpoint" nodes: where the value is put in the outline, in the order they were made. Up to PLOT_MAX_PLACEMENTS, at most one
    # to a target (the first wins; a surplus is cut, not refused, so one odd node cannot set the whole plot aside). Placed = at least one.
    placements: list[PlotPlacement] = Field(default_factory=list)
    # Set on a category, subcategory, cluster or plotline: the ids of the other plot nodes (of any of those kinds) it is linked to, for a jump from
    # either end. The client keeps a link on both ends; the server keeps what it is given, cut not refused (a non-text id, a repeat and a surplus
    # beyond PLOT_MAX_LINKS are dropped), so one odd node cannot set the whole plot aside.
    links: list[str] = Field(default_factory=list)
    # ST9: a plotpoint's time (its own; the answer to a Time field is a plotpoint with one), and a plotline's or a place's span.
    time: Optional[TimeMoment] = None
    span: Optional[TimeSpan] = None
    # ST10: on the Timeline element, its eras (none elsewhere); a bad one is dropped, a surplus cut.
    eras: Optional[list[TimeEra]] = None

    @field_validator("eras", mode="before")
    @classmethod
    def _eras(cls, value: Any) -> Any:
        if value is None:
            return None
        if not isinstance(value, list):
            return []
        out: list[TimeEra] = []
        seen: set[str] = set()
        for item in value:
            try:
                era = item if isinstance(item, TimeEra) else TimeEra.model_validate(item)
            except Exception:  # noqa: BLE001 (one bad era is dropped)
                continue
            if era.id not in seen:
                seen.add(era.id)
                out.append(era)
        return out[:TIMELINE_MAX_ERAS]
    # Set on a "category": the element it belongs to (SL3). None is Custom, where every category made before there were elements stays. And on an
    # "element" node (PE1): the element it is.
    # An unknown element, or one on another kind, is dropped rather than refused, so one odd node cannot set the whole plot aside.
    element: Optional[PlotElement] = None
    # The admin's (SL4, storage/plot_elements.py): a category, subcategory or cluster from a published element preset. Its name, description,
    # keywords and fields are put back from the preset whenever the plot is read or saved; the writer adds only `writerAdds` under it.
    locked: bool = False
    writerAdds: list[WriterAddKind] = Field(default_factory=list)
    # Set only on an "element" node (PE3): the admin's description and keywords from the published card for the element, shown locked before the
    # writer's own (`body` and `keywords` are then the writer's notes and keywords). Put back whenever the plot is read or saved.
    adminBody: Optional[str] = None
    adminKeywords: list[str] = Field(default_factory=list)
    # Set only on a "plotline": the character it is (SL5a, storage/plot_elements.py). Every character of the project has one such plotline in the
    # Character element; its title follows the character's name.
    characterId: Optional[str] = None
    # Set only on a "plotline": the item it is (SL5b), in the Items element, titled with the item's name.
    itemId: Optional[str] = None
    # Set only on a "plotpoint" of a character's sheet (R3): its form and how it stands in the story. One that cannot be read is dropped, not refused.
    trait: Optional[PlotTrait] = None
    # Set on a "place" (ST3): its map, titled with the place's name (setting_places.py keeps one for every place). On the Setting element's node:
    # the element's map, the one the top places are on. (A "plotline" had it before ST3, when only a map of its own was a place; such a plotline
    # becomes a place when the plot is read.)
    mapId: Optional[str] = None
    # Set only on a "place": the map level it is at (none read as "local").
    level: Optional[MapLevel] = None

    @field_validator("element", mode="before")
    @classmethod
    def _known_element(cls, value: Any) -> Any:
        return value if value in PLOT_ELEMENTS else None

    @field_validator("trait", mode="before")
    @classmethod
    def _trait_or_none(cls, value: Any) -> Any:
        if isinstance(value, PlotTrait):
            return value
        if not isinstance(value, dict):
            return None
        try:
            return PlotTrait.model_validate(value)
        except Exception:  # noqa: BLE001 (a trait that cannot be read is dropped: the plotpoint stays)
            return None

    @field_validator("level", mode="before")
    @classmethod
    def _known_level(cls, value: Any) -> Any:
        return value if value in MAP_LEVELS else None

    @field_validator("writerAdds", mode="before")
    @classmethod
    def _known_adds(cls, value: Any) -> Any:
        return [v for v in value if v in ("cluster", "plotline")] if isinstance(value, list) else []

    @field_validator("links", mode="before")
    @classmethod
    def _few_distinct_links(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return []
        kept: list[str] = []
        for item in value:
            if isinstance(item, str) and item and item not in kept:
                kept.append(item)
        return kept[:PLOT_MAX_LINKS]

    @field_validator("placements", mode="before")
    @classmethod
    def _one_to_a_target(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return value
        seen: set[Any] = set()
        kept: list[Any] = []
        for item in value:
            target = item.get("targetId") if isinstance(item, dict) else getattr(item, "targetId", None)
            if target in seen:
                continue
            seen.add(target)
            kept.append(item)
        return kept[:PLOT_MAX_PLACEMENTS]

    @model_validator(mode="after")
    def _single_placement_to_placements(self) -> "PlotNode":
        # A plotpoint saved before values could be placed many times holds its one place in assignedMomentId (with its paragraph and
        # awareness): it becomes the first placement, and the old fields are left empty. Idempotent.
        target = self.assignedMomentId
        if target and len(self.placements) < PLOT_MAX_PLACEMENTS and not any(p.targetId == target for p in self.placements):
            self.placements = [
                PlotPlacement(id=f"{self.id}@{target}", targetId=target, paragraphIndex=self.assignedParagraphIndex, awareness=self.awareness),
                *self.placements,
            ]
        self.assignedMomentId = None
        self.assignedParagraphIndex = None
        self.awareness = None
        if self.kind == "place":
            self.element = "setting"
            if self.level is None:
                self.level = "local"
        else:
            self.level = None
            if self.kind not in ("category", "element"):
                self.element = None
        if self.kind != "plotpoint":
            self.trait = None
        if self.kind != "plotline":
            self.characterId = None
            self.itemId = None
            if self.kind not in ("place", "plotline") and not (self.kind == "element" and self.element == "setting"):
                self.mapId = None
        return self


class PlotTree(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    nodes: list[PlotNode] = Field(default_factory=list)


# Per-moment draft shape -- still the API response/request unit for a single
# moment's prose (GET/PUT .../draft/chapter/{chapterId}/moment/{momentId}),
# even though storage on disk moved to one shared file per chapter (see
# DraftChapter below). Keeping this as the per-moment API shape means
# existing per-moment autosave/analytics/plotpoint-anchoring logic needs no
# redesign, only a retargeted endpoint.
class DraftMoment(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    momentId: str
    outlineNodeId: str
    updatedAt: datetime
    wordCount: int = 0
    format: Literal["markdown"] = "markdown"
    body: str = ""


class DraftChapterMoment(BaseModel):
    body: str = ""
    wordCount: int = 0
    updatedAt: datetime


# Storage shape for draft/<chapter-id>.json -- one file per chapter, keyed by
# moment, replacing the old one-file-per-moment layout. Moments stay
# individually addressable inside the map so per-moment autosave, analytics,
# and plotpoint-paragraph anchoring keep working against a single entry.
class DraftChapter(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    chapterId: str
    updatedAt: datetime
    moments: dict[str, DraftChapterMoment] = Field(default_factory=dict)


class CommentAnchor(BaseModel):
    type: Literal["text-offset"] = "text-offset"
    # Which moment (within the chapter-scoped revision snapshot) this
    # comment's start/end offsets are measured against -- necessary now that
    # a snapshot spans a whole chapter's moments rather than a single body.
    momentId: str
    start: int
    end: int


CommentFlag = Optional[Literal["primary", "secondary"]]


class RevisionComment(BaseModel):
    id: str
    anchor: CommentAnchor
    body: str
    flag: CommentFlag = None
    createdAt: datetime


# "manual" = floppy-disk button, no naming step, label is always the save's
# formatted date/time. "auto" = fires after 5 minutes of inactivity on a
# chapter's page and overwrites a single rolling slot per chapter rather than
# appending -- at most one "auto"-trigger snapshot exists per chapter at a
# time. (Reintroduced deliberately -- unlike the "session-close" trigger
# value removed earlier as dead code, "auto" here has real, specified
# behavior and is actually wired up.)
# "session": one entry per editing session, kept up to date by every draft save (see storage/draft_sessions.py).
RevisionTrigger = Literal["manual", "auto", "session"]


# Snapshots moved from per-moment to per-chapter, consistent with drafts
# becoming chapter-scoped (DraftChapter above) -- a snapshot captures a
# chapter's whole moments-map at once.
class RevisionSnapshot(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    snapshotId: str
    chapterId: str
    createdAt: datetime
    # When a "session" entry was last brought up to date by a save (the session's end so far).
    updatedAt: Optional[datetime] = None
    label: str = ""
    trigger: RevisionTrigger = "manual"
    moments: dict[str, str] = Field(default_factory=dict)  # momentId -> body, at snapshot time
    wordCount: int = 0
    notes: list[RevisionComment] = Field(default_factory=list)


class PublicationSection(BaseModel):
    momentId: str
    body: str = ""


# One publication of a chapter: a frozen copy of its draft in outline order.
# Only the newest few are kept per chapter (see project_store.MAX_PUBLICATIONS).
class Publication(BaseModel):
    id: str
    chapterId: str
    publishedAt: datetime
    wordCount: int = 0
    title: str = ""
    sections: list[PublicationSection] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Publishing a book: its listing in the Reader's library (metadata, numbered editions, who is invited at which
# level), and the author's footnotes and flagged passages on a chapter's sentences. A sentence is addressed by its
# paragraph and sentence number in the chapter (the Writer's preview splits text the same way the Reader does).
# ---------------------------------------------------------------------------

BookTypeName = Literal["novel", "novella", "essays", "magazine", "article"]
ReaderLevelName = Literal["alpha", "delta", "beta", "omega"]
FlagClassName = Literal["hidden", "marked", "highlight", "spoiler"]


class BookFlagMeta(BaseModel):
    """A content flag the author puts on a book: a warning with its details, and the class it has by default (a reader may change it)."""

    key: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=60)
    detail: str = Field(default="", max_length=500)
    defaultClass: FlagClassName = "marked"


class BookMeta(BaseModel):
    type: BookTypeName = "novel"
    blurb: str = Field(default="", max_length=2000)
    genres: list[str] = Field(default_factory=list, max_length=8)
    tags: list[str] = Field(default_factory=list, max_length=12)
    tropes: list[str] = Field(default_factory=list, max_length=12)
    flags: list[BookFlagMeta] = Field(default_factory=list, max_length=12)
    buyPriceCents: int = Field(default=900, ge=100, le=10000)
    # A cover colour of the book's own; none uses the book's level colour.
    coverHue: Optional[int] = Field(default=None, ge=0, le=360)


class EditionFootnote(BaseModel):
    id: str
    key: str
    title: str
    text: str


class EditionFlagPassage(BaseModel):
    key: str
    flagKey: str


class EditionChapter(BaseModel):
    chapterId: str
    n: int
    title: str
    words: int = 0
    paragraphs: list[str] = Field(default_factory=list)
    footnotes: list[EditionFootnote] = Field(default_factory=list)
    flags: list[EditionFlagPassage] = Field(default_factory=list)


class BookEdition(BaseModel):
    """One numbered edition: a frozen copy of the chapters that were published when the book was, with their footnotes and flagged passages."""

    n: int
    publishedAt: datetime
    wordCount: int = 0
    chapters: list[EditionChapter] = Field(default_factory=list)
    # The published maps and characters as they were when the book was published (frozen, like the chapters).
    maps: list["EditionMap"] = Field(default_factory=list)
    characters: list["EditionCharacter"] = Field(default_factory=list)
    # The biomes the edition's maps are drawn with, frozen with it (id -> biome), so a later change to the biome list waits for the next edition.
    biomes: dict[str, "MapBiome"] = Field(default_factory=dict)


class BookListing(BaseModel):
    # In the library for sale and loan. Unlisting keeps the editions: copies readers own and loans already made go on working.
    listed: bool = False
    editions: list[BookEdition] = Field(default_factory=list)
    meta: BookMeta = Field(default_factory=BookMeta)
    # Reader id -> the level the author invited them to (alpha, delta or beta). "me" is this reader account.
    invites: dict[str, ReaderLevelName] = Field(default_factory=dict)


class AuthorFootnote(BaseModel):
    id: str
    paragraph: int = Field(ge=0)
    sentence: int = Field(ge=0)
    title: str = Field(max_length=120)
    text: str = Field(default="", max_length=2000)
    published: bool = True


class AuthorFlagPassage(BaseModel):
    id: str
    paragraph: int = Field(ge=0)
    sentence: int = Field(ge=0)
    flagKey: str


class ChapterAuthorNotes(BaseModel):
    footnotes: list[AuthorFootnote] = Field(default_factory=list, max_length=60)
    flags: list[AuthorFlagPassage] = Field(default_factory=list, max_length=60)


class RevisionSummary(BaseModel):
    snapshotId: str
    createdAt: datetime
    label: str
    trigger: RevisionTrigger
    wordCount: int


# A revision summary with the chapter it is of (the project's history lists every chapter's together).
class ChapterRevisionSummary(RevisionSummary):
    chapterId: str


# ---------------------------------------------------------------------------
# Outline/Plot tree history: an automatic, git-like snapshot/diff/revert
# system for whole-tree structure, parallel to (but separate from) the
# manual, prose-focused RevisionSnapshot system above for draft moments.
# Nodes are stored as raw dicts rather than OutlineNode/PlotNode so one
# implementation can serve both tree types, which don't share a content
# field (synopsis vs body); API routes re-validate into the specific model.
# ---------------------------------------------------------------------------

TreeType = Literal["outline", "plot"]
TreeSnapshotTrigger = Literal["auto", "revert-safety"]


class TreeSnapshot(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    snapshotId: str
    treeType: TreeType
    createdAt: datetime
    trigger: TreeSnapshotTrigger = "auto"
    # Outside the store `nodes` is the complete tree. Stored (see tree_pack): a keyframe holds its nodes sparse; a delta holds `base` (the
    # snapshot it is against), `ids` (every node id, in order) and `changed` (the sparse nodes that are new or differ from the base's).
    nodes: list[dict] = Field(default_factory=list)
    base: Optional[str] = None
    ids: Optional[list[str]] = None
    changed: list[dict] = Field(default_factory=list)


class TreeSnapshotSummary(BaseModel):
    snapshotId: str
    treeType: TreeType
    createdAt: datetime
    trigger: TreeSnapshotTrigger
    nodeCount: int
    summary: str


class TreeDiffEntry(BaseModel):
    nodeId: str
    kind: Literal["added", "removed", "modified", "unchanged"]
    title: str
    changedFields: list[str] = Field(default_factory=list)


class TreeDiffResponse(BaseModel):
    fromSnapshotId: str
    toSnapshotId: str
    entries: list[TreeDiffEntry]


# ---------------------------------------------------------------------------
# Activity: a lightweight daily aggregate (feeds the calendar heatmap) plus a
# unified, reverse-chronological feed merging outline/plot tree snapshots and
# every moment's draft revision snapshots (feeds the activity log).
# ---------------------------------------------------------------------------


class DailyActivityEntry(BaseModel):
    date: str  # YYYY-MM-DD
    wordCountDelta: int = 0
    outlineSaves: int = 0
    plotSaves: int = 0
    draftRevisions: int = 0


class DailyActivityLog(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    days: dict[str, DailyActivityEntry] = Field(default_factory=dict)


ActivityEntryType = Literal["outline", "plot", "draft", "settings"]


class ActivityLogEntry(BaseModel):
    id: str
    type: ActivityEntryType
    createdAt: datetime
    label: str
    trigger: str
    # Set for "draft" entries -- which chapter's revision this is (drafts/
    # revisions are chapter-scoped; see DraftChapter/RevisionSnapshot).
    chapterId: Optional[str] = None
    wordCount: Optional[int] = None


# A change to settings (the project's time systems and colour, or the user's theme and UI), kept with the value it replaced so it can be
# undone. The log keeps a short history (SETTINGS_LOG_DAYS days, at most SETTINGS_LOG_MAX entries).
SETTINGS_LOG_DAYS = 7
SETTINGS_LOG_MAX = 100
SettingsLogKind = Literal["theme", "ui", "project"]


class SettingsLogEntry(BaseModel):
    id: str
    createdAt: datetime = Field(default_factory=utcnow)
    kind: SettingsLogKind
    label: str
    # The settings as they were before the change: the fields that kind covers, as JSON.
    before: dict[str, Any] = Field(default_factory=dict)


# One progress bar of a book's spine: `done` of `total` (a total of 0 = nothing to measure against yet).
class Measure(BaseModel):
    done: int = 0
    total: int = 0


class BookProgress(BaseModel):
    plotting: Measure = Field(default_factory=Measure)  # the book's plotlines that have plotpoints
    outlining: Measure = Field(default_factory=Measure)  # chapters with acts, scenes or moments below them
    planning: Measure = Field(default_factory=Measure)  # synopsis, word-count goal, chapter target and time system set
    assignment: Measure = Field(default_factory=Measure)  # plotpoints placed on a moment
    revision: Measure = Field(default_factory=Measure)  # chapters with a manual revision
    published: Measure = Field(default_factory=Measure)  # chapters published at least once
    words: Measure = Field(default_factory=Measure)  # draft words against the word-count goal (total 0 = no goal)


class PlotlineProgress(BaseModel):
    """A plotline's part of its project's plot bar: its plotpoints and how many of them are assigned, in its colour (the nearest hue of its own or of
    what it is in; none = the project's)."""

    id: str
    title: str
    hue: Optional[int] = None
    total: int = 0
    placed: int = 0


class ActivityResponse(BaseModel):
    daily: DailyActivityLog
    log: list[ActivityLogEntry]


# ---------------------------------------------------------------------------
# Analytics: aggregated counts/word-counts, goal deltas, and outstanding
# flags across the whole project -- feeds both the Plan and Analytics panels.
# ---------------------------------------------------------------------------


class ProjectAnalyticsTotals(BaseModel):
    bookCount: int = 0
    chapterCount: int = 0
    sceneCount: int = 0
    momentCount: int = 0
    totalWordCount: int = 0


class ProjectAnalyticsGoals(BaseModel):
    wordCountTarget: Optional[int] = None
    bookCountTarget: Optional[int] = None
    bookWordCountTarget: Optional[int] = None
    chapterWordCountTarget: Optional[int] = None


class BookWordCount(BaseModel):
    nodeId: str
    title: str
    wordCount: int
    chapterCount: int
    chapterCountTarget: Optional[int] = None


class ChapterWordCount(BaseModel):
    nodeId: str
    title: str
    bookId: Optional[str] = None
    wordCount: int


class FlaggedNode(BaseModel):
    nodeId: str
    treeType: TreeType
    kind: str
    title: str
    flag: NodeFlag


class ProjectAnalytics(BaseModel):
    totals: ProjectAnalyticsTotals
    goals: ProjectAnalyticsGoals
    perBook: list[BookWordCount] = Field(default_factory=list)
    perChapter: list[ChapterWordCount] = Field(default_factory=list)
    # Every outline node's draft word count (a moment's own; any node above it, the sum of its moments),
    # keyed by node id: nodes with no draft text are absent.
    nodeWordCounts: dict[str, int] = Field(default_factory=dict)
    flaggedNodes: list[FlaggedNode] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Schedule: which of a day's (frontend-generated) task-list item ids have
# been checked off. The item set itself is derived on the frontend from
# settings + analytics, not stored -- only completion state is persisted.
# ---------------------------------------------------------------------------


class ScheduleCompletionLog(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    days: dict[str, list[str]] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Scrap: a registry of draft content orphaned when its outline node was
# deleted. The draft shard and revision history are left untouched on disk --
# this registry only tracks which moment ids are currently orphaned, plus
# enough last-known ancestry (captured at deletion time, since it's
# unrecoverable afterward) to group them under a chapter/book in the UI.
# ---------------------------------------------------------------------------


class ScrapEntry(BaseModel):
    momentId: str
    title: str
    wordCount: int = 0
    orphanedAt: datetime
    lastChapterId: Optional[str] = None
    lastChapterTitle: Optional[str] = None
    lastBookId: Optional[str] = None
    lastBookTitle: Optional[str] = None


class ScrapRegistry(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    entries: list[ScrapEntry] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Presets: a global (not project-scoped) catalog of ready-made plot categories
# for the Plot sidebar's "+ Preset" selector, configured in the admin panel
# (Configuration > Plot). A preset is a category with its description,
# keywords, fields, and subcategories and clusters (each with the same).
# Every preset has a DRAFT (what the admin edits; autosaved) and, once
# published, a frozen PUBLISHED copy (what the Writer's selector reads) plus
# the earlier published versions. Adding a preset to a project is a plain copy:
# nothing here is ever linked to, or changed in, a project.
# Lives at %APPDATA%\Scriblr\presets.json, a sibling of the projects/
# directory. Its own schema version, independent of SCHEMA_VERSION, since it's
# an unrelated shard. Version 1 held only a name and field names per preset.
# ---------------------------------------------------------------------------

PRESETS_SCHEMA_VERSION = 2
# The same limits as the Plot editor (frontend plotFields.ts: TITLE_MAX, FIELD_NAME_MAX, BODY_MAX), so a preset never holds anything the
# Writer would cut off, and generous caps on counts so the file stays small.
PRESET_NAME_MAX = 50
PRESET_FIELD_MAX = 30
PRESET_DESCRIPTION_MAX = 255
PRESET_KEYWORD_MAX = 50
PRESET_MAX_PRESETS = 200
PRESET_MAX_FIELDS = 100
PRESET_MAX_KEYWORDS = 50
PRESET_MAX_CHILDREN = 100
PRESET_HISTORY_MAX = 10
_PRESET_ID = r"^[A-Za-z0-9_-]{1,80}$"


class PresetChoiceField(BaseModel):
    """A field of a preset that is not a plain list of plotpoints: it becomes a multi-select, dropdown or short-text field. (A plain field is
    just its name.) The options of a choice field are labels; the new field gets an id for each."""

    name: str
    kind: PlotFieldKind
    options: list[str] = Field(default_factory=list, max_length=PLOT_MAX_OPTIONS)

    @field_validator("name", mode="before")
    @classmethod
    def _trim_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def _name_fits(cls, value: str) -> str:
        if len(value) > PRESET_FIELD_MAX:
            raise ValueError(f"a field name is over {PRESET_FIELD_MAX} characters")
        return value

    @field_validator("options")
    @classmethod
    def _clean_options(cls, value: list[str]) -> list[str]:
        # No two options differ only by case (the Plot editor refuses a repeat the same way).
        out: list[str] = []
        for text in _clean_list(value, PLOT_OPTION_LABEL_MAX, "option", unique=True):
            if text.casefold() not in {o.casefold() for o in out}:
                out.append(text)
        return out

    @model_validator(mode="after")
    def _only_choices_have_options(self) -> "PresetChoiceField":
        if self.kind == "text":
            self.options = []
        return self


# A field of a preset: its name (a plain field) or a choice field.
PresetField = str | PresetChoiceField


def _clean_field_entries(values: list[PresetField]) -> list[PresetField]:
    """The same as _clean_list for field names, for fields that can also be choice fields: a blank one is dropped, a repeat is allowed."""
    out: list[PresetField] = []
    for value in values:
        if isinstance(value, str):
            text = value.strip()
            if not text:
                continue
            if len(text) > PRESET_FIELD_MAX:
                raise ValueError(f"a field name is over {PRESET_FIELD_MAX} characters")
            out.append(text)
        elif value.name:
            out.append(value)
    return out


def _clean_list(values: list[str], limit: int, what: str, *, unique: bool) -> list[str]:
    """Trim each entry, drop the blank ones (and, for keywords, the repeats), and refuse one that is over `limit`."""
    out: list[str] = []
    for value in values:
        text = value.strip()
        if not text:
            continue
        if len(text) > limit:
            raise ValueError(f"a {what} is over {limit} characters")
        if unique and text in out:
            continue
        out.append(text)
    return out


class PresetFieldset(BaseModel):
    """A named group of field names on a preset's node: it becomes a fieldset (PlotFieldSet) holding those fields."""

    name: str = Field(default="", max_length=PLOT_FIELDSET_NAME_MAX)
    fields: list[PresetField] = Field(default_factory=list, max_length=PRESET_MAX_FIELDS)

    @field_validator("name", mode="before")
    @classmethod
    def _trim_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("fields")
    @classmethod
    def _clean_fields(cls, value: list[PresetField]) -> list[PresetField]:
        return _clean_field_entries(value)


class _PresetNode(BaseModel):
    """What a category, subcategory and cluster of a preset share. A name may be blank in a draft (a new, unfinished card) but not when published."""

    name: str = Field(default="", max_length=PRESET_NAME_MAX)
    description: str = Field(default="", max_length=PRESET_DESCRIPTION_MAX)
    keywords: list[str] = Field(default_factory=list, max_length=PRESET_MAX_KEYWORDS)
    # Field names; each becomes a field (PlotCustomFieldDef) on the node made from this one. Order is kept; a repeat is allowed. A field that is
    # not a plain list of plotpoints (a multi-select, dropdown or short text) is a PresetChoiceField instead of a name.
    fields: list[PresetField] = Field(default_factory=list, max_length=PRESET_MAX_FIELDS)
    # Named groups of field names (each becomes a fieldset on that node, holding those fields). `fields` above are the loose ones, listed
    # before the sets. Absent in a preset saved before there were fieldsets.
    fieldsets: list[PresetFieldset] = Field(default_factory=list, max_length=PLOT_MAX_FIELDSETS)

    @field_validator("name", "description", mode="before")
    @classmethod
    def _trim_text(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("fieldsets")
    @classmethod
    def _clean_fieldsets(cls, value: list[PresetFieldset]) -> list[PresetFieldset]:
        # A set with no name and no fields is an unfinished card: left out. A set that has fields but no name is kept (a draft).
        return [s for s in value if s.name or s.fields]

    @model_validator(mode="after")
    def _fields_in_all(self) -> "_PresetNode":
        total = len(self.fields) + sum(len(s.fields) for s in self.fieldsets)
        if total > PRESET_MAX_FIELDS:
            raise ValueError(f"a node has more than {PRESET_MAX_FIELDS} fields (loose ones and the ones in its fieldsets together)")
        return self

    @field_validator("keywords")
    @classmethod
    def _clean_keywords(cls, value: list[str]) -> list[str]:
        return _clean_list(value, PRESET_KEYWORD_MAX, "keyword", unique=True)

    @field_validator("fields")
    @classmethod
    def _clean_fields(cls, value: list[PresetField]) -> list[PresetField]:
        return _clean_field_entries(value)


class PresetCluster(_PresetNode):
    id: str = Field(pattern=_PRESET_ID)


class PresetSubcategory(_PresetNode):
    id: str = Field(pattern=_PRESET_ID)
    clusters: list[PresetCluster] = Field(default_factory=list, max_length=PRESET_MAX_CHILDREN)


class PresetContent(_PresetNode):
    """A preset's category and everything under it (its id is its PresetEntry's)."""

    subcategories: list[PresetSubcategory] = Field(default_factory=list, max_length=PRESET_MAX_CHILDREN)
    # The element it is for (SL4). None (or "custom") is a preset the Writer's + Preset offers in Custom; one of the six built-in elements makes it
    # the admin's category of that element, which stands locked in every project once published (storage/plot_elements.py).
    element: Optional[PlotElement] = None
    # Under an element's category: what writers may add (plotlines, and clusters when allowed).
    writerAdds: list[WriterAddKind] = Field(default_factory=lambda: ["plotline"])

    @field_validator("element", mode="before")
    @classmethod
    def _known_element(cls, value: Any) -> Any:
        return value if value in PLOT_ELEMENTS and value != "custom" else None

    @field_validator("writerAdds", mode="before")
    @classmethod
    def _known_adds(cls, value: Any) -> Any:
        return [v for v in value if v in ("cluster", "plotline")] if isinstance(value, list) else ["plotline"]


class PublishedPreset(BaseModel):
    """One numbered, frozen copy of a preset's content."""

    version: int
    publishedAt: datetime = Field(default_factory=utcnow)
    content: PresetContent


class PresetEntry(BaseModel):
    id: str = Field(pattern=_PRESET_ID)
    draft: PresetContent
    # The copy the Writer offers; None until published, and again after Unpublish.
    published: Optional[PublishedPreset] = None
    # Earlier published versions, newest first (the current one is `published`, not here).
    history: list[PublishedPreset] = Field(default_factory=list, max_length=PRESET_HISTORY_MAX)
    # The version the next publish gets; it only ever goes up, so an unpublished preset keeps counting.
    nextVersion: int = 1


# (Timeline's card comes with ST11.)
ADMIN_ELEMENTS: tuple[str, ...] = tuple(e for e in PLOT_ELEMENTS if e not in ("custom", "timeline"))


class ElementEntry(BaseModel):
    """The admin's card for one of the six built-in elements (the plot elements as a level, PE3): the description, keywords, fields and fieldsets
    every project's element node gets, locked, once published (storage/plot_elements.py). Drafted, published, unpublished and brought back like a
    preset; its content is a preset's with no name (the element's) and no subcategories."""

    element: PlotElement
    draft: PresetContent = Field(default_factory=PresetContent)
    published: Optional[PublishedPreset] = None
    history: list[PublishedPreset] = Field(default_factory=list, max_length=PRESET_HISTORY_MAX)
    nextVersion: int = 1

    @field_validator("element")
    @classmethod
    def _built_in(cls, value: str) -> str:
        if value not in ADMIN_ELEMENTS:
            raise ValueError("only the six built-in elements have the admin's card")
        return value

    @field_validator("draft")
    @classmethod
    def _only_a_card(cls, value: PresetContent) -> PresetContent:
        return element_card(value)


def element_card(content: PresetContent) -> PresetContent:
    """An element's card as stored: what a preset's content holds less its name, subcategories, element and what writers may add."""
    return content.model_copy(update={"name": "", "subcategories": [], "element": None, "writerAdds": ["plotline"]})


class PresetCatalog(BaseModel):
    schemaVersion: int = PRESETS_SCHEMA_VERSION
    presets: list[PresetEntry] = Field(default_factory=list, max_length=PRESET_MAX_PRESETS)
    # The admin's cards for the six built-in elements (PE3), one each at most, made the first time one is saved. Absent before there were any.
    elements: list[ElementEntry] = Field(default_factory=list, max_length=len(ADMIN_ELEMENTS))

    @field_validator("elements")
    @classmethod
    def _one_each(cls, value: list[ElementEntry]) -> list[ElementEntry]:
        seen: set[str] = set()
        return [e for e in value if not (e.element in seen or seen.add(e.element))]


class PresetDraftIn(BaseModel):
    id: str = Field(pattern=_PRESET_ID)
    draft: PresetContent


class ElementDraftIn(BaseModel):
    element: PlotElement
    draft: PresetContent


class PresetDraftList(BaseModel):
    """What the admin page saves: just the drafts, in order. Published copies and history are never touched by a save, and a preset left out is deleted."""

    presets: list[PresetDraftIn] = Field(default_factory=list, max_length=PRESET_MAX_PRESETS)
    # The elements' cards (PE3): each one given replaces that element's draft; one left out (or None, a page from before) is kept as it is.
    elements: Optional[list[ElementDraftIn]] = Field(default=None, max_length=len(PLOT_ELEMENTS))

    @model_validator(mode="after")
    def _unique(self) -> "PresetDraftList":
        ids = [p.id for p in self.presets]
        if len(set(ids)) != len(ids):
            raise ValueError("two presets share an id")
        # A name is unique within its element (Custom's presets, and each element's categories).
        names = [(p.draft.element or "custom", p.draft.name.casefold()) for p in self.presets if p.draft.name]
        if len(set(names)) != len(names):
            raise ValueError("two presets share a name")
        return self


class PublishedPresetOut(BaseModel):
    """What the Writer's selector reads: a published preset, with its id."""

    id: str
    version: int
    publishedAt: datetime
    content: PresetContent


class PublishedPresetList(BaseModel):
    presets: list[PublishedPresetOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# AUI Configuration: a global (not project-scoped), admin-editable outline of
# Console -> Component -> Feature ideas for each of AUI's Configuration
# sub-tabs (Project Plan, Visitor, User, Reader, Training, Writer, Helper,
# Admin). One flat list for all 8 tabs combined, partitioned by `tab` and
# nested via `parentId`/`order` -- the same shape as OutlineNode, just with
# `kind` narrowed to 3 values and `title`/`synopsis` replaced by `name`/
# `idea`. Lives at %APPDATA%\Scriblr\admin-config.json, a sibling of
# presets.json. Its own schema version, independent of SCHEMA_VERSION.
# ---------------------------------------------------------------------------

AuiConfigNodeKind = Literal["console", "component", "feature"]


class AuiConfigNode(BaseModel):
    id: str
    tab: str
    kind: AuiConfigNodeKind
    parentId: Optional[str]
    order: int
    name: str
    idea: str = ""  # only meaningful for kind == "feature"; empty otherwise


class PublishedTab(BaseModel):
    """A frozen copy of one Configuration tab, made by Publish. `nodes` (on
    AuiConfig) is the editable DRAFT; this is what read-only consumers show."""

    version: int = 1
    publishedAt: datetime = Field(default_factory=utcnow)
    nodes: list[AuiConfigNode] = Field(default_factory=list)


class AuiConfig(BaseModel):
    schemaVersion: int = 1
    # The working draft (all tabs, flat).
    nodes: list[AuiConfigNode] = Field(default_factory=list)
    # Per-tab published snapshots, keyed by tab. A tab never published is absent.
    published: dict[str, PublishedTab] = Field(default_factory=dict)


class AuiConfigDraft(BaseModel):
    """What a client saves: just the draft nodes. Kept separate from AuiConfig
    so a save can never overwrite (or wipe) the published snapshots."""

    schemaVersion: int = 1
    nodes: list[AuiConfigNode] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Faceted activity (the Schedule console and the header ribbon). Every change is an ActivityEvent for FACET_EVENT_DAYS days; daily totals per
# facet are kept for about a year (DAILY_KEEP_DAYS), whole months older than that fold into monthly totals, which are kept for good. A
# 28-day profile of how many events fell in each 10-minute slot of the day, per facet, feeds the ribbon's "higher or lower than usual".
# Days are the machine's local days. See storage/facet_activity.py.
# ---------------------------------------------------------------------------

Facet = Literal["outline", "plot", "draft", "revision", "project"]
FACETS: tuple[str, ...] = ("outline", "plot", "draft", "revision", "project")
SLOTS_PER_DAY = 144
FACET_EVENT_DAYS = 14
SLOT_PROFILE_DAYS = 28
DAILY_KEEP_DAYS = 372
EventAction = Literal["create", "edit", "delete", "words", "flag", "resolve", "tick", "setting", "read"]


class ActivityEvent(BaseModel):
    ts: str  # ISO 8601 with the machine's UTC offset
    date: str  # the local day, YYYY-MM-DD
    slot: int = Field(ge=0, lt=SLOTS_PER_DAY)  # the local 10-minute slot of the day
    facet: Facet
    action: EventAction
    nodeId: Optional[str] = None
    kind: Optional[str] = None
    label: Optional[str] = None
    # Words changed for a "words" event (negative when words were cut); 1 for the rest.
    amount: int = 1


class DayTotals(BaseModel):
    outline: int = 0
    plot: int = 0
    draft: int = 0  # net words
    revision: int = 0
    project: int = 0
    flagsApplied: int = 0
    flagsResolved: int = 0
    books: dict[str, int] = Field(default_factory=dict)  # book id -> net words
    kinds: dict[str, int] = Field(default_factory=dict)  # node kind -> nodes created


class MonthTotals(DayTotals):
    activeDays: int = 0


class FacetActivity(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    events: list[ActivityEvent] = Field(default_factory=list)
    daily: dict[str, DayTotals] = Field(default_factory=dict)
    monthly: dict[str, MonthTotals] = Field(default_factory=dict)
    slots: dict[str, dict[str, list[int]]] = Field(default_factory=dict)  # date -> facet -> events per slot
    # Whether the older DailyActivityLog (saves per day) has been folded into `daily`.
    legacyFolded: bool = False


# ---------------------------------------------------------------------------
# Revision flags on a draft passage or on the project itself (the outline and plot nodes carry their own NodeFlag).
# ---------------------------------------------------------------------------


class FlagPassage(BaseModel):
    """A second passage of a flag: the one a merge flag joins its own passage with, in the same chapter. It follows its text like the first."""

    momentId: str
    start: int = Field(default=0, ge=0)
    end: int = Field(default=0, ge=0)
    snippet: str = Field(default="", max_length=2000)
    stale: bool = False


class RevisionFlag(BaseModel):
    id: str
    # A passage of a moment's draft, the project as a whole, or (the four consoles, R1) a plot or outline node: `tree` and `nodeId`.
    scope: Literal["passage", "project", "node"]
    type: FlagType
    note: str = ""
    # A passage flag: the characters [start, end) of the moment's body. `snippet` is the flagged text, kept so the flag can follow it when the
    # text is edited; `stale` says the text is gone.
    chapterId: Optional[str] = None
    momentId: Optional[str] = None
    start: int = Field(default=0, ge=0)
    end: int = Field(default=0, ge=0)
    snippet: str = Field(default="", max_length=2000)
    stale: bool = False
    # A merge flag on a passage may name the passage to merge it with (optional; dropped when the flag becomes another kind).
    mergeWith: Optional[FlagPassage] = None
    # A node flag: which tree and which node of it.
    tree: Optional[Literal["plot", "outline"]] = None
    nodeId: Optional[str] = None
    createdAt: datetime = Field(default_factory=utcnow)
    resolvedAt: Optional[datetime] = None
    outcome: str = ""
    # The desk: a flag is a note (its phase is `scope` and `tree`, its node `nodeId` or the passage, its flag type `type`, its message `note`).
    # A note on the project jotted in the Notes tab may have a title, and says what it was made into when it was kept (a Scratchpad note's).
    title: str = Field(default="", max_length=300)
    became: str = Field(default="", max_length=200)


# The desk adds three: a placeholder (something to fill in later, listed until it is resolved), and a set-up and its payoff (each names the other
# in `pairId` once they are paired; a set-up with none is listed in What is left).
MarkKind = Literal["pin", "note", "footnote", "reaction", "placeholder", "setup", "payoff"]


class DraftMark(BaseModel):
    """Something put on a passage of the draft that is not a revision flag (the Writer as a bookcase): a plotpoint pinned to it, a note, a footnote, or
    how much it is liked. It follows its text as a flag does (revision_flags.py), so it has a flag's fields for that."""

    id: str = Field(min_length=1, max_length=80)
    kind: MarkKind
    chapterId: str
    momentId: str
    start: int = Field(default=0, ge=0)
    end: int = Field(default=0, ge=0)
    snippet: str = Field(default="", max_length=2000)
    stale: bool = False
    # The note's or the footnote's words.
    text: str = Field(default="", max_length=4000)
    # A reaction: 1 to 3 liked, -1 to -3 disliked.
    value: int = Field(default=0, ge=-3, le=3)
    # A pin: the plotpoint.
    plotpointId: Optional[str] = None
    # A set-up's payoff, or a payoff's set-up: the other mark's id.
    pairId: Optional[str] = Field(default=None, max_length=80)
    # A footnote readers may see (WUI v2).
    published: bool = True
    createdAt: datetime = Field(default_factory=utcnow)
    # A note done with.
    resolvedAt: Optional[datetime] = None

    @property
    def scope(self) -> str:
        return "passage"

    @property
    def mergeWith(self) -> None:
        return None


class ProjectNote(BaseModel):
    """A note of the project's Scratchpad. `became` says what it was turned into, when it was kept."""

    id: str = Field(min_length=1, max_length=80)
    title: str = Field(default="", max_length=300)
    body: str = Field(default="", max_length=100_000)
    order: int = 0
    createdAt: datetime = Field(default_factory=utcnow)
    updatedAt: datetime = Field(default_factory=utcnow)
    became: str = Field(default="", max_length=200)


# ---------------------------------------------------------------------------
# The planner: goals, shifts, routines and checklist items. Times are 10-minute slots of the day (0 = midnight, 144 = the next midnight);
# dates are local YYYY-MM-DD. Which items were ticked on a day is the older ScheduleCompletionLog.
# ---------------------------------------------------------------------------

RecurrenceKind = Literal["once", "daily", "weekly", "interval"]
RecurrenceUnit = Literal["day", "week", "month"]
GoalScope = Literal["project", "book", "chapter"]
TargetTree = Literal["outline", "plot"]


class Recurrence(BaseModel):
    kind: RecurrenceKind = "once"
    # weekly: every N weeks (2 = biweekly) on `days`; interval: every N `unit`s counted from the last time it was done (or the anchor).
    every: int = Field(default=1, ge=1, le=365)
    unit: RecurrenceUnit = "day"
    days: list[int] = Field(default_factory=list)  # 0 = Monday .. 6 = Sunday
    # interval only: an irregular range, `every` to `rangeMax` units. Inside the range the routine is low priority but can be ticked;
    # past `rangeMax` it is put on the schedule.
    rangeMax: Optional[int] = Field(default=None, ge=1, le=365)
    anchor: str  # the first day it applies, YYYY-MM-DD
    until: Optional[str] = None

    @model_validator(mode="after")
    def _check(self) -> "Recurrence":
        if any(d < 0 or d > 6 for d in self.days):
            raise ValueError("days must be 0 (Monday) to 6 (Sunday)")
        if self.rangeMax is not None and self.rangeMax < self.every:
            raise ValueError("rangeMax must not be below every")
        return self


class Pause(BaseModel):
    start: str
    end: str


class ShiftOverride(BaseModel):
    """One occurrence of a repeating shift that was changed alone."""

    title: Optional[str] = None
    startSlot: Optional[int] = Field(default=None, ge=0, lt=SLOTS_PER_DAY)
    endSlot: Optional[int] = Field(default=None, gt=0, le=SLOTS_PER_DAY)


TaskPriority = Literal["high", "medium", "low", "none"]


class Subtask(BaseModel):
    id: str
    label: str = Field(max_length=300)
    done: bool = False


class PlanItem(BaseModel):
    """A task. `shiftId` assigns it to a shift; with none it waits in the backlog."""

    id: str
    label: str = Field(max_length=300)
    facet: Optional[Facet] = None
    targetNodeId: Optional[str] = None
    targetTree: Optional[TargetTree] = None
    shiftId: Optional[str] = None
    doneOn: Optional[str] = None  # a one-off item, done on this day
    # How soon it matters: high comes first in the backlog, none waits in a fold. A task saved before priorities existed is medium.
    priority: TaskPriority = "none"
    dueDate: Optional[str] = None  # YYYY-MM-DD
    notes: str = Field(default="", max_length=2000)
    estimateMinutes: Optional[int] = Field(default=None, ge=1, le=24 * 60)
    # An amount of the facet's work the task is for (words for a draft chapter, nodes for an outline or plot node), counted from `addedOn`.
    aim: Optional[int] = Field(default=None, ge=1)
    subtasks: list[Subtask] = Field(default_factory=list)
    addedOn: Optional[str] = None  # YYYY-MM-DD
    # It was on a shift that ended with it undone, and came back to the backlog.
    carried: bool = False
    # The phase it builds to, and the process it is a step of (a task made from a process when it is put on the Agenda).
    phaseId: Optional[str] = None
    # The milestone it is placed in (a section of a phase), which it helps to achieve.
    milestoneId: Optional[str] = None
    processId: Optional[str] = None
    # The checklist it is on (none = the project's own to-do list) and its place in it.
    listId: Optional[str] = None
    order: int = Field(default=0, ge=0)
    # A timed writing exercise: `estimateMinutes` long, with its prompt in `notes` (or its label), how often it is suggested and how often it was done.
    exercise: bool = False
    perWeek: Optional[int] = Field(default=None, ge=1, le=21)
    timesDone: int = Field(default=0, ge=0)
    lastDone: Optional[str] = None
    # The step it follows, in an ordered group of a process: it can be ticked once that one is.
    afterId: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def _legacy_priority(cls, data: Any) -> Any:
        if isinstance(data, dict) and "priority" not in data:
            return {**data, "priority": "medium"}
        return data


class Routine(BaseModel):
    """An item that comes back: on a pattern, or after an interval (optionally a range)."""

    id: str
    label: str = Field(max_length=300)
    facet: Optional[Facet] = None
    targetNodeId: Optional[str] = None
    targetTree: Optional[TargetTree] = None
    shiftId: Optional[str] = None
    recurrence: Recurrence
    pauses: list[Pause] = Field(default_factory=list)
    lastDone: Optional[str] = None
    phaseId: Optional[str] = None
    milestoneId: Optional[str] = None
    # The timed writing exercise (a PlanItem with `exercise`) it is for.
    exerciseId: Optional[str] = None


class Checklist(BaseModel):
    """A named list of the plan's items (PlanItem.listId), in its place among the project's lists."""

    id: str
    name: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=2000)
    order: int = Field(default=0, ge=0)
    # The phase it builds to.
    phaseId: Optional[str] = None
    # Its items are done one after the other; ticked through, it can be started again.
    ordered: bool = False
    reusable: bool = False


class Shift(BaseModel):
    id: str
    title: str = Field(max_length=200)
    facet: Facet
    date: str  # the day of a one-off shift, or the first day of a repeating one
    startSlot: int = Field(ge=0, lt=SLOTS_PER_DAY)
    endSlot: int = Field(gt=0, le=SLOTS_PER_DAY)
    targetNodeId: Optional[str] = None
    targetTree: Optional[TargetTree] = None
    # The amount to do inside the block: words for draft, nodes for outline and plot, flags for revision, items for project.
    target: Optional[int] = Field(default=None, ge=0)
    recurrence: Optional[Recurrence] = None
    pauses: list[Pause] = Field(default_factory=list)
    skipped: list[str] = Field(default_factory=list)  # days of a repeating shift that are not held
    overrides: dict[str, ShiftOverride] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _check(self) -> "Shift":
        if self.endSlot <= self.startSlot:
            raise ValueError("a shift must end after it starts")
        return self


class ShiftTemplate(BaseModel):
    id: str
    name: str = Field(max_length=100)
    facet: Facet
    startSlot: int = Field(ge=0, lt=SLOTS_PER_DAY)
    endSlot: int = Field(gt=0, le=SLOTS_PER_DAY)
    target: Optional[int] = Field(default=None, ge=0)
    days: list[int] = Field(default_factory=list)


class Goal(BaseModel):
    id: str
    facet: Facet
    scope: GoalScope = "project"
    nodeId: Optional[str] = None  # the book or chapter of a book/chapter goal
    kind: Optional[str] = None  # outline/plot: count only nodes of this kind
    daily: Optional[int] = Field(default=None, ge=0)
    weekly: Optional[int] = Field(default=None, ge=0)
    total: Optional[int] = Field(default=None, ge=0)
    deadline: Optional[str] = None
    phaseId: Optional[str] = None


class RestRange(BaseModel):
    id: str
    start: str
    end: str
    label: str = Field(default="", max_length=100)


PhaseStatus = Literal["planned", "active", "done"]
PhaseLevel = Literal["project", "book", "chapter"]
ProcessRelation = Literal["before", "after", "with"]


class Phase(BaseModel):
    """A stage of the project, defined by the result it builds to. In a project it has real dates; in the template, an offset from the start and a length."""

    id: str
    title: str = Field(max_length=200)
    result: str = Field(default="", max_length=1000)
    description: str = Field(default="", max_length=2000)
    status: PhaseStatus = "planned"
    start: Optional[str] = None
    end: Optional[str] = None
    offsetDays: Optional[int] = Field(default=None, ge=0, le=3650)
    lengthDays: Optional[int] = Field(default=None, ge=1, le=3650)
    # Which row of the plan it is on: the project, or one of its books or chapters (`nodeId`). A phase saved before levels existed is the project's.
    level: PhaseLevel = "project"
    nodeId: Optional[str] = None
    # The kind of phase it is a pass of ("Revision"), the place in its row's sequence, whether its start is pinned to its date, and which of the kind's
    # fields it has changed on its own (the others follow the kind).
    kindId: Optional[str] = None
    order: int = Field(default=0, ge=0)
    fixed: bool = False
    overrides: list[str] = Field(default_factory=list)


class Milestone(BaseModel):
    """A section of a phase, reached by finishing the work placed in it: a deliverable, with a date (or a length in the sequence), tickable."""

    id: str
    title: str = Field(max_length=200)
    # What is delivered when the milestone is achieved.
    result: str = Field(default="", max_length=1000)
    date: Optional[str] = None
    offsetDays: Optional[int] = Field(default=None, ge=0, le=3650)
    phaseId: Optional[str] = None
    done: bool = False
    doneOn: Optional[str] = None
    order: int = Field(default=0, ge=0)
    lengthDays: Optional[int] = Field(default=None, ge=1, le=3650)
    fixed: bool = False
    kindMilestoneId: Optional[str] = None
    overrides: list[str] = Field(default_factory=list)


class PhaseKindMilestone(BaseModel):
    id: str
    title: str = Field(max_length=200)
    result: str = Field(default="", max_length=1000)
    lengthDays: Optional[int] = Field(default=None, ge=1, le=3650)


class PhaseKind(BaseModel):
    """A recipe for a phase that comes round (a Revision pass): its result, length and milestones. A pass starts from it and follows it in what it has not changed."""

    id: str
    title: str = Field(max_length=200)
    result: str = Field(default="", max_length=1000)
    description: str = Field(default="", max_length=2000)
    lengthDays: Optional[int] = Field(default=None, ge=1, le=3650)
    milestones: list[PhaseKindMilestone] = Field(default_factory=list)


class ProcessStep(BaseModel):
    id: str
    label: str = Field(max_length=300)
    estimateMinutes: Optional[int] = Field(default=None, ge=1, le=24 * 60)
    facet: Optional[Facet] = None


class StepGroup(BaseModel):
    """Steps done in order (one then the next) or in any order (a set to tick off)."""

    id: str
    ordered: bool = True
    steps: list[ProcessStep] = Field(default_factory=list)


class ProcessLink(BaseModel):
    """How a process relates to another: this one comes `before` or `after` it (ordered), or `with` it (unordered: related, or done at the same time)."""

    otherId: str
    relation: ProcessRelation


class Process(BaseModel):
    """A repeatable recipe of steps, for several phases and facets, which may need milestones first."""

    id: str
    title: str = Field(max_length=200)
    description: str = Field(default="", max_length=2000)
    phaseIds: list[str] = Field(default_factory=list)
    milestoneIds: list[str] = Field(default_factory=list)  # the milestones it is placed in
    facets: list[Facet] = Field(default_factory=list)
    requiredMilestoneIds: list[str] = Field(default_factory=list)
    groups: list[StepGroup] = Field(default_factory=list)
    links: list[ProcessLink] = Field(default_factory=list)

    @model_validator(mode="after")
    def _check(self) -> "Process":
        if any(link.otherId == self.id for link in self.links):
            raise ValueError("a process cannot be linked to itself")
        return self


class Exercise(BaseModel):
    """A writing drill: a prompt, a length, how often it is suggested and how often it has been done."""

    id: str
    title: str = Field(max_length=200)
    description: str = Field(default="", max_length=2000)  # the prompt
    durationMinutes: int = Field(default=15, ge=1, le=24 * 60)
    facets: list[Facet] = Field(default_factory=list)
    phaseIds: list[str] = Field(default_factory=list)
    milestoneIds: list[str] = Field(default_factory=list)
    perWeek: Optional[int] = Field(default=None, ge=1, le=21)
    timesDone: int = Field(default=0, ge=0)
    lastDone: Optional[str] = None


PassGoalKind = Literal["flags", "words", "read"]


class PassGoal(BaseModel):
    """A goal of a revision pass: resolve the flags of its kinds, change the project's word count (`words`: negative to cut that many, positive
    to add them), or read every chapter once (in the Preview, while it runs)."""

    id: str
    kind: PassGoalKind
    words: Optional[int] = Field(default=None, ge=-10_000_000, le=10_000_000)


class RevisionPass(BaseModel):
    """A stretch of revision across the whole project: a name, a first day and an optional last one, the kinds of flag it works through and
    goals of its own. Its open flags are tasks in the Backlog; its progress is worked out from the flags, the daily totals and the reads."""

    id: str
    name: str = Field(default="", max_length=100)
    start: str
    end: Optional[str] = None
    kinds: list[FlagType] = Field(default_factory=list, max_length=7)
    goals: list[PassGoal] = Field(default_factory=list, max_length=12)
    # The desk: a pass is a named filter with a done mark for each scene. Besides `kinds`, what it looks at: the phases its notes are on (none =
    # every one), and plotlines or characters (plot node ids); `doneIds` are the outline nodes ticked off.
    phases: list[Literal["plot", "outline", "draft", "project"]] = Field(default_factory=list, max_length=4)
    plotIds: list[str] = Field(default_factory=list, max_length=200)
    doneIds: list[str] = Field(default_factory=list, max_length=20_000)


class Planner(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    timelineStart: Optional[str] = None
    timelineEnd: Optional[str] = None
    goals: list[Goal] = Field(default_factory=list)
    shifts: list[Shift] = Field(default_factory=list)
    routines: list[Routine] = Field(default_factory=list)
    items: list[PlanItem] = Field(default_factory=list)
    checklists: list[Checklist] = Field(default_factory=list, max_length=200)
    templates: list[ShiftTemplate] = Field(default_factory=list)
    restDays: list[RestRange] = Field(default_factory=list)
    reminderLeadMinutes: Optional[int] = Field(default=None, ge=0, le=240)
    # What the project is made of: the phases that build to its results, the milestones along them, the processes and exercises it uses.
    phases: list[Phase] = Field(default_factory=list)
    milestones: list[Milestone] = Field(default_factory=list)
    processes: list[Process] = Field(default_factory=list)
    exercises: list[Exercise] = Field(default_factory=list)
    # The recipes for phases that come round.
    phaseKinds: list[PhaseKind] = Field(default_factory=list)
    # The revision passes (WUI v1): each across every book and chapter of the project.
    passes: list[RevisionPass] = Field(default_factory=list, max_length=50)


# ---------------------------------------------------------------------------
# ProjectFile: the single on-disk file a project is stored as (project.json),
# consolidating what used to be ~10 separate shard files (index, outline,
# plot, per-chapter drafts, per-chapter revisions, outline/plot history,
# activity, schedule, scrap) into one. Every field reuses an existing
# per-section model unchanged -- this is purely a container.
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Maps (the setting): a map is a grid of terrain cells (painted, run-length encoded) with layers; maps nest (a place on a map opens a child map).
# Like every section, a bad value is cut or repaired, never refused, so one odd map cannot take the project's other maps down with it.
# ---------------------------------------------------------------------------

# The most squares a side of a map (ST4; it was 512): the Setting element's own map is this size.
MAP_MAX_SIDE = 2400
MAP_MAX_TERRAINS = 64
MAP_MAX_LAYERS = 30
MAP_MAX_PER_PROJECT = 500
MapKind = Literal["world", "town", "interior"]
MapLayerKind = Literal["terrain", "shapes", "symbols", "labels", "notes"]
_MAP_HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")

# The terrain a new map starts with, by kind (the first is what a new map is filled with). Copied into the map, so a map keeps its own palette.
MAP_TERRAIN_SETS: dict[str, list[tuple[str, str, str]]] = {
    "world": [
        ("ocean", "Ocean", "#3b6ea5"), ("plains", "Plains", "#a8c66c"), ("forest", "Forest", "#4f8a4a"), ("hills", "Hills", "#c9a36a"),
        ("mountains", "Mountains", "#8a8f98"), ("desert", "Desert", "#e3c77a"), ("snow", "Snow", "#eef3f7"), ("swamp", "Swamp", "#5f7d62"),
    ],
    "town": [("ground", "Ground", "#d8cfb4"), ("road", "Road", "#8a8076"), ("building", "Building", "#b5654a"), ("park", "Park", "#7fb069"), ("water", "Water", "#4a86b8")],
    "interior": [("void", "Outside", "#2a2330"), ("floor", "Floor", "#d9c8a8"), ("wall", "Wall", "#5a4a42"), ("door", "Door", "#9a6a3a"), ("water", "Water", "#4a86b8")],
}
# The layers a new map starts with, bottom to top. The layer of the kind `terrain` holds the biome shapes (it was the painted cells before maps had levels).
MAP_DEFAULT_LAYERS: list[tuple[str, str, str]] = [
    ("terrain", "Biomes", "terrain"), ("shapes", "Regions and lines", "shapes"), ("symbols", "Markers", "symbols"), ("labels", "Labels", "labels"), ("notes", "Notes", "notes"),
]

# The levels of a map (MapLevel, MAP_LEVELS) are defined with the plot's kinds, above: a place of Setting is at one.
LEVEL_OF_KIND: dict[str, str] = {"world": "planetary", "town": "local", "interior": "interior"}
MapUnits = Literal["metric", "imperial", "custom"]
METRES_PER_FOOT = 0.3048


class _LevelDefaults(BaseModel):
    kind: str
    base: str
    baseHeight: float
    # The height that reads lightest (and the depth that reads darkest), in metres; 0 = the level is not shaded by height.
    heightRange: float
    metric: tuple[float, str]
    imperial: tuple[float, str]


# What a new map of each level starts with (the frontend's mapLevels.ts holds the same table). Heights are in metres here; a map in imperial units keeps feet.
# The size, in cells, a new map of each level is made at (the frontend's mapLevels.ts sizes): the smallest of its level's range (ST4), held to the map it is
# inside. A square of it is as large as the level's new maps covered the same ground before ST4 (a planetary map about 12,800 km across), until the
# outline drawn for it says otherwise (ST5).
MAP_LEVEL_SIZES: dict[str, tuple[int, int]] = {
    "dimensional": (1200, 1200), "intergalactic": (1200, 1200), "galactic": (1200, 1200), "planetary": (1200, 600), "continental": (800, 600),
    "national": (800, 600), "regional": (400, 300), "local": (400, 300), "architectural": (100, 75), "interior": (60, 45),
}
# The squares a side (the longer side) each level's map is offered (setting-timeline-v1.md, Grid sizes). A map made before keeps its size; no map is
# made larger than the map it is inside.
MAP_LEVEL_RANGES: dict[str, tuple[int, int]] = {
    "dimensional": (1200, 2400), "intergalactic": (1200, 2400), "galactic": (1200, 2400), "planetary": (1200, 2400), "continental": (800, 1200),
    "national": (800, 1200), "regional": (400, 800), "local": (400, 800), "architectural": (1, 400), "interior": (1, 400),
}


def held_to(width: int, height: int, cap: int) -> tuple[int, int]:
    """A map's size held to a number of squares a side (its longer side at most `cap`, the shape kept)."""
    longer = max(width, height)
    if longer <= cap:
        return width, height
    k = cap / longer
    return max(1, round(width * k)), max(1, round(height * k))


MAP_LEVEL_DEFAULTS: dict[str, _LevelDefaults] = {
    "dimensional": _LevelDefaults(kind="world", base="space", baseHeight=0, heightRange=0, metric=(5, "ly"), imperial=(5, "ly")),
    "intergalactic": _LevelDefaults(kind="world", base="space", baseHeight=0, heightRange=0, metric=(0.05, "ly"), imperial=(0.05, "ly")),
    "galactic": _LevelDefaults(kind="world", base="space", baseHeight=0, heightRange=0, metric=(0.005, "AU"), imperial=(0.005, "AU")),
    "planetary": _LevelDefaults(kind="world", base="saltwater", baseHeight=-3000, heightRange=8000, metric=(10, "km"), imperial=(6, "mi")),
    "continental": _LevelDefaults(kind="world", base="saltwater", baseHeight=-200, heightRange=6000, metric=(2, "km"), imperial=(1, "mi")),
    "national": _LevelDefaults(kind="world", base="plain", baseHeight=0, heightRange=4000, metric=(0.8, "km"), imperial=(0.5, "mi")),
    "regional": _LevelDefaults(kind="world", base="plain", baseHeight=0, heightRange=2000, metric=(300, "m"), imperial=(800, "ft")),
    "local": _LevelDefaults(kind="town", base="plain", baseHeight=0, heightRange=300, metric=(2, "m"), imperial=(5, "ft")),
    "architectural": _LevelDefaults(kind="interior", base="outside", baseHeight=0, heightRange=0, metric=(1, "m"), imperial=(3, "ft")),
    "interior": _LevelDefaults(kind="interior", base="wood", baseHeight=0, heightRange=0, metric=(0.5, "m"), imperial=(1, "ft")),
}

# ---- biomes: what colours the land (and the floors of buildings, and space). A biome's colour is how it looks at sea level; height lightens or darkens it.
# `planet` and `star` are the kinds of planet and star of the space levels: a planet's or a star's shape takes one as its biome, so it is coloured by it.
MapBiomeGroup = Literal["land", "water", "material", "space", "planet", "star"]
MAP_MAX_BIOMES = 128
MAP_MAX_PROJECT_BIOMES = 64
MAP_BIOME_HISTORY_MAX = 20
_BIOME_ID = re.compile(r"^[A-Za-z0-9_-]{1,60}$")
# The levels a biome of each group is offered on when it names none of its own.
BIOME_GROUP_LEVELS: dict[str, tuple[str, ...]] = {
    "land": ("planetary", "continental", "national", "regional", "local"),
    "water": ("planetary", "continental", "national", "regional", "local"),
    "material": ("architectural", "interior"),
    "space": ("dimensional", "intergalactic", "galactic"),
    "planet": ("galactic",),
    "star": ("intergalactic", "galactic"),
}


def biome_id_or_none(value: Any) -> Optional[str]:
    return value if isinstance(value, str) and _BIOME_ID.match(value) else None


class MapBiome(BaseModel):
    """One entry of the biome list: an id maps refer to, a name, the colour at sea level, its group and the levels it is offered on (none = the group's).
    `retired` is a biome taken out of the list after maps used it: it is no longer offered, and the maps that use it keep its colour."""

    id: str = Field(min_length=1, max_length=60)
    name: str = Field(default="", max_length=40)
    color: str = "#888888"
    group: MapBiomeGroup = "land"
    levels: list[MapLevel] = Field(default_factory=list)
    retired: bool = False

    @field_validator("id", mode="before")
    @classmethod
    def _id(cls, value: Any) -> Any:
        if biome_id_or_none(value) is None:
            raise ValueError("a biome id is letters, digits, - and _")
        return value

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return value.strip()[:40] if isinstance(value, str) else ""

    @field_validator("color", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        return value.lower() if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else "#888888"

    @field_validator("group", mode="before")
    @classmethod
    def _group(cls, value: Any) -> Any:
        return value if value in BIOME_GROUP_LEVELS else "land"

    @field_validator("levels", mode="before")
    @classmethod
    def _levels(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            if item in MAP_LEVELS and item not in out:
                out.append(item)
        return [lv for lv in MAP_LEVELS if lv in out]

    @field_validator("retired", mode="before")
    @classmethod
    def _retired(cls, value: Any) -> Any:
        return value is True


def biome_list(value: Any, limit: int) -> list[MapBiome]:
    """The biomes of a list that can be read, each id once, at most `limit`."""
    seen: set[str] = set()
    out: list[MapBiome] = []
    for item in value if isinstance(value, list) else []:
        try:
            biome = item if isinstance(item, MapBiome) else MapBiome.model_validate(item)
        except ValueError:
            continue
        if biome.id in seen:
            continue
        seen.add(biome.id)
        out.append(biome)
        if len(out) >= limit:
            break
    return out


# The admin's starter list (published as version 1 on a new install). Ids are fixed: maps refer to them.
MAP_BIOME_SEED: list[tuple[str, str, str, str, tuple[str, ...]]] = [
    ("saltwater", "Saltwater", "#2f62b0", "water", ()),
    ("freshwater", "Freshwater", "#6fb8e8", "water", ("planetary", "continental", "national", "regional", "local", "architectural", "interior")),
    ("desert", "Desert", "#d2b48c", "land", ()),
    ("plain", "Plain", "#a4c34a", "land", ()),
    ("forest", "Forest", "#3f8f3a", "land", ()),
    ("swamp", "Swamp", "#7a7a2e", "land", ()),
    ("tundra", "Tundra", "#e9eef0", "land", ()),
    ("taiga", "Taiga", "#6f8f76", "land", ()),
    ("rocky", "Rocky", "#8e8e8e", "land", ()),
    ("lava", "Lava fields", "#e3702a", "land", ()),
    ("savannah", "Savannah", "#d4a62a", "land", ()),
    ("jungle", "Jungle and rainforest", "#1f6b36", "land", ()),
    ("mangrove", "Mangrove", "#3f8a74", "land", ()),
    ("ice", "Ice and glacier", "#cfe8f2", "land", ()),
    ("beach", "Beach and sand", "#ecdcab", "land", ()),
    ("steppe", "Steppe and grassland", "#c9bd7a", "land", ()),
    ("badlands", "Badlands and canyon", "#a5583a", "land", ()),
    ("urban", "Urban and settlement", "#9e948a", "land", ()),
    ("farmland", "Farmland", "#d8c45a", "land", ()),
    ("wood", "Wood", "#b98a5a", "material", ()),
    ("stone", "Stone", "#9a948c", "material", ()),
    ("tile", "Tile", "#d9d4c7", "material", ()),
    ("marble", "Marble", "#e8e4dc", "material", ()),
    ("carpet", "Carpet", "#9c4a4a", "material", ()),
    ("dirt", "Dirt", "#9b7b55", "material", ("local", "architectural", "interior")),
    ("paving", "Paving", "#b5aea3", "material", ("local", "architectural", "interior")),
    ("grass", "Grass", "#7fae5a", "material", ()),
    ("outside", "Outside", "#4a4450", "material", ()),
    ("space", "Space", "#0f1626", "space", ()),
    # Added with the space levels (seed version 2).
    ("star_yellow", "Yellow star", "#ffd54a", "star", ()),
    ("star_red", "Red dwarf", "#ff7a4a", "star", ()),
    ("star_blue", "Blue giant", "#8fb8ff", "star", ()),
    ("star_white_dwarf", "White dwarf", "#f4f7ff", "star", ()),
    ("star_neutron", "Neutron star", "#c9e6ff", "star", ()),
    ("star_black_hole", "Black hole", "#0b0b10", "star", ()),
    ("planet_rocky", "Rocky planet", "#a08a72", "planet", ()),
    ("planet_ocean", "Ocean world", "#3a78c2", "planet", ()),
    ("planet_gas_giant", "Gas giant", "#d9a066", "planet", ()),
    ("planet_ice", "Ice world", "#cfe3ee", "planet", ()),
    ("planet_lava", "Lava world", "#d4542a", "planet", ()),
    ("planet_desert", "Desert world", "#d9b77e", "planet", ()),
    ("planet_garden", "Garden world", "#4f9a5a", "planet", ()),
]

# The starter biomes each seed version added (a catalog made before a version gets the biomes of the later ones once).
MAP_BIOME_SEED_VERSIONS: dict[int, int] = {1: 29, 2: 42}


def seed_biomes() -> list[MapBiome]:
    return [MapBiome(id=i, name=n, color=c, group=g, levels=list(lv)) for i, n, c, g, lv in MAP_BIOME_SEED]


class PublishedBiomes(BaseModel):
    version: int
    publishedAt: datetime
    biomes: list[MapBiome] = Field(default_factory=list)

    @field_validator("biomes", mode="before")
    @classmethod
    def _biomes(cls, value: Any) -> Any:
        return biome_list(value, MAP_MAX_BIOMES * 2)


class MapBiomeCatalog(BaseModel):
    """The admin's biome list (app data, map-biomes.json): a draft edited on Configuration > Maps and the published list every project draws with, with
    its earlier versions. `seedVersion` is how much of the starter list has been merged in, so a later build can add new starter biomes without undoing edits."""

    schemaVersion: int = 1
    seedVersion: int = 1
    draft: list[MapBiome] = Field(default_factory=list)
    published: Optional[PublishedBiomes] = None
    history: list[PublishedBiomes] = Field(default_factory=list)
    nextVersion: int = 1

    @field_validator("draft", mode="before")
    @classmethod
    def _draft(cls, value: Any) -> Any:
        return biome_list(value, MAP_MAX_BIOMES)


class MapBiomeDraft(BaseModel):
    biomes: list[MapBiome] = Field(default_factory=list)

    @field_validator("biomes", mode="before")
    @classmethod
    def _biomes(cls, value: Any) -> Any:
        return biome_list(value, MAP_MAX_BIOMES)


class MapBase(BaseModel):
    """What lies under every biome shape of a map: a biome and its height (in the map's height unit: metres, or feet for imperial maps)."""

    biome: str = "saltwater"
    height: float = 0.0

    @field_validator("biome", mode="before")
    @classmethod
    def _biome(cls, value: Any) -> Any:
        return biome_id_or_none(value) or "saltwater"

    @field_validator("height", mode="before")
    @classmethod
    def _height(cls, value: Any) -> Any:
        return _finite(value, 0.0, -100000.0, 100000.0)


class MapTerrain(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    name: str = Field(default="", max_length=40)
    color: str = "#888888"
    builtIn: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def _cut_name(cls, value: Any) -> Any:
        return value.strip()[:40] if isinstance(value, str) else ""

    @field_validator("color", mode="before")
    @classmethod
    def _color_or_grey(cls, value: Any) -> Any:
        return value if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else "#888888"


class MapLayer(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    name: str = Field(default="", max_length=40)
    kind: MapLayerKind = "shapes"
    visible: bool = True
    locked: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def _cut_layer_name(cls, value: Any) -> Any:
        return value.strip()[:40] if isinstance(value, str) else ""


def repair_map_runs(runs: Any, total: int, terrains: int) -> list[int]:
    """The painted cells as run pairs [terrain index, count, ...] that cover exactly `total` cells: a bad pair is dropped, an index past the palette
    becomes the first terrain, a surplus is cut and a shortfall is filled with the first terrain; neighbouring runs of one terrain are joined."""
    pairs: list[tuple[int, int]] = []
    left = total
    items = runs if isinstance(runs, list) else []
    for i in range(0, len(items) - 1, 2):
        value, count = items[i], items[i + 1]
        if not (isinstance(value, int) and isinstance(count, int)) or isinstance(value, bool) or isinstance(count, bool) or count < 1 or value < 0:
            continue
        count = min(count, left)
        if count < 1:
            break
        pairs.append((value if 0 <= value < terrains else 0, count))
        left -= count
    if left > 0:
        pairs.append((0, left))
    out: list[int] = []
    for value, count in pairs:
        if out and out[-2] == value:
            out[-1] += count
        else:
            out.extend((value, count))
    return out


MAP_MAX_SYMBOLS = 5000
MAP_MAX_PLACE_MAPS = 20
MAP_MAX_LABELS = 1000
MapThemeName = Literal["parchment", "modern", "night", "blueprint"]


def _finite(value: Any, default: float, low: float, high: float) -> float:
    """A number held to a range; anything that is not a finite number is the default."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or value in (float("inf"), float("-inf")):
        return default
    return min(high, max(low, float(value)))


class MapSymbol(BaseModel):
    """A stamp on a map (a town, a tree, a door ...): `kind` names a symbol of the front end's library, `x` and `y` are its centre in cells."""

    id: str = Field(min_length=1, max_length=40)
    layerId: str = Field(min_length=1, max_length=40)
    kind: str = Field(min_length=1, max_length=40)
    x: float = 0.0
    y: float = 0.0
    # How many cells wide it is drawn.
    size: float = 2.0
    # Its own colour (#rrggbb); none = the map theme's symbol colour.
    color: Optional[str] = None
    # A symbol with a name is a place: a scene's location can be it, and `mapIds` are the maps that open from it (a town's map, the floors of a building).
    name: str = Field(default="", max_length=80)
    mapIds: list[str] = Field(default_factory=list)

    @field_validator("x", "y", mode="before")
    @classmethod
    def _coordinate(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)

    @field_validator("size", mode="before")
    @classmethod
    def _size(cls, value: Any) -> Any:
        return _finite(value, 2.0, 0.25, 16.0)

    @field_validator("color", mode="before")
    @classmethod
    def _color_or_none(cls, value: Any) -> Any:
        return value if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else None

    @field_validator("name", mode="before")
    @classmethod
    def _cut_name(cls, value: Any) -> Any:
        return value.strip()[:80] if isinstance(value, str) else ""

    @field_validator("mapIds", mode="before")
    @classmethod
    def _map_ids(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            if isinstance(item, str) and 0 < len(item) <= 80 and item not in out:
                out.append(item)
        return out[:MAP_MAX_PLACE_MAPS]


class MapLabel(BaseModel):
    """A line of text on a map, centred on `x`, `y` (cells); `size` is its height in cells."""

    id: str = Field(min_length=1, max_length=40)
    layerId: str = Field(min_length=1, max_length=40)
    text: str = Field(default="", max_length=120)
    x: float = 0.0
    y: float = 0.0
    size: float = 1.0

    @field_validator("text", mode="before")
    @classmethod
    def _cut_text(cls, value: Any) -> Any:
        return value.strip()[:120] if isinstance(value, str) else ""

    @field_validator("x", "y", mode="before")
    @classmethod
    def _coordinate(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)

    @field_validator("size", mode="before")
    @classmethod
    def _size(cls, value: Any) -> Any:
        return _finite(value, 1.0, 0.25, 16.0)


MAP_MAX_SHAPES = 2000
MAP_MAX_BIOME_SHAPES = 2000
# Markers (regions drawn with a halo: the castles, trees and stars that were symbols) have a count of their own.
MAP_MAX_MARKERS = 5000
MAP_MAX_SHAPE_POINTS = 500
MAP_MAX_HOLES = 64
MAP_MAX_ROUGH = 100
# An orbit is the path a planet or a moon goes round on (an ellipse, `ellipse`; no points), on a space map.
MapShapeType = Literal["line", "region", "biome", "orbit"]
# `halo` draws no line: a ring in the map's halo colour round the shape, so a marker reads over any land.
# `canyon` and `bridge` (ST5): a gorge cut into the land, and a bridge over water or a gorge.
MapLineStyle = Literal["solid", "dashed", "dotted", "road", "wall", "fence", "halo", "canyon", "bridge"]
MAP_LINE_STYLES = ("solid", "dashed", "dotted", "road", "wall", "fence", "halo", "canyon", "bridge")
# `glow` is a soft light inside the region's edge (a nebula, a territory of space).
MapPattern = Literal["solid", "hatch", "cross", "dots", "glow"]
MapHeightMode = Literal["none", "raise", "lower", "set"]
# How a biome shape's height change spreads over it: plateau (flat, a ramp `slope` cells wide at its edge), hill (a smooth rise over `slope` cells, or
# the whole shape), peak (rising straight to its deepest point) or basin (steep at the edge, flat in the middle).
MapProfile = Literal["plateau", "hill", "peak", "basin"]
MAP_PROFILES = ("plateau", "hill", "peak", "basin")
MAP_MAX_SLOPE = 64.0
# A region that is a political area: drawn as a border and a name over the land, and filled in its own colour in the Nations view.
MapPolitical = Literal["nation", "state", "municipality"]
# The height that reads lightest (the same depth reads darkest), at most.
MAP_MAX_HEIGHT_RANGE = 100000.0
_SHAPE_MIN_POINTS = {"line": 2, "region": 3, "biome": 3, "orbit": 0}
MAP_MAX_ORBIT_TURN = 180.0
# Doors, windows and arches in a wall (a line drawn as a wall), and the floors of a building.
MapOpeningKind = Literal["door", "window", "arch", "gate", "secret"]
MAP_OPENING_KINDS = ("door", "window", "arch", "gate", "secret")
MAP_MAX_OPENINGS = 64
MAP_OPENING_WIDTH = (0.25, 8.0)
MAP_FLOOR_RANGE = (-3, 20)
# How an opening is (ST6): open, closed, locked, or bricked up (the wall goes on over it).
MapOpeningState = Literal["open", "closed", "locked", "bricked"]
MAP_OPENING_STATES = ("open", "closed", "locked", "bricked")
MAP_MAX_OPENING_CHANGES = 50
# What a wall is built of (ST6; the admin's own wall kinds come in ST11), its height (in the map's height unit) and a room's wall thickness (cells).
MAP_WALL_MATERIALS = ("stone", "brick", "timber", "plaster", "iron")
MAP_WALL_HEIGHT = (0.0, 1000.0)
MAP_WALL_THICKNESS = (0.05, 4.0)
# ST7: how fast a river runs along a stretch of it (still water to falls), its widths at its source and its mouth (cells), and its speed (km/h).
MapRiverPace = Literal["still", "slow", "steady", "fast", "rapids", "falls"]
MAP_RIVER_PACES = ("still", "slow", "steady", "fast", "rapids", "falls")
MAP_RIVER_WIDTH = (0.01, 60.0)
MAP_RIVER_SPEED = (0.0, 200.0)
MAP_MAX_RIVER_STRETCHES = 30
# ST7: a lake's water level (in the map's height unit).
MAP_LAKE_LEVEL = (-100000.0, 100000.0)
# ST7: what a road is laid with, and what is at a crossing of a river (a bridge unless changed).
MapRoadSurface = Literal["paved", "cobbled", "gravel", "dirt", "trail"]
MAP_ROAD_SURFACES = ("paved", "cobbled", "gravel", "dirt", "trail")
MapCrossingKind = Literal["bridge", "ford", "ferry", "none"]
MAP_CROSSING_KINDS = ("bridge", "ford", "ferry", "none")
MAP_MAX_ROAD_CROSSINGS = 100
# ST8: a contour's or a spot height's height, and a map's contour step (both in the map's height unit).
MAP_CONTOUR_HEIGHT = (-100000.0, 100000.0)
MAP_HEIGHT_STEP = (0.01, 100000.0)


class MapOpeningChange(AtTime):
    """An opening's state from a point of the story on (ST6; `at` is an outline chapter or scene, as a place's changes are; or a moment, `time`, ST10)."""

    id: str = Field(min_length=1, max_length=40)
    at: str = Field(default="", max_length=80)
    state: MapOpeningState = "closed"

    @model_validator(mode="after")
    def _somewhen(self) -> "Any":
        # A change is at a point of the story or at a moment (ST10): one at neither is dropped.
        if not self.at and self.time is None:
            raise ValueError("a change is at a point of the story or a moment")
        return self

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        return value.strip()[:80] if isinstance(value, str) else value

    @field_validator("state", mode="before")
    @classmethod
    def _state(cls, value: Any) -> Any:
        return value if value in MAP_OPENING_STATES else "closed"


class MapWall(BaseModel):
    """The walls of a room (a closed shape whose edges are walls, ST6), of a wall line, or a thick wall shape: what they are built of, how high, and for a
    room how thick (a wall line's thickness is its width)."""

    material: str = "stone"
    height: float = 3.0
    thickness: float = 0.25

    @field_validator("material", mode="before")
    @classmethod
    def _material(cls, value: Any) -> Any:
        return value if value in MAP_WALL_MATERIALS else "stone"

    @field_validator("height", mode="before")
    @classmethod
    def _height(cls, value: Any) -> Any:
        return _finite(value, 3.0, *MAP_WALL_HEIGHT)

    @field_validator("thickness", mode="before")
    @classmethod
    def _thickness(cls, value: Any) -> Any:
        return _finite(value, 0.25, *MAP_WALL_THICKNESS)


class MapRiverStretch(BaseModel):
    """A stretch of a river (ST7): from `start` to `end` along it (fractions of its length from its source, 0-1; a waterfall can be a single point),
    how fast it runs there, and its speed in km/h (none = not given)."""

    id: str = Field(min_length=1, max_length=40)
    start: float = 0.0
    end: float = 1.0
    pace: MapRiverPace = "steady"
    speed: Optional[float] = None

    @field_validator("start", "end", mode="before")
    @classmethod
    def _along(cls, value: Any) -> Any:
        return _finite(value, 0.0, 0.0, 1.0)

    @field_validator("pace", mode="before")
    @classmethod
    def _pace(cls, value: Any) -> Any:
        return value if value in MAP_RIVER_PACES else "steady"

    @field_validator("speed", mode="before")
    @classmethod
    def _speed(cls, value: Any) -> Any:
        return None if value is None else _finite(value, 0.0, *MAP_RIVER_SPEED)

    @model_validator(mode="after")
    def _in_order(self) -> "MapRiverStretch":
        if self.end < self.start:
            self.start, self.end = self.end, self.start
        return self

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if isinstance(data, dict) and data.get("speed") is None:
            data.pop("speed", None)
        return data


class MapRiver(BaseModel):
    """A line that is a river (ST7): it flows from its first point (its source) to its last (its mouth), as wide as `source` there and `mouth` at the
    end (cells), drawn as a tapering line or, `ribbon`, a ribbon with banks; and its stretches, each running at its own pace."""

    source: float = 0.15
    mouth: float = 0.35
    ribbon: bool = False
    stretches: list[MapRiverStretch] = Field(default_factory=list)

    @field_validator("source", "mouth", mode="before")
    @classmethod
    def _width(cls, value: Any) -> Any:
        return _finite(value, 0.25, *MAP_RIVER_WIDTH)

    @field_validator("ribbon", mode="before")
    @classmethod
    def _ribbon(cls, value: Any) -> Any:
        return value if isinstance(value, bool) else False

    @field_validator("stretches", mode="before")
    @classmethod
    def _stretches(cls, value: Any) -> Any:
        out: list[MapRiverStretch] = []
        seen: set[str] = set()
        for item in _valid_items(value, MapRiverStretch):
            if item.id not in seen:
                seen.add(item.id)
                out.append(item)
            if len(out) >= MAP_MAX_RIVER_STRETCHES:
                break
        return sorted(out, key=lambda s: (s.start, s.end))

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if isinstance(data, dict):
            if not data.get("ribbon"):
                data.pop("ribbon", None)
            if not data.get("stretches"):
                data.pop("stretches", None)
        return data


class MapLake(BaseModel):
    """A water shape that fills a hollow of the land (ST7): its water `level` (in the map's height unit), and the point it was filled from (cells), so
    a new level fills the same hollow again."""

    level: float = 0.0
    x: float = 0.0
    y: float = 0.0

    @field_validator("level", mode="before")
    @classmethod
    def _level(cls, value: Any) -> Any:
        return _finite(value, 0.0, *MAP_LAKE_LEVEL)

    @field_validator("x", "y", mode="before")
    @classmethod
    def _point(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)


class MapRoadCrossing(BaseModel):
    """What is at a road's `n`th crossing (along the road, from its first point) of the river `river` (a shape's id; `up:` and the id for a river this
    map takes from the map above), when it is not a bridge (ST7)."""

    river: str = Field(min_length=1, max_length=80)
    n: int = 0
    kind: MapCrossingKind = "bridge"

    @field_validator("n", mode="before")
    @classmethod
    def _n(cls, value: Any) -> Any:
        return int(round(_finite(value, 0.0, 0.0, 999.0)))

    @field_validator("kind", mode="before")
    @classmethod
    def _kind(cls, value: Any) -> Any:
        return value if value in MAP_CROSSING_KINDS else "bridge"


class MapRoad(BaseModel):
    """A line that is a road or a trail (ST7): what it is laid with, and what is at its crossings of rivers that are not bridges."""

    surface: MapRoadSurface = "paved"
    crossings: list[MapRoadCrossing] = Field(default_factory=list)

    @field_validator("surface", mode="before")
    @classmethod
    def _surface(cls, value: Any) -> Any:
        return value if value in MAP_ROAD_SURFACES else "paved"

    @field_validator("crossings", mode="before")
    @classmethod
    def _crossings(cls, value: Any) -> Any:
        out: list[MapRoadCrossing] = []
        seen: set[tuple[str, int]] = set()
        for item in _valid_items(value, MapRoadCrossing):
            key = (item.river, item.n)
            # A bridge is what a crossing is when nothing is said of it.
            if key in seen or item.kind == "bridge":
                continue
            seen.add(key)
            out.append(item)
            if len(out) >= MAP_MAX_ROAD_CROSSINGS:
                break
        return out

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if isinstance(data, dict) and not data.get("crossings"):
            data.pop("crossings", None)
        return data


class MapContour(BaseModel):
    """A contour shape (ST8): a closed biome shape with no biome whose outline is a line of the land at `height` (in the map's height unit); the land
    between contours and spot heights is smoothed. A spot height (`spot`) is a small shape whose middle is a point of the land at that height."""

    height: float = 0.0
    spot: bool = False

    @field_validator("height", mode="before")
    @classmethod
    def _height(cls, value: Any) -> Any:
        return _finite(value, 0.0, *MAP_CONTOUR_HEIGHT)

    @field_validator("spot", mode="before")
    @classmethod
    def _spot(cls, value: Any) -> Any:
        return value if isinstance(value, bool) else False

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if isinstance(data, dict) and not data.get("spot"):
            data.pop("spot", None)
        return data


class MapOpening(BaseModel):
    """A door, a window, an arch, a gate or a secret door in a wall (a wall line, or a room's edge, ST6): on piece `seg` of the shape (from point `seg`
    to the next), at `t` along it (0-1, its middle), `width` cells wide. A door swings to one side of the wall or, `flip`, the other. ST6: its `state`
    from the start of the story and its `changes` from points of the story on, and the map it opens (`mapId`: a cellar, another building)."""

    id: str = Field(min_length=1, max_length=40)
    seg: int = 0
    t: float = 0.5
    width: float = 1.0
    kind: MapOpeningKind = "door"
    flip: bool = False
    state: MapOpeningState = "closed"
    changes: list[MapOpeningChange] = Field(default_factory=list)
    mapId: Optional[str] = Field(default=None, max_length=80)

    @field_validator("state", mode="before")
    @classmethod
    def _opening_state(cls, value: Any) -> Any:
        return value if value in MAP_OPENING_STATES else "closed"

    @field_validator("changes", mode="before")
    @classmethod
    def _changes(cls, value: Any) -> Any:
        out: list[MapOpeningChange] = []
        seen: set[str] = set()
        for item in _valid_items(value, MapOpeningChange):
            if item.id not in seen:
                seen.add(item.id)
                out.append(item)
            if len(out) >= MAP_MAX_OPENING_CHANGES:
                break
        return out

    @field_validator("mapId", mode="before")
    @classmethod
    def _map_id(cls, value: Any) -> Any:
        return value if isinstance(value, str) and 0 < len(value) <= 80 else None

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        """An opening as it was before ST6 is written as before (no state, changes nor map when it has none of them)."""
        data = handler(self)
        if isinstance(data, dict):
            if data.get("state") == "closed":
                data.pop("state", None)
            if not data.get("changes"):
                data.pop("changes", None)
            if data.get("mapId") is None:
                data.pop("mapId", None)
        return data

    @field_validator("seg", mode="before")
    @classmethod
    def _seg(cls, value: Any) -> Any:
        return int(_finite(value, 0.0, 0.0, float(MAP_MAX_SHAPE_POINTS)))

    @field_validator("t", mode="before")
    @classmethod
    def _t(cls, value: Any) -> Any:
        return _finite(value, 0.5, 0.0, 1.0)

    @field_validator("width", mode="before")
    @classmethod
    def _width(cls, value: Any) -> Any:
        return _finite(value, 1.0, *MAP_OPENING_WIDTH)

    @field_validator("kind", mode="before")
    @classmethod
    def _kind(cls, value: Any) -> Any:
        return value if value in MAP_OPENING_KINDS else "door"

    @field_validator("flip", mode="before")
    @classmethod
    def _flip(cls, value: Any) -> Any:
        return value is True


class MapFloor(BaseModel):
    """A floor of a building: a map inside a building's map (architectural), its place among the floors (-3 to 20; 0 is the ground floor, below it the
    basements) and its own name (none: from its place)."""

    order: int = 0
    name: str = Field(default="", max_length=40)

    @field_validator("order", mode="before")
    @classmethod
    def _order(cls, value: Any) -> Any:
        return int(round(_finite(value, 0.0, float(MAP_FLOOR_RANGE[0]), float(MAP_FLOOR_RANGE[1]))))

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return value.strip()[:40] if isinstance(value, str) else ""


class MapEllipse(BaseModel):
    """The path of an orbit: its centre and its two radii in cells, turned by `turn` degrees (clockwise) about the centre."""

    cx: float = 0.0
    cy: float = 0.0
    rx: float = 4.0
    ry: float = 4.0
    turn: float = 0.0

    @field_validator("cx", "cy", mode="before")
    @classmethod
    def _centre(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)

    @field_validator("rx", "ry", mode="before")
    @classmethod
    def _radius(cls, value: Any) -> Any:
        return _finite(value, 4.0, 0.1, 100000.0)

    @field_validator("turn", mode="before")
    @classmethod
    def _turn(cls, value: Any) -> Any:
        return _finite(value, 0.0, -MAP_MAX_ORBIT_TURN, MAP_MAX_ORBIT_TURN)


class MapOrbitRef(BaseModel):
    """Where a planet or a moon is on an orbit: the orbit's id and the angle along it (degrees, 0 = the orbit's own right, clockwise)."""

    id: str = Field(min_length=1, max_length=40)
    angle: float = 0.0

    @field_validator("angle", mode="before")
    @classmethod
    def _angle(cls, value: Any) -> Any:
        return _finite(value, 0.0, -100000.0, 100000.0) % 360.0


class MapShapePoint(BaseModel):
    """A point of a line or the outline of a region, in cells. A smooth point is a curve through it: `hx`, `hy` is the handle (where the curve leaves it,
    relative to the point; the curve arrives on the opposite side), or none for the handle the neighbouring points make."""

    x: float = 0.0
    y: float = 0.0
    smooth: bool = False
    hx: Optional[float] = None
    hy: Optional[float] = None
    # A weld (ST4b): the points of any shapes that share this id are one point, moved together; a run of them is a piece two shapes share.
    weld: Optional[str] = Field(default=None, max_length=40)

    @field_validator("x", "y", mode="before")
    @classmethod
    def _coordinate(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)

    @field_validator("weld", mode="before")
    @classmethod
    def _weld(cls, value: Any) -> Any:
        return value.strip()[:40] or None if isinstance(value, str) else None

    @field_validator("smooth", mode="before")
    @classmethod
    def _smooth_flag(cls, value: Any) -> Any:
        return value if isinstance(value, bool) else False

    @field_validator("hx", "hy", mode="before")
    @classmethod
    def _handle(cls, value: Any) -> Any:
        return None if value is None else _finite(value, 0.0, -1000.0, 1000.0)

    @model_validator(mode="after")
    def _both_or_neither(self) -> "MapShapePoint":
        if self.hx is None or self.hy is None:
            self.hx = self.hy = None
        return self

    @model_serializer(mode="wrap")
    def _lean(self, handler: SerializerFunctionWrapHandler) -> Any:
        """A point that is not welded is written as before welds (no `weld`): maps hold many points."""
        data = handler(self)
        if isinstance(data, dict) and data.get("weld") is None:
            data.pop("weld", None)
        return data


class MapFrame(BaseModel):
    """Where a place's map sits on the map it is inside (ST5): its square (0, 0) is at (x, y) there, and one of its squares is `scale` squares
    there. Pinned when the place's map gets its outline (fitted into the outline's bounds), so reshaping the outline later moves its edge, not what is
    drawn inside; `parent` is the map it was pinned on (another parent: pinned again)."""

    parent: str = Field(min_length=1, max_length=80)
    x: float = 0.0
    y: float = 0.0
    scale: float = 1.0

    @field_validator("x", "y", mode="before")
    @classmethod
    def _place(cls, value: Any) -> Any:
        return _finite(value, 0.0, -100000.0, 100000.0)

    @field_validator("scale", mode="before")
    @classmethod
    def _scale(cls, value: Any) -> Any:
        return _finite(value, 1.0, 1e-6, 100000.0)


class MapMirror(BaseModel):
    """A shape's line of symmetry (ST4b): through (x, y), in cells, at `angle` degrees (0 runs across, 90 down; kept 0 up to 180). An edit of one side is
    made on the other too."""

    x: float = 0.0
    y: float = 0.0
    angle: float = 90.0

    @field_validator("x", "y", mode="before")
    @classmethod
    def _place(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)

    @field_validator("angle", mode="before")
    @classmethod
    def _angle(cls, value: Any) -> Any:
        return round(_finite(value, 90.0, -100000.0, 100000.0) % 180.0, 3)


MAP_MAX_CHANGES = 50
MapPlaceState = Literal["built", "changed", "ruined", "gone"]
MAP_TRAVEL_MODES = ("foot", "cart", "horse", "ship")


class MapRoute(BaseModel):
    """A line that is a route (WUI slice M4): the ids of the places (shapes of the map) at its ends ("" = none) and the ways it can be travelled."""

    start: str = Field(default="", max_length=40)
    end: str = Field(default="", max_length=40)
    modes: list[str] = Field(default_factory=lambda: ["foot", "cart", "horse"])

    @field_validator("start", "end", mode="before")
    @classmethod
    def _end(cls, value: Any) -> Any:
        return value.strip()[:40] if isinstance(value, str) else ""

    @field_validator("modes", mode="before")
    @classmethod
    def _modes(cls, value: Any) -> Any:
        listed = [m for m in value if m in MAP_TRAVEL_MODES] if isinstance(value, list) else []
        # In the order of the ways, each once; a route keeps one.
        out = [m for m in MAP_TRAVEL_MODES if m in listed]
        return out or ["foot"]


class MapTravel(BaseModel):
    """How far each way of travel goes in a day, in the map's unit, beside the day's travel on foot (`pace`); none = about so many times a walker's."""

    cart: Optional[float] = None
    horse: Optional[float] = None
    ship: Optional[float] = None

    @field_validator("cart", "horse", "ship", mode="before")
    @classmethod
    def _speed(cls, value: Any) -> Any:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
            return None
        return min(float(value), 1_000_000.0)


class MapPlaceChange(AtTime):
    """A change of a place at a point of the story (WUI slice M3; `at` is an outline chapter or scene): built there (not there before it), changed (`points`,
    its shape from then on; none = as before), ruined or gone, with a few words. ST10: or at a moment (`time`); a place's span is its outline's changes
    `span-start` (built) and `span-end` (gone), kept by setting_places.py."""

    id: str = Field(min_length=1, max_length=40)
    at: str = Field(default="", max_length=80)
    state: MapPlaceState = "changed"
    note: str = Field(default="", max_length=200)
    points: list[MapShapePoint] = Field(default_factory=list)

    @model_validator(mode="after")
    def _somewhen(self) -> "Any":
        # A change is at a point of the story or at a moment (ST10): one at neither is dropped.
        if not self.at and self.time is None:
            raise ValueError("a change is at a point of the story or a moment")
        return self

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        return value.strip()[:80] if isinstance(value, str) else value

    @field_validator("state", mode="before")
    @classmethod
    def _state(cls, value: Any) -> Any:
        return value if value in ("built", "changed", "ruined", "gone") else "changed"

    @field_validator("note", mode="before")
    @classmethod
    def _note(cls, value: Any) -> Any:
        return value.strip()[:200] if isinstance(value, str) else ""

    @field_validator("points", mode="before")
    @classmethod
    def _points(cls, value: Any) -> Any:
        points = _valid_items(value, MapShapePoint)[:MAP_MAX_SHAPE_POINTS]
        return points if len(points) >= 2 else []


class MapShape(BaseModel):
    """A line (a river, a road, a border, a wall, a fence), a region (a closed outline, filled, drawn over the land) or a biome shape (a closed outline
    on the biomes layer: the land itself, coloured by its biome and lifted or sunk by its height). A region or a biome shape with a name is a place."""

    id: str = Field(min_length=1, max_length=40)
    layerId: str = Field(min_length=1, max_length=40)
    type: MapShapeType
    points: list[MapShapePoint] = Field(default_factory=list)
    # How the line, or the outline of a region, is drawn: its style, its colour (#rrggbb; none = the map look's ink) and how wide, in cells.
    style: MapLineStyle = "solid"
    color: Optional[str] = None
    width: float = 0.25
    # A region's fill: its colour (none = the line colour), how solid it is (0-1) and a pattern over it.
    fill: Optional[str] = None
    opacity: float = 0.35
    pattern: MapPattern = "solid"
    # A biome shape's biome (an id of the biome list; none = it keeps the biome under it and only changes the height), and what it does to the height
    # under it: nothing, raise or lower it by `height`, or set it to `height` (in the map's height unit).
    biome: Optional[str] = None
    heightMode: MapHeightMode = "none"
    height: float = 0.0
    # How the height change spreads over the shape, and how far in from its edge the slope reaches, in cells (0 = the whole shape for a hill).
    profile: MapProfile = "plateau"
    slope: float = 0.0
    # A region that is a nation, a state or province, or a municipality (none = an ordinary region).
    political: Optional[MapPolitical] = None
    # A region or biome shape with a name is a place: a scene's location can be it, and `mapIds` are the maps that open from it.
    name: str = Field(default="", max_length=80)
    mapIds: list[str] = Field(default_factory=list)
    # The map whose outline this shape is (ST3): a place's outline is a shape on its parent's map, one for each place (setting_places.py).
    outlineOf: Optional[str] = Field(default=None, max_length=80)
    # More rings of a closed shape, filled with its outline by the even-odd rule: a ring inside is a hole, a ring apart another piece.
    holes: list[list[MapShapePoint]] = Field(default_factory=list)
    # Its line of symmetry (ST4b; none = not symmetric): each side is the mirror image of the other.
    mirror: Optional[MapMirror] = None
    # A line drawn on a place's map that refines one it takes from the map above (ST5: that line's id there), which is then not drawn here.
    refines: Optional[str] = Field(default=None, max_length=80)
    # How rough its edge is drawn (0-100: a seeded wobble of the outline), and the seed.
    rough: int = 0
    seed: int = 0
    # The library shape it was placed from ("marker:castle", "land:island" ...; none = drawn by hand).
    kind: Optional[str] = None
    # An orbit's path (orbits only), and, for a planet or a moon, the orbit it goes round on and where on it (none = not on one).
    ellipse: Optional[MapEllipse] = None
    orbit: Optional[MapOrbitRef] = None
    # A wall's doors, windows and arches, each on one piece of it: on a line, or (ST6) on a room's edge.
    openings: list[MapOpening] = Field(default_factory=list)
    # ST6: a room's walls (a closed shape whose edges are walls), a wall line's material and height, or a thick wall shape's (a closed shape drawn as wall).
    wall: Optional[MapWall] = None
    # ST6: how far below the surface it lies, in the map's height unit (0 = on it): a tunnel or a cave on the map below a map, or a road or a river
    # drawn under the land; tunnels at different depths can cross.
    depth: float = 0.0
    # ST7: a line that is a river (its widths, how it is drawn, its stretches), or a road (its surface, its crossings); a water shape that fills a hollow.
    river: Optional[MapRiver] = None
    road: Optional[MapRoad] = None
    lake: Optional[MapLake] = None
    # ST8: a contour shape or a spot height (a biome shape with no biome): its height.
    contour: Optional[MapContour] = None
    # Its changes over the story (M3), each from a point of the story; a change that does not read is dropped.
    history: list[MapPlaceChange] = Field(default_factory=list)
    # A line that is a route (M4); none for any other shape.
    route: Optional[MapRoute] = None

    @field_validator("route", mode="before")
    @classmethod
    def _route(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, MapRoute)) else None

    @field_validator("history", mode="before")
    @classmethod
    def _history(cls, value: Any) -> Any:
        out: list[MapPlaceChange] = []
        seen: set[str] = set()
        for item in _valid_items(value, MapPlaceChange):
            if item.id not in seen:
                seen.add(item.id)
                out.append(item)
            if len(out) >= MAP_MAX_CHANGES:
                break
        return out

    @field_validator("openings", mode="before")
    @classmethod
    def _openings(cls, value: Any) -> Any:
        out: list[MapOpening] = []
        seen: set[str] = set()
        for item in _valid_items(value, MapOpening):
            if item.id not in seen:
                seen.add(item.id)
                out.append(item)
            if len(out) >= MAP_MAX_OPENINGS:
                break
        return out

    @field_validator("ellipse", "orbit", "wall", "river", "road", "lake", "contour", mode="before")
    @classmethod
    def _optional_part(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, BaseModel)) else None

    @field_validator("biome", mode="before")
    @classmethod
    def _biome_or_none(cls, value: Any) -> Any:
        return biome_id_or_none(value)

    @field_validator("holes", mode="before")
    @classmethod
    def _holes(cls, value: Any) -> Any:
        out: list[list[MapShapePoint]] = []
        for ring in value if isinstance(value, list) else []:
            points = _valid_items(ring, MapShapePoint)[:MAP_MAX_SHAPE_POINTS]
            if len(points) >= 3:
                out.append(points)
            if len(out) >= MAP_MAX_HOLES:
                break
        return out

    @field_validator("rough", mode="before")
    @classmethod
    def _rough(cls, value: Any) -> Any:
        return int(round(_finite(value, 0.0, 0.0, float(MAP_MAX_ROUGH))))

    @field_validator("seed", mode="before")
    @classmethod
    def _seed(cls, value: Any) -> Any:
        return int(_finite(value, 0.0, 0.0, 2147483647.0))

    @field_validator("kind", mode="before")
    @classmethod
    def _kind(cls, value: Any) -> Any:
        return value.strip()[:60] or None if isinstance(value, str) else None

    @field_validator("heightMode", mode="before")
    @classmethod
    def _height_mode(cls, value: Any) -> Any:
        return value if value in ("none", "raise", "lower", "set") else "none"

    @field_validator("height", mode="before")
    @classmethod
    def _height(cls, value: Any) -> Any:
        return _finite(value, 0.0, -100000.0, 100000.0)

    @field_validator("depth", mode="before")
    @classmethod
    def _depth(cls, value: Any) -> Any:
        return _finite(value, 0.0, 0.0, 100000.0)

    @field_validator("profile", mode="before")
    @classmethod
    def _profile(cls, value: Any) -> Any:
        return value if value in MAP_PROFILES else "plateau"

    @field_validator("slope", mode="before")
    @classmethod
    def _slope(cls, value: Any) -> Any:
        return _finite(value, 0.0, 0.0, MAP_MAX_SLOPE)

    @field_validator("political", mode="before")
    @classmethod
    def _political(cls, value: Any) -> Any:
        return value if value in ("nation", "state", "municipality") else None

    @field_validator("name", mode="before")
    @classmethod
    def _cut_name(cls, value: Any) -> Any:
        return value.strip()[:80] if isinstance(value, str) else ""

    @field_validator("mapIds", mode="before")
    @classmethod
    def _map_ids(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            if isinstance(item, str) and 0 < len(item) <= 80 and item not in out:
                out.append(item)
        return out[:MAP_MAX_PLACE_MAPS]

    @model_validator(mode="after")
    def _by_type(self) -> "MapShape":
        if self.type == "line":
            # A line's name (a river's, a road's) is drawn along it (ST7); no map opens from a line.
            self.mapIds = []
        if self.type != "line" or self.route is not None:
            self.river, self.road = None, None
        elif self.river is not None:
            # A line is a river or a road, not both.
            self.road = None
        if self.type not in ("region", "biome"):
            self.lake = None
        if self.type != "biome":
            self.contour = None
        elif self.contour is not None:
            # A contour is a line of the land, not land: no biome, no height of its own, no maps; only a spot height keeps a name.
            self.biome, self.heightMode, self.height, self.lake, self.mapIds = None, "none", 0.0, None, []
            if not self.contour.spot:
                self.name = ""
        if self.type != "biome":
            self.biome, self.heightMode, self.height, self.profile, self.slope = None, "none", 0.0, "plateau", 0.0
        if self.type != "region":
            self.political = None
        if self.type == "line":
            self.holes = []
        if self.type == "orbit":
            self.name, self.mapIds, self.points, self.holes, self.fill, self.pattern, self.rough = "", [], [], [], None, "solid", 0
            self.orbit, self.mirror = None, None
        else:
            self.ellipse = None
        if self.type != "line":
            self.refines = None
        if self.type == "line":
            self.orbit = None
            # An opening is on a piece of the line that is there.
            self.openings = [o for o in self.openings if o.seg < len(self.points) - 1]
            # Only a wall line has a wall's material and height.
            if self.style != "wall":
                self.wall = None
        elif self.type in ("region", "biome") and self.wall is not None:
            # A room's openings are on its edges (the last piece closes it); a thick wall shape has none.
            self.openings = [o for o in self.openings if o.seg < len(self.points)] if self.style != "wall" else []
        else:
            self.openings = []
        if self.type == "orbit":
            self.wall, self.depth = None, 0.0
        return self

    @field_validator("points", mode="before")
    @classmethod
    def _points_read(cls, value: Any) -> Any:
        return _valid_items(value, MapShapePoint)[:MAP_MAX_SHAPE_POINTS]

    @field_validator("style", mode="before")
    @classmethod
    def _style_or_solid(cls, value: Any) -> Any:
        return value if value in MAP_LINE_STYLES else "solid"

    @field_validator("pattern", mode="before")
    @classmethod
    def _pattern_or_solid(cls, value: Any) -> Any:
        return value if value in ("solid", "hatch", "cross", "dots", "glow") else "solid"

    @field_validator("color", "fill", mode="before")
    @classmethod
    def _color_or_none(cls, value: Any) -> Any:
        return value if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else None

    @field_validator("width", mode="before")
    @classmethod
    def _width(cls, value: Any) -> Any:
        return _finite(value, 0.25, 0.05, 4.0)

    @field_validator("opacity", mode="before")
    @classmethod
    def _opacity(cls, value: Any) -> Any:
        return _finite(value, 0.35, 0.0, 1.0)


def _valid_items(value: Any, model: Any) -> list[Any]:
    """The items of a list that read as `model`; one that does not is dropped, so it cannot refuse the whole map."""
    out: list[Any] = []
    for item in value if isinstance(value, list) else []:
        try:
            out.append(model.model_validate(item))
        except ValueError:
            continue
    return out


READER_MAX_CHAPTER = 10000
READER_MAX_REVEALS = 2000
READER_MAX_FIELDS = 60
# The parts of a character's profile that can be shown to readers (a field of the author's own is "field:<its id>"). The look is always shown with a published character.
CHARACTER_SHARE_FIELDS = (
    "role", "age", "occupation", "aliases", "summary", "appearance", "height", "build", "skin", "hair", "eyes", "face", "voice", "bearing", "style", "marks",
    "personality", "goal", "motivation", "fear", "flaw", "strength", "background", "possessions", "relationships",
)


class ReaderShare(BaseModel):
    """What the author lets readers see of a map or a character. Nothing is shown until `published`. `revealAt` is the chapter, by the numbers of the published edition,
    from which it is shown (none = from the start). `reveals` holds the same for a part of it: a map's symbols, labels and shapes (by id), a character's fields (by key).
    `fields` (a character) are the fields shown."""

    published: bool = False
    revealAt: Optional[int] = None
    reveals: dict[str, int] = Field(default_factory=dict)
    fields: list[str] = Field(default_factory=list)

    @field_validator("published", mode="before")
    @classmethod
    def _published(cls, value: Any) -> Any:
        return value is True

    @field_validator("revealAt", mode="before")
    @classmethod
    def _reveal_or_none(cls, value: Any) -> Any:
        return value if isinstance(value, int) and not isinstance(value, bool) and 1 <= value <= READER_MAX_CHAPTER else None

    @field_validator("reveals", mode="before")
    @classmethod
    def _reveals(cls, value: Any) -> Any:
        out: dict[str, int] = {}
        for key, chapter in (value.items() if isinstance(value, dict) else []):
            if isinstance(key, str) and 0 < len(key) <= 80 and isinstance(chapter, int) and not isinstance(chapter, bool) and 1 <= chapter <= READER_MAX_CHAPTER:
                out[key] = chapter
            if len(out) >= READER_MAX_REVEALS:
                break
        return out

    @field_validator("fields", mode="before")
    @classmethod
    def _fields(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            if isinstance(item, str) and 0 < len(item) <= 60 and item not in out:
                out.append(item)
            if len(out) >= READER_MAX_FIELDS:
                break
        return out


def _share_of(value: Any) -> Any:
    return value if isinstance(value, (dict, ReaderShare)) else {}


MAP_MAX_JOURNEYS = 40
MAP_MAX_STOPS = 200
MAP_MAX_VERSIONS = 12


class MapJourneyStop(AtTime):
    """Where a character is at a point of the story: a cell position (`x`, `y`), `at` the outline chapter or scene from which they are there, and a note."""

    id: str = Field(min_length=1, max_length=40)
    x: float = 0.0
    y: float = 0.0
    at: str = Field(default="", max_length=80)
    note: str = Field(default="", max_length=200)

    @field_validator("x", "y", mode="before")
    @classmethod
    def _coordinate(cls, value: Any) -> Any:
        return _finite(value, 0.0, -1.0, 100000.0)

    @field_validator("at", "note", mode="before")
    @classmethod
    def _text(cls, value: Any) -> Any:
        return value.strip()[:200] if isinstance(value, str) else ""


class MapJourney(BaseModel):
    """The path of a character over the map: stops in the order of the story. `color` draws it (none = a colour from the map look's palette)."""

    id: str = Field(min_length=1, max_length=40)
    characterId: str = Field(min_length=1, max_length=80)
    color: Optional[str] = None
    stops: list[MapJourneyStop] = Field(default_factory=list)

    @field_validator("color", mode="before")
    @classmethod
    def _color_or_none(cls, value: Any) -> Any:
        return value if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else None

    @field_validator("stops", mode="before")
    @classmethod
    def _stops(cls, value: Any) -> Any:
        seen: set[str] = set()
        out: list[MapJourneyStop] = []
        for item in _valid_items(value, MapJourneyStop):
            if item.id not in seen:
                seen.add(item.id)
                out.append(item)
        return out[:MAP_MAX_STOPS]


# 1: painted cells; 2: biome shapes over a base (map_trace); 3: no symbols, they are marker shapes (map_markers).
MAP_FORMAT = 3


class MapDoc(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(default="Untitled map", max_length=120)
    # The classification before levels (kept as stored, so an older build can still read the map; a new map gets the kind its level was).
    kind: MapKind = "world"
    # What the map holds (see MapLevel). A map without one gets the level its kind becomes.
    level: MapLevel = "planetary"
    # 1: the land is the painted `cells` (from before levels); 2: the land is biome shapes over `base`, and `cells`/`terrains` are kept unused, as they
    # were (the grid they were painted on is `legacyGrid`). A map of format 1 is traced into biome shapes once (map_trace).
    mapFormat: int = 1
    base: MapBase = Field(default_factory=MapBase)
    # The unit system of the map: metric and imperial convert into each other; custom (paces, leagues, cells ...) keeps its unit as written.
    units: MapUnits = "custom"
    legacyGrid: Optional[list[int]] = None
    # The map this one is inside (a place on the parent opens this map), and its place among its siblings.
    parentId: Optional[str] = None
    # Where a place's map sits on the map it is inside (ST5; setting_places.py pins it).
    frame: Optional[MapFrame] = None
    order: int = 0
    width: int = Field(default=32, ge=1, le=MAP_MAX_SIDE)
    height: int = Field(default=24, ge=1, le=MAP_MAX_SIDE)
    # What one cell is, in `unit` (miles, paces, feet ...).
    cellSize: float = Field(default=1.0, gt=0, le=1_000_000)
    unit: str = Field(default="cells", max_length=20)
    # How far a traveller goes in a day, in `unit` (none = not set): the Measure tool turns a distance into days with it. On foot; and (M4) by cart, on
    # horseback and by ship, for the routes.
    pace: Optional[float] = None
    travel: Optional[MapTravel] = None

    @field_validator("travel", mode="before")
    @classmethod
    def _travel(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, MapTravel)) else None
    terrains: list[MapTerrain] = Field(default_factory=list)
    layers: list[MapLayer] = Field(default_factory=list)
    # The terrain of every cell, row by row, as run pairs [index into `terrains`, how many cells, ...].
    cells: list[int] = Field(default_factory=list)
    # The stamps and the text on the map, each on a layer of the matching kind (symbols, labels).
    symbols: list[MapSymbol] = Field(default_factory=list)
    # The symbols of a map from before shape libraries, kept as they were (unused) once they are marker shapes.
    legacySymbols: list[MapSymbol] = Field(default_factory=list)
    labels: list[MapLabel] = Field(default_factory=list)
    # The lines and regions drawn over the terrain, each on a layer of the kind `shapes`.
    # A floor of a building (a map inside an architectural map): its place among the floors and its name; none = not a floor.
    floor: Optional[MapFloor] = None
    shapes: list[MapShape] = Field(default_factory=list)
    # The look of the map (how the terrain colours and the text are drawn) and what is drawn over it.
    theme: MapThemeName = "modern"
    scaleBar: bool = True
    compass: bool = True
    legend: bool = False
    # The height that reads lightest (the same depth reads darkest), in the map's height unit (none = the level's), and whether contour lines and relief
    # shading are drawn over the land.
    heightRange: Optional[float] = None
    contours: bool = False
    relief: bool = False
    # ST8: the step between contour shapes (a new one is a step above the one round it), in the map's height unit (none = the level's).
    heightStep: Optional[float] = None
    # What readers may see of this map (see ReaderShare); `reveals` is keyed by the ids of its symbols, labels and shapes.
    reader: ReaderShare = Field(default_factory=ReaderShare)
    # A version of another map as it is later in the story: `versionOf` is the map it is a version of (the first one, never a version itself), `appliesFrom` the outline
    # chapter or scene from which it is the map that is true. A version is not in the tree of maps and its symbols are not places (the first map's are).
    versionOf: Optional[str] = None
    appliesFrom: Optional[str] = None
    # The paths of characters over the map (never shown to readers).
    journeys: list[MapJourney] = Field(default_factory=list)
    # ST10: what an upgrade did to the map, shown in the editor until it is closed (the versions folded into its shapes' changes).
    notice: str = Field(default="", max_length=600)
    updatedAt: datetime = Field(default_factory=utcnow)

    @model_serializer(mode="wrap")
    def _lean_notice(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if isinstance(data, dict) and not data.get("notice"):
            data.pop("notice", None)
        return data

    @model_validator(mode="before")
    @classmethod
    def _level_from_kind(cls, data: Any) -> Any:
        if isinstance(data, dict) and data.get("level") not in MAP_LEVELS:
            data = {**data, "level": LEVEL_OF_KIND.get(data.get("kind") if isinstance(data.get("kind"), str) else "world", "planetary")}
        return data

    @field_validator("floor", mode="before")
    @classmethod
    def _floor_or_none(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, BaseModel)) else None

    @field_validator("kind", mode="before")
    @classmethod
    def _kind_or_world(cls, value: Any) -> Any:
        return value if value in ("world", "town", "interior") else "world"

    @field_validator("mapFormat", mode="before")
    @classmethod
    def _format(cls, value: Any) -> Any:
        return value if isinstance(value, int) and not isinstance(value, bool) and 1 <= value <= MAP_FORMAT else 1

    @field_validator("base", mode="before")
    @classmethod
    def _base(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, MapBase)) else {}

    @field_validator("units", mode="before")
    @classmethod
    def _units(cls, value: Any) -> Any:
        return value if value in ("metric", "imperial", "custom") else "custom"

    @field_validator("heightStep", mode="before")
    @classmethod
    def _height_step(cls, value: Any) -> Any:
        if value is None or isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
            return None
        return min(max(float(value), MAP_HEIGHT_STEP[0]), MAP_HEIGHT_STEP[1])

    @field_validator("heightRange", mode="before")
    @classmethod
    def _height_range(cls, value: Any) -> Any:
        if value is None or isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
            return None
        return min(float(value), MAP_MAX_HEIGHT_RANGE)

    @field_validator("contours", "relief", mode="before")
    @classmethod
    def _overlay_flag(cls, value: Any) -> Any:
        return value if isinstance(value, bool) else False

    @field_validator("legacyGrid", mode="before")
    @classmethod
    def _legacy_grid(cls, value: Any) -> Any:
        if isinstance(value, list) and len(value) == 2 and all(isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= MAP_MAX_SIDE for v in value):
            return value
        return None

    @field_validator("versionOf", "appliesFrom", mode="before")
    @classmethod
    def _id_or_none(cls, value: Any) -> Any:
        return value.strip()[:80] if isinstance(value, str) and value.strip() else None

    @field_validator("journeys", mode="before")
    @classmethod
    def _journeys(cls, value: Any) -> Any:
        seen: set[str] = set()
        out: list[MapJourney] = []
        for item in _valid_items(value, MapJourney):
            if item.id not in seen:
                seen.add(item.id)
                out.append(item)
        return out[:MAP_MAX_JOURNEYS]

    @field_validator("reader", mode="before")
    @classmethod
    def _reader_share(cls, value: Any) -> Any:
        return _share_of(value)

    @field_validator("pace", mode="before")
    @classmethod
    def _pace_or_none(cls, value: Any) -> Any:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or not 0 < value <= 1_000_000:
            return None
        return float(value)

    @field_validator("symbols", mode="before")
    @classmethod
    def _symbols_read(cls, value: Any) -> Any:
        return _valid_items(value, MapSymbol)

    @field_validator("labels", mode="before")
    @classmethod
    def _labels_read(cls, value: Any) -> Any:
        return _valid_items(value, MapLabel)

    @field_validator("shapes", mode="before")
    @classmethod
    def _shapes_read(cls, value: Any) -> Any:
        return _valid_items(value, MapShape)

    @field_validator("theme", mode="before")
    @classmethod
    def _theme_or_modern(cls, value: Any) -> Any:
        return value if value in ("parchment", "modern", "night", "blueprint") else "modern"

    @field_validator("scaleBar", "compass", "legend", mode="before")
    @classmethod
    def _flag(cls, value: Any, info: Any) -> Any:
        return value if isinstance(value, bool) else info.field_name != "legend"

    @field_validator("cells", mode="before")
    @classmethod
    def _cells_as_numbers(cls, value: Any) -> Any:
        # Anything that is not a whole number becomes -1, which repair_map_runs drops with its pair, so a stray value cannot refuse the whole map.
        if not isinstance(value, list):
            return []
        return [v if isinstance(v, int) and not isinstance(v, bool) else -1 for v in value]

    @field_validator("title", mode="before")
    @classmethod
    def _title_or_default(cls, value: Any) -> Any:
        text = value.strip()[:120] if isinstance(value, str) else ""
        return text or "Untitled map"

    @field_validator("unit", mode="before")
    @classmethod
    def _unit_or_default(cls, value: Any) -> Any:
        text = value.strip()[:20] if isinstance(value, str) else ""
        return text or "cells"

    @model_validator(mode="after")
    def _repair(self) -> "MapDoc":
        seen: set[str] = set()
        terrains: list[MapTerrain] = []
        for t in self.terrains[:MAP_MAX_TERRAINS]:
            if t.id not in seen:
                seen.add(t.id)
                terrains.append(t)
        # A map of format 2 keeps its old palette and cells as they were (unused): nothing is filled in or padded for it.
        if not terrains and self.mapFormat < 2:
            terrains = [MapTerrain(id=i, name=n, color=c, builtIn=True) for i, n, c in MAP_TERRAIN_SETS[self.kind]]
        self.terrains = terrains
        layers: list[MapLayer] = []
        seen = set()
        for layer in self.layers[:MAP_MAX_LAYERS]:
            if layer.id not in seen:
                seen.add(layer.id)
                layers.append(layer)
        if not any(layer.kind == "terrain" for layer in layers):
            layers.insert(0, MapLayer(id="terrain", name="Biomes" if self.mapFormat >= 2 else "Terrain", kind="terrain", locked=False))
        self.layers = layers
        if self.mapFormat < 2:
            self.cells = repair_map_runs(self.cells, self.width * self.height, len(terrains))
        self.symbols = self._kept(self.symbols, "symbols", MAP_MAX_SYMBOLS)
        self.labels = self._kept(self.labels, "labels", MAP_MAX_LABELS)
        self.shapes = self._kept_shapes()
        return self

    def _kept_shapes(self) -> list[MapShape]:
        """The shapes that sit on a layer of their kind (lines and regions on a shapes layer, biome shapes on the biomes layer) and have enough points
        (2 for a line, 3 otherwise), each id once and never the id of a symbol (a shape that has one is given a new one: ids name places), at most
        MAP_MAX_SHAPES lines and regions and MAP_MAX_BIOME_SHAPES biome shapes, held to the map."""
        # Lines and regions sit on a shapes layer or a markers layer (kind "symbols": the castles, trees and doors, above the regions).
        shape_layers = {layer.id for layer in self.layers if layer.kind in ("shapes", "symbols")}
        biome_layers = {layer.id for layer in self.layers if layer.kind == "terrain"}
        taken: set[str] = {s.id for s in self.symbols}
        seen: set[str] = set()
        out: list[MapShape] = []
        counts = {"shapes": 0, "biomes": 0, "markers": 0}
        limits = {"shapes": MAP_MAX_SHAPES, "biomes": MAP_MAX_BIOME_SHAPES, "markers": MAP_MAX_MARKERS}
        for shape in self.shapes:
            group = "biomes" if shape.type == "biome" else "markers" if shape.style == "halo" else "shapes"
            layers = biome_layers if group == "biomes" else shape_layers
            if shape.layerId not in layers or shape.id in seen or len(shape.points) < _SHAPE_MIN_POINTS[shape.type]:
                continue
            if shape.type == "orbit" and shape.ellipse is None:
                continue
            if counts[group] >= limits[group]:
                continue
            if shape.id in taken:
                n = 1
                while f"{shape.id[:34]}_{n}" in taken or f"{shape.id[:34]}_{n}" in seen:
                    n += 1
                shape.id = f"{shape.id[:34]}_{n}"
            seen.add(shape.id)
            counts[group] += 1
            for p in [*shape.points, *(q for ring in shape.holes for q in ring)]:
                p.x = min(float(self.width), max(0.0, p.x))
                p.y = min(float(self.height), max(0.0, p.y))
            if shape.ellipse is not None:
                e = shape.ellipse
                e.cx, e.cy = min(float(self.width), max(0.0, e.cx)), min(float(self.height), max(0.0, e.cy))
                side = float(max(self.width, self.height))
                e.rx, e.ry = min(side, e.rx), min(side, e.ry)
            out.append(shape)
        orbits = {s.id for s in out if s.type == "orbit"}
        for shape in out:
            if shape.orbit is not None and shape.orbit.id not in orbits:
                shape.orbit = None
            if shape.mirror is not None:
                shape.mirror.x = min(float(self.width), max(0.0, shape.mirror.x))
                shape.mirror.y = min(float(self.height), max(0.0, shape.mirror.y))
        # A weld (ST4b) joins two points at least: one only one point holds is let go.
        welds: dict[str, int] = {}
        for shape in out:
            for p in shape.points:
                if p.weld:
                    welds[p.weld] = welds.get(p.weld, 0) + 1
        for shape in out:
            for p in shape.points:
                if p.weld and welds[p.weld] < 2:
                    p.weld = None
        return out

    def _kept(self, items: list[Any], kind: str, limit: int) -> list[Any]:
        """The items that sit on a layer of their kind, each id once, at most `limit`, held to the map."""
        layer_ids = {layer.id for layer in self.layers if layer.kind == kind}
        seen: set[str] = set()
        out: list[Any] = []
        for item in items:
            if item.layerId not in layer_ids or item.id in seen:
                continue
            seen.add(item.id)
            item.x = min(float(self.width), max(0.0, item.x))
            item.y = min(float(self.height), max(0.0, item.y))
            out.append(item)
            if len(out) >= limit:
                break
        return out


class NamedPlace(BaseModel):
    """A place of a map: a named symbol, or a named region or biome shape. `kind` is the symbol's kind, or "area"."""

    id: str
    name: str
    kind: str
    mapIds: list[str] = Field(default_factory=list)


def place_kind(shape: MapShape) -> str:
    """The kind of place a shape is: a marker's kind ("castle" for "marker:castle"), or "area"."""
    if shape.kind and shape.kind.startswith("marker:"):
        return shape.kind[len("marker:"):] or "area"
    return "area"


def named_places(doc: MapDoc) -> list[NamedPlace]:
    """The places of a map: its named symbols (only a map not yet turned into marker shapes has any), then its named regions, markers and biome
    shapes (ids are unique across both, see MapDoc._kept_shapes)."""
    out = [NamedPlace(id=s.id, name=s.name, kind=s.kind, mapIds=list(s.mapIds)) for s in doc.symbols if s.name]
    out.extend(NamedPlace(id=sh.id, name=sh.name, kind=place_kind(sh), mapIds=list(sh.mapIds)) for sh in doc.shapes if sh.name and sh.type != "line")
    return out


# ---------------------------------------------------------------------------
# Map shape libraries: the admin's default shapes (app data, map-shapes.json: a draft published as a whole, like the biome list) and a writer's own
# ("My shapes", my-map-shapes.json, offered in every project and grouped by the project each came from). A library shape is a shape in a box of 1 by 1,
# with the size it was in cells and what it is drawn with (heights in metres); placing one on a map copies it (nothing links back to the library).
# ---------------------------------------------------------------------------

MapShapeCategory = Literal["land", "space", "building", "marker"]
MAP_MAX_LIBRARY_SHAPES = 300
MAP_MAX_MY_SHAPES = 300
MAP_SHAPE_HISTORY_MAX = 20
_LIBRARY_ID = re.compile(r"^[A-Za-z0-9_:.-]{1,60}$")


class MapLibraryShape(BaseModel):
    id: str
    name: str = Field(default="Shape", max_length=60)
    category: MapShapeCategory = "land"
    # The levels it is offered on (none = every level).
    levels: list[MapLevel] = Field(default_factory=list)
    type: MapShapeType = "region"
    # Its own size, in cells (what it is placed at with a click).
    w: float = 4.0
    h: float = 4.0
    points: list[MapShapePoint] = Field(default_factory=list)
    holes: list[list[MapShapePoint]] = Field(default_factory=list)
    style: MapLineStyle = "solid"
    color: Optional[str] = None
    width: float = 0.25
    fill: Optional[str] = None
    opacity: float = 1.0
    pattern: MapPattern = "solid"
    biome: Optional[str] = None
    heightMode: MapHeightMode = "none"
    height: float = 0.0
    profile: MapProfile = "plateau"
    slope: float = 0.0
    rough: int = 0

    @field_validator("id", mode="before")
    @classmethod
    def _id(cls, value: Any) -> Any:
        if not isinstance(value, str) or not _LIBRARY_ID.match(value):
            raise ValueError("a library shape needs an id of letters, digits and _ : . -")
        return value

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return (value.strip()[:60] or "Shape") if isinstance(value, str) else "Shape"

    @field_validator("category", mode="before")
    @classmethod
    def _category(cls, value: Any) -> Any:
        return value if value in ("land", "space", "building", "marker") else "land"

    @field_validator("levels", mode="before")
    @classmethod
    def _levels(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            if item in MAP_LEVELS and item not in out:
                out.append(item)
        return out

    @field_validator("type", mode="before")
    @classmethod
    def _type(cls, value: Any) -> Any:
        return value if value in ("line", "region", "biome") else "region"

    @field_validator("w", "h", mode="before")
    @classmethod
    def _size(cls, value: Any) -> Any:
        return _finite(value, 4.0, 0.05, float(MAP_MAX_SIDE))

    @field_validator("points", mode="before")
    @classmethod
    def _points(cls, value: Any) -> Any:
        return _valid_items(value, MapShapePoint)[:MAP_MAX_SHAPE_POINTS]

    @field_validator("holes", mode="before")
    @classmethod
    def _holes(cls, value: Any) -> Any:
        return MapShape._holes(value)

    @field_validator("style", mode="before")
    @classmethod
    def _style(cls, value: Any) -> Any:
        return value if value in MAP_LINE_STYLES else "solid"

    @field_validator("pattern", mode="before")
    @classmethod
    def _pattern(cls, value: Any) -> Any:
        return value if value in ("solid", "hatch", "cross", "dots", "glow") else "solid"

    @field_validator("color", "fill", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        return value if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else None

    @field_validator("width", mode="before")
    @classmethod
    def _width(cls, value: Any) -> Any:
        return _finite(value, 0.25, 0.05, 4.0)

    @field_validator("opacity", mode="before")
    @classmethod
    def _opacity(cls, value: Any) -> Any:
        return _finite(value, 1.0, 0.0, 1.0)

    @field_validator("biome", mode="before")
    @classmethod
    def _biome(cls, value: Any) -> Any:
        return biome_id_or_none(value)

    @field_validator("heightMode", mode="before")
    @classmethod
    def _height_mode(cls, value: Any) -> Any:
        return value if value in ("none", "raise", "lower", "set") else "none"

    @field_validator("height", mode="before")
    @classmethod
    def _height(cls, value: Any) -> Any:
        return _finite(value, 0.0, -100000.0, 100000.0)

    @field_validator("profile", mode="before")
    @classmethod
    def _profile(cls, value: Any) -> Any:
        return value if value in MAP_PROFILES else "plateau"

    @field_validator("slope", mode="before")
    @classmethod
    def _slope(cls, value: Any) -> Any:
        return _finite(value, 0.0, 0.0, MAP_MAX_SLOPE)

    @field_validator("rough", mode="before")
    @classmethod
    def _rough(cls, value: Any) -> Any:
        return MapShape._rough(value)

    @model_validator(mode="after")
    def _fit(self) -> "MapLibraryShape":
        for q in [*self.points, *(r for ring in self.holes for r in ring)]:
            q.x = min(1.0, max(0.0, q.x))
            q.y = min(1.0, max(0.0, q.y))
        if self.type == "line":
            self.holes = []
        if self.type != "biome":
            self.biome, self.heightMode, self.height, self.profile, self.slope = None, "none", 0.0, "plateau", 0.0
        if len(self.points) < _SHAPE_MIN_POINTS[self.type]:
            raise ValueError("a library shape has too few points")
        return self


def library_list(value: Any, limit: int, model: Any = None) -> list[Any]:
    """The library shapes of a list that read, each id once, at most `limit`."""
    out: list[Any] = []
    seen: set[str] = set()
    for item in _valid_items(value, model or MapLibraryShape):
        if item.id in seen:
            continue
        seen.add(item.id)
        out.append(item)
        if len(out) >= limit:
            break
    return out


class PublishedMapShapes(BaseModel):
    version: int
    publishedAt: datetime
    shapes: list[MapLibraryShape] = Field(default_factory=list)

    @field_validator("shapes", mode="before")
    @classmethod
    def _shapes(cls, value: Any) -> Any:
        return library_list(value, MAP_MAX_LIBRARY_SHAPES)


class MapShapeCatalog(BaseModel):
    """The admin's default shapes (app data, map-shapes.json): a draft edited on Configuration > Maps and the published list every project offers, with
    its earlier versions. `seedVersion` is how much of the starter list has been merged in."""

    schemaVersion: int = 1
    seedVersion: int = 1
    draft: list[MapLibraryShape] = Field(default_factory=list)
    published: Optional[PublishedMapShapes] = None
    history: list[PublishedMapShapes] = Field(default_factory=list)
    nextVersion: int = 1

    @field_validator("draft", mode="before")
    @classmethod
    def _draft(cls, value: Any) -> Any:
        return library_list(value, MAP_MAX_LIBRARY_SHAPES)


class MapShapeDraft(BaseModel):
    shapes: list[MapLibraryShape] = Field(default_factory=list)

    @field_validator("shapes", mode="before")
    @classmethod
    def _shapes(cls, value: Any) -> Any:
        return library_list(value, MAP_MAX_LIBRARY_SHAPES)


class MyMapShape(MapLibraryShape):
    """One of a writer's own shapes: a library shape and the project it was saved from (its id and title as they were)."""

    projectId: str = Field(default="", max_length=80)
    projectTitle: str = Field(default="", max_length=200)
    savedAt: datetime = Field(default_factory=utcnow)

    @field_validator("projectId", mode="before")
    @classmethod
    def _project_id(cls, value: Any) -> Any:
        return value[:80] if isinstance(value, str) else ""

    @field_validator("projectTitle", mode="before")
    @classmethod
    def _project_title(cls, value: Any) -> Any:
        return value.strip()[:200] if isinstance(value, str) else ""


class MyMapShapes(BaseModel):
    schemaVersion: int = 1
    shapes: list[MyMapShape] = Field(default_factory=list)

    @field_validator("shapes", mode="before")
    @classmethod
    def _shapes(cls, value: Any) -> Any:
        return library_list(value, MAP_MAX_MY_SHAPES, MyMapShape)


# ---------------------------------------------------------------------------
# Characters (the cast): a character is its look (the parameters the front end draws it from: part ids, colours, sliders, marks, an outfit and a pose; no
# images are stored). The ids name entries of the front end's part library, which falls back to a default for one it does not know, so a look from a newer
# build still draws. Like every section, a bad value is cut or repaired, never refused.
# ---------------------------------------------------------------------------

CHARACTER_MAX_PER_PROJECT = 300
CHARACTER_MAX_MARKS = 40
CHARACTER_MAX_STROKES = 12
CHARACTER_MAX_STROKE_POINTS = 48
CHARACTER_MAX_ACCESSORIES = 8
CharacterMarkKind = Literal["freckles", "mole", "scar", "birthmark", "tattoo", "blush", "makeup", "paint"]


def _part_id(value: Any, default: Optional[str]) -> Optional[str]:
    """The id of an entry of the part library: a short trimmed string (the default when it is not one)."""
    text = value.strip()[:40] if isinstance(value, str) else ""
    return text or default


def _hex_or(value: Any, default: Optional[str]) -> Optional[str]:
    return value if isinstance(value, str) and _MAP_HEX_COLOR.match(value) else default


class CharacterMark(BaseModel):
    """A mark on the body: freckles, a mole, a scar, a birthmark, a tattoo, blush, make-up or face paint, `design` from the library, on an `area`.

    `x` and `y` place it on the area (0 to 1 across and down); `strokes` are the lines of a tattoo the author drew (points 0 to 1 on the area)."""

    id: str = Field(min_length=1, max_length=40)
    kind: CharacterMarkKind = "freckles"
    design: str = Field(default="", max_length=40)
    area: str = Field(default="cheeks", max_length=40)
    x: float = 0.5
    y: float = 0.5
    size: float = 1.0
    color: Optional[str] = None
    strokes: list[list[list[float]]] = Field(default_factory=list)

    @field_validator("design", "area", mode="before")
    @classmethod
    def _ids(cls, value: Any) -> Any:
        return _part_id(value, "")

    @field_validator("x", "y", mode="before")
    @classmethod
    def _unit(cls, value: Any) -> Any:
        return _finite(value, 0.5, 0.0, 1.0)

    @field_validator("size", mode="before")
    @classmethod
    def _size(cls, value: Any) -> Any:
        return _finite(value, 1.0, 0.2, 3.0)

    @field_validator("color", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        return _hex_or(value, None)

    @field_validator("strokes", mode="before")
    @classmethod
    def _strokes(cls, value: Any) -> Any:
        out: list[list[list[float]]] = []
        for stroke in value if isinstance(value, list) else []:
            points: list[list[float]] = []
            for pt in stroke if isinstance(stroke, list) else []:
                if isinstance(pt, (list, tuple)) and len(pt) == 2:
                    points.append([_finite(pt[0], 0.5, 0.0, 1.0), _finite(pt[1], 0.5, 0.0, 1.0)])
                if len(points) >= CHARACTER_MAX_STROKE_POINTS:
                    break
            if len(points) >= 2:
                out.append(points)
            if len(out) >= CHARACTER_MAX_STROKES:
                break
        return out


class CharacterOutfit(BaseModel):
    """What the character wears: one garment for each slot (none = nothing), the accessories, and a colour for each slot."""

    top: Optional[str] = "tee"
    bottom: Optional[str] = "trousers"
    shoes: Optional[str] = "shoes"
    outer: Optional[str] = None
    accessories: list[str] = Field(default_factory=list)
    colors: dict[str, str] = Field(default_factory=lambda: {"top": "#4a6fa5", "bottom": "#3b3f4a", "shoes": "#4a3a30", "outer": "#6b5b4a", "accessory": "#c9a227"})

    @field_validator("top", "bottom", "shoes", "outer", mode="before")
    @classmethod
    def _slot(cls, value: Any) -> Any:
        return _part_id(value, None)

    @field_validator("accessories", mode="before")
    @classmethod
    def _accessories(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            text = _part_id(item, None)
            if text and text not in out:
                out.append(text)
            if len(out) >= CHARACTER_MAX_ACCESSORIES:
                break
        return out

    @field_validator("colors", mode="before")
    @classmethod
    def _colors(cls, value: Any) -> Any:
        out: dict[str, str] = {}
        for key, color in (value.items() if isinstance(value, dict) else []):
            if isinstance(key, str) and 0 < len(key) <= 20 and isinstance(color, str) and _MAP_HEX_COLOR.match(color):
                out[key] = color
            if len(out) >= 12:
                break
        return out


class CharacterLook(BaseModel):
    """Everything the figure is drawn from. A slider is a number within a range; an id names an entry of the part library; a colour is #rrggbb."""

    skin: str = "#e0b08a"
    build: str = "average"
    height: float = 1.0
    width: float = 1.0
    shoulders: float = 1.0
    headShape: str = "oval"
    headWidth: float = 1.0
    ears: str = "small"
    earSize: float = 1.0
    eyes: str = "round"
    eyeColor: str = "#5b3a29"
    eyeSize: float = 1.0
    eyeSpacing: float = 1.0
    eyeTilt: float = 0.0
    brows: str = "soft"
    browColor: str = "#3b2a20"
    browThickness: float = 1.0
    browTilt: float = 0.0
    nose: str = "straight"
    noseSize: float = 1.0
    noseWidth: float = 1.0
    mouth: str = "medium"
    mouthSize: float = 1.0
    lipColor: str = "#b5655a"
    facialHair: str = "none"
    facialHairColor: str = "#3b2a20"
    hair: str = "short"
    hairColor: str = "#3b2a20"
    hairLength: float = 0.5
    streakColor: Optional[str] = None
    streakAmount: float = 0.3
    expression: str = "neutral"
    pose: str = "standing"
    # An item in a hand (an id of the library), or none.
    heldLeft: Optional[str] = None
    heldRight: Optional[str] = None
    outfit: CharacterOutfit = Field(default_factory=CharacterOutfit)
    marks: list[CharacterMark] = Field(default_factory=list)

    @field_validator(
        "build", "headShape", "ears", "eyes", "brows", "nose", "mouth", "facialHair", "hair", "expression", "pose", mode="before",
    )
    @classmethod
    def _ids(cls, value: Any, info: Any) -> Any:
        return _part_id(value, CharacterLook.model_fields[info.field_name].default)

    @field_validator("heldLeft", "heldRight", mode="before")
    @classmethod
    def _held(cls, value: Any) -> Any:
        return _part_id(value, None)

    @field_validator("skin", "eyeColor", "browColor", "lipColor", "facialHairColor", "hairColor", mode="before")
    @classmethod
    def _colors(cls, value: Any, info: Any) -> Any:
        return _hex_or(value, CharacterLook.model_fields[info.field_name].default)

    @field_validator("streakColor", mode="before")
    @classmethod
    def _streak(cls, value: Any) -> Any:
        return _hex_or(value, None)

    @field_validator("height", "width", mode="before")
    @classmethod
    def _body(cls, value: Any, info: Any) -> Any:
        return _finite(value, 1.0, 0.7, 1.3 if info.field_name == "height" else 1.4)

    @field_validator("shoulders", mode="before")
    @classmethod
    def _shoulders(cls, value: Any) -> Any:
        return _finite(value, 1.0, 0.8, 1.3)

    @field_validator("headWidth", mode="before")
    @classmethod
    def _head_width(cls, value: Any) -> Any:
        return _finite(value, 1.0, 0.8, 1.2)

    @field_validator("earSize", "eyeSize", "eyeSpacing", "noseSize", "noseWidth", "mouthSize", mode="before")
    @classmethod
    def _feature(cls, value: Any, info: Any) -> Any:
        low, high = {"earSize": (0.6, 1.6), "eyeSize": (0.6, 1.5), "eyeSpacing": (0.7, 1.4)}.get(info.field_name, (0.6, 1.5))
        return _finite(value, 1.0, low, high)

    @field_validator("browThickness", mode="before")
    @classmethod
    def _brow_thickness(cls, value: Any) -> Any:
        return _finite(value, 1.0, 0.5, 2.0)

    @field_validator("eyeTilt", "browTilt", mode="before")
    @classmethod
    def _tilt(cls, value: Any) -> Any:
        return _finite(value, 0.0, -20.0, 20.0)

    @field_validator("hairLength", "streakAmount", mode="before")
    @classmethod
    def _unit(cls, value: Any, info: Any) -> Any:
        return _finite(value, 0.5 if info.field_name == "hairLength" else 0.3, 0.0, 1.0)

    @field_validator("marks", mode="before")
    @classmethod
    def _marks(cls, value: Any) -> Any:
        marks = _valid_items(value, CharacterMark)
        seen: set[str] = set()
        out: list[CharacterMark] = []
        for mark in marks:
            if mark.id in seen:
                continue
            seen.add(mark.id)
            out.append(mark)
            if len(out) >= CHARACTER_MAX_MARKS:
                break
        return out


# The portrait: how the character looks, drawn as a head-and-shoulders card from these choices (front view, flat colour). Every id names an entry of the front end's
# portrait library (an unknown one is kept, and the library falls back to a default when it draws), a colour is #rrggbb (a nullable one follows the hair or the skin when
# it is none), a slider is a number within its range. The ranges are the front end's (`portrait/defaults.ts`); a test keeps the two lists the same.
PORTRAIT_VERSION = 1
PORTRAIT_RANGES: dict[str, tuple[float, float]] = {
    "headWidth": (0.88, 1.12),
    "eyeSize": (0.75, 1.3),
    "eyeSpacing": (0.85, 1.18),
    "eyeTilt": (-10.0, 10.0),
    "noseSize": (0.75, 1.3),
    "noseWidth": (0.75, 1.35),
    "mouthSize": (0.8, 1.25),
    "shoulderWidth": (0.8, 1.25),
    "neckWidth": (0.8, 1.3),
}


class CharacterPortrait(BaseModel):
    version: int = PORTRAIT_VERSION
    age: str = "adult"
    build: str = "average"
    chest: str = "average"
    headShape: str = "oval"
    headWidth: float = 1.0
    ears: str = "average"
    skin: str = "#d9a07a"
    expression: str = "neutral"
    eyes: str = "almond"
    eyeColor: str = "#5a3a24"
    eyeSize: float = 1.0
    eyeSpacing: float = 1.0
    eyeTilt: float = 0.0
    brows: str = "soft"
    browColor: Optional[str] = None
    nose: str = "straight"
    noseSize: float = 1.0
    noseWidth: float = 1.0
    mouth: str = "medium"
    mouthSize: float = 1.0
    shoulderWidth: float = 1.0
    neckWidth: float = 1.0
    lipColor: Optional[str] = None
    hairLength: str = "short"
    hairTexture: str = "1B"
    hairStyle: str = "plain"
    hairFront: str = "none"
    hairline: str = "rounded"
    hairlineHeight: str = "average"
    hairEdges: str = "none"
    hairEnds: str = "straight"
    hairPlacement: str = "front"
    hairColor: str = "#3a2a20"
    highlightColor: Optional[str] = None
    greying: str = "auto"
    facialHair: str = "none"
    facialHairColor: Optional[str] = None
    top: str = "crew"
    topColor: str = "#2f4a5a"
    tileColor: str = "#e6d6c3"
    # Jewellery worn at the neck.
    necklace: str = "none"
    necklaceColor: str = "#cfa83f"
    # The fantasy elements: ears, horns, the style of the eyes (and the colour of the second one) and how many there are, a crown, a hood, and a thing held in a hand raised at
    # the shoulder (on the picture's left or right).
    fantasyEars: str = "none"
    horns: str = "none"
    hornColor: str = "#d8cdb4"
    eyeStyle: str = "normal"
    eyeColor2: str = "#6a8fb3"
    eyeCount: str = "two"
    crown: str = "none"
    crownColor: str = "#d9b04a"
    hood: str = "none"
    hoodColor: str = "#4a3f5e"
    heldItem: str = "none"
    heldSide: str = "right"
    itemColor: str = "#8a5a2b"

    @field_validator(
        "age", "build", "chest", "headShape", "ears", "expression", "eyes", "brows", "nose", "mouth", "hairLength", "hairTexture", "hairStyle", "hairFront",
        "hairline", "hairlineHeight", "hairEdges", "hairEnds", "hairPlacement", "greying", "facialHair", "top",
        "necklace", "fantasyEars", "horns", "eyeStyle", "eyeCount", "crown", "hood", "heldItem", "heldSide", mode="before",
    )
    @classmethod
    def _ids(cls, value: Any, info: Any) -> Any:
        return _part_id(value, CharacterPortrait.model_fields[info.field_name].default)

    @field_validator(
        "skin", "eyeColor", "hairColor", "topColor", "tileColor", "necklaceColor", "hornColor", "eyeColor2", "crownColor", "hoodColor", "itemColor", mode="before",
    )
    @classmethod
    def _colors(cls, value: Any, info: Any) -> Any:
        return _hex_or(value, CharacterPortrait.model_fields[info.field_name].default)

    @field_validator("browColor", "lipColor", "highlightColor", "facialHairColor", mode="before")
    @classmethod
    def _optional_colors(cls, value: Any) -> Any:
        return _hex_or(value, None)

    @field_validator(*PORTRAIT_RANGES, mode="before")
    @classmethod
    def _sliders(cls, value: Any, info: Any) -> Any:
        low, high = PORTRAIT_RANGES[info.field_name]
        return _finite(value, 0.0 if info.field_name == "eyeTilt" else 1.0, low, high)

    @field_validator("version", mode="before")
    @classmethod
    def _version(cls, value: Any) -> Any:
        return value if isinstance(value, int) and not isinstance(value, bool) and 1 <= value <= 999 else PORTRAIT_VERSION


def _portrait_or_default(value: Any) -> Any:
    return value if isinstance(value, (dict, CharacterPortrait)) else {}


def _portrait_or_none(value: Any) -> Any:
    return value if isinstance(value, (dict, CharacterPortrait)) else None


# ---- the profile, the relationships and the story of a character ----

CHARACTER_MAX_FIELDS = 30
CHARACTER_MAX_RELATIONSHIPS = 80
CHARACTER_MAX_CHANGES = 20
CHARACTER_MAX_STATES = 300
CHARACTER_MAX_STAGES = 20
CHARACTER_MAX_EVENTS = 100
CHARACTER_MAX_POSSESSIONS = 80
CHARACTER_MAX_APPEARANCES = 600
RelationshipKind = Literal["family", "friend", "ally", "rival", "enemy", "romance", "mentor", "other"]
FamilyRole = Literal["parent", "child", "spouse", "sibling"]


def _cut(value: Any, limit: int) -> str:
    """A text trimmed and held to a length (anything that is not a text is empty)."""
    return value.strip()[:limit] if isinstance(value, str) else ""


def _unique_items(value: Any, model: Any, limit: int) -> list[Any]:
    """The items of a list that read as `model`, each id once, at most `limit`."""
    seen: set[str] = set()
    out: list[Any] = []
    for item in _valid_items(value, model):
        if item.id in seen:
            continue
        seen.add(item.id)
        out.append(item)
        if len(out) >= limit:
            break
    return out


class CharacterField(BaseModel):
    """A field of the author's own in a profile: a label and its text."""

    id: str = Field(min_length=1, max_length=40)
    label: str = Field(default="", max_length=60)
    value: str = Field(default="", max_length=2000)

    @field_validator("label", mode="before")
    @classmethod
    def _label(cls, value: Any) -> Any:
        return _cut(value, 60)

    @field_validator("value", mode="before")
    @classmethod
    def _value(cls, value: Any) -> Any:
        return _cut(value, 2000)


class CharacterProfile(BaseModel):
    """Who the character is: identity, personality and psychology, background, and fields of the author's own."""

    role: str = ""
    age: str = ""
    occupation: str = ""
    aliases: str = ""
    summary: str = ""
    personality: str = ""
    goal: str = ""
    motivation: str = ""
    fear: str = ""
    flaw: str = ""
    strength: str = ""
    background: str = ""
    # How the character looks, in words (the text side of the look: the art is drawn from the look's numbers, this is what the author writes down or has written from them).
    appearance: str = ""
    height: str = ""
    build: str = ""
    skin: str = ""
    hair: str = ""
    eyes: str = ""
    face: str = ""
    voice: str = ""
    bearing: str = ""
    style: str = ""
    marks: str = ""
    fields: list[CharacterField] = Field(default_factory=list)

    @field_validator("role", "age", "occupation", "aliases", "height", "build", mode="before")
    @classmethod
    def _short(cls, value: Any) -> Any:
        return _cut(value, 120)

    @field_validator("summary", "goal", "motivation", "fear", "flaw", "strength", "skin", "hair", "eyes", "face", "voice", "bearing", "style", "marks", mode="before")
    @classmethod
    def _medium(cls, value: Any) -> Any:
        return _cut(value, 1000)

    @field_validator("personality", "background", "appearance", mode="before")
    @classmethod
    def _long(cls, value: Any) -> Any:
        return _cut(value, 8000)

    @field_validator("fields", mode="before")
    @classmethod
    def _fields(cls, value: Any) -> Any:
        return _unique_items(value, CharacterField, CHARACTER_MAX_FIELDS)


class CharacterPossession(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    name: str = Field(default="", max_length=80)
    description: str = Field(default="", max_length=1000)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("description", mode="before")
    @classmethod
    def _description(cls, value: Any) -> Any:
        return _cut(value, 1000)


class RelationshipChange(AtTime):
    """How a relationship changes at a point of the story (`at` is an outline chapter or scene)."""

    id: str = Field(min_length=1, max_length=40)
    at: str = Field(default="", max_length=80)
    label: str = Field(default="", max_length=60)
    note: str = Field(default="", max_length=500)

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("label", mode="before")
    @classmethod
    def _label(cls, value: Any) -> Any:
        return _cut(value, 60)

    @field_validator("note", mode="before")
    @classmethod
    def _note(cls, value: Any) -> Any:
        return _cut(value, 500)


class CharacterRelationship(BaseModel):
    """A typed link to another character, with a description. For a family link, `family` says who the other is to this character (their parent, child, spouse, sibling)."""

    id: str = Field(min_length=1, max_length=40)
    targetId: str = Field(min_length=1, max_length=80)
    kind: RelationshipKind = "other"
    family: Optional[FamilyRole] = None
    label: str = Field(default="", max_length=60)
    description: str = Field(default="", max_length=1000)
    changes: list[RelationshipChange] = Field(default_factory=list)
    # R3: a relationship is kept on both characters. `back` is what this character is to the other (the other's `label`), and `pair` is the id
    # the two records share, so each end is found from the other (storage/character_rules.py `mirror`).
    back: str = Field(default="", max_length=60)
    pair: str = Field(default="", max_length=40)

    @field_validator("back", mode="before")
    @classmethod
    def _back(cls, value: Any) -> Any:
        return _cut(value, 60)

    @field_validator("pair", mode="before")
    @classmethod
    def _pair(cls, value: Any) -> Any:
        return _cut(value, 40)

    @field_validator("kind", mode="before")
    @classmethod
    def _kind(cls, value: Any) -> Any:
        return value if value in ("family", "friend", "ally", "rival", "enemy", "romance", "mentor", "other") else "other"

    @field_validator("family", mode="before")
    @classmethod
    def _family(cls, value: Any) -> Any:
        return value if value in ("parent", "child", "spouse", "sibling") else None

    @field_validator("label", mode="before")
    @classmethod
    def _label(cls, value: Any) -> Any:
        return _cut(value, 60)

    @field_validator("description", mode="before")
    @classmethod
    def _description(cls, value: Any) -> Any:
        return _cut(value, 1000)

    @field_validator("changes", mode="before")
    @classmethod
    def _changes(cls, value: Any) -> Any:
        return _unique_items(value, RelationshipChange, CHARACTER_MAX_CHANGES)


# R3: a form's changes. The keys of one area's part of a look (a change holds only the ones its area has).
CHARACTER_MAX_CHANGES_OF_FORM = 60
_CHANGE_KEYS = ("parts", "colours", "partColours", "body", "pose", "expression", "emotion")


def _form_changes(value: Any) -> dict[str, dict[str, Any]]:
    """A form's changes as they can be kept: area id -> that area's part of a look. What does not read as one is dropped, not refused (the look
    itself is made right when it is drawn, as a look is)."""
    out: dict[str, dict[str, Any]] = {}
    for key, change in (value.items() if isinstance(value, dict) else []):
        if not isinstance(key, str) or not key or len(key) > 40 or not isinstance(change, dict):
            continue
        kept: dict[str, Any] = {}
        for k in _CHANGE_KEYS:
            v = change.get(k)
            if k in ("parts", "colours", "partColours", "body") and isinstance(v, dict):
                kept[k] = v
            elif k in ("pose", "expression") and isinstance(v, str):
                kept[k] = v[:80]
            elif k == "emotion" and k in change and (v is None or isinstance(v, dict)):
                kept[k] = v
        out[key] = kept
        if len(out) >= CHARACTER_MAX_CHANGES_OF_FORM:
            break
    return out


class CharacterState(AtTime):
    """A form of the character (R3; a state before it): what is true of them from a point of the story (`at`, an outline chapter or scene, or a moment)
    until the next form: how they are, what they want, where they are, and how they look then. The look is the first form's (the character's own
    `creatorLook`) with the `changes` of the forms before it and its own; a form `outside` the story (a memory, an idea not used) is the first form's
    with its own. A form from before R3 may still hold a whole copy of the look (`creatorLook`), read as every area changed."""

    id: str = Field(min_length=1, max_length=40)
    # (R3) The form's name ("After the wreck"); empty = named by where it begins.
    name: str = Field(default="", max_length=80)
    # (R3) It stands outside the story's order.
    outside: bool = False
    # (R3) What it changes: area id (character_areas.AREAS, or "colours" for the look's other colours) -> that area's part of a look.
    changes: dict[str, dict[str, Any]] = Field(default_factory=dict)
    at: str = Field(default="", max_length=80)
    storyTime: str = Field(default="", max_length=80)
    mood: str = Field(default="", max_length=120)
    goal: str = Field(default="", max_length=500)
    where: str = Field(default="", max_length=120)
    note: str = Field(default="", max_length=2000)
    inventory: list[str] = Field(default_factory=list)
    snapshot: Optional[CharacterLook] = None
    # How the character looks in this state (a copy of the portrait); none = not captured.
    portrait: Optional[CharacterPortrait] = None
    # How the character looks from this point, in the character creator (a copy of the look); none = not captured.
    creatorLook: Optional[CreatorLook] = None

    @field_validator("portrait", mode="before")
    @classmethod
    def _state_portrait(cls, value: Any) -> Any:
        return _portrait_or_none(value)

    @field_validator("creatorLook", mode="before")
    @classmethod
    def _state_look(cls, value: Any) -> Any:
        return creator_look_or_none(value)

    @field_validator("at", "storyTime", "name", mode="before")
    @classmethod
    def _short(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("changes", mode="before")
    @classmethod
    def _changes_by_area(cls, value: Any) -> Any:
        return _form_changes(value)

    @field_validator("mood", "where", mode="before")
    @classmethod
    def _medium(cls, value: Any) -> Any:
        return _cut(value, 120)

    @field_validator("goal", mode="before")
    @classmethod
    def _goal(cls, value: Any) -> Any:
        return _cut(value, 500)

    @field_validator("note", mode="before")
    @classmethod
    def _note(cls, value: Any) -> Any:
        return _cut(value, 2000)

    @field_validator("inventory", mode="before")
    @classmethod
    def _inventory(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            text = _cut(item, 80)
            if text and text not in out:
                out.append(text)
            if len(out) >= 12:
                break
        return out

    @field_validator("snapshot", mode="before")
    @classmethod
    def _snapshot(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, CharacterLook)) else None


class ArcStage(AtTime):
    id: str = Field(min_length=1, max_length=40)
    name: str = Field(default="", max_length=80)
    note: str = Field(default="", max_length=1000)
    at: Optional[str] = None

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("note", mode="before")
    @classmethod
    def _note(cls, value: Any) -> Any:
        return _cut(value, 1000)

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        text = _cut(value, 80)
        return text or None


class LifeEvent(AtTime):
    """An event of the character's life, in story time (`when` is text on the project's time system)."""

    id: str = Field(min_length=1, max_length=40)
    when: str = Field(default="", max_length=80)
    title: str = Field(default="", max_length=120)
    note: str = Field(default="", max_length=1000)

    @field_validator("when", mode="before")
    @classmethod
    def _when(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("title", mode="before")
    @classmethod
    def _title(cls, value: Any) -> Any:
        return _cut(value, 120)

    @field_validator("note", mode="before")
    @classmethod
    def _note(cls, value: Any) -> Any:
        return _cut(value, 1000)


class CharacterDoc(BaseModel):
    schemaVersion: int = SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(default="Unnamed character", max_length=120)
    order: int = 0
    # The old figure's look, no longer drawn: it is kept as it was so that nothing the author made is lost.
    look: CharacterLook = Field(default_factory=CharacterLook)
    portrait: CharacterPortrait = Field(default_factory=CharacterPortrait)
    # How the character looks, made in the character creator (C3); none = not made yet (the creator starts from the portrait).
    creatorLook: Optional[CreatorLook] = None
    profile: CharacterProfile = Field(default_factory=CharacterProfile)
    possessions: list[CharacterPossession] = Field(default_factory=list)
    relationships: list[CharacterRelationship] = Field(default_factory=list)
    states: list[CharacterState] = Field(default_factory=list)
    arc: list[ArcStage] = Field(default_factory=list)
    events: list[LifeEvent] = Field(default_factory=list)
    # The chapters and scenes of the outline the author has tagged this character on (outline node ids, in the order they were tagged).
    appearances: list[str] = Field(default_factory=list)
    # (R3) When the character was born, on one of the project's calendars: their age at a point of the story is worked out from it.
    born: Optional[TimeMoment] = None
    # What readers may see of this character (see ReaderShare); `fields` and `reveals` are keyed by CHARACTER_SHARE_FIELDS and "field:<id>".
    reader: ReaderShare = Field(default_factory=ReaderShare)
    updatedAt: datetime = Field(default_factory=utcnow)

    @field_validator("born", mode="before")
    @classmethod
    def _born(cls, value: Any) -> Any:
        if isinstance(value, TimeMoment):
            return value
        if not isinstance(value, dict):
            return None
        try:
            return TimeMoment.model_validate(value)
        except Exception:  # noqa: BLE001 (a birth date that cannot be read is none)
            return None

    @field_validator("reader", mode="before")
    @classmethod
    def _reader_share(cls, value: Any) -> Any:
        return _share_of(value)

    @field_validator("name", mode="before")
    @classmethod
    def _name_or_default(cls, value: Any) -> Any:
        text = value.strip()[:120] if isinstance(value, str) else ""
        return text or "Unnamed character"

    @field_validator("profile", mode="before")
    @classmethod
    def _profile(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, CharacterProfile)) else {}

    @field_validator("possessions", mode="before")
    @classmethod
    def _possessions(cls, value: Any) -> Any:
        return _unique_items(value, CharacterPossession, CHARACTER_MAX_POSSESSIONS)

    @field_validator("relationships", mode="before")
    @classmethod
    def _relationships(cls, value: Any) -> Any:
        return _unique_items(value, CharacterRelationship, CHARACTER_MAX_RELATIONSHIPS)

    @field_validator("states", mode="before")
    @classmethod
    def _states(cls, value: Any) -> Any:
        return _unique_items(value, CharacterState, CHARACTER_MAX_STATES)

    @field_validator("arc", mode="before")
    @classmethod
    def _arc(cls, value: Any) -> Any:
        return _unique_items(value, ArcStage, CHARACTER_MAX_STAGES)

    @field_validator("events", mode="before")
    @classmethod
    def _events(cls, value: Any) -> Any:
        return _unique_items(value, LifeEvent, CHARACTER_MAX_EVENTS)

    @field_validator("appearances", mode="before")
    @classmethod
    def _appearances(cls, value: Any) -> Any:
        out: list[str] = []
        for item in value if isinstance(value, list) else []:
            text = _cut(item, 80)
            if text and text not in out:
                out.append(text)
            if len(out) >= CHARACTER_MAX_APPEARANCES:
                break
        return out

    @field_validator("look", mode="before")
    @classmethod
    def _look(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, CharacterLook)) else {}

    @field_validator("portrait", mode="before")
    @classmethod
    def _portrait(cls, value: Any) -> Any:
        return _portrait_or_default(value)

    @field_validator("creatorLook", mode="before")
    @classmethod
    def _creator_look(cls, value: Any) -> Any:
        return creator_look_or_none(value)


class EditionMap(BaseModel):
    """A published map as it was when the edition was made; `doc.reader` says what is shown from which chapter."""

    mapId: str
    doc: MapDoc


class EditionCharacterField(BaseModel):
    key: str
    label: str
    value: str
    revealAt: Optional[int] = None


class EditionRelationship(BaseModel):
    targetId: str
    label: str
    description: str = ""


class EditionCharacter(BaseModel):
    """A published character as it was when the edition was made: the portrait, the public fields only (not the rest of the profile) and the links."""

    characterId: str
    name: str
    revealAt: Optional[int] = None
    look: CharacterLook
    # How the card is drawn: the look (C3; an edition made before looks has none) and the older portrait, the look's source until it is made (an edition made before
    # portraits has none: the reader's view then draws the default look).
    portrait: Optional[CharacterPortrait] = None
    creatorLook: Optional[CreatorLook] = None
    fields: list[EditionCharacterField] = Field(default_factory=list)
    relationships: list[EditionRelationship] = Field(default_factory=list)
    relationshipsRevealAt: Optional[int] = None

    @field_validator("portrait", mode="before")
    @classmethod
    def _edition_portrait(cls, value: Any) -> Any:
        return _portrait_or_none(value)

    @field_validator("creatorLook", mode="before")
    @classmethod
    def _edition_look(cls, value: Any) -> Any:
        return creator_look_or_none(value)



BookEdition.model_rebuild()
BookListing.model_rebuild()


ITEM_MAX_PER_PROJECT = 400
ITEM_MAX_HOLDINGS = 200
ITEM_MAX_HOLDERS = 12
ITEM_MAX_STATES = 100
ITEM_MAX_AMOUNT = 1_000_000
# The chapters and scenes an item keeps as set aside (a word taken for its name that is not it), the last ones kept.
ITEM_MAX_SET_ASIDE = 500
ITEM_POINT_ID = re.compile(r"^[A-Za-z0-9_-]{1,160}$")
# The kinds an item starts with; the list writers choose from is the admin's (item_kinds_store), and an item keeps a kind the list has dropped.
ITEM_KINDS = ("weapon", "tool", "clothing", "jewel", "document", "vehicle", "treasure", "other")
# The id of an item picture in the character creator's library (character_library_schema.CREATOR_ID).
ITEM_PICTURE_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,80}$")
ITEM_KIND_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
ITEM_HOLDER = re.compile(r"^(char|place|item):[A-Za-z0-9_/-]{1,160}$")


def item_holders(value: Any) -> list[str]:
    """Who holds an item in one holding: one or more characters (`char:<id>`, together), or one place (`place:<mapId>/<symbolId>`), or one other item that it is inside
    (`item:<id>`); none is nobody known. A list that mixes them keeps what its first ref is: characters only, or the one place or item."""
    refs: list[str] = []
    for ref in value if isinstance(value, list) else []:
        if isinstance(ref, str) and ITEM_HOLDER.match(ref) and ref not in refs:
            refs.append(ref)
    if not refs:
        return []
    if not refs[0].startswith("char:"):
        return refs[:1]
    return [r for r in refs if r.startswith("char:")][:ITEM_MAX_HOLDERS]


class ItemHolding(AtTime):
    """Who has an item from a point of the story: `holders` (see `item_holders`; none is nobody known: lost, hidden or not yet made), and for a counted item how many
    (`amount`). `at` is the outline chapter or scene it starts at (empty: from the start of the story). An item that is not counted has one holding at a time, the last
    that has started; a counted one has one for each set of holders, so it can be shared out (itemModel.ts works out who has what; nothing of that is stored)."""

    id: str = Field(min_length=1, max_length=40)
    holders: list[str] = Field(default_factory=list)
    at: str = Field(default="", max_length=80)
    note: str = Field(default="", max_length=500)
    amount: Optional[int] = None

    @model_validator(mode="before")
    @classmethod
    def _one_holder(cls, data: Any) -> Any:
        # A holding of project file format 9 or older named one `holder`.
        if isinstance(data, dict) and "holders" not in data and "holder" in data:
            old = data.get("holder")
            data = {**data, "holders": [old] if isinstance(old, str) and old else []}
        return data

    @field_validator("holders", mode="before")
    @classmethod
    def _holders(cls, value: Any) -> Any:
        return item_holders(value)

    @field_validator("amount", mode="before")
    @classmethod
    def _amount(cls, value: Any) -> Any:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            return None
        return max(0, min(ITEM_MAX_AMOUNT, int(value)))

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("note", mode="before")
    @classmethod
    def _note(cls, value: Any) -> Any:
        return _cut(value, 500)


class ItemState(AtTime):
    """How an item is from a point of the story on (the sword broken in Ch 12, mended in Ch 20): a few words and, if wanted, a picture and a colour of its own. It holds
    until the next."""

    id: str = Field(min_length=1, max_length=40)
    at: str = Field(default="", max_length=80)
    text: str = Field(default="", max_length=500)
    color: str = ""
    # An item picture of the character creator's library (empty: the item's own).
    picture: str = ""

    @field_validator("picture", mode="before")
    @classmethod
    def _picture(cls, value: Any) -> Any:
        return value if isinstance(value, str) and ITEM_PICTURE_ID.match(value) else ""

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        return _cut(value, 80)

    @field_validator("text", mode="before")
    @classmethod
    def _text(cls, value: Any) -> Any:
        return _cut(value, 500)

    @field_validator("color", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        return value.lower() if isinstance(value, str) and re.match(r"^#[0-9a-fA-F]{6}$", value) else ""


class ItemDoc(BaseModel):
    """A thing of the story that can pass from hand to hand: a sword, a letter, a ring. The library is shared by the whole cast; who has it, and when, is its `holdings`."""

    schemaVersion: int = SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(default="Unnamed item", max_length=120)
    order: int = 0
    kind: str = "other"
    description: str = Field(default="", max_length=4000)
    notes: str = Field(default="", max_length=4000)
    # Its colour, `#rrggbb` (the author's own; empty = its picture's own colour, or none).
    color: str = ""
    # Its picture: an item picture of the character creator's library, picked from tiles (empty = none).
    picture: str = ""
    # Worn: an accessory or a garment of the character creator's library this item is (the satchel is the Shoulder bag); a character's figure wears it while they have
    # the item, from the point they get it until they give it away (empty = not worn).
    wornAs: str = ""
    # Whether it is a number of things (30 silver coins): each holding then says how many.
    counted: bool = False
    holdings: list[ItemHolding] = Field(default_factory=list)
    states: list[ItemState] = Field(default_factory=list)
    # The chapters and scenes where a word the Draft took for this item's name is not it (set aside, so it is not listed to record again).
    setAside: list[str] = Field(default_factory=list)
    updatedAt: datetime = Field(default_factory=utcnow)

    @field_validator("name", mode="before")
    @classmethod
    def _name_or_default(cls, value: Any) -> Any:
        text = value.strip()[:120] if isinstance(value, str) else ""
        return text or "Unnamed item"

    @field_validator("setAside", mode="before")
    @classmethod
    def _set_aside(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return []
        out: list[str] = []
        for v in value:
            if isinstance(v, str) and ITEM_POINT_ID.match(v) and v not in out:
                out.append(v)
        return out[-ITEM_MAX_SET_ASIDE:]

    @field_validator("kind", mode="before")
    @classmethod
    def _kind(cls, value: Any) -> Any:
        text = value.strip().lower() if isinstance(value, str) else ""
        return text if ITEM_KIND_ID.match(text) else "other"

    @field_validator("description", "notes", mode="before")
    @classmethod
    def _long(cls, value: Any) -> Any:
        return _cut(value, 4000)

    @field_validator("color", mode="before")
    @classmethod
    def _color(cls, value: Any) -> Any:
        return value.lower() if isinstance(value, str) and re.match(r"^#[0-9a-fA-F]{6}$", value) else ""

    @field_validator("picture", mode="before")
    @classmethod
    def _picture(cls, value: Any) -> Any:
        return value if isinstance(value, str) and ITEM_PICTURE_ID.match(value) else ""

    @field_validator("wornAs", mode="before")
    @classmethod
    def _worn_as(cls, value: Any) -> Any:
        return value if isinstance(value, str) and ITEM_PICTURE_ID.match(value) else ""

    @field_validator("holdings", mode="before")
    @classmethod
    def _holdings(cls, value: Any) -> Any:
        return _unique_items(value, ItemHolding, ITEM_MAX_HOLDINGS)

    @field_validator("states", mode="before")
    @classmethod
    def _states(cls, value: Any) -> Any:
        return _unique_items(value, ItemState, ITEM_MAX_STATES)

    @field_validator("counted", mode="before")
    @classmethod
    def _counted(cls, value: Any) -> Any:
        return value is True

    @model_validator(mode="after")
    def _not_inside_itself(self) -> "ItemDoc":
        for h in self.holdings:
            if h.holders == [f"item:{self.id}"]:
                h.holders = []
            if not self.counted:
                h.amount = None
        return self


# ItemKind (a kind of item in the admin's list) is kept with the character creator's library, whose editor keeps the list (character_library_schema.py).


WORLD_LINK_REF = re.compile(r"^(plot|char|place|item|scene):[A-Za-z0-9_/-]{1,160}$")
WORLD_MAX_LINKS = 2000


class WorldLink(BaseModel):
    """A link between two things of different kinds: a plot node (`plot:<id>`), a character (`char:<id>`), a place, a named symbol of a map (`place:<mapId>/<symbolId>`),
    an item of the library (`item:<id>`) or a chapter or scene of the outline (`scene:<id>`).
    It is one record for both ends, so it reads the same from either."""

    a: str
    b: str

    @model_validator(mode="after")
    def _refs(self) -> "WorldLink":
        if not WORLD_LINK_REF.match(self.a) or not WORLD_LINK_REF.match(self.b) or self.a.split(":")[0] == self.b.split(":")[0]:
            raise ValueError("a link joins two refs of different kinds")
        if self.a > self.b:
            self.a, self.b = self.b, self.a
        return self


class StoppedAt(BaseModel):
    """Where the writing stopped: the outline node whose text the cursor was in (none: the project's own text) and how far into it."""

    nodeId: Optional[str] = Field(default=None, max_length=200)
    offset: int = Field(default=0, ge=0)
    at: datetime = Field(default_factory=utcnow)


class DeskState(BaseModel):
    """The desk's own memory of a project, so that it opens where the writing stopped: the place, and the line the writer left for next time."""

    stoppedAt: Optional[StoppedAt] = None
    next: str = Field(default="", max_length=500)


class ProjectFile(BaseModel):
    schemaVersion: int = PROJECT_FILE_VERSION
    # Which scheme the stored level colours use (HUE_SCHEME); a file without it is scheme 1.
    hueScheme: int = HUE_SCHEME
    index: ProjectIndex
    outline: OutlineTree = Field(default_factory=OutlineTree)
    plot: PlotTree = Field(default_factory=PlotTree)
    drafts: dict[str, DraftChapter] = Field(default_factory=dict)
    revisions: dict[str, list[RevisionSnapshot]] = Field(default_factory=dict)
    publications: dict[str, list[Publication]] = Field(default_factory=dict)
    # Book id -> how it is published in the Reader's library; chapter id -> the author's footnotes and flagged passages.
    bookListings: dict[str, BookListing] = Field(default_factory=dict)
    chapterNotes: dict[str, ChapterAuthorNotes] = Field(default_factory=dict)
    outlineHistory: list[TreeSnapshot] = Field(default_factory=list)
    plotHistory: list[TreeSnapshot] = Field(default_factory=list)
    activity: DailyActivityLog = Field(default_factory=DailyActivityLog)
    schedule: ScheduleCompletionLog = Field(default_factory=ScheduleCompletionLog)
    facets: FacetActivity = Field(default_factory=FacetActivity)
    revisionFlags: list[RevisionFlag] = Field(default_factory=list)
    marks: list[DraftMark] = Field(default_factory=list)
    notes: list[ProjectNote] = Field(default_factory=list)
    planner: Planner = Field(default_factory=Planner)
    # The global Schedule's plan (schedule_schema.py). Empty until the Writer switches to it (GS9), when `planner` is brought into it.
    plan: SchedulePlan = Field(default_factory=SchedulePlan)
    # Map id -> the map. A map that cannot be read is dropped from here (and kept in quarantine), so the other maps still load.
    maps: dict[str, MapDoc] = Field(default_factory=dict)
    # Character id -> the character (the cast). Read the way the maps are: one that cannot be read is dropped and kept in quarantine.
    characters: dict[str, CharacterDoc] = Field(default_factory=dict)
    # Links between plot nodes, characters and places (see WorldLink); one that points at something that is gone is not shown and goes at the next change.
    worldLinks: list[WorldLink] = Field(default_factory=list)
    # Item id -> the item (the library of things that pass from hand to hand). Read the way the characters are.
    items: dict[str, ItemDoc] = Field(default_factory=dict)
    # The project's own biomes (besides the admin's list): a writer's crystal fields or ash plains; ids start with "own_".
    mapBiomes: list[MapBiome] = Field(default_factory=list)
    scrap: ScrapRegistry = Field(default_factory=ScrapRegistry)
    # Changes to the project's settings (time systems, colour), newest last; see SettingsLogEntry.
    settingsLog: list[SettingsLogEntry] = Field(default_factory=list)
    # The desk's memory of the project (where the writing stopped, the "next" line). Empty until the desk writes it.
    desk: DeskState = Field(default_factory=DeskState)
    # Sections that could not be read, as they were stored: key -> (raw value, the default put in their place). Not persisted by itself: the
    # store writes the raw value back unless the section was replaced, so an unreadable section is kept for a build that can read it.
    _unreadable: dict[str, tuple[Any, Any]] = PrivateAttr(default_factory=dict)
    # Set when reading the file upgraded something in memory (maps traced into biome shapes): the store writes it back once.
    _maps_upgraded: bool = PrivateAttr(default=False)
    # Set when reading the file brought its story to the bookcase's rules (bookcase_rules): the store writes it back once.
    _story_upgraded: bool = PrivateAttr(default=False)
    # What the plan's upgrade put by for the writer's library (schedule_rules.upgrade_on_read), handed on when the file is written.
    _plan_library: list[Any] = PrivateAttr(default_factory=list)
    # Set when reading the file made Setting a tree of places (setting_places, ST3): the store writes it back once.
    _places_upgraded: bool = PrivateAttr(default=False)
    # ST9: reading made its time systems calendars (time_rules.py).
    _time_upgraded: bool = PrivateAttr(default=False)
    _versions_upgraded: bool = PrivateAttr(default=False)
    # Set when the desk's rules were applied to it (desk_rules.py): the store writes it back once. Nothing sets it until the desk is turned on.
    _desk_upgraded: bool = PrivateAttr(default=False)
    # R3: reading brought its characters to the sheet's rules (character_rules.py): the store writes it back once.
    _sheet_upgraded: bool = PrivateAttr(default=False)

    @field_validator("mapBiomes", mode="before")
    @classmethod
    def _map_biomes(cls, value: Any) -> Any:
        return biome_list(value, MAP_MAX_PROJECT_BIOMES)


# ---------------------------------------------------------------------------
# User settings: per-user look-and-feel that must survive relaunches of the
# packaged app (whose backend port -- and so the browser localStorage origin
# -- changes every launch): time-of-day theme palettes, UI preferences, and a
# small key/value map of the Writer's saved UI state (the things that used to
# live only in localStorage). Global (not project-scoped), at
# %APPDATA%\Scriblr\user-settings.json, a sibling of presets.json. Its own
# schema version, independent of SCHEMA_VERSION.
#
# A zone's palette is just four hues (theme, accent, alert, admin accent): the
# zone's saturation and lightness are a fixed look the frontend owns
# (frontend/src/theme/zoneLooks.ts). Files saved by older versions also hold a
# saturation per colour and a brightness; they still load (extra fields are
# ignored) and are dropped the next time the settings are saved.
#
# The account's hue list (ThemeSettings.hues, up to ten swatches) and each zone's links (which swatch each role uses) are optional with
# defaults, so a file saved without them still loads; the frontend seeds them from the hues in use (frontend/src/theme/zones.ts).
# A role's hue in the palette is always kept equal to its linked swatch's, so nothing that reads the palette needs to know about links.
#
# Only value RANGES are validated here. A validation failure would quarantine
# the whole file, so anything subtler is left to the client to normalize on load.
# ---------------------------------------------------------------------------

ZoneKey = Literal["dawn", "day", "dusk", "night"]


class ThemeHue(BaseModel):
    h: int = Field(ge=0, le=360)


class ZonePalette(BaseModel):
    theme: ThemeHue
    accent: ThemeHue
    alert: ThemeHue
    accent2: ThemeHue


THEME_HUES_MAX = 10


class ThemeSwatch(BaseModel):
    """A hue in the account's list: roles are dropped onto it, and editing it changes every role that uses it."""

    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
    h: int = Field(ge=0, le=360)


class ZoneLinks(BaseModel):
    """The id of the swatch each role of a zone uses (None = not linked to one)."""

    theme: Optional[str] = None
    accent: Optional[str] = None
    alert: Optional[str] = None
    accent2: Optional[str] = None


class ZoneConfig(BaseModel):
    configured: bool
    # Minutes after midnight, in 10-minute steps.
    startMinute: int = Field(ge=0, le=1430)
    palette: ZonePalette
    links: ZoneLinks = Field(default_factory=ZoneLinks)

    @field_validator("startMinute")
    @classmethod
    def _ten_minute_steps(cls, v: int) -> int:
        if v % 10 != 0:
            raise ValueError("startMinute must be a multiple of 10")
        return v


class ThemeZones(BaseModel):
    dawn: ZoneConfig
    day: ZoneConfig
    dusk: ZoneConfig
    night: ZoneConfig


class ThemeSettings(BaseModel):
    timeBasedEnabled: bool = False
    override: Optional[ZoneKey] = None
    zones: ThemeZones
    hues: list[ThemeSwatch] = Field(default_factory=list, max_length=THEME_HUES_MAX)


class UiSettings(BaseModel):
    viewAs: Optional[Literal["user", "admin"]] = None
    # Kept for older files; the shell no longer reads it (the shell round, 2026-12-06: each rail's side is its own setting).
    handedness: Literal["left", "right"] = "right"
    # The side of the screen each side interface's rail is on (the user picks each): HUI's and AUI's.
    huiSide: Literal["left", "right"] = "left"
    auiSide: Literal["left", "right"] = "right"
    # Autosave preference: on/off, and how long the editors wait without a
    # change before saving (the app offers 1, 5 or 10 minutes; older values of 30 seconds up to 10 minutes stay valid).
    autosaveEnabled: bool = False
    autosaveSeconds: int = Field(default=60, ge=30, le=600, multiple_of=30)


class UserSettings(BaseModel):
    schemaVersion: int = 1
    theme: ThemeSettings
    ui: UiSettings = Field(default_factory=UiSettings)
    kv: dict[str, Any] = Field(default_factory=dict)
    migratedFromLocal: bool = False
    # Changes to the theme and UI settings, newest last (see SettingsLogEntry): what Undo reads.
    activityLog: list[SettingsLogEntry] = Field(default_factory=list)
