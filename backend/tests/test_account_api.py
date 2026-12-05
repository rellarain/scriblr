import base64
import json
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.storage import account_store, reader_store


def _account(client: TestClient) -> dict:
    resp = client.get("/api/account")
    assert resp.status_code == 200, resp.text
    return resp.json()


def _plan(client: TestClient, kind: str = "both", writer: int = 0, reader: int = 0):
    return client.put("/api/account/plan", json={"kind": kind, "writerStep": writer, "readerStep": reader})


def _projects(client: TestClient, n: int) -> list[str]:
    out = []
    for i in range(n):
        resp = client.post("/api/projects", json={"title": f"Project {i + 1}"})
        assert resp.status_code == 200, resp.text
        out.append(resp.json()["projectId"])
    return out


def test_the_owner_starts_on_both_with_room_for_what_is_kept_and_every_role(client: TestClient) -> None:
    acc = _account(client)
    assert acc["name"] == "Jordan Ellis" and acc["orgId"] == "ORG-4471" and acc["picture"] is None
    assert acc["hasPassword"] is False and acc["passkeys"] == []
    # Nothing kept: the first Writer step holds it, and one step more is given for room.
    assert acc["plan"] == {"kind": "both", "writerStep": 1, "readerStep": 0}
    assert acc["planName"] == "Both: Writer+ and Reader"
    assert acc["roles"] == ["writer", "reader", "helper", "admin"]
    assert acc["opens"] == ["uui", "vui", "lui", "wui", "rui", "hui", "aui"]
    assert acc["learning"] == ["user", "writer", "reader"]
    assert acc["limits"] == {"shelves": 6, "maps": 10, "characters": 60, "items": 200, "creditsPerMonth": 10, "creditsKept": 30}
    assert acc["usage"] == {"projects": 0, "perProject": []}
    assert _account(client)["plan"] == acc["plan"]  # made once


def test_an_owner_with_many_projects_starts_on_a_step_that_holds_them(client: TestClient) -> None:
    _projects(client, 7)  # no account yet: nothing is limited
    acc = _account(client)
    assert acc["plan"]["writerStep"] == 3  # 9 shelves hold 7 (Writer++), and one step more
    assert acc["usage"]["projects"] == 7


def test_a_plan_opens_interfaces_and_learning_by_its_services(client: TestClient) -> None:
    acc = _plan(client, "reader", writer=2, reader=1).json()
    assert acc["opens"] == ["uui", "vui", "lui", "rui", "hui", "aui"] and acc["learning"] == ["user", "reader"]
    assert acc["roles"] == ["reader", "helper", "admin"]
    assert acc["limits"] == {"shelves": 0, "maps": 0, "characters": 0, "items": 0, "creditsPerMonth": 20, "creditsKept": 60}
    assert acc["planName"] == "Reader+"
    acc = _plan(client, "writer", writer=2).json()
    assert acc["opens"] == ["uui", "vui", "lui", "wui", "hui", "aui"] and acc["learning"] == ["user", "writer"]
    assert acc["limits"]["shelves"] == 9 and acc["limits"]["creditsPerMonth"] == 0 and acc["planName"] == "Writer++"
    acc = _plan(client, "free").json()
    assert acc["opens"] == ["uui", "vui", "lui", "hui", "aui"] and acc["learning"] == ["user"] and acc["planName"] == "Free"
    assert _plan(client, "gold").status_code == 422
    assert _plan(client, "both", writer=-1).status_code == 422


def test_projects_past_the_shelves_are_refused(client: TestClient) -> None:
    _account(client)
    assert _plan(client, "both", writer=0).status_code == 200  # Writer: 3 shelves
    _projects(client, 3)
    resp = client.post("/api/projects", json={"title": "A fourth"})
    assert resp.status_code == 403
    assert resp.json()["detail"] == "Your plan (Both: Writer and Reader) holds 3 projects. Step up in Account › Subscription, or clear a shelf."
    # A plan with no Writer cannot be chosen while projects are kept.
    assert _plan(client, "reader").status_code == 409
    assert _plan(client, "both", writer=1).status_code == 200
    assert client.post("/api/projects", json={"title": "A fourth"}).status_code == 200


def test_a_step_down_is_refused_while_more_is_kept_than_it_holds(client: TestClient) -> None:
    _account(client)
    pids = _projects(client, 4)
    resp = _plan(client, "both", writer=0)
    assert resp.status_code == 409
    assert resp.json()["detail"].startswith("Both: Writer and Reader holds less than you keep (4 projects on 3 shelves)")
    assert _plan(client, "free").status_code == 409
    assert _plan(client, "reader", reader=3).status_code == 409
    assert _account(client)["plan"]["writerStep"] == 1  # unchanged

    # A project over a worldbuilding limit stops a step down too, by name.
    for i in range(6):
        assert client.post(f"/api/projects/{pids[0]}/maps", json={"title": f"Map {i}"}).status_code == 201
    client.delete(f"/api/projects/{pids[3]}")
    resp = _plan(client, "writer", writer=0)
    assert resp.status_code == 409 and "Project 1: 6 maps of 5" in resp.json()["detail"]


def test_maps_characters_and_items_past_a_projects_limits_are_refused(client: TestClient) -> None:
    _account(client)
    _plan(client, "writer", writer=0)  # 5 maps, 30 characters, 100 items a project
    [pid] = _projects(client, 1)
    maps = [client.post(f"/api/projects/{pid}/maps", json={}).json()["id"] for _ in range(5)]
    resp = client.post(f"/api/projects/{pid}/maps", json={})
    assert resp.status_code == 403 and resp.json()["detail"] == "Your plan (Writer) holds 5 maps a project. Step up in Account › Subscription."
    # A version of a map is the same map later in the story: not counted.
    assert client.post(f"/api/projects/{pid}/maps/{maps[0]}/versions", json={}).status_code == 201

    for i in range(30):
        assert client.post(f"/api/projects/{pid}/characters", json={"name": f"C{i}"}).status_code == 201
    assert client.post(f"/api/projects/{pid}/characters", json={"name": "One more"}).status_code == 403
    for i in range(100):
        assert client.post(f"/api/projects/{pid}/items", json={"name": f"I{i}"}).status_code == 201
    resp = client.post(f"/api/projects/{pid}/items", json={"name": "One more"})
    assert resp.status_code == 403 and "100 items a project" in resp.json()["detail"]

    acc = _account(client)
    assert acc["usage"]["perProject"] == [{"projectId": pid, "title": "Project 1", "maps": 5, "characters": 30, "items": 100}]


def test_nothing_is_limited_before_the_account_is_made(client: TestClient) -> None:
    _projects(client, 5)


START = datetime(2026, 10, 11, 12, 0, tzinfo=timezone.utc)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> dict:
    state = {"now": START}
    monkeypatch.setattr(reader_store, "_now", lambda: state["now"])
    return state


def test_the_reader_step_grants_credits_kept_up_to_three_months(client: TestClient, clock: dict) -> None:
    _account(client)  # Both, Reader: 10 a month, kept up to 30
    state = client.get("/api/reader").json()
    assert state["creditsPerMonth"] == 10 and state["creditsKept"] == 30 and state["balance"] == 10
    clock["now"] = datetime(2027, 3, 2, tzinfo=timezone.utc)  # five more months: the balance stops at the cap
    state = client.get("/api/reader").json()
    assert state["balance"] == 30
    assert [e["delta"] for e in state["ledger"] if e["kind"] == "grant"] == [10, 10, 10]
    # A bigger Reader step grants more, up to its own cap.
    _plan(client, "both", writer=1, reader=1)
    clock["now"] = datetime(2027, 4, 2, tzinfo=timezone.utc)
    assert client.get("/api/reader").json()["balance"] == 50


def test_the_first_reader_step_gives_at_least_the_readers_own_plan(client: TestClient, clock: dict) -> None:
    client.put("/api/reader/plan", json={"extraCredits": 10})  # 11 a month
    assert _account(client)["plan"]["readerStep"] == 1  # Reader+: 20 a month


def test_a_curriculum_has_a_service_and_old_ones_take_it_from_the_seed(client: TestClient) -> None:
    content = client.get("/api/training").json()["content"]
    assert {c["id"]: c["service"] for c in content["curricula"]} == {"user": "user", "reader": "reader", "translator": "user", "writer": "writer", "admin": "user"}
    assert account_store.services_of(account_store.AccountPlan(kind="writer")) == ["user", "writer"]


# ---- U2: the profile, the picture, the password and passkeys ----

def test_the_profile_keeps_the_name_email_and_the_author_profile(client: TestClient) -> None:
    acc = _account(client)
    assert acc["displayName"] == "Jordan Ellis" and acc["penName"] == "" and acc["bio"] == "" and acc["links"] == []
    body = {
        "name": "  Jordan Ellis ", "email": "jordan@example.org", "penName": " J. E. Harrow ", "bio": "Writes about harbours.",
        "links": [{"name": "Site", "url": "https://example.org"}, {"name": "Empty", "url": "  "}],
    }
    acc = client.put("/api/account/profile", json=body).json()
    assert acc["name"] == "Jordan Ellis" and acc["email"] == "jordan@example.org" and acc["penName"] == "J. E. Harrow"
    assert acc["displayName"] == "J. E. Harrow" and acc["links"] == [{"name": "Site", "url": "https://example.org"}]
    assert client.put("/api/account/profile", json=body | {"name": " "}).status_code == 422
    assert client.put("/api/account/profile", json=body | {"email": "not an email"}).status_code == 422
    assert client.put("/api/account/profile", json=body | {"penName": ""}).json()["displayName"] == "Jordan Ellis"


def test_a_picture_is_an_image_data_url_or_none(client: TestClient) -> None:
    png = "data:image/png;base64,iVBORw0KGgo="
    assert client.put("/api/account/picture", json={"picture": png}).json()["picture"] == png
    assert client.put("/api/account/picture", json={"picture": "data:text/html;base64,PGI+"}).status_code == 422
    assert client.put("/api/account/picture", json={"picture": "data:image/png;base64," + "A" * 400_000}).status_code == 422
    assert client.put("/api/account/picture", json={"picture": None}).json()["picture"] is None


def test_a_password_is_hashed_and_changed_only_with_the_current_one(client: TestClient, app_data_root) -> None:
    acc = client.put("/api/account/password", json={"new": "harbour-lights"}).json()
    assert acc["hasPassword"] is True and acc["passwordChangedAt"]
    kept = account_store.load_existing(app_data_root)
    assert kept.password.hash != "harbour-lights" and account_store.password_matches(kept, "harbour-lights")
    assert client.put("/api/account/password", json={"new": "short"}).status_code == 422
    assert client.put("/api/account/password", json={"current": "wrong one", "new": "salt-and-ledger"}).status_code == 422
    assert client.put("/api/account/password", json={"new": "salt-and-ledger"}).status_code == 422
    assert client.put("/api/account/password", json={"current": "harbour-lights", "new": "salt-and-ledger"}).status_code == 200
    assert account_store.password_matches(account_store.load_existing(app_data_root), "salt-and-ledger")


def _client_data(challenge: str, kind: str = "webauthn.create") -> str:
    raw = json.dumps({"type": kind, "challenge": challenge, "origin": "http://localhost"}).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def test_a_passkey_is_kept_only_for_a_challenge_given_out_and_can_be_removed(client: TestClient) -> None:
    ch = client.post("/api/account/passkeys/challenge").json()
    assert ch["rpName"] == "Scriblr" and ch["userDisplayName"] == "Jordan Ellis" and ch["excludeCredentialIds"] == []
    key = {"name": "This laptop", "credentialId": "cred-1", "publicKey": "MFkw", "algorithm": -7}
    assert client.post("/api/account/passkeys", json=key | {"clientDataJSON": _client_data("made-up")}).status_code == 422
    assert client.post("/api/account/passkeys", json=key | {"clientDataJSON": _client_data(ch["challenge"], "webauthn.get")}).status_code == 422
    acc = client.post("/api/account/passkeys", json=key | {"clientDataJSON": _client_data(ch["challenge"])}).json()
    assert [p["name"] for p in acc["passkeys"]] == ["This laptop"] and "credentialId" not in acc["passkeys"][0]
    # A challenge is used once, and the same key is not kept twice.
    assert client.post("/api/account/passkeys", json=key | {"clientDataJSON": _client_data(ch["challenge"])}).status_code == 422
    ch2 = client.post("/api/account/passkeys/challenge").json()
    assert ch2["excludeCredentialIds"] == ["cred-1"]
    assert client.post("/api/account/passkeys", json=key | {"clientDataJSON": _client_data(ch2["challenge"])}).status_code == 422
    pid = acc["passkeys"][0]["id"]
    assert client.delete(f"/api/account/passkeys/{pid}").json()["passkeys"] == []
    assert client.delete(f"/api/account/passkeys/{pid}").status_code == 404
