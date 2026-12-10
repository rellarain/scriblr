from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root
from ..storage import dictionary_store as store
from ..storage.dictionary_store import Dictionary, DictionaryRules

# The dictionary (the four consoles, R7): read by every writer (Review chooses a word, its phrase and its clause with it), kept by an admin on
# AUI > Configuration > Dictionary. One for the whole install, in the app-data folder (storage/dictionary_store.py).
router = APIRouter(prefix="/api/dictionary", tags=["dictionary"])


class WordParts(BaseModel):
    parts: list[str] = Field(default_factory=list)


def _refused(exc: store.DictionaryError) -> HTTPException:
    return HTTPException(status_code=422, detail=str(exc))


@router.get("", response_model=Dictionary)
def get_dictionary(root: Path = Depends(get_app_data_storage_root)) -> Dictionary:
    return store.load(root)


@router.put("/words/{word}", response_model=Dictionary)
def put_word(word: str, body: WordParts, root: Path = Depends(get_app_data_storage_root)) -> Dictionary:
    """Give a word its parts of speech, most likely first; with none it is taken out."""
    try:
        return store.set_word(root, word, body.parts)
    except store.DictionaryError as exc:
        raise _refused(exc) from exc


@router.delete("/words/{word}", response_model=Dictionary)
def delete_word(word: str, root: Path = Depends(get_app_data_storage_root)) -> Dictionary:
    return store.remove_word(root, word)


@router.put("/rules", response_model=Dictionary)
def put_rules(body: DictionaryRules, root: Path = Depends(get_app_data_storage_root)) -> Dictionary:
    """Save the parts of speech, the phrase types and the clause rules at once."""
    try:
        return store.set_rules(root, body)
    except store.DictionaryError as exc:
        raise _refused(exc) from exc


@router.post("/reset", response_model=Dictionary)
def reset(root: Path = Depends(get_app_data_storage_root)) -> Dictionary:
    """Put the starter English set back."""
    return store.reset(root)
