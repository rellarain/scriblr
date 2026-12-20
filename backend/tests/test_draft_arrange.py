"""Written text cut and joined between the rows of the outline (the Writer as a bookcase, B6): no word is lost, and what is on the text goes with it."""

import pytest
from fastapi.testclient import TestClient

TEXT = "The gate stood open. Mara went in.\n\nShe counted the lamps.\n\nNobody came. The bell rang twice."


@pytest.fixture
def project(client: TestClient) -> str:
    pid = client.post("/api/projects", json={"title": "The Glass Harbor"}).json()["projectId"]
    client.put(f"/api/projects/{pid}/draft/chapter/c1/moment/free", json={"outlineNodeId": "free", "body": TEXT})
    return pid


def _piece(start: int, end: int, chapter: str = "c1", moment: str = "free") -> dict:
    return {"chapterId": chapter, "momentId": moment, "start": start, "end": end}


def _arrange(client: TestClient, pid: str, *targets: tuple[str, str, list[dict]]):
    return client.post(f"/api/projects/{pid}/drafts/arrange", json={"targets": [{"chapterId": c, "momentId": m, "pieces": p} for c, m, p in targets]})


def _bodies(client: TestClient, pid: str, *chapters: str) -> dict[str, str]:
    found = client.get(f"/api/projects/{pid}/drafts", params={"chapter": chapters}).json()
    assert [c["chapterId"] for c in found] == list(chapters)
    return {mid: m["body"] for c in found for mid, m in c["moments"].items()}


def test_a_text_is_cut_into_rows_and_its_marks_go_with_their_words(client: TestClient, project: str) -> None:
    lamps, bell = TEXT.index("She counted"), TEXT.index("The bell")
    note = client.post(f"/api/projects/{project}/marks", json={"kind": "note", "chapterId": "c1", "momentId": "free", "start": lamps, "end": lamps + 11, "text": "How many?"}).json()
    flag = client.post(f"/api/projects/{project}/revision-flags", json={"scope": "passage", "type": "merge", "chapterId": "c1", "momentId": "free", "start": 0, "end": 20, "mergeWith": {"momentId": "free", "start": bell, "end": len(TEXT)}}).json()
    cut = TEXT.index("Nobody")

    answer = _arrange(client, project, ("c1", "s1", [_piece(0, lamps)]), ("c1", "s2", [_piece(lamps, cut)]), ("c1", "s3", [_piece(cut, len(TEXT))]))
    assert answer.status_code == 200, answer.text
    assert _bodies(client, project, "c1") == {"s1": "The gate stood open. Mara went in.", "s2": "She counted the lamps.", "s3": "Nobody came. The bell rang twice."}

    moved = next(m for m in client.get(f"/api/projects/{project}/marks").json() if m["id"] == note["id"])
    assert (moved["momentId"], moved["start"], moved["end"], moved["snippet"], moved["stale"]) == ("s2", 0, 11, "She counted", False)
    kept = next(f for f in client.get(f"/api/projects/{project}/revision-flags").json() if f["id"] == flag["id"])
    assert (kept["momentId"], kept["snippet"]) == ("s1", "The gate stood open.")
    assert (kept["mergeWith"]["momentId"], kept["mergeWith"]["start"], kept["mergeWith"]["snippet"]) == ("s3", 13, "The bell rang twice.")


def test_texts_are_joined_again_in_order(client: TestClient, project: str) -> None:
    client.put(f"/api/projects/{project}/draft/chapter/c1/moment/s2", json={"outlineNodeId": "s2", "body": "After it.\n"})
    bell = TEXT.index("The bell")
    client.post(f"/api/projects/{project}/marks", json={"kind": "footnote", "chapterId": "c1", "momentId": "s2", "start": 0, "end": 5, "text": "Much after."})
    assert _arrange(client, project, ("c1", "free", [_piece(0, len(TEXT)), _piece(0, 10, moment="s2")])).status_code == 200
    assert _bodies(client, project, "c1") == {"free": f"{TEXT}\n\nAfter it."}
    mark = client.get(f"/api/projects/{project}/marks").json()[0]
    assert (mark["momentId"], mark["start"], mark["snippet"]) == ("free", len(TEXT) + 2, "After")
    assert bell < mark["start"]


def test_text_goes_into_other_chapters(client: TestClient, project: str) -> None:
    cut = TEXT.index("Nobody")
    assert _arrange(client, project, ("c8", "m8", [_piece(0, cut)]), ("c9", "m9", [_piece(cut, len(TEXT))])).status_code == 200
    assert _bodies(client, project, "c1", "c9", "c8") == {"m9": TEXT[cut:], "m8": TEXT[:cut].strip()}
    # Its words are counted where they went.
    assert client.get(f"/api/projects/{project}/draft/chapter/c9").json()["moments"]["m9"]["wordCount"] == 6


@pytest.mark.parametrize("targets", [
    [("c1", "s1", [(0, 20)])],  # the rest would be lost
    [("c1", "s1", [(0, 40)]), ("c1", "s2", [(30, len(TEXT))])],  # some of it twice
    [("c1", "s1", [(0, len(TEXT) + 5)])],  # past its end
    [("c1", "there", [(0, len(TEXT))])],  # over a text that is there
    [("c1", "s1", [(0, 34)]), ("c1", "s1", [(34, len(TEXT))])],  # one text named twice
])
def test_nothing_changes_when_words_would_be_lost_or_doubled(client: TestClient, project: str, targets: list) -> None:
    client.put(f"/api/projects/{project}/draft/chapter/c1/moment/there", json={"outlineNodeId": "there", "body": "Already."})
    before = _bodies(client, project, "c1")
    assert _arrange(client, project, *[(c, m, [_piece(a, b) for a, b in pieces]) for c, m, pieces in targets]).status_code == 422
    assert _bodies(client, project, "c1") == before


def test_a_heading_that_became_a_title_is_left_out_only_when_said(client: TestClient, project: str) -> None:
    body = "# The gate\n\nIt stood open."
    client.put(f"/api/projects/{project}/draft/chapter/c2/moment/t", json={"outlineNodeId": "t", "body": body})
    targets = [{"chapterId": "c2", "momentId": "s1", "pieces": [_piece(12, len(body), "c2", "t")]}]
    assert client.post(f"/api/projects/{project}/drafts/arrange", json={"targets": targets}).status_code == 422
    assert client.post(f"/api/projects/{project}/drafts/arrange", json={"targets": targets, "leftOut": [_piece(0, 10, "c2", "t")]}).status_code == 200
    assert _bodies(client, project, "c2") == {"s1": "It stood open."}


def test_words_are_what_has_a_letter_or_a_digit_in_it():
    from app.storage.word_count import count_words

    assert count_words("# The landing\n\n***\n\nShe went \u2014 at 9 \u2014 ashore.") == 7
    assert count_words(" \n") == 0
