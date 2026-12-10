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

export interface Row { node: OutlineNode | null; depth: number; label: string; pick: DraftPick | null; meta?: string }

// The outline's rows: the project's free draft (if made), then the series, books, arcs and chapters (each chapter numbered in its book); `free`
// false leaves the free draft out (Review's pane).
export function draftRows(nodes: OutlineNode[], free = true): Row[] {
  const index = buildChildIndex(nodes)
  const out: Row[] = []
  let bookNo = 0
  const projectFree = (index.get(null) ?? []).find(n => n.kind === 'moment' && n.freeDraft)
  if (projectFree && free) out.push({ node: projectFree, depth: 0, label: 'Project free draft', pick: { kind: 'project', id: projectFree.id } })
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

// A pane of the outline's rows to pick from (the Draft's, Review's): each pickable row a button, the picked one marked; the rest (series, arcs)
// labels that show where the picks sit.
export function PickNav({ label, head, rows, picked, onPick, titleOf }: {
  label: string; head: string; rows: Row[]; picked: DraftPick | null; onPick: (pick: DraftPick) => void; titleOf: (pick: DraftPick) => string
}) {
  return (
    <nav className="wrDraftNav" aria-label={label}>
      <span className="wrPaneHead">{head}</span>
      {rows.map(r => {
        const on = picked !== null && r.pick !== null && picked.kind === r.pick.kind && picked.id === r.pick.id
        const pad = { paddingLeft: 6 + r.depth * 12 }
        return r.pick ? (
          <button
            key={`${r.pick.kind}:${r.node?.id ?? r.pick.id}`} type="button" className={`wrDraftNavRow wrDraftNavRow--${r.node?.kind ?? r.pick.kind}${on ? ' on' : ''}`} style={pad}
            aria-current={on ? 'true' : undefined} title={titleOf(r.pick)} onClick={() => onPick(r.pick!)}
          >
            <span>{r.label}</span>{r.meta && <small>{r.meta}</small>}
          </button>
        ) : (
          <div key={r.node?.id ?? r.label} className={`wrDraftNavRow wrDraftNavRow--${r.node?.kind ?? 'static'} wrDraftNavRow--static`} style={pad}><span>{r.label}</span>{r.meta && <small>{r.meta}</small>}</div>
        )
      })}
    </nav>
  )
}

export function DraftNav({ w, picked, onPick }: { w: WriterWorkspace; picked: DraftPick | null; onPick: (pick: DraftPick) => void }) {
  const rows = useMemo(() => draftRows(w.outlineNodes), [w.outlineNodes])
  return (
    <PickNav
      label="Outline: what to draft" head="Outline" rows={rows} picked={picked} onPick={onPick}
      titleOf={pick => (pick.kind === 'book' ? 'The book’s free draft' : pick.kind === 'project' ? 'The project’s free draft, with Make chapters' : 'The chapter’s page')}
    />
  )
}

export default DraftNav
