from pathlib import Path

from fastapi import APIRouter, Depends

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import account_store as store
from ..storage.account_store import AccountPlan, AccountView

# The local account (UUI U1): who is signed in on this machine, the plan (what it opens and holds), the roles held and what is used.
router = APIRouter(prefix="/api/account", tags=["account"])


@router.get("", response_model=AccountView)
def get_account(app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """The account, made the first time it is read (the owner, on Both)."""
    return store.view(app_root, root)


@router.put("/plan", response_model=AccountView)
def put_plan(body: AccountPlan, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """Change the plan (no charge in phase 1). Refused (409) while more is kept than the new plan holds."""
    return store.set_plan(app_root, root, body)
