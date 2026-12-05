"""The local account (UUI slice U1): %APPDATA%\\Scriblr\\account.json, one account on this machine, a sibling of user-settings.json, reusing
project_store's atomic write and quarantine-on-corruption helpers. Accounts are local in phase 1: plans are chosen here and never charged.

It holds the name, the email, a picture, the sign-in (a password and passkeys, which Login uses), the person on the Office's roster it is (the
owner), and the plan. A plan opens interfaces and sets limits:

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

import math
import threading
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
    publicKey: str = Field(max_length=4000)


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
        name=account.name, email=account.email, picture=account.picture, orgId=account.orgId,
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
    if len(project_store.list_projects(projects_root)) >= limits.shelves:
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
