"""The local account (UUI slice U1): %APPDATA%\\Scriblr\\account.json, one account on this machine, a sibling of user-settings.json, reusing
project_store's atomic write and quarantine-on-corruption helpers. Accounts are local in phase 1: plans are chosen here and never charged.

It holds the name, the email, a picture, the sign-in (a password and passkeys, which Login uses), the person on the Office's roster it is (the
owner), the plan, and (U2) the author profile: a pen name, a bio and links, which the header card, HUI's Chat › User and exports show. The
password is kept as a salted PBKDF2 hash; a passkey as its credential id and public key (made in the browser with WebAuthn against a challenge
this store gave out), never served back. A plan opens interfaces and sets limits:

- **Free** opens the User, Visitor, Helper and Admin interfaces (the last two for the roles held) and Learning's user training.
- **Reader** opens the Reader too; each Reader step (Reader, Reader+ …) gives 10 borrowing credits a month, kept up to three months' worth.
- **Writer** opens the Writer too; each Writer step gives 3 project shelves (a shelf is one project) and, for each project, 5 maps, 30
  characters and 100 items.
- **Both** opens the Reader and the Writer, with a Writer step and a Reader step picked apart.

Learning follows the service: writer curricula with Writer or Both, reader curricula with Reader or Both, user training on every plan. A change
of plan that leaves more than the new plan holds (more projects than its shelves, or a project over a worldbuilding limit) is refused.

The account is made the first time it is read (the app reads it as it starts): on Both, at the smallest Writer step that holds what is kept, one
step up for room, and the Reader step that gives at least the credits the Reader's own plan gave. Until it exists nothing is limited (an
install from before U1, and the tests that never read it).

Every mutation is a read-modify-write and FastAPI runs sync endpoints on a threadpool, so a module lock serializes them."""

import base64
import hashlib
import json
import math
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field

from . import project_store, staff
from .feedback import OWNER_ID

PlanKind = Literal["free", "reader", "writer", "both"]
PLAN_NAMES: dict[str, str] = {"free": "Free", "reader": "Reader", "writer": "Writer", "both": "Both"}
Interface = Literal["uui", "vui", "lui", "wui", "rui", "hui", "aui"]
Service = Literal["user", "writer", "reader"]
Role = Literal["writer", "reader", "helper", "admin"]

MAX_STEP = 50
SHELVES_A_STEP = 3
MAPS_A_STEP = 5
CHARACTERS_A_STEP = 30
ITEMS_A_STEP = 100
CREDITS_A_STEP = 10
CREDIT_MONTHS_KEPT = 3

NAME_MAX = 80
EMAIL_MAX = 200
PICTURE_MAX = 400_000
PASSKEYS_MAX = 20
PEN_NAME_MAX = 80
BIO_MAX = 2000
LINKS_MAX = 10
LINK_NAME_MAX = 40
LINK_URL_MAX = 300
PASSWORD_MIN = 8
PASSWORD_MAX = 200
PBKDF2_ROUNDS = 200_000
CHALLENGE_SECONDS = 300
PICTURE_PREFIX = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")

_lock = threading.RLock()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AccountPlan(BaseModel):
    kind: PlanKind = "both"
    # 0 = Writer (Reader), 1 = Writer+ (Reader+) …; a step the plan does not open is kept but counts for nothing.
    writerStep: int = Field(default=0, ge=0, le=MAX_STEP)
    readerStep: int = Field(default=0, ge=0, le=MAX_STEP)


class Password(BaseModel):
    hash: str = Field(max_length=200)
    salt: str = Field(max_length=200)
    changedAt: datetime


class Passkey(BaseModel):
    id: str = Field(max_length=60)
    name: str = Field(max_length=80)
    addedAt: datetime
    credentialId: str = Field(max_length=1000)
    # The public key as the browser gives it (SubjectPublicKeyInfo, base64url) and its COSE algorithm (-7 ES256, -257 RS256).
    publicKey: str = Field(max_length=4000)
    algorithm: int = -7


class AuthorLink(BaseModel):
    name: str = Field(default="", max_length=LINK_NAME_MAX)
    url: str = Field(max_length=LINK_URL_MAX)


class AccountFile(BaseModel):
    schemaVersion: int = 1
    name: str = Field(default="Jordan Ellis", max_length=NAME_MAX)
    email: str = Field(default="", max_length=EMAIL_MAX)
    # A picture as a data URL (PNG, JPEG or WebP), or none (the initials are shown).
    picture: Optional[str] = Field(default=None, max_length=PICTURE_MAX)
    orgId: str = Field(default="ORG-4471", max_length=40)
    # The person on the Office's roster this account is (its helper and admin roles come from there).
    staffId: str = Field(default=OWNER_ID, max_length=60)
    password: Optional[Password] = None
    passkeys: list[Passkey] = Field(default_factory=list, max_length=PASSKEYS_MAX)
    plan: AccountPlan = Field(default_factory=AccountPlan)
    createdAt: datetime = Field(default_factory=_utcnow)
    # The author profile (U2): what readers and exports know the writer by.
    penName: str = Field(default="", max_length=PEN_NAME_MAX)
    bio: str = Field(default="", max_length=BIO_MAX)
    links: list[AuthorLink] = Field(default_factory=list, max_length=LINKS_MAX)


class Limits(BaseModel):
    # Project shelves; maps (not counting a map's versions), characters and items in each project; borrowing credits a month and how many are kept.
    shelves: int
    maps: int
    characters: int
    items: int
    creditsPerMonth: int
    creditsKept: int


class ProjectUse(BaseModel):
    projectId: str
    title: str
    maps: int
    characters: int
    items: int


class Usage(BaseModel):
    projects: int
    perProject: list[ProjectUse]


class PasskeyView(BaseModel):
    id: str
    name: str
    addedAt: datetime


class AccountView(BaseModel):
    """The account as the app reads it: no secrets, with what its plan opens and holds, its roles and what is used."""

    name: str
    email: str
    picture: Optional[str]
    orgId: str
    # The pen name, else the name: what the header card shows.
    displayName: str
    penName: str
    bio: str
    links: list[AuthorLink]
    hasPassword: bool
    passwordChangedAt: Optional[datetime]
    passkeys: list[PasskeyView]
    plan: AccountPlan
    planName: str
    roles: list[Role]
    opens: list[Interface]
    learning: list[Service]
    limits: Limits
    usage: Usage


class PlanLimitError(Exception):
    """Adding something the plan does not hold (a project past its shelves, a map, character or item past a project's limit)."""


class PlanStepDownError(Exception):
    """A change of plan that would leave more than the new plan holds."""


class AccountInputError(ValueError):
    """A profile, picture, password or passkey the account refuses (the message says why)."""


# ---- plans ----

def opens_writer(plan: AccountPlan) -> bool:
    return plan.kind in ("writer", "both")


def opens_reader(plan: AccountPlan) -> bool:
    return plan.kind in ("reader", "both")


def limits_of(plan: AccountPlan) -> Limits:
    w = plan.writerStep + 1 if opens_writer(plan) else 0
    r = plan.readerStep + 1 if opens_reader(plan) else 0
    return Limits(
        shelves=SHELVES_A_STEP * w, maps=MAPS_A_STEP * w, characters=CHARACTERS_A_STEP * w, items=ITEMS_A_STEP * w,
        creditsPerMonth=CREDITS_A_STEP * r, creditsKept=CREDITS_A_STEP * CREDIT_MONTHS_KEPT * r,
    )


def step_name(base: str, step: int) -> str:
    return base + "+" * step


def plan_name(plan: AccountPlan) -> str:
    """'Free', 'Reader+', 'Writer++', or 'Both: Writer+ and Reader'."""
    if plan.kind == "free":
        return "Free"
    if plan.kind == "reader":
        return step_name("Reader", plan.readerStep)
    if plan.kind == "writer":
        return step_name("Writer", plan.writerStep)
    return f"Both: {step_name('Writer', plan.writerStep)} and {step_name('Reader', plan.readerStep)}"


def services_of(plan: AccountPlan) -> list[Service]:
    out: list[Service] = ["user"]
    if opens_writer(plan):
        out.append("writer")
    if opens_reader(plan):
        out.append("reader")
    return out


# ---- what is kept ----

def _maps_counted(pf) -> int:
    # A version of a map is the same map later in the story: it is not counted.
    return sum(1 for m in pf.maps.values() if not m.versionOf)


def usage(projects_root: Path) -> Usage:
    per = [
        ProjectUse(projectId=pf.index.projectId, title=pf.index.title, maps=_maps_counted(pf), characters=len(pf.characters), items=len(pf.items))
        for pf in project_store.iter_project_files(projects_root)
        # a Learning course's project takes no shelf until it is shelved (LUI L5)
        if pf.index.shelved
    ]
    return Usage(projects=len(per), perProject=per)


def _over(use: Usage, limits: Limits) -> list[str]:
    out: list[str] = []
    if use.projects > limits.shelves:
        out.append(f"{use.projects} projects on {limits.shelves} shelves")
    for p in use.perProject:
        parts = [
            f"{n} {what} of {cap}" for n, cap, what in
            ((p.maps, limits.maps, "maps"), (p.characters, limits.characters, "characters"), (p.items, limits.items, "items")) if n > cap
        ]
        if parts and limits.shelves > 0:
            out.append(f"{p.title}: " + ", ".join(parts))
    return out


def _fitting_writer_step(use: Usage) -> int:
    step = 0
    while step < MAX_STEP and _over(use, limits_of(AccountPlan(kind="writer", writerStep=step))):
        step += 1
    return step


# ---- roles ----

def roles_of(app_root: Path, account: AccountFile) -> list[Role]:
    roles: list[Role] = []
    if opens_writer(account.plan):
        roles.append("writer")
    if opens_reader(account.plan):
        roles.append("reader")
    try:
        person = staff.person(staff.load(app_root), account.staffId)
    except staff.StaffError:
        person = None
    if person is not None and person.active:
        if person.kind == "helper" or person.allotment:
            roles.append("helper")
        if person.kind == "admin":
            roles.append("admin")
    return roles


def opens_of(plan: AccountPlan, roles: list[Role]) -> list[Interface]:
    out: list[Interface] = ["uui", "vui", "lui"]
    if opens_writer(plan):
        out.append("wui")
    if opens_reader(plan):
        out.append("rui")
    if "helper" in roles:
        out.append("hui")
    if "admin" in roles:
        out.append("aui")
    return out


# ---- the file ----

def _path(app_root: Path) -> Path:
    return app_root / "account.json"


def _save(app_root: Path, account: AccountFile) -> None:
    project_store._write_shard(app_root, _path(app_root), account)


def load_existing(app_root: Path) -> Optional[AccountFile]:
    """The account, or None while it has not been made."""
    path = _path(app_root)
    if not path.exists():
        return None
    return project_store._read_shard(path, AccountFile)


def _reader_step_from_old_plan(app_root: Path) -> int:
    # The Reader's own plan gave 1 + its extra credits a month: the Reader step that gives at least as many.
    try:
        from . import reader_store
        old = reader_store.old_credits_per_month(app_root)
    except Exception:  # an unreadable reader file starts at the first step
        return 0
    return max(0, math.ceil(old / CREDITS_A_STEP) - 1)


def load(app_root: Path, projects_root: Path) -> AccountFile:
    """The account, made the first time (the owner, on Both, with room for what is kept)."""
    with _lock:
        account = load_existing(app_root)
        if account is None:
            step = min(MAX_STEP, _fitting_writer_step(usage(projects_root)) + 1)
            account = AccountFile(plan=AccountPlan(kind="both", writerStep=step, readerStep=_reader_step_from_old_plan(app_root)))
            _save(app_root, account)
        return account


def view(app_root: Path, projects_root: Path) -> AccountView:
    account = load(app_root, projects_root)
    roles = roles_of(app_root, account)
    return AccountView(
        name=account.name, email=account.email, picture=account.picture, orgId=account.orgId, displayName=display_name(account),
        penName=account.penName, bio=account.bio, links=account.links,
        hasPassword=account.password is not None, passwordChangedAt=account.password.changedAt if account.password else None,
        passkeys=[PasskeyView(id=p.id, name=p.name, addedAt=p.addedAt) for p in account.passkeys],
        plan=account.plan, planName=plan_name(account.plan), roles=roles, opens=opens_of(account.plan, roles), learning=services_of(account.plan),
        limits=limits_of(account.plan), usage=usage(projects_root),
    )


def set_plan(app_root: Path, projects_root: Path, plan: AccountPlan) -> AccountView:
    """Change the plan. Refused while what is kept is more than the new plan holds."""
    with _lock:
        account = load(app_root, projects_root)
        over = _over(usage(projects_root), limits_of(plan))
        if over:
            shown = "; ".join(over[:4]) + ("; …" if len(over) > 4 else "")
            raise PlanStepDownError(f"{plan_name(plan)} holds less than you keep ({shown}). Clear some first, or choose a bigger step.")
        account.plan = plan
        _save(app_root, account)
    return view(app_root, projects_root)


# ---- the author profile, the picture, the password and passkeys (U2) ----

def display_name(account: AccountFile) -> str:
    return account.penName.strip() or account.name


def _mutate(app_root: Path, projects_root: Path, change) -> AccountView:
    with _lock:
        account = load(app_root, projects_root)
        change(account)
        _save(app_root, account)
    return view(app_root, projects_root)


def set_profile(app_root: Path, projects_root: Path, name: str, email: str, pen_name: str, bio: str, links: list[AuthorLink]) -> AccountView:
    name, email, pen_name, bio = name.strip(), email.strip(), pen_name.strip(), bio.strip()
    if not name:
        raise AccountInputError("The name can't be empty.")
    if email and (" " in email or "@" not in email.strip("@")):
        raise AccountInputError("That doesn't look like an email address.")
    kept = [AuthorLink(name=link.name.strip(), url=link.url.strip()) for link in links if link.url.strip()]

    def change(account: AccountFile) -> None:
        account.name, account.email, account.penName, account.bio, account.links = name, email, pen_name, bio, kept[:LINKS_MAX]

    return _mutate(app_root, projects_root, change)


def set_picture(app_root: Path, projects_root: Path, picture: Optional[str]) -> AccountView:
    if picture is not None and (len(picture) > PICTURE_MAX or not PICTURE_PREFIX.match(picture)):
        raise AccountInputError("A picture is a PNG, JPEG or WebP image of at most 300 KB.")

    def change(account: AccountFile) -> None:
        account.picture = picture

    return _mutate(app_root, projects_root, change)


def _hash(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), PBKDF2_ROUNDS).hex()


def password_matches(account: AccountFile, password: str) -> bool:
    return account.password is not None and secrets.compare_digest(_hash(password, account.password.salt), account.password.hash)


def set_password(app_root: Path, projects_root: Path, current: Optional[str], new: str) -> AccountView:
    """Set the password, or change it (the current one is asked for once there is one)."""
    if not PASSWORD_MIN <= len(new) <= PASSWORD_MAX:
        raise AccountInputError(f"A password has {PASSWORD_MIN} to {PASSWORD_MAX} characters.")

    def change(account: AccountFile) -> None:
        if account.password is not None and not password_matches(account, current or ""):
            raise AccountInputError("The current password isn't right.")
        salt = secrets.token_hex(16)
        account.password = Password(hash=_hash(new, salt), salt=salt, changedAt=_utcnow())

    return _mutate(app_root, projects_root, change)


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64url(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# The challenges given out for new passkeys, each good for a few minutes (kept in memory: a restart asks for a new one).
_challenges: dict[str, float] = {}


class PasskeyChallenge(BaseModel):
    challenge: str
    rpName: str
    userId: str
    userName: str
    userDisplayName: str
    excludeCredentialIds: list[str]


def passkey_challenge(app_root: Path, projects_root: Path) -> PasskeyChallenge:
    account = load(app_root, projects_root)
    now = time.monotonic()
    for c, at in list(_challenges.items()):
        if now - at > CHALLENGE_SECONDS:
            del _challenges[c]
    challenge = _b64url(secrets.token_bytes(32))
    _challenges[challenge] = now
    return PasskeyChallenge(
        challenge=challenge, rpName="Scriblr", userId=_b64url(f"{account.orgId}:{account.staffId}".encode("utf-8")),
        userName=account.email or account.name, userDisplayName=account.name, excludeCredentialIds=[p.credentialId for p in account.passkeys],
    )


def add_passkey(app_root: Path, projects_root: Path, name: str, credential_id: str, public_key: str, algorithm: int, client_data: str) -> AccountView:
    """Keep a passkey the browser made for a challenge this store gave out (its client data says so)."""
    try:
        data = json.loads(_unb64url(client_data))
    except (ValueError, TypeError) as exc:
        raise AccountInputError("The passkey's data could not be read.") from exc
    challenge = data.get("challenge") if isinstance(data, dict) else None
    if not isinstance(data, dict) or data.get("type") != "webauthn.create" or challenge not in _challenges:
        raise AccountInputError("That passkey wasn't made for this account just now: try again.")
    del _challenges[challenge]
    if not credential_id or not public_key:
        raise AccountInputError("The passkey came without its key: this browser can't add one here.")
    label = name.strip()[:80] or "A passkey"

    def change(account: AccountFile) -> None:
        if len(account.passkeys) >= PASSKEYS_MAX:
            raise AccountInputError(f"An account keeps at most {PASSKEYS_MAX} passkeys.")
        if any(p.credentialId == credential_id for p in account.passkeys):
            raise AccountInputError("That passkey is kept already.")
        account.passkeys.append(Passkey(
            id=project_store.new_id("key"), name=label, addedAt=_utcnow(), credentialId=credential_id[:1000], publicKey=public_key[:4000], algorithm=algorithm,
        ))

    return _mutate(app_root, projects_root, change)


def remove_passkey(app_root: Path, projects_root: Path, passkey_id: str) -> AccountView:
    def change(account: AccountFile) -> None:
        if not any(p.id == passkey_id for p in account.passkeys):
            raise AccountInputError("No such passkey.")
        account.passkeys = [p for p in account.passkeys if p.id != passkey_id]

    return _mutate(app_root, projects_root, change)


# ---- limits on adding ----

def _refuse(limits: Limits, plan: AccountPlan, what: str, cap: int) -> PlanLimitError:
    if limits.shelves == 0:
        return PlanLimitError(f"Your plan ({plan_name(plan)}) has no Writer: choose Writer or Both in Account › Subscription.")
    return PlanLimitError(f"Your plan ({plan_name(plan)}) holds {cap} {what}. Step up in Account › Subscription{', or clear a shelf' if what == 'projects' else ''}.")


def check_add_project(app_root: Path, projects_root: Path) -> None:
    account = load_existing(app_root)
    if account is None:
        return
    limits = limits_of(account.plan)
    if sum(1 for p in project_store.list_projects(projects_root) if p.shelved) >= limits.shelves:
        raise _refuse(limits, account.plan, "projects", limits.shelves)


def check_add_to_project(app_root: Path, projects_root: Path, project_id: str, what: Literal["maps", "characters", "items"]) -> None:
    """Refuse a map, character or item past the project's limit (a version of a map is not counted, so it is never refused here)."""
    account = load_existing(app_root)
    if account is None:
        return
    limits = limits_of(account.plan)
    if what == "maps":
        n = sum(1 for m in project_store.list_map_summaries(projects_root, project_id) if not m["versionOf"])
        cap = limits.maps
    elif what == "characters":
        n, cap = len(project_store.list_characters(projects_root, project_id)), limits.characters
    else:
        n, cap = len(project_store.list_items(projects_root, project_id)), limits.items
    if n >= cap:
        raise _refuse(limits, account.plan, f"{what} a project", cap)


# ---- the Reader's credits ----

def reader_allowance(app_root: Path) -> Optional[tuple[int, int]]:
    """Credits a month and how many are kept, from the plan; None while there is no account (the Reader's own plan still counts)."""
    account = load_existing(app_root)
    if account is None:
        return None
    limits = limits_of(account.plan)
    return limits.creditsPerMonth, limits.creditsKept
