"""The user's own blocks for reading, learning and admin work (UUI U5): shaped like writing shifts, replaced whole."""
from fastapi.testclient import TestClient


def _block(**kw) -> dict:
    return {"id": "b1", "role": "reading", "kind": "club", "title": "Book club", "date": "2026-12-03", "startSlot": 114, "endSlot": 120, **kw}


def test_blocks_are_kept_whole_with_their_repeat_and_one_day_changes(client: TestClient) -> None:
    assert client.get("/api/calendar").json() == {"schemaVersion": 1, "blocks": []}
    weekly = _block(recurrence={"kind": "weekly", "every": 1, "unit": "week", "days": [3], "anchor": "2026-12-03"}, skipped=["2026-12-10"],
                    overrides={"2026-12-17": {"startSlot": 108}})
    deadline = _block(id="b2", role="learning", kind="deadline", title="Quiz due: Scene goals", date="2026-12-05", allDay=True, startSlot=0, endSlot=144)
    resp = client.put("/api/calendar", json={"blocks": [weekly, deadline]})
    assert resp.status_code == 200, resp.text
    blocks = client.get("/api/calendar").json()["blocks"]
    assert [b["id"] for b in blocks] == ["b1", "b2"]
    assert blocks[0]["recurrence"]["days"] == [3] and blocks[0]["skipped"] == ["2026-12-10"] and blocks[0]["overrides"]["2026-12-17"]["startSlot"] == 108
    assert blocks[1]["allDay"] is True and blocks[1]["note"] == ""


def test_bad_blocks_are_refused(client: TestClient) -> None:
    assert client.put("/api/calendar", json={"blocks": [_block(role="writing")]}).status_code == 422
    assert client.put("/api/calendar", json={"blocks": [_block(startSlot=50, endSlot=50)]}).status_code == 422
    assert client.put("/api/calendar", json={"blocks": [_block(date="Dec 3")]}).status_code == 422
    assert client.put("/api/calendar", json={"blocks": [_block(), _block()]}).status_code == 422
    assert client.get("/api/calendar").json()["blocks"] == []


def test_the_days_a_block_was_done_are_kept(client: TestClient) -> None:
    weekly = _block(recurrence={"kind": "weekly", "every": 1, "unit": "week", "days": [3], "anchor": "2026-12-03"}, done=["2026-12-03", "2026-12-10"])
    assert client.put("/api/calendar", json={"blocks": [weekly]}).status_code == 200
    assert client.get("/api/calendar").json()["blocks"][0]["done"] == ["2026-12-03", "2026-12-10"]
