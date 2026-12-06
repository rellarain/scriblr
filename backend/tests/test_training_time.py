"""LUI L6: learning time, counted in the local 10-minute slots with activity on a course (its Learning pages and checks, or the Writer on its project)."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import training_store

from .test_training_api import _content, _course, _draft

TZ = timezone(timedelta(hours=-5))


def _course_in(client: TestClient) -> None:
    content = _content(client)
    content["courses"] = [_course(), _course("close", "Close reading")]
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200


def test_activity_counts_its_ten_minute_slot_once_for_a_course_enrolled_in(client: TestClient, app_data_root: Path) -> None:
    _course_in(client)
    # not enrolled: nothing is kept
    training_store.record_time(app_data_root, "scenes", "learning", datetime(2026, 12, 7, 9, 3, tzinfo=TZ))
    assert training_store.load_progress(app_data_root).time == {}
    client.put("/api/training/enrolments/scenes")
    for minute in (3, 7, 9):  # the 09:00 slot, three times
        training_store.record_time(app_data_root, "scenes", "learning", datetime(2026, 12, 7, 9, minute, tzinfo=TZ))
    training_store.record_time(app_data_root, "scenes", "learning", datetime(2026, 12, 7, 9, 10, tzinfo=TZ))
    training_store.record_time(app_data_root, "scenes", "writer", datetime(2026, 12, 7, 9, 12, tzinfo=TZ))
    training_store.record_time(app_data_root, "scenes", "writer", datetime(2026, 12, 8, 23, 59, tzinfo=TZ))
    time = training_store.load_progress(app_data_root).time["scenes"]
    assert time["2026-12-07"].learning == [54, 55] and time["2026-12-07"].writer == [55]
    assert time["2026-12-08"].learning == [] and time["2026-12-08"].writer == [143]


def test_the_route_records_now_and_answers_with_the_state(client: TestClient, monkeypatch) -> None:
    _course_in(client)
    client.put("/api/training/enrolments/scenes")
    monkeypatch.setattr(training_store, "local_now", lambda: datetime(2026, 12, 7, 14, 25, tzinfo=TZ))
    body = client.post("/api/training/time/scenes", json={"where": "writer"}).json()
    assert body["progress"]["time"] == {"scenes": {"2026-12-07": {"learning": [], "writer": [86]}}}
    assert client.post("/api/training/time/scenes", json={}).json()["progress"]["time"]["scenes"]["2026-12-07"]["learning"] == [86]
    assert client.post("/api/training/time/nope", json={}).status_code == 404
    assert client.post("/api/training/time/scenes", json={"where": "elsewhere"}).status_code == 422


def test_a_course_taken_out_takes_its_time_with_it(client: TestClient, app_data_root: Path) -> None:
    _course_in(client)
    client.put("/api/training/enrolments/close")
    training_store.record_time(app_data_root, "close", "learning", datetime(2026, 12, 7, 9, 0, tzinfo=TZ))
    content = _content(client)
    content["courses"] = [_course()]
    client.put("/api/training/content", json=_draft(content))
    assert training_store.load_progress(app_data_root).time == {}
