import type { KeyboardEvent, PointerEvent } from 'react'
import type { BookProgress, ProjectIndex } from '../../../../api/types'
import type { ShelfGroup } from '../outlineTree'
import Meters from './Meters'
import ShelfSpines from './ShelfSpines'
import type { ShelfBars } from './shelfBars'
import type { ShelfTileId } from './arrangements'

export interface ShelfOpening { tile?: ShelfTileId; bookId?: string; seriesId?: string }

// A project on the bookcase, closed: a handle along its top (10px, a notch in its middle), its two bars, its title, and its books. Each part opens the project on
// what it shows. It is dragged up or down by its handle (or moved by the arrow keys on it).
export default function MiniShelf({ project, bars, groups, progress, hue, pen, onOpen, onGrip, onNudge }: {
  project: ProjectIndex
  bars: ShelfBars
  groups: ShelfGroup[]
  progress?: Record<string, BookProgress>
  hue: number
  pen: string
  onOpen: (at: ShelfOpening) => void
  onGrip: (e: PointerEvent<HTMLButtonElement>) => void
  onNudge: (by: -1 | 1) => void
}) {
  const books = groups.reduce((n, g) => n + g.books.length, 0)
  const meta = [pen, `${books} ${books === 1 ? 'book' : 'books'}`, project.courseId && project.shelved === false ? 'course project' : ''].filter(Boolean).join(' \u00b7 ')
  const onKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (by) { e.preventDefault(); onNudge(by) }
  }
  return (
    <div className="bkMini">
      <button type="button" className="bkHandle" aria-label={`Move ${project.title}: drag it, or use the up and down keys`} title="Drag to put the shelves in order" onPointerDown={onGrip} onKeyDown={onKey}>
        <i className="gtNotch" aria-hidden="true" />
      </button>
      <Meters bars={bars} projectHue={hue} onDraft={() => onOpen({ tile: 'draft' })} onPlot={() => onOpen({ tile: 'plot' })} />
      <div className="bkMiniTitle">
        <button type="button" className="bkMiniName" aria-label={`Open ${project.title}`} title={project.title} onClick={() => onOpen({})}>{project.title}</button>
        <span className="bkMiniMeta" title={meta}>{meta}</span>
      </div>
      <ShelfSpines groups={groups} progress={progress} projectHue={hue} onBook={bookId => onOpen({ tile: 'outline', bookId })} onSeries={seriesId => onOpen({ tile: 'outline', seriesId })} />
    </div>
  )
}
