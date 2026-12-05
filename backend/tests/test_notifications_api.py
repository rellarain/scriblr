"""The user's notifications (UUI U4): feedback replies worked out on read, notices the app posts (schedule, goals) kept once under their key,
read and dismiss, mark all read, and the kinds turned on or off."""
from fastapi.testclient import TestClient

LEE = {"X-Admin-Id": "adm-lee"}
DANA = {"X-Admin-Id": "adm-dana"}


def _send(client: TestClient, author: str = "ORG-4471", text: str = "Pasting a long chapter freezes the editor for a few seconds.") -> str:
    resp = client.post("/api/feedback/messages", json={
        "author": "Jordan", "authorId": author, "text": text, "senderTone": "unpleasant",
        "channelId": "writer/draft/draft", "verbId": "verb-fix", "fromChannel": "writer/draft",
    })
    assert resp.status_code == 200, resp.text
    return resp.json()["id"]


def _notices(client: TestClient) -> dict:
    resp = client.get("/api/notifications")
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_nothing_before_the_account_is_made_then_staff_questions_and_status_changes(client: TestClient) -> None:
    mid = _send(client)
    assert client.post(f"/api/feedback/messages/{mid}/questions", headers=LEE, json={"text": "Which file?"}).status_code == 200
    assert _notices(client) == {"items": [], "unread": 0, "kinds": {"feedback": True, "schedule": True, "requests": True, "goals": True}}
    client.get("/api/account")
    view = _notices(client)
    assert view["unread"] == 1
    (q,) = view["items"]
    assert q["kind"] == "feedback" and q["text"].startswith("Staff asked about your feedback “Pasting a long chapter") and q["text"].endswith(": Which file?")
    assert q["open"] == {"page": "user", "target": f"feedback:{mid}", "label": "Answer"} and q["read"] is False
    assert _notices(client)["items"] == view["items"]  # kept once
    # Someone else's feedback gives the account nothing.
    other = _send(client, author="u-9")
    client.post(f"/api/feedback/messages/{other}/questions", headers=LEE, json={"text": "And you?"})
    assert len(_notices(client)["items"]) == 1
    # Checked: it goes to voting, a second notice.
    assert client.put(f"/api/feedback/messages/{mid}", headers=DANA, json={"tone": "unpleasant", "checked": True}).status_code == 200
    texts = [n["text"] for n in _notices(client)["items"]]
    assert any(t.endswith("is checked and in voting.") for t in texts) and len(texts) == 2


def test_posted_notices_are_kept_once_by_key_and_marked_read_or_dismissed(client: TestClient) -> None:
    soon = {"key": "schedule:soon:sh1:2026-12-05", "kind": "schedule", "text": "Writing session in 15 minutes: Harbour Lights", "open": {"page": "writer", "target": "", "label": "Open the Writer"}}
    goal = {"key": "goals:streak:2026-12-05", "kind": "goals", "text": "Streak at risk: 12 days", "open": {"page": "writer"}}
    view = client.post("/api/notifications", json=[soon, goal]).json()
    assert [n["kind"] for n in view["items"]] == ["goals", "schedule"] or [n["kind"] for n in view["items"]] == ["schedule", "goals"]
    assert view["unread"] == 2
    view = client.post("/api/notifications", json=[soon | {"text": "Writing session in 10 minutes: Harbour Lights"}]).json()
    assert len(view["items"]) == 2 and any(n["text"].endswith("10 minutes: Harbour Lights") for n in view["items"])
    nid = next(n["id"] for n in view["items"] if n["kind"] == "schedule")
    view = client.put(f"/api/notifications/{nid}", json={"read": True}).json()
    assert view["unread"] == 1
    view = client.put(f"/api/notifications/{nid}", json={"dismissed": True}).json()
    assert [n["kind"] for n in view["items"]] == ["goals"]
    # A dismissed notice never comes back.
    assert [n["kind"] for n in client.post("/api/notifications", json=[soon]).json()["items"]] == ["goals"]
    assert client.put("/api/notifications/ntf_nope", json={"read": True}).status_code == 404
    assert client.post("/api/notifications", json=[soon | {"kind": "weather"}]).status_code == 422
    assert client.post("/api/notifications", json=[soon] * 51).status_code == 422


def test_mark_all_read_and_the_kinds_turned_off(client: TestClient) -> None:
    client.post("/api/notifications", json=[
        {"key": f"schedule:soon:{i}", "kind": "schedule", "text": f"Session {i}", "open": {"page": "writer"}} for i in range(3)
    ] + [{"key": "goals:reached:g1", "kind": "goals", "text": "Goal reached", "open": {"page": "writer"}}])
    assert client.post("/api/notifications/read", json={"kind": "schedule"}).json()["unread"] == 1
    assert client.post("/api/notifications/read", json={}).json()["unread"] == 0
    view = client.put("/api/notifications/kinds", json={"feedback": True, "schedule": False, "requests": True, "goals": True}).json()
    assert [n["kind"] for n in view["items"]] == ["goals"] and view["kinds"]["schedule"] is False
    assert _notices(client)["kinds"]["schedule"] is False
