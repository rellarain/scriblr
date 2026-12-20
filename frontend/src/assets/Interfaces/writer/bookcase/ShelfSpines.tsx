import type { CSSProperties } from 'react'
import type { BookProgress, OutlineNode } from '../../../../api/types'
import { SAT_MIDDLE, bookThemeHue, fillColorCss, outlineSat } from '../../../../theme/bookColors'
import { ownHue } from '../levelHues'
import { nodeLabel } from '../plotTree'
import { BOTTOM_BARS, Bar, NO_PROGRESS, TOP_BARS } from '../Shelf'
import type { ShelfGroup } from '../outlineTree'

// The books of a mini shelf: a divider with its title for each series, and a spine for each book with its number and its progress bars. A book with a larger
// word goal has a wider and taller spine, within the height there is.
const spineWidth = (goal: number | null | undefined) => Math.max(22, Math.min(48, 16 + (goal ?? 0) / 4200))
const spineHeight = (goal: number | null | undefined) => `${Math.round(Math.max(72, Math.min(100, 70 + (goal ?? 0) / 4000)))}%`

function MiniSpine({ book, number, progress, hue, onOpen }: { book: OutlineNode; number: number; progress?: BookProgress; hue: number; onOpen: () => void }) {
  const label = nodeLabel(book)
  const words = progress?.words ?? NO_PROGRESS
  const bars = (defs: typeof TOP_BARS) => defs.map(b => (progress?.[b.key]?.total ?? 0) > 0 && <Bar key={b.key} measure={progress![b.key]} label={b.label} unit={b.unit} />)
  return (
    <button
      type="button" className="bkSpine" aria-label={`Open ${label}, book ${number}`} title={words.total > 0 ? `${label}: ${words.done.toLocaleString('en-US')} of ${words.total.toLocaleString('en-US')} words` : label} onClick={onOpen}
      style={{ width: spineWidth(book.wordCountGoal), height: spineHeight(book.wordCountGoal), '--wr-spine': fillColorCss(bookThemeHue(book, hue), SAT_MIDDLE) } as CSSProperties}
    >
      <b aria-hidden="true">{number}</b>
      <span className="wrSpineBars">{bars(TOP_BARS)}</span>
      <span className="wrSpineWords">{words.total > 0 && <Bar vertical measure={words} label="Words" unit="words of the goal" />}</span>
      <span className="wrSpineBars">{bars(BOTTOM_BARS)}</span>
    </button>
  )
}

export default function ShelfSpines({ groups, progress, projectHue, onBook, onSeries }: {
  groups: ShelfGroup[]
  progress?: Record<string, BookProgress>
  projectHue: number
  onBook: (bookId: string) => void
  onSeries: (seriesId: string) => void
}) {
  const empty = groups.every(g => g.books.length === 0 && g.series === null)
  let counted = 0
  return (
    <div className="bkBooks" onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY }}>
      {empty && <span className="bkNoBooks">No books yet: a draft and a plot so far.</span>}
      {groups.map((g, i) => {
        const hue = (g.series ? ownHue(g.series) : null) ?? projectHue
        const spines = g.books.map(b => { counted += 1; return <MiniSpine key={b.id} book={b} number={counted} hue={hue} progress={progress?.[b.id]} onOpen={() => onBook(b.id)} /> })
        if (!g.series) return <div key={`loose-${i}`} className="bkSpines">{spines}</div>
        const { id } = g.series, title = g.series.title.trim() || 'Untitled series'
        return (
          <div key={id} className="bkSeries" role="group" aria-label={`Series: ${title}`} style={{ '--c': fillColorCss(hue, outlineSat('series')) } as CSSProperties}>
            <button type="button" className="bkSeriesName" aria-label={`Open the series ${title}`} title={title} onClick={() => onSeries(id)}>{title}</button>
            <div className="bkSpines">{spines}</div>
          </div>
        )
      })}
    </div>
  )
}
