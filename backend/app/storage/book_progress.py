"""How far each book of a project has come, for the bars on its spine (the shelf): plotting, outlining and planning (the top bars),
plotpoint assignment, revision and publishing (the bottom bars) and the words written against the book's goal (the vertical bar)."""

from pathlib import Path

from . import project_store as store
from .analytics import draft_home
from .schema import BookProgress, Measure, OutlineNode, PlotlineProgress, PlotNode, ProjectFile
from .word_goals import book_goal

_BODY_KINDS = ("act", "scene", "moment")


def _ancestor_of_kind(nodes_by_id: dict[str, OutlineNode], node_id: str, kind: str) -> str | None:
    current = nodes_by_id.get(node_id)
    while current is not None and current.parentId:
        parent = nodes_by_id.get(current.parentId)
        if parent is None:
            return None
        if parent.kind == kind:
            return parent.id
        current = parent
    return None


def _has_outline_below(nodes: list[OutlineNode], chapter_id: str) -> bool:
    """Does the chapter have an act, a scene or a moment of its own below it (a moment made for free drafting does not count)?"""
    by_parent: dict[str | None, list[OutlineNode]] = {}
    for n in nodes:
        by_parent.setdefault(n.parentId, []).append(n)
    stack = list(by_parent.get(chapter_id, []))
    while stack:
        node = stack.pop()
        if node.kind in _BODY_KINDS and not node.freeDraft:
            return True
        stack.extend(by_parent.get(node.id, []))
    return False


def get_book_progress(root: Path, project_id: str) -> dict[str, BookProgress]:
    pf, _errors = store._load_project_file(root, project_id)
    return progress_of(pf)


def get_shelf(root: Path, project_id: str) -> tuple[dict[str, BookProgress], Measure, list[PlotlineProgress]]:
    """What the open project's shelf shows: its books' bars, the words of the whole project, and its plotlines."""
    pf, _errors = store._load_project_file(root, project_id)
    progress = progress_of(pf)
    return progress, project_words(pf, progress), plotline_bars(pf)


def progress_of(pf: ProjectFile) -> dict[str, BookProgress]:
    """The same, from a project already loaded (the overview computes it for every project from one read each)."""
    nodes = pf.outline.nodes
    by_id = {n.id: n for n in nodes}
    plot_nodes = pf.plot.nodes
    # The answers to a multi-select, dropdown or short-text field describe a plotline rather than being beats of the story to place, so
    # neither bar counts them (a field of ticked options would otherwise keep "plotpoints placed" low for good).
    choice_fields = {d.id for n in plot_nodes for d in n.customFieldDefs if d.kind}
    plotpoints_by_line: dict[str, list] = {}
    for p in plot_nodes:
        if p.kind == "plotpoint" and p.parentId and p.fieldId not in choice_fields:
            plotpoints_by_line.setdefault(p.parentId, []).append(p)
    plotline_ids = {p.id for p in plot_nodes if p.kind in ("plotline", "place")}

    words_by_node: dict[str, int] = {}
    for moment_id in pf.index.manifest.draftMoments:
        if moment_id not in by_id:
            continue
        kept = pf.drafts.get(draft_home(by_id, moment_id))
        moment = kept.moments.get(moment_id) if kept else None
        if moment is None:
            continue
        current = by_id.get(moment_id)
        while current is not None:
            words_by_node[current.id] = words_by_node.get(current.id, 0) + moment.wordCount
            # (A loose scene keeps its words to itself: they are not its book's until it is put into a chapter.)
            current = by_id.get(current.parentId) if current.parentId and not current.loose else None

    result: dict[str, BookProgress] = {}
    for book in (n for n in nodes if n.kind == "book"):
        chapters = [c for c in nodes if c.kind == "chapter" and _ancestor_of_kind(by_id, c.id, "book") == book.id]
        lines = [pid for pid in book.plotlineIds if pid in plotline_ids]
        points = [p for pid in lines for p in plotpoints_by_line.get(pid, [])]
        planning_items = [
            bool(book.synopsis.strip()),
            bool(book.wordCountGoal),
            bool(book.chapterCountTarget),
        ]
        # Planning is measured once the book has a goal (a word count or a chapter target) to plan toward.
        has_goal = bool(book.wordCountGoal or book.chapterCountTarget)
        result[book.id] = BookProgress(
            plotting=Measure(done=sum(1 for pid in lines if plotpoints_by_line.get(pid)), total=len(lines)),
            outlining=Measure(done=sum(1 for c in chapters if _has_outline_below(nodes, c.id)), total=len(chapters)),
            planning=Measure(done=sum(planning_items) if has_goal else 0, total=len(planning_items) if has_goal else 0),
            assignment=Measure(done=sum(1 for p in points if p.placements), total=len(points)),
            revision=Measure(
                done=sum(1 for c in chapters if any(r.trigger == "manual" for r in pf.revisions.get(c.id, []))), total=len(chapters)
            ),
            published=Measure(done=sum(1 for c in chapters if pf.publications.get(c.id)), total=len(chapters)),
            words=Measure(done=words_by_node.get(book.id, 0), total=book_goal(book, chapters)),
        )
    return result


def project_words(pf: ProjectFile, progress: dict[str, BookProgress]) -> Measure:
    """The words of everything drafted in the project (its free drafts too), and the sum of its books' goals."""
    alive = {n.id for n in pf.outline.nodes}
    written = sum(m.wordCount for chapter in pf.drafts.values() for moment_id, m in chapter.moments.items() if moment_id in alive)
    return Measure(done=written, total=sum(p.words.total for p in progress.values()))


def plotline_bars(pf: ProjectFile) -> list[PlotlineProgress]:
    """The plotlines with plotpoints, in the plot's order, each with how many of them are assigned."""
    nodes = pf.plot.nodes
    by_id = {n.id: n for n in nodes}
    children: dict[str | None, list[PlotNode]] = {}
    for n in nodes:
        children.setdefault(n.parentId, []).append(n)
    choice_fields = {d.id for n in nodes for d in n.customFieldDefs if d.kind}
    out: list[PlotlineProgress] = []

    def hue_of(node: PlotNode) -> int | None:
        at: PlotNode | None = node
        guard = 0
        while at is not None and guard < 20:
            if at.hue is not None:
                return at.hue
            at, guard = by_id.get(at.parentId or ""), guard + 1
        return None

    def walk(parent_id: str | None) -> None:
        for node in sorted(children.get(parent_id, []), key=lambda n: n.order):
            if node.kind in ("plotline", "place"):
                points = [p for p in children.get(node.id, []) if p.kind == "plotpoint" and p.fieldId not in choice_fields]
                if points:
                    out.append(PlotlineProgress(id=node.id, title=node.title, hue=hue_of(node), total=len(points), placed=sum(1 for p in points if p.placements)))
                if node.kind == "place":  # a place holds places too (ST3)
                    walk(node.id)
            else:
                walk(node.id)

    walk(None)
    return out
