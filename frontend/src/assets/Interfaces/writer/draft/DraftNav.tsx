import { useMemo } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { buildChildIndex } from '../outlineTree'
import { structureOfBook } from '../outline/outlineModel'
import { nodeLabel } from '../plotTree'

// The Draft console's outline pane (the four consoles, R5): the project's series, books, arcs and chapters, to pick what the page shows: a
// book's row its free draft (not tied to any chapter), a chapter's its page, and the project's free draft's row (once an outline has grown beside it)
// that draft. Pick only: the outline is edited in the Outline console.
export type DraftPick = { kind: 'book' | 'chapter' | 'project'; id: string }

interface Row { node: OutlineNode; depth: number; label: string; pick: DraftPick | null; meta?: string }

export function draftRows(nodes: OutlineNode[]): Row[] {
  const index = buildChildIndex(nodes)
  const out: Row[] = []
  let bookNo = 0
  const projectFree = (index.get(null) ?? []).find(n => n.kind === 'moment' && n.freeDraft)
  if (projectFree) out.push({ node: projectFree, depth: 0, label: 'Project free draft', pick: { kind: 'project', id: projectFree.id } })
  const walk = (parentId: string | null, depth: number, numbers: Map<string, number> | null) => {
    for (const n of index.get(parentId) ?? []) {
      if (n.kind === 'series') {
        out.push({ node: n, depth, label: n.title.trim() || 'Untitled series', pick: null })
        walk(n.id, depth + 1, null)
      } else if (n.kind === 'book') {
        bookNo += 1
        const structure = structureOfBook(index, n.id)
        const chapters = structure.numbers.chapter.size
        out.push({ node: n, depth, label: n.title.trim() || `Book ${bookNo}`, pick: { kind: 'book', id: n.id }, meta: `${chapters} ch` })
        walk(n.id, depth + 1, structure.numbers.chapter)
      } else if (n.kind === 'arc') {
        out.push({ node: n, depth, label: n.title.trim() || 'Untitled arc', pick: null, meta: 'arc' })
        walk(n.id, depth + 1, numbers)
      } else if (n.kind === 'chapter') {
        const no = numbers?.get(n.id)
        out.push({ node: n, depth, label: `${no ? `${no} · ` : ''}${nodeLabel(n)}`, pick: { kind: 'chapter', id: n.id } })
      }
    }
  }
  walk(null, 0, null)
  return out
}

export function DraftNav({ w, picked, onPick }: { w: WriterWorkspace; picked: DraftPick | null; onPick: (pick: DraftPick) => void }) {
  const rows = useMemo(() => draftRows(w.outlineNodes), [w.outlineNodes])
  return (
    <nav className="wrDraftNav" aria-label="Outline: what to draft">
      <span className="wrPaneHead">Outline</span>
      {rows.map(r => {
        const on = picked !== null && r.pick !== null && picked.kind === r.pick.kind && picked.id === r.pick.id
        const pad = { paddingLeft: 6 + r.depth * 12 }
        return r.pick ? (
          <button
            key={r.node.id} type="button" className={`wrDraftNavRow wrDraftNavRow--${r.node.kind}${on ? ' on' : ''}`} style={pad} aria-current={on ? 'true' : undefined}
            title={r.pick.kind === 'book' ? 'The book’s free draft' : r.pick.kind === 'project' ? 'The project’s free draft, with Make chapters' : 'The chapter’s page'}
            onClick={() => onPick(r.pick!)}
          >
            <span>{r.label}</span>{r.meta && <small>{r.meta}</small>}
          </button>
        ) : (
          <div key={r.node.id} className={`wrDraftNavRow wrDraftNavRow--${r.node.kind} wrDraftNavRow--static`} style={pad}><span>{r.label}</span>{r.meta && <small>{r.meta}</small>}</div>
        )
      })}
    </nav>
  )
}

export default DraftNav
