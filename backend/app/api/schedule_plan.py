"""The global Schedule's data (roadmap GS4; storage/schedule_schema.py): a project's plan, and what the writer keeps beside the account (the pledge,
the library, the writer's own items). The app replaces a whole part when it changes it, as it does the older planner."""
from pathlib import Path

from fastapi import APIRouter, Depends

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import project_store as store
from ..storage import project_templates as templates
from ..storage.schedule_schema import LibraryEntry, OwnPlan, Pledge, SchedulePlan, WriterSchedule

project_router = APIRouter(prefix="/api/projects/{project_id}", tags=["schedule-plan"])
writer_router = APIRouter(prefix="/api/writer-schedule", tags=["schedule-plan"])


@project_router.get("/plan", response_model=SchedulePlan)
def get_plan(project_id: str, root: Path = Depends(get_storage_root)) -> SchedulePlan:
    return store.load_plan(root, project_id)


@project_router.put("/plan", response_model=SchedulePlan)
def put_plan(project_id: str, body: SchedulePlan, root: Path = Depends(get_storage_root)) -> SchedulePlan:
    store.save_plan(root, project_id, body)
    return body


@writer_router.get("", response_model=WriterSchedule)
def get_writer_schedule(app_root: Path = Depends(get_app_data_storage_root)) -> WriterSchedule:
    return templates.load_schedule(app_root)


@writer_router.put("/pledge", response_model=WriterSchedule)
def put_pledge(body: Pledge, app_root: Path = Depends(get_app_data_storage_root)) -> WriterSchedule:
    return templates.save_pledge(app_root, body)


@writer_router.put("/library", response_model=WriterSchedule)
def put_library(body: list[LibraryEntry], app_root: Path = Depends(get_app_data_storage_root)) -> WriterSchedule:
    return templates.save_library(app_root, body)


@writer_router.put("/own", response_model=WriterSchedule)
def put_own(body: OwnPlan, app_root: Path = Depends(get_app_data_storage_root)) -> WriterSchedule:
    return templates.save_own(app_root, body)
