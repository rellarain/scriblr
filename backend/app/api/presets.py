from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

from ..deps import get_app_data_storage_root
from ..storage import presets_store as store
from ..storage.schema import PresetCatalog, PresetDraftList, PublishedPresetList

router = APIRouter(prefix="/api/presets", tags=["presets"])


@router.get("", response_model=PresetCatalog)
def get_presets(root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    """The whole catalog as the admin page edits it: every preset's draft, its published copy and its earlier versions."""
    return store.load_presets(root)


@router.put("", response_model=PresetCatalog)
def put_presets(body: PresetDraftList, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    """Save the drafts (in order). Published copies and history are kept; a preset left out is deleted."""
    return store.save_drafts(root, body)


@router.get("/published", response_model=PublishedPresetList)
def get_published_presets(root: Path = Depends(get_app_data_storage_root)) -> PublishedPresetList:
    """What the Writer's '+ Preset' selector offers: the published copies only."""
    return store.published_presets(root)


# ---- the elements' cards (PE3): one for each of the six built-in elements, versioned as a preset is

def _element_action(run, *args) -> PresetCatalog:
    try:
        return run(*args)
    except (store.UnknownElementError, store.UnknownVersionError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except store.NotPublishedError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/elements/{element}/publish", response_model=PresetCatalog)
def publish_element(element: str, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    """Publish the element's card: every project's element gets it, locked."""
    return _element_action(store.publish_element, root, element)


@router.post("/elements/{element}/unpublish", response_model=PresetCatalog)
def unpublish_element(element: str, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    return _element_action(store.unpublish_element, root, element)


@router.post("/elements/{element}/discard", response_model=PresetCatalog)
def discard_element_changes(element: str, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    return _element_action(store.discard_element_changes, root, element)


@router.post("/elements/{element}/restore/{version}", response_model=PresetCatalog)
def restore_element_version(element: str, version: int, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    return _element_action(store.restore_element_version, root, element, version)


@router.post("/{preset_id}/publish", response_model=PresetCatalog)
def publish_preset(preset_id: str, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    try:
        return store.publish_preset(root, preset_id)
    except store.UnknownPresetError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except store.PublishRefusedError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/{preset_id}/unpublish", response_model=PresetCatalog)
def unpublish_preset(preset_id: str, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    try:
        return store.unpublish_preset(root, preset_id)
    except store.UnknownPresetError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except store.NotPublishedError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{preset_id}/discard", response_model=PresetCatalog)
def discard_preset_changes(preset_id: str, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    try:
        return store.discard_changes(root, preset_id)
    except store.UnknownPresetError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{preset_id}/restore/{version}", response_model=PresetCatalog)
def restore_preset_version(preset_id: str, version: int, root: Path = Depends(get_app_data_storage_root)) -> PresetCatalog:
    try:
        return store.restore_version(root, preset_id, version)
    except (store.UnknownPresetError, store.UnknownVersionError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
