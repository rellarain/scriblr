from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..deps import get_app_data_storage_root
from ..storage import account_store, feedback
from ..storage import notifications_store as store
from ..storage.notifications_store import Kind, Kinds, NewNotice, NotificationsView
from .feedback import _work

# The user's notifications (UUI U4): feedback replies (worked out here from what the account sent), schedule reminders and goals (posted by the
# app), and requests; an unread count, read and dismiss, and which kinds are on.
router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def _derived(app_root: Path) -> list[NewNotice]:
    account = account_store.load_existing(app_root)
    if account is None:
        return []
    try:
        mine = feedback.mine(feedback.load(app_root), account.orgId, _work(app_root))
    except Exception:  # an unreadable feedback file gives no notices; the feedback tile says why
        return []
    return store.feedback_notices(mine)


@router.get("", response_model=NotificationsView)
def get_notifications(app_root: Path = Depends(get_app_data_storage_root)) -> NotificationsView:
    """The notices not dismissed, of the kinds that are on, newest first, with how many are unread."""
    return store.refresh(app_root, _derived(app_root))


@router.post("", response_model=NotificationsView)
def post_notifications(body: list[NewNotice], app_root: Path = Depends(get_app_data_storage_root)) -> NotificationsView:
    """Keep notices the app worked out (schedule reminders, goals and streaks), each once under its key."""
    if len(body) > 50:
        raise HTTPException(status_code=422, detail="At most 50 notices at a time.")
    return store.push(app_root, body)


@router.put("/kinds", response_model=NotificationsView)
def put_kinds(body: Kinds, app_root: Path = Depends(get_app_data_storage_root)) -> NotificationsView:
    """Which kinds of notice are on (Settings › Dashboard)."""
    return store.set_kinds(app_root, body)


class MarkBody(BaseModel):
    read: Optional[bool] = None
    dismissed: Optional[bool] = None


@router.put("/{notice_id}", response_model=NotificationsView)
def put_notice(notice_id: str, body: MarkBody, app_root: Path = Depends(get_app_data_storage_root)) -> NotificationsView:
    """Mark a notice read or unread, or dismiss it (a dismissed one never comes back)."""
    try:
        return store.mark(app_root, notice_id, body.read, body.dismissed)
    except store.NoticeNotFoundError as exc:
        raise HTTPException(status_code=404, detail="No such notice.") from exc


class ReadAllBody(BaseModel):
    kind: Optional[Kind] = None


@router.post("/read", response_model=NotificationsView)
def post_read_all(body: ReadAllBody, app_root: Path = Depends(get_app_data_storage_root)) -> NotificationsView:
    """Mark every notice read, or every one of a kind."""
    return store.read_all(app_root, body.kind)
