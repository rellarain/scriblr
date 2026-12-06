"""LUI L8: a staff role's courses gate being made that role; they lapse after the time the course sets, and the post-test passed again recertifies."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import staff, training_store

from .test_training_api import _complete_the_rest, _content, _course, _draft

T0 = datetime(2026, 1, 10, 9, 0, tzinfo=timezone.utc)


def _role_course(client: TestClient, roles: list[str], months: int = 12) -> None:
    content = _content(client)
    course = {**_course(), "roles": roles, "recertifyMonths": months}
    content["courses"] = [course]
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200


def _someone(client: TestClient, kind: str = "helper") -> dict:
    return next(p for p in client.get("/api/staff").json()["people"] if p["id"] != "owner" and p["kind"] == kind and p["active"])


def test_being_made_an_instructor_needs_the_courses_recorded_and_current(client: TestClient, app_data_root: Path) -> None:
    _role_course(client, ["instructor"])
    p = _someone(client, "admin")
    refused = client.patch(f"/api/staff/people/{p['id']}", json={"instructor": True})
    assert refused.status_code == 400
    assert refused.json()["detail"] == f"Making {p['name']} an instructor needs Scenes that turn complete (the Instructor role’s courses; recorded on Monitor Training)."
    recorded = client.put(f"/api/staff/people/{p['id']}/courses/scenes", json={"finished": True})
    assert recorded.status_code == 200
    assert "scenes" in next(x for x in recorded.json()["people"] if x["id"] == p["id"])["courses"]
    assert client.patch(f"/api/staff/people/{p['id']}", json={"instructor": True}).status_code == 200
    # lapsed after 12 months: making them one again is refused until they recertify
    client.patch(f"/api/staff/people/{p['id']}", json={"instructor": False})
    staff.mutate(app_data_root, lambda f: staff.person(f, p["id"]).courses.update(scenes=datetime.now(timezone.utc) - timedelta(days=400)))
    assert client.patch(f"/api/staff/people/{p['id']}", json={"instructor": True}).status_code == 400
    # taking the record back, and records for the owner or an unknown course
    assert client.put(f"/api/staff/people/{p['id']}/courses/scenes", json={"finished": False}).status_code == 200
    assert client.put("/api/staff/people/owner/courses/scenes", json={"finished": True}).status_code == 400
    assert client.put(f"/api/staff/people/{p['id']}/courses/nope", json={"finished": True}).status_code == 404


def test_admin_manager_director_and_planner_are_gated_and_the_owner_never_is(client: TestClient) -> None:
    _role_course(client, ["admin", "manager", "director", "planner"], months=0)
    view = client.get("/api/staff").json()
    helper = _someone(client, "helper")
    admin = _someone(client, "admin")
    assert client.patch(f"/api/staff/people/{helper['id']}", json={"kind": "admin"}).status_code == 400
    team = next(t for t in view["teams"] if t["managerId"] != admin["id"])
    dep = next(d for d in view["departments"] if d["directorId"] != admin["id"])
    assert client.patch(f"/api/staff/teams/{team['id']}", json={"managerId": admin["id"]}).status_code == 400
    assert client.patch(f"/api/staff/departments/{dep['id']}", json={"directorId": admin["id"]}).status_code == 400
    assert client.put(f"/api/feedback/admins/{helper['id']}/roles", json={"scope": "writer/draft", "roles": ["planner"]}).status_code == 400
    # the owner (universal access) is never held back
    assert client.patch(f"/api/staff/teams/{team['id']}", json={"managerId": "owner"}).status_code == 200
    # recorded: every one goes through
    client.put(f"/api/staff/people/{admin['id']}/courses/scenes", json={"finished": True})
    client.put(f"/api/staff/people/{helper['id']}/courses/scenes", json={"finished": True})
    assert client.patch(f"/api/staff/teams/{team['id']}", json={"managerId": admin["id"]}).status_code == 200
    assert client.patch(f"/api/staff/departments/{dep['id']}", json={"directorId": admin["id"]}).status_code == 200
    assert client.put(f"/api/feedback/admins/{helper['id']}/roles", json={"scope": "writer/draft", "roles": ["planner"]}).status_code == 200
    assert client.patch(f"/api/staff/people/{helper['id']}", json={"kind": "admin"}).status_code == 200


def test_hiring_is_not_gated(client: TestClient) -> None:
    _role_course(client, ["helper", "admin"])
    assert client.post("/api/staff/people", json={"name": "New Hire", "kind": "helper"}).status_code == 200


def test_passing_the_post_test_again_recertifies_a_role_course(client: TestClient, app_data_root: Path, monkeypatch) -> None:
    _role_course(client, ["helper"], months=12)
    client.put("/api/training/enrolments/scenes")
    _complete_the_rest(client)
    monkeypatch.setattr(training_store, "_now", lambda: T0)
    assert client.post("/api/training/attempts/scenes-x", json={"score": 100}).status_code == 200
    assert training_store.load_progress(app_data_root).completed["scenes"] == T0
    later = T0 + timedelta(days=380)
    monkeypatch.setattr(training_store, "_now", lambda: later)
    client.post("/api/training/attempts/scenes-x", json={"score": 100})
    assert training_store.load_progress(app_data_root).completed["scenes"] == later


def test_a_course_for_good_keeps_its_first_completion(client: TestClient, app_data_root: Path, monkeypatch) -> None:
    _role_course(client, ["helper"], months=0)
    client.put("/api/training/enrolments/scenes")
    _complete_the_rest(client)
    monkeypatch.setattr(training_store, "_now", lambda: T0)
    client.post("/api/training/attempts/scenes-x", json={"score": 100})
    monkeypatch.setattr(training_store, "_now", lambda: T0 + timedelta(days=30))
    client.post("/api/training/attempts/scenes-x", json={"score": 100})
    assert training_store.load_progress(app_data_root).completed["scenes"] == T0


def test_a_role_is_named_once_and_unknown_roles_are_refused(client: TestClient) -> None:
    content = _content(client)
    content["courses"] = [{**_course(), "roles": ["helper", "helper"]}]
    saved = client.put("/api/training/content", json=_draft(content))
    assert saved.json()["content"]["courses"][0]["roles"] == ["helper"]
    content["courses"] = [{**_course(), "roles": ["wizard"]}]
    assert client.put("/api/training/content", json=_draft(content)).status_code == 422
