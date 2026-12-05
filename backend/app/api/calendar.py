from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root
from ..storage import calendar_store as store
from ..storage.calendar_store import BLOCKS_MAX, CalendarFile, RoleBlock

# The user's own blocks for reading, learning and admin work (UUI U5), the roles with no planner of their own; the Schedule console reads them
# with the writing planners and the helper weeks.
router = APIRouter(prefix="/api/calendar", tags=["calendar"])


class CalendarBody(BaseModel):
    blocks: list[RoleBlock] = Field(default_factory=list, max_length=BLOCKS_MAX)


@router.get("", response_model=CalendarFile)
def get_calendar(app_root: Path = Depends(get_app_data_storage_root)) -> CalendarFile:
    return store.load(app_root)


@router.put("", response_model=CalendarFile)
def put_calendar(body: CalendarBody, app_root: Path = Depends(get_app_data_storage_root)) -> CalendarFile:
    """Replace the blocks (the app changes the whole list, as it does a planner)."""
    try:
        return store.replace(app_root, body.blocks)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
