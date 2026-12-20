from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.storage import project_store
from app.storage.schema import OutlineNode, OutlineTree, ProjectFile, ProjectSettings
from app.deps import get_app_data_storage_root, get_storage_root
from app.main import create_app


@pytest.fixture(autouse=True)
def checked_project_cache():
    """Every read that the in-memory project cache answers is checked against a fresh read of the file, so a test fails if anything changes a kept
    ProjectFile on the side. The cache starts empty for each test."""
    project_store._cache.clear()
    project_store._VERIFY_CACHE = True
    yield
    project_store._VERIFY_CACHE = False
    project_store._cache.clear()


@pytest.fixture
def starting_book(monkeypatch: pytest.MonkeyPatch) -> None:
    """Every project made in the test starts with a book of its title and every outline level on (a real one starts with no book, and with only books
    and chapters). For tests about something else that need a book to hang their outline on."""
    create = project_store.create_project

    def with_book(root: Path, title: str, **kwargs):
        index = create(root, title, **kwargs)
        project_store.save_outline(root, index.projectId, OutlineTree(nodes=[OutlineNode(id=project_store.new_id("book"), kind="book", order=0, title=title)]))

        def every_level(pf: ProjectFile) -> None:
            pf.index.settings.outlineLevels = ProjectSettings().outlineLevels

        project_store.mutate(root, index.projectId, every_level)
        return project_store.load_index(root, index.projectId)

    monkeypatch.setattr(project_store, "create_project", with_book)


@pytest.fixture
def storage_root(tmp_path: Path) -> Path:
    root = tmp_path / "projects"
    root.mkdir()
    return root


@pytest.fixture
def app_data_root(tmp_path: Path) -> Path:
    root = tmp_path / "appdata"
    root.mkdir()
    return root


@pytest.fixture
def client(storage_root: Path, app_data_root: Path) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_storage_root] = lambda: storage_root
    app.dependency_overrides[get_app_data_storage_root] = lambda: app_data_root
    return TestClient(app)
