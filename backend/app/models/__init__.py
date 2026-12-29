from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from ..storage.schema import (
    MAX_LEVEL_HUE,
    PROJECT_DESCRIPTION_MAX,
    PROJECT_TITLE_MAX,
    BookProgress,
    HUE_RANGE_OPTIONS,
    Measure,
    MIN_LEVEL_HUE,
    OutlineNode,
    OutlineNodeKind,
    OutlineTree,
    PlotlineProgress,
    PlotNode,
    PlotNodeKind,
    PlotTree,
    PreviewFormat,
    ProjectIndex,
    ProjectPriority,
    ProjectRoutine,
    TimeSystem,
)


class CreateProjectRequest(BaseModel):
    title: str
    # One of the writer's project templates (storage/project_templates.py) to start from.
    templateId: Optional[str] = None


class UpdateProjectRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=PROJECT_TITLE_MAX)
    description: Optional[str] = Field(default=None, max_length=PROJECT_DESCRIPTION_MAX)
    wordCountTarget: Optional[int] = None
    bookCountTarget: Optional[int] = None
    bookWordCountTarget: Optional[int] = None
    chapterWordCountTarget: Optional[int] = None
    priorities: Optional[list[ProjectPriority]] = None
    routines: Optional[list[ProjectRoutine]] = None
    outlineLevels: Optional[list[OutlineNodeKind]] = None
    plotLevels: Optional[list[PlotNodeKind]] = None
    readLevels: Optional[list[OutlineNodeKind]] = None
    timeSystems: Optional[list[TimeSystem]] = None
    themeHue: Optional[int] = Field(default=None, ge=MIN_LEVEL_HUE, le=MAX_LEVEL_HUE)
    hueInherit: Optional[bool] = None
    hueRange: Optional[int] = None
    draftFormat: Optional[PreviewFormat] = None
    smartTyping: Optional[bool] = None
    spelling: Optional[bool] = None
    # The Setting element's levels in use and their hues (ST3), read as ProjectSettings reads them.
    settingLevels: Optional[list[str]] = None
    settingLevelHues: Optional[dict[str, int]] = None
    # The desk: the structure guide laid over the project's books (empty: none).
    guideId: Optional[str] = Field(default=None, max_length=80)
    # (R3) The areas of a character this project does not use (ids of the Character element's fieldsets and fields); the whole list.
    characterAreasOff: Optional[list[str]] = Field(default=None, max_length=200)

    @field_validator("hueRange")
    @classmethod
    def _hue_range_is_an_option(cls, value: Optional[int]) -> Optional[int]:
        if value is not None and value not in HUE_RANGE_OPTIONS:
            raise ValueError(f"a hue range is one of {', '.join(str(o) for o in HUE_RANGE_OPTIONS)}")
        return value

    @field_validator("title")
    @classmethod
    def _title_is_a_name(cls, value: Optional[str]) -> Optional[str]:
        """A project's name is kept without the spaces round it, and cannot be blank."""
        if value is None:
            return None
        name = value.strip()
        if not name:
            raise ValueError("a project needs a name")
        return name


class ScheduleCompletionsRequest(BaseModel):
    completedItemIds: list[str]


class ProjectSummaryResponse(BaseModel):
    index: ProjectIndex
    outline: Optional[OutlineTree] = None
    plot: Optional[PlotTree] = None
    warnings: list[str] = []


class ProjectShelf(BaseModel):
    """What a project's shelf shows as it is worked on: its books' bars, the words of the whole project, and its plotlines."""

    progress: dict[str, BookProgress] = {}
    words: Measure = Measure()
    plotlines: list[PlotlineProgress] = []


class ProjectOverview(BaseModel):
    """What the shelves need of one project: its index, its outline nodes and the progress bars of its books."""

    index: ProjectIndex
    outline: list[OutlineNode] = []
    progress: dict[str, BookProgress] = {}
    # The shelf's two bars (the Writer as a bookcase): the words written of the words planned, and a part for each plotline with plotpoints.
    words: Measure = Measure()
    plotlines: list[PlotlineProgress] = []


class UpsertDraftRequest(BaseModel):
    outlineNodeId: str
    body: str


class AddCommentRequest(BaseModel):
    momentId: str
    body: str
    anchorStart: int
    anchorEnd: int
    flag: Optional[Literal["primary", "secondary"]] = None


class UpdateCommentRequest(BaseModel):
    body: Optional[str] = None
    flag: Optional[Literal["primary", "secondary"]] = None


class DiffOp(BaseModel):
    op: Literal["equal", "insert", "delete"]
    text: str


class DiffResponse(BaseModel):
    ops: list[DiffOp]


class OutlineSnapshotDetail(BaseModel):
    snapshotId: str
    createdAt: datetime
    trigger: str
    nodes: list[OutlineNode]


class OutlineRevertResponse(BaseModel):
    safetySnapshotId: Optional[str] = None
    outline: OutlineTree


class PlotSnapshotDetail(BaseModel):
    snapshotId: str
    createdAt: datetime
    trigger: str
    nodes: list[PlotNode]


class PlotRevertResponse(BaseModel):
    safetySnapshotId: Optional[str] = None
    plot: PlotTree


class RestoreScrapRequest(BaseModel):
    parentId: str
    title: Optional[str] = None
