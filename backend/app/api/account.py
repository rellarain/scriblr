from pathlib import Path

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import account_store as store
from ..storage.account_store import AccountPlan, AuthorLink, AccountView, PasskeyChallenge

# The local account (UUI U1): who is signed in on this machine, the plan (what it opens and holds), the roles held and what is used.
router = APIRouter(prefix="/api/account", tags=["account"])


@router.get("", response_model=AccountView)
def get_account(app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """The account, made the first time it is read (the owner, on Both)."""
    return store.view(app_root, root)


class ProfileBody(BaseModel):
    name: str = Field(max_length=store.NAME_MAX)
    email: str = Field(default="", max_length=store.EMAIL_MAX)
    penName: str = Field(default="", max_length=store.PEN_NAME_MAX)
    bio: str = Field(default="", max_length=store.BIO_MAX)
    links: list[AuthorLink] = Field(default_factory=list, max_length=store.LINKS_MAX)


class PictureBody(BaseModel):
    picture: Optional[str] = None


class PasswordBody(BaseModel):
    current: Optional[str] = Field(default=None, max_length=store.PASSWORD_MAX)
    new: str = Field(max_length=store.PASSWORD_MAX)


class PasskeyBody(BaseModel):
    name: str = Field(default="", max_length=80)
    credentialId: str = Field(max_length=1000)
    publicKey: str = Field(max_length=4000)
    algorithm: int = -7
    clientDataJSON: str = Field(max_length=4000)


def _refused(exc: store.AccountInputError) -> HTTPException:
    return HTTPException(status_code=422, detail=str(exc))


@router.put("/profile", response_model=AccountView)
def put_profile(body: ProfileBody, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """The account's name and email, and the author profile: the pen name, the bio and the links (U2)."""
    try:
        return store.set_profile(app_root, root, body.name, body.email, body.penName, body.bio, body.links)
    except store.AccountInputError as exc:
        raise _refused(exc) from exc


@router.put("/picture", response_model=AccountView)
def put_picture(body: PictureBody, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """The picture (a PNG, JPEG or WebP data URL), or none."""
    try:
        return store.set_picture(app_root, root, body.picture)
    except store.AccountInputError as exc:
        raise _refused(exc) from exc


@router.put("/password", response_model=AccountView)
def put_password(body: PasswordBody, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """Set the password, or change it with the current one."""
    try:
        return store.set_password(app_root, root, body.current, body.new)
    except store.AccountInputError as exc:
        raise _refused(exc) from exc


@router.post("/passkeys/challenge", response_model=PasskeyChallenge)
def post_passkey_challenge(app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> PasskeyChallenge:
    """What the browser needs to make a passkey for this account (a challenge good for five minutes)."""
    return store.passkey_challenge(app_root, root)


@router.post("/passkeys", response_model=AccountView)
def post_passkey(body: PasskeyBody, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """Keep a passkey the browser made for a challenge given out here."""
    try:
        return store.add_passkey(app_root, root, body.name, body.credentialId, body.publicKey, body.algorithm, body.clientDataJSON)
    except store.AccountInputError as exc:
        raise _refused(exc) from exc


@router.delete("/passkeys/{passkey_id}", response_model=AccountView)
def delete_passkey(passkey_id: str, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    try:
        return store.remove_passkey(app_root, root, passkey_id)
    except store.AccountInputError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.put("/plan", response_model=AccountView)
def put_plan(body: AccountPlan, app_root: Path = Depends(get_app_data_storage_root), root: Path = Depends(get_storage_root)) -> AccountView:
    """Change the plan (no charge in phase 1). Refused (409) while more is kept than the new plan holds."""
    return store.set_plan(app_root, root, body)
