"""Detects draft content orphaned by outline node deletion and records it in
a per-project scrap registry, with restore (reattach to a live outline node,
reusing the original moment id so the draft shard and revision history need
no copying) and permanent delete."""

from pathlib import Path
from typing import Optional

from . import activity, tree_history
from . import project_store as store
from .schema import OUTLINE_KIND_ORDER, OutlineNode, OutlineTree, ProjectFile, ScrapEntry, utcnow


def _ancestor_of_kind(nodes_by_id: dict[str, OutlineNode], node_id: str, kind: str) -> Optional[OutlineNode]:
    current = nodes_by_id.get(node_id)
    while current is not None and current.parentId:
        parent = nodes_by_id.get(current.parentId)
        if parent is None:
            return None
        if parent.kind == kind:
            return parent
        current = parent
    return None


def detect_and_record_orphans(
    root: Path, project_id: str, old_nodes: list[OutlineNode], new_nodes: list[OutlineNode]
) -> None:
    old_ids = {n.id for n in old_nodes}
    new_ids = {n.id for n in new_nodes}
    removed_ids = old_ids - new_ids
    if not removed_ids:
        return

    old_by_id = {n.id: n for n in old_nodes}
    index = store.load_index(root, project_id)
    registry = store.load_scrap_registry(root, project_id)
    existing_ids = {e.momentId for e in registry.entries}

    changed = False
    for node_id in removed_ids:
        node = old_by_id[node_id]
        if node.kind != "moment" or node_id in existing_ids:
            continue
        if node_id not in index.manifest.draftMoments:
            continue  # never had draft content, nothing worth scrapping

        chapter = _ancestor_of_kind(old_by_id, node_id, "chapter")
        book = _ancestor_of_kind(old_by_id, node_id, "book")
        # (A book's, an arc's or the project's own text is kept under that node's id, or its own: not under a chapter.)
        kept_under = chapter.id if chapter else store.read_project(root, project_id, lambda pf: next((cid for cid, c in pf.drafts.items() if node_id in c.moments), None))
        word_count = 0
        if kept_under is not None:
            try:
                word_count = store.load_draft(root, project_id, kept_under, node_id).wordCount
            except (store.MomentNotFoundError, store.ShardCorruptError):
                word_count = 0

        registry.entries.append(
            ScrapEntry(
                momentId=node_id,
                title=node.title,
                wordCount=word_count,
                orphanedAt=utcnow(),
                lastChapterId=kept_under,
                lastChapterTitle=chapter.title if chapter else None,
                lastBookId=book.id if book else None,
                lastBookTitle=book.title if book else None,
            )
        )
        changed = True

    if changed:
        store.save_scrap_registry(root, project_id, registry)


def record_unplaced(root: Path, project_id: str, chapter_id: str, moment_ids: list[str]) -> None:
    """Texts put back (an earlier version of a chapter) whose row the outline no longer has: they are listed with what was removed, so their words can be put
    somewhere."""

    def _do(pf: ProjectFile) -> None:
        there = {n.id: n for n in pf.outline.nodes}
        listed = {e.momentId for e in pf.scrap.entries}
        chapter = there.get(chapter_id)
        book = _ancestor_of_kind(there, chapter_id, "book") if chapter is not None else None
        for moment_id in moment_ids:
            text = pf.drafts[chapter_id].moments.get(moment_id) if chapter_id in pf.drafts else None
            if moment_id in there or moment_id in listed or text is None or not text.body.strip():
                continue
            pf.scrap.entries.append(ScrapEntry(
                momentId=moment_id, title="", wordCount=text.wordCount, orphanedAt=utcnow(), lastChapterId=chapter_id, lastChapterTitle=chapter.title if chapter else None,
                lastBookId=book.id if book else None, lastBookTitle=book.title if book else None,
            ))

    store.mutate(root, project_id, _do)


def restore_entry(
    root: Path, project_id: str, moment_id: str, parent_id: str, title: Optional[str] = None
) -> OutlineTree:
    registry = store.load_scrap_registry(root, project_id)
    entry = next((e for e in registry.entries if e.momentId == moment_id), None)
    if entry is None:
        raise store.ScrapEntryNotFoundError(project_id, moment_id)

    outline = store.load_outline(root, project_id)
    parent = next((n for n in outline.nodes if n.id == parent_id), None)
    if parent is None or OUTLINE_KIND_ORDER.index(parent.kind) >= OUTLINE_KIND_ORDER.index("moment"):
        raise store.InvalidRestoreParentError(project_id, parent_id)

    siblings = [n for n in outline.nodes if n.parentId == parent_id]
    order = 0 if not siblings else max(n.order for n in siblings) + 1
    new_node = OutlineNode(
        id=moment_id,
        kind="moment",
        parentId=parent_id,
        order=order,
        title=title or entry.title,
        draftRef=moment_id,
    )
    outline.nodes.append(new_node)
    store.save_outline(root, project_id, outline)

    # Restore bypasses the outline PUT route's handler, so its usual
    # auto-snapshot/activity side effects must be triggered here explicitly.
    node_dicts = [n.model_dump() for n in outline.nodes]
    snapshot = tree_history.maybe_create_snapshot(root, project_id, "outline", node_dicts)
    if snapshot is not None:
        activity.record_daily_activity(root, project_id, outline_saves=1)

    registry.entries = [e for e in registry.entries if e.momentId != moment_id]
    store.save_scrap_registry(root, project_id, registry)
    return store.load_outline(root, project_id)


def delete_entry_permanently(root: Path, project_id: str, moment_id: str) -> None:
    registry = store.load_scrap_registry(root, project_id)
    entry = next((e for e in registry.entries if e.momentId == moment_id), None)
    if entry is None:
        raise store.ScrapEntryNotFoundError(project_id, moment_id)
    registry.entries = [e for e in registry.entries if e.momentId != moment_id]
    store.save_scrap_registry(root, project_id, registry)

    # Revision history is chapter-scoped and may still hold live moments'
    # history, so it's never deleted here -- only this moment's own draft
    # entry (if its last-known chapter is still resolvable) is removed.
    # Any past revision snapshots of that chapter keep this moment's old
    # body in their record, same as git history retaining a deleted file.
    if entry.lastChapterId is not None:
        try:
            store.delete_draft(root, project_id, entry.lastChapterId, moment_id)
        except store.MomentNotFoundError:
            pass
