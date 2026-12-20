"""The seven kinds of flag (WUI v1), the old names read as the new ones, and a merge flag's second passage."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.storage import revision_flags
from app.storage.schema import FlagPassage, NodeFlag, RevisionFlag

pytestmark = pytest.mark.usefixtures("starting_book")

KINDS = ["review", "add", "remove", "merge", "change", "simplify", "expand"]


def _project(client: TestClient) -> str:
    return client.post("/api/projects", json={"title": "Kinds"}).json()["projectId"]


def _draft(client: TestClient, pid: str, moment: str, body: str) -> None:
    client.put(f"/api/projects/{pid}/draft/chapter/c1/moment/{moment}", json={"outlineNodeId": moment, "body": body})


def _flags(client: TestClient, pid: str) -> list[dict]:
    return client.get(f"/api/projects/{pid}/revision-flags").json()


# --- the kinds -----------------------------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("kind", KINDS)
def test_every_kind_can_be_made_on_the_project(client: TestClient, kind: str) -> None:
    pid = _project(client)
    made = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": kind})
    assert made.status_code == 200 and made.json()["type"] == kind


def test_the_old_names_are_read_as_the_new_ones() -> None:
    assert RevisionFlag(id="f", scope="project", type="edit").type == "change"
    assert RevisionFlag(id="f", scope="project", type="delete").type == "remove"
    assert NodeFlag(type="edit").type == "change" and NodeFlag(type="delete").type == "remove"
    with pytest.raises(ValueError):
        NodeFlag(type="nope")


def test_a_request_in_the_old_names_is_kept_in_the_new(client: TestClient) -> None:
    pid = _project(client)
    made = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "edit"}).json()
    assert made["type"] == "change"
    changed = client.patch(f"/api/projects/{pid}/revision-flags/{made['id']}", json={"type": "delete"}).json()
    assert changed["type"] == "remove"


def test_a_project_file_in_the_old_names_loads_and_is_written_back_in_the_new(client: TestClient, storage_root: Path) -> None:
    pid = _project(client)
    client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "review"})
    tree = client.get(f"/api/projects/{pid}/outline").json()
    tree["nodes"][0]["flag"] = {"type": "review", "note": "a"}
    client.put(f"/api/projects/{pid}/outline", json=tree)
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["revisionFlags"][0]["type"] = "edit"
    raw["outline"]["nodes"][0]["flag"]["type"] = "delete"
    path.write_text(json.dumps(raw), encoding="utf-8")

    assert [f["type"] for f in _flags(client, pid)] == ["change"]
    assert client.get(f"/api/projects/{pid}/outline").json()["nodes"][0]["flag"]["type"] == "remove"
    # The next write of the file uses the new names.
    client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "expand"})
    text = path.read_text(encoding="utf-8")
    assert '"edit"' not in text and '"change"' in text


# --- a merge flag's second passage ---------------------------------------------------------------------------------------------------------


def _merge(client: TestClient, pid: str, **over) -> object:
    body = {
        "scope": "passage", "type": "merge", "note": "one sentence?", "chapterId": "c1", "momentId": "m1", "start": 0, "end": 13,
        "mergeWith": {"momentId": "m2", "start": 0, "end": 16},
    }
    body.update(over)
    return client.post(f"/api/projects/{pid}/revision-flags", json=body)


def test_a_merge_flag_keeps_the_passage_to_merge_with_and_follows_it(client: TestClient) -> None:
    pid = _project(client)
    _draft(client, pid, "m1", "She had coins. And a letter.")
    _draft(client, pid, "m2", "They were enough. Almost.")
    made = _merge(client, pid)
    assert made.status_code == 200
    flag = made.json()
    assert flag["snippet"] == "She had coins" and flag["mergeWith"]["snippet"] == "They were enough"
    # Editing the second moment moves the second passage with its text.
    _draft(client, pid, "m2", "Then: They were enough. Almost.")
    moved = _flags(client, pid)[0]["mergeWith"]
    assert (moved["start"], moved["end"], moved["snippet"], moved["stale"]) == (6, 22, "They were enough", False)
    # Making it another kind drops the second passage.
    changed = client.patch(f"/api/projects/{pid}/revision-flags/{flag['id']}", json={"type": "simplify"}).json()
    assert changed["type"] == "simplify" and changed["mergeWith"] is None


def test_a_merge_flag_without_a_second_passage_is_allowed(client: TestClient) -> None:
    pid = _project(client)
    _draft(client, pid, "m1", "She had coins. And a letter.")
    made = _merge(client, pid, mergeWith=None)
    assert made.status_code == 200 and made.json()["mergeWith"] is None


def test_the_passage_to_merge_with_is_checked(client: TestClient) -> None:
    pid = _project(client)
    _draft(client, pid, "m1", "She had coins. And a letter.")
    _draft(client, pid, "m2", "They were enough.")
    assert _merge(client, pid, type="change").status_code == 422  # only a merge flag has one
    assert _merge(client, pid, mergeWith={"momentId": "m2", "start": 3, "end": 3}).status_code == 422  # an empty range
    assert _merge(client, pid, mergeWith={"momentId": "m2", "start": 0, "end": 99}).status_code == 422  # past the end
    assert _merge(client, pid, mergeWith={"momentId": "m1", "start": 5, "end": 20}).status_code == 422  # overlaps the first
    assert _merge(client, pid, mergeWith={"momentId": "m1", "start": 15, "end": 27}).status_code == 200  # the same moment, apart
    project = {"scope": "project", "type": "merge", "mergeWith": {"momentId": "m2", "start": 0, "end": 4}}
    assert client.post(f"/api/projects/{pid}/revision-flags", json=project).status_code == 422


def test_reanchor_moves_a_second_passage_in_its_own_moment_and_marks_it_stale_when_cut() -> None:
    flag = RevisionFlag(
        id="f", scope="passage", type="merge", chapterId="c1", momentId="m1", start=0, end=3, snippet="One",
        mergeWith=FlagPassage(momentId="m2", start=4, end=9, snippet="there"),
    )
    assert revision_flags.reanchor([flag], "m2", "Out there.", "Way out there.") is True
    assert flag.mergeWith is not None and (flag.mergeWith.start, flag.mergeWith.snippet) == (8, "there")
    assert (flag.start, flag.end) == (0, 3)  # the first passage is in another moment
    revision_flags.reanchor([flag], "m2", "Way out there.", "Way out.")
    assert flag.mergeWith.stale is True


# --- reopening (Review's notes tabs, the four consoles R8) ---------------------------------------------------------------------------------


def test_a_resolved_flag_is_opened_again_without_its_outcome(client: TestClient) -> None:
    pid = _project(client)
    flag = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "review", "note": "Check the ending"}).json()
    done = client.post(f"/api/projects/{pid}/revision-flags/{flag['id']}/resolve", json={"outcome": "rewritten"}).json()
    assert done["resolvedAt"] is not None and done["outcome"] == "rewritten"
    again = client.post(f"/api/projects/{pid}/revision-flags/{flag['id']}/reopen").json()
    assert again["resolvedAt"] is None and again["outcome"] == ""
    assert _flags(client, pid)[0]["resolvedAt"] is None
    assert client.post(f"/api/projects/{pid}/revision-flags/nope/reopen").status_code == 404


def test_a_reopened_passage_is_put_on_its_text_as_the_text_is_now(client: TestClient) -> None:
    pid = _project(client)
    _draft(client, pid, "m1", "She had coins. And a letter.")
    flag = client.post(
        f"/api/projects/{pid}/revision-flags", json={"scope": "passage", "type": "review", "chapterId": "c1", "momentId": "m1", "start": 15, "end": 27},
    ).json()
    client.post(f"/api/projects/{pid}/revision-flags/{flag['id']}/resolve", json={"outcome": ""})
    # Resolved, it does not follow the edit; opened again it finds its text.
    _draft(client, pid, "m1", "At dawn: she had coins. And a letter.")
    again = client.post(f"/api/projects/{pid}/revision-flags/{flag['id']}/reopen").json()
    assert (again["start"], again["end"], again["stale"]) == (24, 36, False)


# --- Review's Undo and Redo (the four consoles) -------------------------------------------------------------------------------------------


def test_a_deleted_flag_is_given_back_and_can_be_put_back_as_it_was(client: TestClient) -> None:
    pid = _project(client)
    flag = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "review", "note": "Check the ending"}).json()
    done = client.post(f"/api/projects/{pid}/revision-flags/{flag['id']}/resolve", json={"outcome": "rewritten"}).json()
    gone = client.delete(f"/api/projects/{pid}/revision-flags/{flag['id']}")
    assert gone.status_code == 200 and gone.json() == done
    assert _flags(client, pid) == []
    back = client.post(f"/api/projects/{pid}/revision-flags/restore", json=gone.json())
    assert back.status_code == 200 and back.json() == done  # its id, dates and outcome kept
    assert client.get(f"/api/projects/{pid}/revision-flags?includeResolved=true").json() == [done]
    # Only once: a flag with its id is there now.
    assert client.post(f"/api/projects/{pid}/revision-flags/restore", json=gone.json()).status_code == 409


def test_a_passage_put_back_finds_its_text_or_is_marked_gone(client: TestClient) -> None:
    pid = _project(client)
    _draft(client, pid, "m1", "She had coins. And a letter.")
    flag = client.post(
        f"/api/projects/{pid}/revision-flags", json={"scope": "passage", "type": "review", "chapterId": "c1", "momentId": "m1", "start": 15, "end": 27},
    ).json()
    gone = client.delete(f"/api/projects/{pid}/revision-flags/{flag['id']}").json()
    _draft(client, pid, "m1", "At dawn: she had coins. And a letter.")
    back = client.post(f"/api/projects/{pid}/revision-flags/restore", json=gone).json()
    assert (back["start"], back["end"], back["snippet"], back["stale"]) == (24, 36, "And a letter", False)
    gone = client.delete(f"/api/projects/{pid}/revision-flags/{flag['id']}").json()
    _draft(client, pid, "m1", "At dawn: she had coins.")
    assert client.post(f"/api/projects/{pid}/revision-flags/restore", json=gone).json()["stale"] is True


def test_an_edit_can_put_back_a_merge_passage_and_the_resolution(client: TestClient) -> None:
    pid = _project(client)
    _draft(client, pid, "m1", "She had coins. And a letter.")
    _draft(client, pid, "m2", "They were enough. Almost.")
    flag = _merge(client, pid).json()
    url = f"/api/projects/{pid}/revision-flags/{flag['id']}"
    assert client.patch(url, json={"type": "simplify"}).json()["mergeWith"] is None
    # Undo: the kind and its second passage, which finds its text as it is now.
    _draft(client, pid, "m2", "Then: They were enough. Almost.")
    back = client.patch(url, json={"type": "merge", "mergeWith": flag["mergeWith"]}).json()
    assert back["type"] == "merge" and (back["mergeWith"]["start"], back["mergeWith"]["stale"]) == (6, False)
    assert client.patch(url, json={"type": "simplify", "mergeWith": flag["mergeWith"]}).status_code == 422  # only on a merge
    # The resolution as it was, and open again.
    done = client.post(f"{url}/resolve", json={"outcome": "joined"}).json()
    opened = client.patch(url, json={"resolvedAt": None}).json()
    assert opened["resolvedAt"] is None and opened["outcome"] == ""
    redone = client.patch(url, json={"resolvedAt": done["resolvedAt"], "outcome": "joined"}).json()
    assert (redone["resolvedAt"], redone["outcome"]) == (done["resolvedAt"], "joined")
    # A note alone leaves the resolution as it is.
    assert client.patch(url, json={"note": "n"}).json()["resolvedAt"] == done["resolvedAt"]
