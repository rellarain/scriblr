import { useEffect, useMemo } from 'react'
import type { PlotNode } from '../../../../../api/types'
import { whatTheyKnow } from '../../../../../lib/desk/knows'
import { named, recogniser } from '../../../../../lib/desk/recognise'
import { elementOf } from '../../plotElements'
import { textOf } from '../../plotFields'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHere } from '../../bookcase/draft/DraftsProvider'
import { textOf as textAt } from '../../bookcase/draft/pages'
import { chapterOf, chaptersOf, type OutlineIndex } from '../../bookcase/plot/assigning'
import { placeName } from '../../bookcase/plot/assignTool'

// What a character knows by each chapter (the Writer as a desk, D7; lib/desk/knows.ts): every plotpoint they come to know, at the first chapter
// they do. A plotpoint is known to them where it is placed with "the characters know" on, and either they are picked there, or nobody is picked
// and they are named in that text.
export default function KnowsList({ w, ix, node, onPlot }: { w: WriterWorkspace; ix: OutlineIndex; node: PlotNode; onPlot: (id: string) => void }) {
  const drafts = useDraftsHere()
  const byId = w.plotNodeById
  const chapters = useMemo(() => chaptersOf(ix, null), [ix])
  const ids = chapters.map(c => c.id).join(',')
  // (Who is named in a scene is read from its text: the chapters are asked for.)
  useEffect(() => { if (ids) drafts.need(ids.split(',')) }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  const find = useMemo(() => {
    const cast = w.plotNodes.filter(n => n.kind === 'plotline' && n.title.trim() && elementOf(n, byId) === 'character').map(n => ({ id: n.id, title: n.title, keywords: n.keywords }))
    return recogniser(cast, new Set(cast.map(c => c.id)))
  }, [w.plotNodes, byId])
  const namedIn = (targetId: string): string[] => { const at = ix.byId.get(targetId), body = at ? drafts.body(textAt(ix, at).momentId) : ''; return body.trim() ? named(find(body)) : [] }
  const points = w.plotNodes.filter(n => n.kind === 'plotpoint' && (n.placements ?? []).length > 0)
  const learned = whatTheyKnow(node.id, points, chapters.map(c => c.id), targetId => chapterOf(ix, targetId)?.id ?? null, namedIn)
  const groups = chapters.map(c => ({ chapter: c, points: learned.filter(l => l.chapterId === c.id) })).filter(g => g.points.length > 0)
  const name = node.title.trim() || 'This character'
  return (
    <section className="bkStack dkKnows" aria-label={`What ${name} knows`}>
      <span className="bkLab">What {name} knows, by chapter</span>
      {groups.length === 0 && <p className="bkSoft">Nothing yet. A plotpoint is known to a character where it is placed with &ldquo;the characters know&rdquo; on, in a text that names them (or where they are picked).</p>}
      {groups.map(g => (
        <div key={g.chapter.id} className="dkKnowsAt">
          <b>{placeName(ix, g.chapter)}</b>
          <ul>{g.points.map(l => { const p = byId.get(l.pointId), line = p?.parentId ? byId.get(p.parentId) : undefined; return p ? <li key={l.pointId}><button type="button" onClick={() => onPlot(l.pointId)}>{textOf(p, byId).title.trim() || 'Untitled'}</button>{line && <span className="bkSoft"> {line.title.trim()}</span>}</li> : null })}</ul>
        </div>
      ))}
    </section>
  )
}
