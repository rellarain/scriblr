from pathlib import Path

from fastapi import APIRouter, Depends

from ..deps import get_app_data_storage_root, get_storage_root
from ..models import CreateProjectRequest, ProjectOverview, ProjectShelf, ProjectSummaryResponse, UpdateProjectRequest
from ..storage import account_store, book_progress, facet_activity, plot_elements, project_templates
from ..storage import project_store as store
from ..storage import settings_log
from ..storage.schema import ProjectIndex, ProjectSettings, SettingsLogEntry, drop_dangling_links, utcnow

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("", response_model=list[ProjectIndex])
def list_projects(root: Path = Depends(get_storage_root)) -> list[ProjectIndex]:
    return store.list_projects(root)


@router.get("/overview", response_model=list[ProjectOverview])
def projects_overview(root: Path = Depends(get_storage_root)) -> list[ProjectOverview]:
    """Every project with its outline and book progress, each read once: the shelves' one request instead of three per project."""
    out: list[ProjectOverview] = []
    for pf in store.iter_project_files(root):
        progress = book_progress.progress_of(pf)
        out.append(ProjectOverview(
            index=pf.index, outline=pf.outline.nodes, progress=progress,
            words=book_progress.project_words(pf, progress), plotlines=book_progress.plotline_bars(pf),
        ))
    return out


@router.post("", response_model=ProjectIndex)
def create_project(
    body: CreateProjectRequest, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> ProjectIndex:
    account_store.check_add_project(app_root, root)  # a shelf of the plan's (UUI U1)
    template = project_templates.get(app_root, body.templateId) if body.templateId else None
    index = store.create_project(root, body.title)
    if template is None:
        return index
    store.mutate(root, index.projectId, lambda pf: project_templates.apply(pf, template))
    return store.load_index(root, index.projectId)


@router.post("/{project_id}/shelve", response_model=ProjectIndex)
def shelve_project(
    project_id: str, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> ProjectIndex:
    """Put a Learning course's project on a shelf once its course is complete (it needs a free shelf, as a new project does)."""
    index = store.load_index(root, project_id)
    if index.shelved:
        return index
    account_store.check_add_project(app_root, root)
    return store.shelve_project(root, project_id)


@router.get("/{project_id}", response_model=ProjectSummaryResponse)
def get_project(
    project_id: str, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root)
) -> ProjectSummaryResponse:
    index = store.load_index(root, project_id)
    warnings: list[str] = []
    store.consolidate_project_history(root, project_id)
    facet_activity.compact_project(root, project_id)
    outline = None
    try:
        outline = store.load_outline(root, project_id)
    except store.ShardCorruptError as e:
        warnings.append(f"The outline in this project's file is corrupt and could not be read. The file as it was is kept beside it. ({e.reason})")
    plot = None
    try:
        plot = plot_elements.synced_plot(root, app_root, project_id)
    except store.ShardCorruptError as e:
        warnings.append(f"The plot in this project's file is corrupt and could not be read. The file as it was is kept beside it. ({e.reason})")
    return ProjectSummaryResponse(index=index, outline=outline, plot=plot, warnings=warnings)


@router.patch("/{project_id}", response_model=ProjectIndex)
def update_project(
    project_id: str, body: UpdateProjectRequest, root: Path = Depends(get_storage_root)
) -> ProjectIndex:
    with store.transaction(root, project_id):
        index = store.load_index(root, project_id)
        everything_before = (index.title, index.settings.model_dump(mode="json"))
        before = {
            "timeSystems": [t.model_dump(mode="json") for t in index.settings.timeSystems],
            "themeHue": index.settings.themeHue,
            "hueInherit": index.settings.hueInherit,
            "hueRange": index.settings.hueRange,
            "title": index.title,
            "description": index.settings.description,
        }
        if body.title is not None:
            index.title = body.title
        if body.description is not None:
            index.settings.description = body.description
        if body.wordCountTarget is not None:
            index.settings.wordCountTarget = body.wordCountTarget
        if body.bookCountTarget is not None:
            index.settings.bookCountTarget = body.bookCountTarget
        if body.bookWordCountTarget is not None:
            index.settings.bookWordCountTarget = body.bookWordCountTarget
        if body.chapterWordCountTarget is not None:
            index.settings.chapterWordCountTarget = body.chapterWordCountTarget
        if body.priorities is not None:
            index.settings.priorities = body.priorities
        if body.routines is not None:
            index.settings.routines = body.routines
        if body.outlineLevels is not None:
            index.settings.outlineLevels = body.outlineLevels
        if body.plotLevels is not None:
            index.settings.plotLevels = body.plotLevels
        if body.readLevels is not None:
            index.settings.readLevels = body.readLevels
        if body.timeSystems is not None:
            index.settings.timeSystems = drop_dangling_links(body.timeSystems)
        if body.themeHue is not None:
            index.settings.themeHue = body.themeHue
        if body.hueInherit is not None:
            index.settings.hueInherit = body.hueInherit
        if body.hueRange is not None:
            index.settings.hueRange = body.hueRange
        if body.draftFormat is not None:
            index.settings.draftFormat = body.draftFormat
        if body.smartTyping is not None:
            index.settings.smartTyping = body.smartTyping
        if body.spelling is not None:
            index.settings.spelling = body.spelling
        if body.settingLevels is not None:
            index.settings.settingLevels = ProjectSettings(settingLevels=body.settingLevels).settingLevels
        if body.settingLevelHues is not None:
            index.settings.settingLevelHues = ProjectSettings(settingLevelHues=body.settingLevelHues).settingLevelHues
        if body.guideId is not None:
            index.settings.guideId = body.guideId.strip() or None
        if body.characterAreasOff is not None:
            index.settings.characterAreasOff = ProjectSettings(characterAreasOff=body.characterAreasOff).characterAreasOff
        after = {
            "timeSystems": [t.model_dump(mode="json") for t in index.settings.timeSystems],
            "themeHue": index.settings.themeHue,
            "hueInherit": index.settings.hueInherit,
            "hueRange": index.settings.hueRange,
            "title": index.title,
            "description": index.settings.description,
        }
        index.updatedAt = utcnow()
        store.save_index(root, index)
        if everything_before != (index.title, index.settings.model_dump(mode="json")):
            facet_activity.record(root, project_id, "project", "setting", node_id="settings", kind="settings", label="Project settings changed")
        # A change to the name, the description, the time systems or the colour is logged with what it replaced, so it can be undone.
        if before != after:
            store.append_settings_log(root, project_id, settings_log.new_entry("project", "Project settings changed", before))
        return index


# The project's settings changes of the last days with the values they replaced, newest first (Undo reads this).
@router.get("/{project_id}/shelf", response_model=ProjectShelf)
def project_shelf(project_id: str, root: Path = Depends(get_storage_root)) -> ProjectShelf:
    """The open project's shelf: its books' bars, its words and its plotlines, asked for again as it is saved."""
    progress, words, plotlines = book_progress.get_shelf(root, project_id)
    return ProjectShelf(progress=progress, words=words, plotlines=plotlines)


@router.get("/{project_id}/settings-log", response_model=list[SettingsLogEntry])
def get_settings_log(project_id: str, root: Path = Depends(get_storage_root)) -> list[SettingsLogEntry]:
    return store.list_settings_log(root, project_id)


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, root: Path = Depends(get_storage_root)) -> None:
    store.delete_project(root, project_id)
