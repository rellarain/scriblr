"""LUI L7: disputes. A learner disputes an answer marked wrong with a rationale; an instructor approves it (an accepted answer under the question,
past attempts re-scored) or declines it (an answer that earns nothing, with why); the learner is told in Notifications."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import training_disputes as disputes

from .test_training_api import _content, _course, _draft

QUIZ = "\n".join([
    "????#qn1 A need is what the character must ___ to change.",
    "! face",
    "!! The need is faced, not won.",
    "",
    "????#qc2 Which comes first?",
    "?! The want",
    "?? The need",
    "Some text after the questions.",
])


def _quiz(client: TestClient, pass_mark: int = 70) -> None:
    content = _content(client)
    course = _course()
    quiz = course["modules"][0]["lessons"][0]["quizzes"][0]
    quiz["text"], quiz["passMark"] = QUIZ, pass_mark
    content["courses"] = [course]
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200
    client.put("/api/training/enrolments/scenes")


def _sit(client: TestClient, given: str, credit: float, score: float) -> None:
    body = {"score": score, "answers": [{"key": "scenes-q1#qn1", "credit": credit, "text": given}, {"key": "scenes-q1#qc2", "credit": 1, "text": "The want"}]}
    assert client.post("/api/training/attempts/scenes-q1", json=body).status_code == 200


def _dispute(client: TestClient, answer: str = "overcome", rationale: str = "The article says the hero must overcome it.") -> dict:
    return client.post("/api/training/disputes", json={"key": "scenes-q1#qn1", "checkId": "scenes-q1", "answer": answer, "credit": 0, "rationale": rationale})


def _quiz_text(client: TestClient) -> str:
    return _content(client)["courses"][0]["modules"][0]["lessons"][0]["quizzes"][0]["text"]


def test_an_attempt_keeps_its_answers_and_a_dispute_waits_once(client: TestClient) -> None:
    _quiz(client)
    _sit(client, "overcome", 0, 50)
    attempt = client.get("/api/training").json()["progress"]["attempts"]["scenes-q1"][-1]
    assert [a["text"] for a in attempt["answers"]] == ["overcome", "The want"]
    sent = _dispute(client)
    assert sent.status_code == 200
    (d,) = sent.json()["progress"]["disputes"]
    assert (d["status"], d["answer"], d["checkId"], d["rationale"]) == ("waiting", "overcome", "scenes-q1", "The article says the hero must overcome it.")
    assert _dispute(client, "Overcome!").status_code == 409  # the same answer (capitals and punctuation aside) is already waiting
    assert _dispute(client, "+cost").status_code == 422
    assert client.post("/api/training/disputes", json={"key": "nope#qn1", "checkId": "scenes-q1", "answer": "x", "rationale": "y"}).status_code == 404
    assert client.post("/api/training/disputes", json={"key": "scenes-q1#qn1", "checkId": "scenes-q1", "answer": "x", "rationale": ""}).status_code == 422


def test_approving_adds_the_answer_and_rescores_every_attempt_that_gave_it(client: TestClient, app_data_root: Path) -> None:
    _quiz(client)
    _sit(client, "overcome", 0, 50)
    _sit(client, "ovecrome", 0, 50)  # a typo of it
    _sit(client, "get", 0, 50)
    d = _dispute(client).json()["progress"]["disputes"][0]
    out = client.post(f"/api/training/disputes/{d['id']}/decision", json={"approve": True, "credit": 0.5, "explanation": "Close to face, but it treats the need as an obstacle."})
    assert out.status_code == 200, out.text
    body = out.json()
    assert "! face\n!! The need is faced, not won.\n! overcome {50%}\n!! Close to face, but it treats the need as an obstacle.\n\n????#qc2" in _quiz_text(client)
    attempts = body["progress"]["attempts"]["scenes-q1"]
    assert [a["score"] for a in attempts] == [75, 75, 50] and [a["passed"] for a in attempts] == [True, True, False]
    assert body["progress"]["completed"].get("scenes-l1")  # a pass now: the lesson it checks is complete
    (done,) = body["progress"]["disputes"]
    assert (done["status"], done["awarded"], done["rescored"], done["decidedBy"], done["decidedByName"]) == ("approved", 0.5, 2, "owner", done["decidedByName"])
    notices = client.get("/api/notifications").json()["items"]
    (n,) = [x for x in notices if x["key"] == f"dispute:{d['id']}"]
    assert n["text"] == "Your dispute was accepted · Quiz: Wants: “overcome” now earns half credit."
    assert n["open"] == {"page": "learning", "target": "scenes-q1", "label": "Open Learning"}
    assert client.post(f"/api/training/disputes/{d['id']}/decision", json={"approve": False, "explanation": "x"}).status_code == 409


def test_the_latest_sitting_tells_the_new_score(client: TestClient) -> None:
    _quiz(client)
    _sit(client, "get", 0, 50)
    _sit(client, "overcome", 0, 50)
    d = _dispute(client).json()["progress"]["disputes"][0]
    client.post(f"/api/training/disputes/{d['id']}/decision", json={"approve": True, "credit": 1})
    assert "! overcome\n!! Accepted after a learner’s dispute." in _quiz_text(client)
    (n,) = [x for x in client.get("/api/notifications").json()["items"] if x["key"].startswith("dispute:")]
    assert n["text"].endswith("now earns full credit. Your score is now 100%.")


def test_declining_writes_the_answer_as_earning_nothing_with_why(client: TestClient) -> None:
    _quiz(client)
    _sit(client, "overcome", 0, 50)
    d = _dispute(client).json()["progress"]["disputes"][0]
    assert client.post(f"/api/training/disputes/{d['id']}/decision", json={"approve": False, "explanation": "  "}).status_code == 422
    out = client.post(f"/api/training/disputes/{d['id']}/decision", json={"approve": False, "explanation": "A need is faced: overcoming makes it an obstacle."})
    assert out.json()["progress"]["attempts"]["scenes-q1"][-1]["score"] == 50
    assert "! overcome {0%}\n!! A need is faced: overcoming makes it an obstacle." in _quiz_text(client)
    (n,) = [x for x in client.get("/api/notifications").json()["items"] if x["key"].startswith("dispute:")]
    assert n["text"] == "Your dispute was declined · Quiz: Wants: A need is faced: overcoming makes it an obstacle."


def test_only_an_active_instructor_judges_disputes(client: TestClient) -> None:
    _quiz(client)
    _sit(client, "overcome", 0, 50)
    d = _dispute(client).json()["progress"]["disputes"][0]
    staff = client.get("/api/staff").json()
    other = next(p for p in staff["people"] if p["id"] != "owner")
    assert other["instructor"] is False
    decide = lambda who: client.post(f"/api/training/disputes/{d['id']}/decision", json={"approve": True}, headers={"X-Admin-Id": who})  # noqa: E731
    assert decide(other["id"]).status_code == 403
    assert decide("nobody").status_code == 403
    assert client.patch(f"/api/staff/people/{other['id']}", json={"instructor": True}).status_code == 200
    assert decide(other["id"]).status_code == 200
    assert client.patch("/api/staff/people/owner", json={"instructor": False}).status_code == 400  # the owner stays one


def test_a_dispute_on_a_question_taken_out_goes_with_it(client: TestClient) -> None:
    _quiz(client)
    _dispute(client)
    content = _content(client)
    content["courses"][0]["modules"][0]["lessons"][0]["quizzes"] = []
    client.put("/api/training/content", json=_draft(content))
    assert client.get("/api/training").json()["progress"]["disputes"] == []


def test_the_markup_edit_and_the_matching() -> None:
    text = "????#a1 One?\n! yes\n\n\n????#a2 Two?\n?! x\n?? y\n\nAfter."
    assert disputes.add_answer(text, "a1", "aye", 1, "") == "????#a1 One?\n! yes\n! aye\n\n\n????#a2 Two?\n?! x\n?? y\n\nAfter."
    assert disputes.add_answer(text, "a2", "*z*", 0, "Why not.") == "????#a1 One?\n! yes\n\n\n????#a2 Two?\n?! x\n?? y\n! \\*z\\* {0%}\n!! Why not.\n\nAfter."
    assert disputes.add_answer(text, "zz", "x", 1, "") is None
    assert disputes.same_answer("Ovecrome!", "overcome") and not disputes.same_answer("get", "overcome")
    assert disputes.same_answer("Café", "cafe")
    assert disputes.rescore([1, 0.5, None]) == 75 and disputes.rescore([None]) == 100


def test_only_an_instructor_writes_the_courses(client: TestClient) -> None:
    content = _content(client)
    other = next(p for p in client.get("/api/staff").json()["people"] if p["id"] != "owner")
    assert client.put("/api/training/content", json=_draft(content), headers={"X-Admin-Id": other["id"]}).status_code == 403
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200  # the owner, who always is one
    client.patch(f"/api/staff/people/{other['id']}", json={"instructor": True})
    assert client.put("/api/training/content", json=_draft(content), headers={"X-Admin-Id": other["id"]}).status_code == 200
