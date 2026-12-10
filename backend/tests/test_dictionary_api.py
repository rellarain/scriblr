from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import dictionary_store
from app.storage.dictionary_seed import seed_words

# The dictionary (the four consoles, R7): seeded with the starter English set on first read, kept in the app-data folder, a word's parts set and
# taken away, the rules saved at once (a part taken out leaves every word), and the starter set put back.


def test_first_read_seeds_the_starter_set_and_keeps_it(client: TestClient, app_data_root: Path) -> None:
    body = client.get("/api/dictionary").json()
    assert body["schemaVersion"] == 1
    assert [p["id"] for p in body["parts"]][:4] == ["noun", "pronoun", "verb", "helpingVerb"]
    words = body["words"]
    assert words["the"] == ["article"]
    assert words["frost"] == ["noun"]
    assert set(words["has"]) == {"helpingVerb", "verb"}
    assert "because" in body["clauses"]["conjunctions"] and "," in body["clauses"]["punctuation"]
    assert [p["id"] for p in body["phrases"]] == ["prepositional", "verb", "subject", "object", "adverbial"]
    assert (app_data_root / "dictionary.json").exists()


def test_the_starter_words_include_their_regular_forms() -> None:
    words = seed_words()
    assert words["apples"] == ["noun"] and words["children"] == ["noun"]
    assert {"came", "coming", "comes"} <= set(words) and "verb" in words["came"]
    assert words["stopped"] == ["verb"] and words["hurried"] == ["verb"] and words["freezing"] == ["verb"]
    assert words["quickly"] == ["adverb"] and words["gently"] == ["adverb"] and words["happily"] == ["adverb"]
    assert len(words) > 1500


def test_a_word_takes_its_parts_most_likely_first_and_is_taken_out_with_none(client: TestClient) -> None:
    body = client.put("/api/dictionary/words/Quillwort", json={"parts": ["noun", "verb", "noun"]}).json()
    assert body["words"]["quillwort"] == ["noun", "verb"]
    assert client.put("/api/dictionary/words/quillwort", json={"parts": []}).json()["words"].get("quillwort") is None
    client.put("/api/dictionary/words/quillwort", json={"parts": ["noun"]})
    assert "quillwort" not in client.delete("/api/dictionary/words/quillwort").json()["words"]


def test_a_word_with_an_unknown_part_or_a_space_is_refused(client: TestClient) -> None:
    resp = client.put("/api/dictionary/words/quillwort", json={"parts": ["gerundive"]})
    assert resp.status_code == 422 and "gerundive" in resp.json()["detail"]
    assert client.put("/api/dictionary/words/two%20words", json={"parts": ["noun"]}).status_code == 422


def test_the_rules_are_saved_at_once_and_a_part_taken_out_leaves_every_word(client: TestClient) -> None:
    body = client.get("/api/dictionary").json()
    parts = [p for p in body["parts"] if p["id"] != "interjection"]
    phrases = [{"id": "noun", "name": "  Noun phrase ", "position": "any", "slots": [
        {"parts": ["article"], "repeat": "optional"}, {"parts": ["noun"], "repeat": "one"},
    ]}]
    clauses = {"punctuation": [",", ";", ","], "conjunctions": ["And", "because", " "]}
    saved = client.put("/api/dictionary/rules", json={"parts": parts, "phrases": phrases, "clauses": clauses}).json()
    assert [p["name"] for p in saved["phrases"]] == ["Noun phrase"]
    assert saved["clauses"] == {"punctuation": [",", ";"], "conjunctions": ["and", "because"]}
    assert "oh" not in saved["words"]  # an interjection only
    assert "interjection" not in saved["words"]["well"] and "adverb" in saved["words"]["well"]


def test_rules_that_do_not_fit_are_refused(client: TestClient) -> None:
    body = client.get("/api/dictionary").json()
    unknown = {"parts": body["parts"], "phrases": [{"id": "x", "name": "X", "slots": [{"parts": ["gerundive"], "repeat": "one"}]}], "clauses": body["clauses"]}
    assert client.put("/api/dictionary/rules", json=unknown).status_code == 422
    all_optional = {"parts": body["parts"], "phrases": [{"id": "x", "name": "X", "slots": [{"parts": ["noun"], "repeat": "many"}]}], "clauses": body["clauses"]}
    resp = client.put("/api/dictionary/rules", json=all_optional)
    assert resp.status_code == 422 and "always there" in resp.json()["detail"]
    twice = {"parts": [*body["parts"], body["parts"][0]], "phrases": [], "clauses": body["clauses"]}
    assert client.put("/api/dictionary/rules", json=twice).status_code == 422


def test_reset_puts_the_starter_set_back(client: TestClient, app_data_root: Path) -> None:
    client.put("/api/dictionary/words/quillwort", json={"parts": ["noun"]})
    client.delete("/api/dictionary/words/the")
    body = client.post("/api/dictionary/reset").json()
    assert "quillwort" not in body["words"] and body["words"]["the"] == ["article"]
    assert dictionary_store.load(app_data_root).words["the"] == ["article"]
