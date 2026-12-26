"""A set-up paired with its payoff (the Writer as a desk, D7): each mark names the other, a pair is taken apart, and a mark deleted frees its partner."""

import pytest
from fastapi.testclient import TestClient

TEXT = "The seal was cracked. Nobody said so.\n\nLater the letter came, and the seal on it was whole."


@pytest.fixture
def project(client: TestClient) -> str:
    pid = client.post("/api/projects", json={"title": "The Glass Harbor"}).json()["projectId"]
    client.put(f"/api/projects/{pid}/draft/chapter/c1/moment/free", json={"outlineNodeId": "free", "body": TEXT})
    return pid


def _mark(client: TestClient, pid: str, kind: str, words: str, **extra) -> dict:
    at = TEXT.index(words)
    made = client.post(f"/api/projects/{pid}/marks", json={"kind": kind, "chapterId": "c1", "momentId": "free", "start": at, "end": at + len(words), **extra})
    assert made.status_code == 200, made.text
    return made.json()


def _pairs(client: TestClient, pid: str) -> dict[str, str | None]:
    return {m["id"]: m["pairId"] for m in client.get(f"/api/projects/{pid}/marks").json()}


def test_a_set_up_and_a_payoff_name_each_other(client: TestClient, project: str) -> None:
    setup = _mark(client, project, "setup", "The seal was cracked")
    payoff = _mark(client, project, "payoff", "the seal on it was whole")
    assert setup["pairId"] is None and payoff["pairId"] is None

    paired = client.patch(f"/api/projects/{project}/marks/{setup['id']}", json={"pairId": payoff["id"]})
    assert paired.status_code == 200, paired.text
    assert paired.json()["pairId"] == payoff["id"]
    assert _pairs(client, project) == {setup["id"]: payoff["id"], payoff["id"]: setup["id"]}

    # Taken apart from either side, both are on their own again.
    client.patch(f"/api/projects/{project}/marks/{payoff['id']}", json={"pairId": ""})
    assert _pairs(client, project) == {setup["id"]: None, payoff["id"]: None}


def test_pairing_again_frees_whoever_was_paired_before(client: TestClient, project: str) -> None:
    setup = _mark(client, project, "setup", "The seal was cracked")
    first = _mark(client, project, "payoff", "the seal on it was whole")
    second = _mark(client, project, "payoff", "Later the letter came")
    client.patch(f"/api/projects/{project}/marks/{setup['id']}", json={"pairId": first["id"]})
    client.patch(f"/api/projects/{project}/marks/{second['id']}", json={"pairId": setup["id"]})
    assert _pairs(client, project) == {setup["id"]: second["id"], first["id"]: None, second["id"]: setup["id"]}


def test_only_a_set_up_and_a_payoff_make_a_pair(client: TestClient, project: str) -> None:
    setup = _mark(client, project, "setup", "The seal was cracked")
    other = _mark(client, project, "setup", "Later the letter came")
    note = _mark(client, project, "note", "Nobody said so", text="Why not?")
    assert client.patch(f"/api/projects/{project}/marks/{setup['id']}", json={"pairId": other["id"]}).status_code == 422
    assert client.patch(f"/api/projects/{project}/marks/{setup['id']}", json={"pairId": note["id"]}).status_code == 422
    assert client.patch(f"/api/projects/{project}/marks/{setup['id']}", json={"pairId": "nothing"}).status_code == 404
    assert _pairs(client, project)[setup["id"]] is None


def test_a_mark_deleted_frees_its_partner(client: TestClient, project: str) -> None:
    setup = _mark(client, project, "setup", "The seal was cracked")
    payoff = _mark(client, project, "payoff", "the seal on it was whole")
    client.patch(f"/api/projects/{project}/marks/{setup['id']}", json={"pairId": payoff["id"]})
    assert client.delete(f"/api/projects/{project}/marks/{payoff['id']}").status_code == 204
    assert _pairs(client, project) == {setup["id"]: None}
