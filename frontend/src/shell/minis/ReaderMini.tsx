import { useEffect, type CSSProperties } from 'react'
import { Shelf } from '../../assets/Interfaces/writer/Shelf'
import { loadReader, useReader } from '../../assets/Interfaces/reader/readerStore'
import { progressMap, sectionsBySeries, shelfGroupsOf } from '../../assets/Interfaces/reader/readerShelf'
import type { CatalogBook } from '../../api/reader'
import { fillColorCss } from '../../theme/bookColors'
import MiniCard from './MiniCard'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// The Reader minimized (the shell round, SH2; its tile's body, SR6): the Reader Dashboard as a bar (the books open and the borrowed ones due), then the shelf of the
// books being read (owned and borrowed, by series), each spine's bar how far it is read. A book opens the Reader. (A shelf for each reader
// role comes with the RUI round.)
function ReaderMini({ onExpand }: { onExpand: () => void }) {
  const reader = useReader()
  useEffect(() => { void loadReader() }, [])
  const holdings = (reader.reader?.holdings ?? []).filter(h => h.status === 'active')
  const books = holdings.map(h => reader.bookById(h.bookId)).filter((b): b is CatalogBook => Boolean(b))
  const borrowed = holdings.filter(h => h.kind === 'borrowed').length
  const ready = reader.status === 'ready'
  return (
    <MiniCard id="reader" title="Reader" summary={ready ? plural(books.length, 'book') : undefined}>
      <div className="miniDash">
        <b>Reader Dashboard</b>
        <span>{ready ? `${plural(books.length, 'book')} being read · ${borrowed} borrowed` : reader.status === 'error' ? reader.error ?? 'The Reader could not be read.' : 'Loading…'}</span>
      </div>
      {books.length > 0 && (
        // (The tile is a level's fill in the app's own hue: it had none, and its words were the level's ink on the bare surface.)
        <div className="wrProjectTile miniShelf miniShelf--reader" style={{ '--wr-fill': fillColorCss('var(--color-theme-h)') } as CSSProperties}>
          <Shelf label="Reading" meta={plural(books.length, 'book')} groups={shelfGroupsOf(sectionsBySeries(books))} progress={progressMap(books, reader.reader?.progress ?? {})} activeBookId={null} onOpenBook={() => onExpand()} onOpen={onExpand} />
        </div>
      )}
      {ready && books.length === 0 && <p className="miniNote">No books on your shelf yet: open the Reader to find one.</p>}
    </MiniCard>
  )
}

export default ReaderMini
