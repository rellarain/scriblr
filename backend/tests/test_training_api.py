import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.deps import get_app_data_storage_root, get_storage_root
from app.main import create_app
from app.storage import training_store


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch):
    now = [datetime(2026, 11, 2, 12, 0, tzinfo=timezone.utc)]
    monkeypatch.setattr(training_store, "_now", lambda: now[0])
    return now


def _content(client: TestClient) -> dict:
    return client.get("/api/training").json()["content"]


def _draft(content: dict) -> dict:
    return {"curricula": content["curricula"], "courses": content["courses"]}


def _assessment(aid: str, title: str, **extra) -> dict:
    return {"id": aid, "title": title, "description": "", "passMark": 70, "text": "???? A question\n?! Yes\n?? No", "draw": 0, **extra}


def _article(aid: str, title: str, practice: bool = False) -> dict:
    out = {"id": aid, "title": title, "description": "", "body": "The reading.", "exercises": {"id": f"{aid}-ex", "text": "???? Right?\n?! Yes"}, "practice": None}
    if practice:
        out["practice"] = {"id": f"{aid}-pr", "text": "Do it on the project.", "checks": [
            {"id": "c1", "area": "outline", "what": "chapter", "count": 1, "within": "", "fields": []},
        ]}
    return out


def _course(cid: str = "scenes", title: str = "Scenes that turn") -> dict:
    """A course in the LUI round's shape: two modules, the second with two lessons; articles with exercises, one with practice."""
    return {
        "id": cid, "title": title, "description": "", "hue": None, "requires": [], "waitHours": 0, "covers": {},
        "modules": [
            {"id": f"{cid}-m1", "title": "Goals", "description": "", "requires": [], "tests": [_assessment(f"{cid}-t1", "Goals")], "lessons": [
                {"id": f"{cid}-l1", "title": "Wants and needs", "description": "", "intro": "A turn.", "requires": [],
                 "quizzes": [_assessment(f"{cid}-q1", "Wants")], "articles": [_article(f"{cid}-a1", "The want", practice=True), _article(f"{cid}-a2", "The need")]},
            ]},
            {"id": f"{cid}-m2", "title": "Turns", "description": "", "requires": [], "tests": [], "lessons": [
                {"id": f"{cid}-l2", "title": "Turns", "description": "", "intro": "", "requires": [], "quizzes": [], "articles": [_article(f"{cid}-a3", "Reversals")]},
                {"id": f"{cid}-l3", "title": "Collisions", "description": "", "intro": "", "requires": [], "quizzes": [], "articles": []},
            ]},
        ],
        "projects": [{"id": f"{cid}-p", "title": "Lighthouse Exercises", "description": ""}],
        "exams": [_assessment(f"{cid}-x", "The exam")],
    }


# Everything of the sample course but its exam: its articles and practice done, the lesson with the quiz and the module with the test complete.
REST = ("scenes-a1", "scenes-a2", "scenes-a3", "scenes-a1-pr", "scenes-l1", "scenes-m1")


def _complete_the_rest(client: TestClient) -> None:
    for item in REST:
        client.put(f"/api/training/completions/{item}")


@pytest.fixture
def course(client: TestClient) -> dict:
    """The seed with one course saved in the writer curriculum."""
    content = _content(client)
    content["courses"] = [_course()]
    next(c for c in content["curricula"] if c["id"] == "writer")["courseIds"] = ["scenes"]
    saved = client.put("/api/training/content", json=_draft(content))
    assert saved.status_code == 200, saved.text
    return saved.json()["content"]


# ---------------------------------------------------------------- the courses


def test_the_first_load_seeds_the_curricula_with_no_courses(client: TestClient, app_data_root: Path) -> None:
    body = client.get("/api/training").json()
    content = body["content"]
    assert content["schemaVersion"] == 3
    assert [c["id"] for c in content["curricula"]] == ["user", "writer", "reader", "admin"]
    assert [c["title"] for c in content["curricula"]] == ["User Training", "Writer Training", "Reader Training", "Admin Training"]
    assert [c["service"] for c in content["curricula"]] == ["user", "writer", "reader", "user"]
    assert content["courses"] == [] and all(c["courseIds"] == [] for c in content["curricula"])
    assert body["progress"] == {"schemaVersion": 3, "enrolled": {}, "completed": {}, "attempts": {}, "answers": {}, "review": {}, "pretests": {}, "projects": {}, "books": {}, "time": {}, "disputes": []}
    assert (app_data_root / "training.json").exists()


def test_the_seed_is_stable_across_calls_and_processes(client: TestClient, app_data_root: Path, storage_root: Path) -> None:
    first = client.get("/api/training").json()
    assert client.get("/api/training").json() == first
    other = create_app()
    other.dependency_overrides[get_storage_root] = lambda: storage_root
    other.dependency_overrides[get_app_data_storage_root] = lambda: app_data_root
    assert TestClient(other).get("/api/training").json() == first


def test_a_course_in_the_new_shape_round_trips_and_is_kept(client: TestClient, course: dict, app_data_root: Path, storage_root: Path) -> None:
    saved = course["courses"][0]
    assert saved == {**_course(), "covers": {}, "roles": [], "recertifyMonths": 0}
    lesson = saved["modules"][0]["lessons"][0]
    assert lesson["intro"] == "A turn." and [a["id"] for a in lesson["articles"]] == ["scenes-a1", "scenes-a2"]
    assert lesson["articles"][0]["practice"]["checks"][0]["what"] == "chapter"
    again = create_app()
    again.dependency_overrides[get_storage_root] = lambda: storage_root
    again.dependency_overrides[get_app_data_storage_root] = lambda: app_data_root
    assert TestClient(again).get("/api/training").json()["content"] == course


def test_a_client_cannot_set_the_schema_version(client: TestClient, app_data_root: Path) -> None:
    client.put("/api/training/content", json={**_draft(_content(client)), "schemaVersion": 99})
    assert json.loads((app_data_root / "training.json").read_text(encoding="utf-8"))["schemaVersion"] == 3


def _bad(client: TestClient, change) -> str:
    content = _content(client)
    change(content)
    resp = client.put("/api/training/content", json=_draft(content))
    assert resp.status_code == 422, resp.text
    return json.dumps(resp.json())


def test_ids_are_unique_across_the_whole_document(client: TestClient, course: dict) -> None:
    def clash(c: dict) -> None:
        c["courses"][0]["modules"][0]["lessons"][0]["articles"][1]["exercises"]["id"] = "scenes-a1"
    assert "used twice" in _bad(client, clash)

    def curriculum_clash(c: dict) -> None:
        c["curricula"][0]["id"] = "scenes"
    assert "used twice" in _bad(client, curriculum_clash)


def test_a_curriculum_can_only_name_courses_that_exist_once(client: TestClient, course: dict) -> None:
    assert "not a course" in _bad(client, lambda c: c["curricula"][0]["courseIds"].append("nope"))
    assert "twice" in _bad(client, lambda c: c["curricula"][1]["courseIds"].append("scenes"))


def test_prerequisites_name_earlier_items_and_other_courses(client: TestClient, course: dict) -> None:
    def ok(c: dict) -> None:
        c["courses"][0]["modules"][1]["requires"] = ["scenes-m1"]
        c["courses"][0]["modules"][1]["lessons"][1]["requires"] = ["scenes-l2", "scenes-l1"]
        c["courses"].append({**_course("revision", "Revision passes"), "requires": ["scenes"]})
    content = _content(client)
    ok(content)
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200

    def own_module(c: dict) -> None:
        c["courses"][0]["modules"][1]["lessons"][0]["requires"] = ["scenes-m2"]
    assert "does not come before it" in _bad(client, own_module)

    def later(c: dict) -> None:
        c["courses"][0]["modules"][0]["requires"] = ["scenes-l2"]
    assert "does not come before it" in _bad(client, later)

    def elsewhere(c: dict) -> None:
        c["courses"][0]["modules"][1]["requires"] = ["revision-m1"]
    assert "not a module or lesson of its course" in _bad(client, elsewhere)

    def loop(c: dict) -> None:
        c["courses"][0]["requires"] = ["revision"]
    assert "require each other" in _bad(client, loop)
    assert "requires itself" in _bad(client, lambda c: c["courses"][0].update(requires=["scenes"]))
    assert "not a course" in _bad(client, lambda c: c["courses"][0].update(requires=["nope"]))


def test_what_a_question_covers_is_inside_its_course(client: TestClient, course: dict) -> None:
    content = _content(client)
    content["courses"][0]["covers"] = {"scenes-x#q1a2b": ["scenes-a2", "scenes-l2", "scenes-m1"]}
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200
    assert "covers" in _bad(client, lambda c: c["courses"][0].update(covers={"scenes-x#q1a2b": ["nope"]}))
    assert client.put("/api/training/content", json=_draft({**content, "courses": [{**content["courses"][0], "covers": {"no-hash": []}}]})).status_code == 422


def test_a_practice_check_counts_what_its_area_has(client: TestClient, course: dict) -> None:
    def wrong(c: dict) -> None:
        c["courses"][0]["modules"][0]["lessons"][0]["articles"][0]["practice"]["checks"][0].update(area="plot", what="chapter")
    assert "plot check counts" in _bad(client, wrong)

    def twice(c: dict) -> None:
        checks = c["courses"][0]["modules"][0]["lessons"][0]["articles"][0]["practice"]["checks"]
        checks.append(dict(checks[0]))
    assert "two checks with one id" in _bad(client, twice)


@pytest.mark.parametrize("change", [
    lambda c: c["courses"][0]["exams"][0].update(passMark=101),
    lambda c: c["courses"][0]["exams"][0].update(draw=-1),
    lambda c: c["courses"][0].update(hue=361),
    lambda c: c["courses"][0].update(waitHours=721),
    lambda c: c["courses"][0].update(title="   "),
    lambda c: c["courses"][0].update(title="x" * 201),
    lambda c: c["courses"][0].update(id="has space"),
    lambda c: c["courses"][0]["modules"][0]["lessons"][0].update(intro="x" * 100_001),
    lambda c: c["courses"][0].update(projects=[{"id": "p1", "title": "A"}, {"id": "p2", "title": "B"}]),
    lambda c: c["courses"][0]["modules"][0]["lessons"][0]["articles"][0].pop("exercises"),
], ids=["pass-mark-high", "draw-negative", "hue", "wait", "blank-title", "long-title", "bad-id", "long-intro", "two-projects", "no-exercises"])
def test_limits_are_enforced(client: TestClient, course: dict, change) -> None:
    content = _content(client)
    change(content)
    assert client.put("/api/training/content", json=_draft(content)).status_code == 422


def test_a_corrupt_courses_file_is_quarantined_then_reseeded(client: TestClient, app_data_root: Path) -> None:
    client.get("/api/training")
    (app_data_root / "training.json").write_text("{not json", encoding="utf-8")
    assert client.get("/api/training").status_code == 409
    assert client.get("/api/training").status_code == 200
    assert list(app_data_root.glob("training.corrupt-*.json"))


def test_a_file_from_a_newer_version_is_refused_not_overwritten(client: TestClient, app_data_root: Path) -> None:
    client.get("/api/training")
    path = app_data_root / "training.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    data["schemaVersion"] = 4
    path.write_text(json.dumps(data), encoding="utf-8")
    assert client.get("/api/training").status_code == 409
    assert client.put("/api/training/content", json=_draft(data)).status_code == 409
    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == 4


# ---------------------------------------------------------------- the upgrade from the first course shape


def _schema_2() -> dict:
    lesson = {"id": "w-l1", "title": "Acts", "description": "", "body": "#### Three acts", "exercises": [{"id": "w-e1", "title": "Beats", "description": ""}],
              "quizzes": [{"id": "w-q1", "title": "Quiz", "description": "", "passMark": 70, "text": ""}]}
    return {
        "schemaVersion": 2,
        "curricula": [
            {"id": "writer", "title": "Writer Training", "description": "", "hue": 30, "service": "writer", "courseIds": ["writer-c1", "plot"]},
            {"id": "translator", "title": "Translator Training", "description": "", "hue": 160, "service": "user", "courseIds": ["translator-c1"]},
        ],
        "courses": [
            {"id": "writer-c1", "title": "Writer Course 1", "description": "The first writer course.", "hue": None, "modules": [], "projects": [], "exams": []},
            {"id": "translator-c1", "title": "Translator Course 1", "description": "The first translator course.", "hue": None, "modules": [], "projects": [], "exams": []},
            {"id": "plot", "title": "Plotting", "description": "Mine.", "hue": None,
             "modules": [{"id": "w-m1", "title": "Structure", "description": "", "lessons": [lesson], "tests": []}],
             "projects": [{"id": "w-p1", "title": "A plot", "description": "", "exerciseIds": ["w-e1"]}, {"id": "w-p2", "title": "More", "description": "", "exerciseIds": []}],
             "exams": []},
        ],
    }


def test_an_older_file_is_upgraded_once_and_the_placeholders_are_cleared(client: TestClient, app_data_root: Path) -> None:
    (app_data_root / "training.json").write_text(json.dumps(_schema_2()), encoding="utf-8")
    (app_data_root / "training-progress.json").write_text(json.dumps({
        "schemaVersion": 2, "enrolled": {"plot": "2026-11-01T00:00:00Z", "writer-c1": "2026-11-01T00:00:00Z"},
        "completed": {"w-l1": "2026-11-02T00:00:00Z", "w-e1": "2026-11-02T00:00:00Z"}, "attempts": {"w-q1": [{"score": 80, "passed": True, "at": "2026-11-02T00:00:00Z"}]},
    }), encoding="utf-8")
    body = client.get("/api/training").json()
    content = body["content"]
    assert content["schemaVersion"] == 3
    assert [c["id"] for c in content["courses"]] == ["plot"]
    assert [(c["id"], c["courseIds"]) for c in content["curricula"]] == [("writer", ["plot"])]
    plot = content["courses"][0]
    lesson = plot["modules"][0]["lessons"][0]
    assert lesson["intro"] == "#### Three acts" and lesson["articles"] == [] and "body" not in lesson and "exercises" not in lesson
    assert plot["projects"] == [{"id": "w-p1", "title": "A plot", "description": ""}]
    assert body["progress"]["enrolled"].keys() == {"plot"}
    assert body["progress"]["completed"].keys() == {"w-l1"}
    assert body["progress"]["attempts"].keys() == {"w-q1"}
    assert json.loads((app_data_root / "training.before-lui.json").read_text(encoding="utf-8")) == _schema_2()
    assert client.get("/api/training").json() == body


def test_a_renamed_placeholder_course_is_kept(client: TestClient, app_data_root: Path) -> None:
    data = _schema_2()
    data["courses"][0]["title"] = "Story basics"
    (app_data_root / "training.json").write_text(json.dumps(data), encoding="utf-8")
    assert [c["id"] for c in _content(client)["courses"]] == ["writer-c1", "plot"]


# ---------------------------------------------------------------- the learner


def test_enrolling_and_leaving_are_idempotent_and_keep_the_first_date(client: TestClient, course: dict, clock) -> None:
    first = client.put("/api/training/enrolments/scenes").json()["progress"]
    assert list(first["enrolled"]) == ["scenes"]
    clock[0] += timedelta(days=1)
    again = client.put("/api/training/enrolments/scenes").json()["progress"]
    assert again["enrolled"] == first["enrolled"]
    left = client.delete("/api/training/enrolments/scenes").json()["progress"]
    assert left["enrolled"] == {}
    assert client.delete("/api/training/enrolments/scenes").status_code == 200


def test_a_course_that_requires_others_opens_once_they_are_complete(client: TestClient, course: dict) -> None:
    content = _content(client)
    content["courses"] += [_course("basics", "Story basics"), _course("craft", "Craft")]
    content["courses"][0]["requires"] = ["basics", "craft"]
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200
    refused = client.put("/api/training/enrolments/scenes")
    assert refused.status_code == 422
    assert refused.json()["detail"] == "Scenes that turn needs Story basics and Craft complete first"
    client.put("/api/training/completions/basics")
    assert client.put("/api/training/enrolments/scenes").json()["detail"] == "Scenes that turn needs Craft complete first"
    client.put("/api/training/completions/craft")
    assert list(client.put("/api/training/enrolments/scenes").json()["progress"]["enrolled"]) == ["scenes"]
    # a course already enrolled in stays so when a requirement is unmarked
    client.delete("/api/training/completions/craft")
    assert client.put("/api/training/enrolments/scenes").status_code == 200


def test_enrolment_is_for_a_course_only(client: TestClient, course: dict) -> None:
    assert client.put("/api/training/enrolments/nope").status_code == 404
    assert client.put("/api/training/enrolments/scenes-m1").status_code == 422
    assert client.delete("/api/training/enrolments/nope").status_code == 404


@pytest.mark.parametrize("item", ["scenes", "scenes-m1", "scenes-l1", "scenes-a1", "scenes-a1-pr"])
def test_a_course_module_lesson_article_or_practice_can_be_marked_complete_and_unmarked(client: TestClient, course: dict, item: str) -> None:
    done = client.put(f"/api/training/completions/{item}").json()["progress"]
    assert list(done["completed"]) == [item]
    assert list(client.put(f"/api/training/completions/{item}").json()["progress"]["completed"]) == [item]
    assert client.delete(f"/api/training/completions/{item}").json()["progress"]["completed"] == {}


def test_completion_refuses_assessments_exercises_projects_curricula_and_unknown_ids(client: TestClient, course: dict) -> None:
    for item in ("scenes-q1", "scenes-t1", "scenes-x", "scenes-a1-ex", "scenes-p", "writer"):
        assert client.put(f"/api/training/completions/{item}").status_code == 422
    assert client.put("/api/training/completions/nope").status_code == 404
    assert client.delete("/api/training/completions/nope").status_code == 404


def test_a_pass_marks_the_parent_complete_and_a_fail_does_not(client: TestClient, course: dict, clock) -> None:
    failed = client.post("/api/training/attempts/scenes-q1", json={"score": 69.9}).json()["progress"]
    assert failed["attempts"]["scenes-q1"][0]["passed"] is False
    assert failed["completed"] == {}
    passed = client.post("/api/training/attempts/scenes-q1", json={"score": 70}).json()["progress"]
    assert [a["passed"] for a in passed["attempts"]["scenes-q1"]] == [False, True]
    assert list(passed["completed"]) == ["scenes-l1"]
    test = client.post("/api/training/attempts/scenes-t1", json={"score": 100}).json()["progress"]
    assert set(test["completed"]) == {"scenes-l1", "scenes-m1"}
    _complete_the_rest(client)
    exam = client.post("/api/training/attempts/scenes-x", json={"score": 95}).json()["progress"]
    assert set(exam["completed"]) == set(REST) | {"scenes"}


def test_a_pass_keeps_the_date_of_an_earlier_completion(client: TestClient, course: dict, clock) -> None:
    client.put("/api/training/completions/scenes-l1")
    before = client.get("/api/training").json()["progress"]["completed"]["scenes-l1"]
    clock[0] += timedelta(days=3)
    client.post("/api/training/attempts/scenes-q1", json={"score": 100})
    assert client.get("/api/training").json()["progress"]["completed"]["scenes-l1"] == before


def test_attempts_are_for_assessments_and_scores_are_0_to_100(client: TestClient, course: dict) -> None:
    assert client.post("/api/training/attempts/nope", json={"score": 50}).status_code == 404
    assert client.post("/api/training/attempts/scenes", json={"score": 50}).status_code == 422
    assert client.post("/api/training/attempts/scenes-a1-ex", json={"score": 50}).status_code == 422
    assert client.post("/api/training/attempts/scenes-x", json={"score": 101}).status_code == 422
    assert client.post("/api/training/attempts/scenes-x", json={"score": -1}).status_code == 422
    assert client.post("/api/training/attempts/scenes-x", json={}).status_code == 422


def test_only_the_latest_twenty_attempts_are_kept(client: TestClient, course: dict) -> None:
    _complete_the_rest(client)
    for score in range(25):
        resp = client.post("/api/training/attempts/scenes-x", json={"score": score})
    attempts = resp.json()["progress"]["attempts"]["scenes-x"]
    assert [a["score"] for a in attempts] == list(range(5, 25))


# ---------------------------------------------------------------- answers, review and the wait (LUI L3)


def _answers(*pairs) -> list[dict]:
    return [{"key": k, "credit": c, "text": t} for k, c, t in pairs]


def test_a_checks_answers_are_kept_and_wrong_ones_flag_their_home_for_review(client: TestClient, course: dict, clock) -> None:
    body = {"score": 50, "answers": _answers(("scenes-q1#q1", 1, "A quarrel"), ("scenes-q1#q2", 0, "overcome"), ("scenes-q1#q3", None, "My hero wants..."))}
    progress = client.post("/api/training/attempts/scenes-q1", json=body).json()["progress"]
    assert progress["answers"]["scenes-q1#q2"] == {"credit": 0.0, "at": "2026-11-02T12:00:00Z", "text": "overcome"}
    assert progress["answers"]["scenes-q1#q3"]["credit"] is None  # free writing: kept, no score
    # a quiz's question covers its lesson: one wrong answer flags it
    assert progress["review"] == {"scenes-l1": {"at": "2026-11-02T12:00:00Z", "source": "scenes-q1", "wrong": 1, "kind": "review"}}
    clock[0] += timedelta(hours=1)
    right = client.post("/api/training/attempts/scenes-q1", json={"score": 100, "answers": _answers(("scenes-q1#q2", 1, "face"))}).json()["progress"]
    assert right["review"] == {}  # every answer covering it right: cleared


def test_what_a_question_is_tagged_with_is_what_a_wrong_answer_flags(client: TestClient, course: dict) -> None:
    content = _content(client)
    content["courses"][0]["covers"] = {"scenes-x#q9": ["scenes-a1", "scenes-m2"]}
    client.put("/api/training/content", json=_draft(content))
    _complete_the_rest(client)
    exam = client.post("/api/training/attempts/scenes-x", json={"score": 0, "answers": _answers(("scenes-x#q9", 0.5, "half"), ("scenes-x#q8", 0, "no"))}).json()["progress"]
    # the tagged question flags what it is tagged with; the exam's untagged question has no home to flag
    assert set(exam["review"]) == {"scenes-a1", "scenes-m2"}
    assert exam["review"]["scenes-a1"]["source"] == "scenes-x"


def test_an_articles_exercises_keep_answers_flag_the_article_and_done_marks_it(client: TestClient, course: dict) -> None:
    wrong = client.post("/api/training/exercises/scenes-a1-ex", json={"answers": _answers(("scenes-a1-ex#q1", 0, "a need"))}).json()["progress"]
    assert wrong["review"]["scenes-a1"]["source"] == "scenes-a1-ex"
    assert wrong["completed"] == {}
    done = client.post("/api/training/exercises/scenes-a1-ex", json={"answers": _answers(("scenes-a1-ex#q1", 1, "a want")), "done": True}).json()["progress"]
    assert done["review"] == {} and list(done["completed"]) == ["scenes-a1"]
    assert done["answers"]["scenes-a1-ex#q1"]["text"] == "a want"
    assert client.post("/api/training/exercises/scenes-q1", json={"answers": []}).status_code == 422
    assert client.post("/api/training/exercises/nope", json={"answers": []}).status_code == 404
    # an answer to a question of nothing in the courses is not kept
    stray = client.post("/api/training/exercises/scenes-a1-ex", json={"answers": _answers(("gone-ex#q1", 0, "x"))}).json()["progress"]
    assert "gone-ex#q1" not in stray["answers"]
    assert client.post("/api/training/exercises/scenes-a1-ex", json={"answers": [{"key": "no key", "credit": 1}]}).status_code == 422


def test_a_failed_test_or_exam_opens_again_after_the_courses_wait_and_a_quiz_at_once(client: TestClient, course: dict, clock) -> None:
    content = _content(client)
    content["courses"][0]["waitHours"] = 24
    client.put("/api/training/content", json=_draft(content))
    client.post("/api/training/attempts/scenes-t1", json={"score": 10})
    refused = client.post("/api/training/attempts/scenes-t1", json={"score": 90})
    assert refused.status_code == 409
    assert refused.json()["detail"] == "the next try opens at 2026-11-03T12:00:00+00:00"
    for _ in range(3):
        assert client.post("/api/training/attempts/scenes-q1", json={"score": 0}).status_code == 200  # a quiz is never held
    clock[0] += timedelta(hours=24)
    passed = client.post("/api/training/attempts/scenes-t1", json={"score": 90})
    assert passed.status_code == 200
    assert client.post("/api/training/attempts/scenes-t1", json={"score": 0}).status_code == 200  # after a pass there is no wait


def test_saving_the_courses_drops_answers_and_review_of_what_is_gone(client: TestClient, course: dict) -> None:
    client.post("/api/training/exercises/scenes-a3-ex", json={"answers": _answers(("scenes-a3-ex#q1", 0, "x"))})
    client.post("/api/training/attempts/scenes-q1", json={"score": 0, "answers": _answers(("scenes-q1#q1", 0, "x"))})
    content = _content(client)
    content["courses"][0]["modules"][1]["lessons"][0]["articles"] = []  # Reversals goes
    progress = client.put("/api/training/content", json=_draft(content)).json()["progress"]
    assert list(progress["answers"]) == ["scenes-q1#q1"]
    assert list(progress["review"]) == ["scenes-l1"]


# ---------------------------------------------------------------- the pre-test, the post-test and completion (LUI L4)


def _tag_exam(client: TestClient) -> None:
    """The exam's questions p1-p4 cover The want, The need (two), and Reversals."""
    content = _content(client)
    content["courses"][0]["covers"] = {"scenes-x#p1": ["scenes-a1"], "scenes-x#p2": ["scenes-a2"], "scenes-x#p3": ["scenes-a2"], "scenes-x#p4": ["scenes-a3"]}
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200


def test_the_pre_test_tests_out_what_it_answers_right_and_flags_what_it_half_knows_to_refresh(client: TestClient, course: dict, clock) -> None:
    _tag_exam(client)
    body = {"score": 60, "answers": _answers(("scenes-x#p1", 1, "a"), ("scenes-x#p2", 1, "b"), ("scenes-x#p3", 0, "c"), ("scenes-x#p4", 1, "d"))}
    progress = client.post("/api/training/pretests/scenes", json=body).json()["progress"]
    # The want and Reversals right: tested out of; Reversals is the only article of its lesson and its module, so they are complete too
    assert set(progress["completed"]) == {"scenes-a1", "scenes-a3", "scenes-l2", "scenes-m2"}
    # The need half right: to refresh
    assert progress["review"] == {"scenes-a2": {"at": "2026-11-02T12:00:00Z", "source": "scenes-x", "wrong": 1, "kind": "refresh"}}
    assert progress["pretests"]["scenes"] == {"at": "2026-11-02T12:00:00Z", "skipped": False, "score": 60.0, "testedOut": ["scenes-a1", "scenes-a3"], "refresh": ["scenes-a2"]}
    assert progress["attempts"] == {}  # the pre-test is no attempt at the post-test
    again = client.post("/api/training/pretests/scenes", json=body)
    assert again.status_code == 409 and again.json()["detail"] == "the pre-test is taken once"
    # answering The need's exercises right refreshes it
    refreshed = client.post("/api/training/exercises/scenes-a2-ex", json={"answers": _answers(("scenes-a2-ex#q1", 1, "face"))}).json()["progress"]
    assert refreshed["review"] == {}


def test_an_article_answered_all_wrong_in_the_pre_test_is_learnt_as_usual(client: TestClient, course: dict) -> None:
    _tag_exam(client)
    progress = client.post("/api/training/pretests/scenes", json={"score": 0, "answers": _answers(("scenes-x#p2", 0, "x"), ("scenes-x#p3", 0, "y"))}).json()["progress"]
    assert progress["completed"] == {} and progress["review"] == {}
    assert progress["pretests"]["scenes"]["testedOut"] == [] and progress["pretests"]["scenes"]["refresh"] == []


def test_the_pre_test_comes_before_the_first_article_and_can_be_skipped(client: TestClient, course: dict) -> None:
    skipped = client.post("/api/training/pretests/scenes", json={"skip": True}).json()["progress"]
    assert skipped["pretests"]["scenes"]["skipped"] is True
    assert client.post("/api/training/pretests/scenes", json={"score": 50}).status_code == 409
    content = _content(client)
    content["courses"].append(_course("other", "Other"))
    content["courses"].append({**_course("plain", "Plain"), "exams": []})
    client.put("/api/training/content", json=_draft(content))
    client.put("/api/training/completions/other-a1")
    late = client.post("/api/training/pretests/other", json={"score": 50})
    assert late.status_code == 409 and late.json()["detail"] == "the pre-test comes before the first article"
    assert client.post("/api/training/pretests/plain", json={"skip": True}).status_code == 422
    assert client.post("/api/training/pretests/scenes-m1", json={"skip": True}).status_code == 422
    assert client.post("/api/training/pretests/nope", json={"skip": True}).status_code == 404


def test_the_post_test_opens_once_the_rest_of_the_course_is_complete_and_a_pass_completes_the_course(client: TestClient, course: dict) -> None:
    held = client.post("/api/training/attempts/scenes-x", json={"score": 100})
    assert held.status_code == 409 and held.json()["detail"] == "the post-test opens once the rest of the course is complete"
    for item in REST[:-1]:
        client.put(f"/api/training/completions/{item}")
    assert client.post("/api/training/attempts/scenes-x", json={"score": 100}).status_code == 409  # the module with the test is not complete
    client.post("/api/training/attempts/scenes-t1", json={"score": 100})  # passing its test does it
    done = client.post("/api/training/attempts/scenes-x", json={"score": 100}).json()["progress"]
    assert "scenes" in done["completed"]


def test_a_course_with_no_exam_is_complete_once_the_rest_is(client: TestClient, course: dict) -> None:
    content = _content(client)
    content["courses"].append({**_course("plain", "Plain"), "exams": []})
    client.put("/api/training/content", json=_draft(content))
    client.put("/api/training/enrolments/plain")
    for item in ("plain-a1", "plain-a2", "plain-a3", "plain-a1-pr", "plain-l1"):
        progress = client.put(f"/api/training/completions/{item}").json()["progress"]
        assert "plain" not in progress["completed"]
    progress = client.post("/api/training/attempts/plain-t1", json={"score": 100}).json()["progress"]
    assert "plain" in progress["completed"]


def test_a_pass_mark_set_by_the_courses_decides_a_pass(client: TestClient, course: dict) -> None:
    content = _content(client)
    content["courses"][0]["exams"][0]["passMark"] = 40
    client.put("/api/training/content", json=_draft(content))
    _complete_the_rest(client)
    assert client.post("/api/training/attempts/scenes-x", json={"score": 40}).json()["progress"]["attempts"]["scenes-x"][0]["passed"] is True


def test_saving_the_courses_keeps_progress_and_drops_what_is_gone(client: TestClient, course: dict) -> None:
    content = _content(client)
    content["courses"].append(_course("other", "Other"))
    client.put("/api/training/content", json=_draft(content))
    for cid in ("scenes", "other"):
        client.put(f"/api/training/enrolments/{cid}")
        client.put(f"/api/training/completions/{cid}-a1")
        client.post(f"/api/training/attempts/{cid}-q1", json={"score": 10})
    content = _content(client)
    content["courses"] = [c for c in content["courses"] if c["id"] != "other"]
    saved = client.put("/api/training/content", json=_draft(content)).json()["progress"]
    assert list(saved["enrolled"]) == ["scenes"]
    assert list(saved["completed"]) == ["scenes-a1"]
    assert list(saved["attempts"]) == ["scenes-q1"]
    assert client.get("/api/training").json()["progress"] == saved


def test_progress_survives_a_courses_save_that_changes_nothing(client: TestClient, course: dict) -> None:
    client.put("/api/training/enrolments/scenes")
    before = client.get("/api/training").json()["progress"]
    client.put("/api/training/content", json=_draft(_content(client)))
    assert client.get("/api/training").json()["progress"] == before


def test_a_corrupt_progress_file_is_quarantined_then_starts_empty(client: TestClient, course: dict, app_data_root: Path) -> None:
    client.put("/api/training/enrolments/scenes")
    (app_data_root / "training-progress.json").write_text("{not json", encoding="utf-8")
    assert client.get("/api/training").status_code == 409
    assert client.get("/api/training").json()["progress"]["enrolled"] == {}
    assert list(app_data_root.glob("training-progress.corrupt-*.json"))
