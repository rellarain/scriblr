import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ComponentProps, type KeyboardEvent } from 'react'
import type { PreviewFormat } from '../../../../../api/types'
import { fitOf, flowLeft, isRight, leafLeft, leafOf, matterOf, pageFurniture, pageNumber, pageOf, shownPages, stepOf, textHeight, textWidth, turned, windowOf, type ReadLook } from '../../../../../lib/desk/readPages'
import { ChevronLeftIcon, ChevronRightIcon } from '../../../../icons'
import { FONT_STACKS } from '../../previewFormat'
import ReadPage, { type ReadHandle, type ReadRow } from '../../bookcase/draft/ReadPage'

// The desk's Read (the Writer as a desk, D9): the text set in real pages, to be read as a reader would and not changed. The browser lays the text
// out one column to a page; around each column a page is drawn, with its running head and its number, and the pages are turned: one on show, or
// two as an open book. A book's front and back pages are set before and after the text. Pressing a sentence opens the notes on it (the page it is
// in, ReadPage, does that as before); where the reading stopped is kept apart from where the writing did.

export type ReadFace = 'own' | 'serif' | 'sans' | 'mono'
export const READ_FACES: ReadonlyArray<{ key: ReadFace; label: string }> = [{ key: 'own', label: 'The text\u2019s own typeface' }, { key: 'serif', label: 'A serif' }, { key: 'sans', label: 'A sans-serif' }, { key: 'mono', label: 'A typewriter' }]
export interface ReadPlace { key: string; start: number }

type Inner = Pick<ComponentProps<typeof ReadPage>, 'notes' | 'numbers' | 'found' | 'spoken' | 'onWords' | 'onResolve'>
const paragraphs = (text: string) => text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)

export default forwardRef<ReadHandle, Inner & {
  rows: ReadRow[]
  look: ReadLook
  face: ReadFace
  // The text's format: its page (`page`) and its front and back pages (`matter`) are read here.
  format: PreviewFormat
  title: string
  author: string
  // Where the reading stopped (the first sentence of the page that was on show), and told of as pages are turned.
  place: ReadPlace | null
  onPlace: (at: ReadPlace) => void
}>(function DeskRead({ rows, look, face, format, title, author, place, onPlace, ...inner }, handle) {
  const setup = pageOf(format.page), matter = matterOf(format.matter)
  const leaf = useMemo(() => leafOf(look, format.page), [look, format.page])
  const step = stepOf(leaf), tw = textWidth(leaf), th = textHeight(leaf)
  const stage = useRef<HTMLDivElement>(null), flow = useRef<HTMLDivElement>(null), reader = useRef<ReadHandle>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const [page, setPage] = useState(0)
  const [laid, setLaid] = useState<{ total: number; first: number; opens: number[] }>({ total: 1, first: 0, opens: [] })
  const fit = fitOf(room, leaf)
  const chapters = useMemo(() => rows.filter(r => r.head === 'chapter'), [rows])

  // ---- the room, and how the text fell into pages
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return undefined
    const measure = () => setRoom(prev => { const next = { width: Math.max(0, el.clientWidth - 28), height: Math.max(0, el.clientHeight - 28) }; return prev.width === next.width && prev.height === next.height ? prev : next })
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const seen = new ResizeObserver(measure)
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  // The page an element of the text is on: its column.
  const pageAt = useCallback((el: Element): number => {
    const box = flow.current
    if (!box || !box.offsetWidth) return 0
    const around = box.getBoundingClientRect(), scale = around.width / box.offsetWidth || 1
    const at = el.getClientRects()[0] ?? el.getBoundingClientRect()
    return Math.max(0, Math.round((at.left - around.left) / scale / step))
  }, [step])
  const lay = useCallback(() => {
    const box = flow.current
    if (!box) return
    const total = Math.max(1, Math.round((box.scrollWidth - tw) / step) + 1)
    const text = box.querySelector('.dkReadText'), heads = [...box.querySelectorAll('.bkReadHead')]
    const next = { total, first: text ? pageAt(text) : 0, opens: heads.map(pageAt) }
    setLaid(prev => (prev.total === next.total && prev.first === next.first && prev.opens.length === next.opens.length && prev.opens.every((p, i) => p === next.opens[i]) ? prev : next))
  }, [pageAt, step, tw])
  useLayoutEffect(() => {
    lay()
    const box = flow.current
    if (!box || typeof ResizeObserver === 'undefined') return undefined
    // (Fonts that arrive late, a note added: the text is laid again.)
    const seen = new ResizeObserver(lay)
    for (const el of box.children) seen.observe(el)
    return () => seen.disconnect()
  }, [lay, rows, look, face, format, laid.total])
  useEffect(() => { if (page > laid.total - 1) setPage(laid.total - 1) }, [laid.total, page])

  // ---- where the reading is
  const sentences = () => [...(flow.current?.querySelectorAll<HTMLElement>('[data-sentence]') ?? [])]
  const find = (at: ReadPlace) => sentences().filter(el => el.closest<HTMLElement>('[data-read]')?.dataset.read === at.key && Number(el.dataset.sentence) <= at.start).pop()
  // The first sentence on a page (the sentences are in the order of the pages).
  const firstOn = (index: number): ReadPlace | null => {
    const all = sentences()
    let lo = 0, hi = all.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (pageAt(all[mid]) < index) lo = mid + 1; else hi = mid }
    const el = all[lo], key = el?.closest<HTMLElement>('[data-read]')?.dataset.read
    return el && key ? { key, start: Number(el.dataset.sentence) } : null
  }
  const go = (to: number) => {
    const next = Math.max(0, Math.min(laid.total - 1, to))
    setPage(next)
    const at = firstOn(shownPages(next, fit.per, laid.total)[0])
    if (at) onPlace(at)
  }
  // The page where the reading stopped, once the text is in its pages.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current || !place || rows.length === 0) return
    const el = find(place)
    if (!el) return
    restored.current = true
    setPage(pageAt(el))
  }, [laid, rows]) // eslint-disable-line react-hooks/exhaustive-deps
  const reveal = useCallback((el: HTMLElement) => { const to = pageAt(el); setPage(prev => (shownPages(prev, fit.per, laid.total).includes(to) ? prev : to)) }, [pageAt, fit.per, laid.total])
  useImperativeHandle(handle, () => ({ show: (key, start) => reader.current?.show(key, start) }), [])

  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    const to = e.key === 'PageDown' || e.key === 'ArrowRight' ? turned(page, fit.per, 1, laid.total) : e.key === 'PageUp' || e.key === 'ArrowLeft' ? turned(page, fit.per, -1, laid.total) : e.key === 'Home' ? 0 : e.key === 'End' ? laid.total - 1 : null
    if (to === null) return
    e.preventDefault()
    go(to)
  }

  // ---- what is drawn
  const shown = shownPages(page, fit.per, laid.total), win = windowOf(leaf, page, fit.per, laid.total)
  const chapterOn = (index: number) => { let name = ''; laid.opens.forEach((p, i) => { if (p <= index) name = chapters[i]?.title || chapters[i]?.name || '' }); return name }
  const surname = author.trim().split(/\s+/).pop() ?? ''
  const numbers = shown.map(i => pageNumber(i, laid.first)).filter((n): n is number => n !== null)
  const says = numbers.length === 0 ? `Before the text, of ${laid.total} pages` : `Page ${numbers.join(' and ')} of ${Math.max(1, laid.total - laid.first)}`
  const vars = {
    ...(look === 'ereader' ? { '--wr-pv-size': `${Math.max(15, Math.min(18, format.fontSize))}px`, '--wr-pv-line': '1.5', '--wr-pv-align': 'left' } : {}),
    ...(face !== 'own' ? { '--dk-face': FONT_STACKS[face] } : {}),
    '--dk-sink': `${setup.chapterSink === 'top' ? 28 : Math.round(th / (setup.chapterSink === 'half' ? 2 : 3))}px`,
  } as CSSProperties
  const bound = leaf.bound
  const classes = `dkRead dkRead--${look}${face !== 'own' ? ' dkRead--faced' : ''}${bound ? ` dkRead--head-${setup.chapterHead}${setup.chapterNewPage ? ' dkRead--opens' : ''}${setup.dropCap ? ' dkRead--dropcap' : ''}` : ''}`
  return (
    <div className={classes} style={vars} onKeyDown={keys}>
      <div ref={stage} className={fit.scrolls ? 'dkReadStage dkReadStage--scrolls' : 'dkReadStage'} onScroll={e => { if (!fit.scrolls) { e.currentTarget.scrollTop = 0; e.currentTarget.scrollLeft = 0 } }}>
        <div className="dkReadWindow" style={{ width: Math.round(win.width * fit.scale), height: Math.round(leaf.height * fit.scale) }} onScroll={e => { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0 }}>
          <div className="dkReadStrip" style={{ transform: `scale(${fit.scale}) translateX(${-win.left}px)` }}>
            {shown.map(i => {
              const facts = { author, title, chapter: chapterOn(i) }, n = pageNumber(i, laid.first)
              const f = bound ? pageFurniture(i, setup, facts, laid.first, laid.opens.includes(i)) : { head: '', headNumber: look === 'manuscript' && n !== null ? `${surname ? `${surname} / ` : ''}${title.toUpperCase()} / ${n}` : '', foot: '', footAt: 'centre' as const }
              const right = isRight(i), inner = right ? 'left' : 'right', outer = right ? 'right' : 'left'
              return (
                <div key={i} className={`dkLeaf dkLeaf--${right ? 'right' : 'left'}`} aria-hidden="true" style={{ left: leafLeft(leaf, i), width: leaf.width, height: leaf.height }}>
                  {(f.head || f.headNumber) && <div className="dkLeafHead" style={{ top: Math.round(leaf.top * 0.45), [inner]: leaf.inside, [outer]: leaf.outside }}><span className="dkLeafRun">{f.head}</span>{f.headNumber && <span className="dkLeafNo" style={{ [outer]: 0 }}>{f.headNumber}</span>}</div>}
                  {f.foot && <div className="dkLeafFoot" style={{ bottom: Math.round(leaf.bottom * 0.4), [inner]: leaf.inside, [outer]: leaf.outside, textAlign: f.footAt === 'centre' ? 'center' : outer }}>{f.foot}</div>}
                </div>
              )
            })}
            <div ref={flow} className="dkReadFlow" style={{ left: flowLeft(leaf), top: leaf.top, width: tw, height: th, columnWidth: tw, columnGap: step - tw }}>
              {bound && matter.titlePage && <section className="dkMatter dkMatter--title" aria-label="Title page"><h3>{title || 'Untitled'}</h3>{author && <p>{author}</p>}</section>}
              {bound && matter.copyright && <section className="dkMatter dkMatter--copyright" aria-label="Copyright page">{paragraphs(matter.copyrightText || `Copyright \u00a9 ${new Date().getFullYear()}${author ? ` ${author}` : ''}`).map((p, i) => <p key={i}>{p}</p>)}</section>}
              {bound && matter.dedication && matter.dedicationText.trim() && <section className="dkMatter dkMatter--dedication" aria-label="Dedication">{paragraphs(matter.dedicationText).map((p, i) => <p key={i}>{p}</p>)}</section>}
              {bound && matter.contents && chapters.length > 1 && (
                <section className="dkMatter dkMatter--contents" aria-label="Contents"><h3>Contents</h3>
                  <ol>{chapters.map((c, i) => <li key={c.key}><span>{c.title ? `${c.name}: ${c.title}` : c.name}</span><span>{laid.opens[i] !== undefined ? pageNumber(laid.opens[i], laid.first) ?? '' : ''}</span></li>)}</ol>
                </section>
              )}
              <div className="dkReadText"><ReadPage ref={reader} rows={rows} look={look === 'manuscript' ? 'manuscript' : 'book'} onReveal={reveal} {...inner} /></div>
              {bound && matter.about && matter.aboutText.trim() && <section className="dkMatter dkMatter--about" aria-label="About the author"><h3>About the author</h3>{paragraphs(matter.aboutText).map((p, i) => <p key={i}>{p}</p>)}</section>}
            </div>
          </div>
        </div>
      </div>
      <div className="dkReadTurn" role="group" aria-label="Pages">
        <button type="button" className="bkIcon" aria-label="The page before" title="The page before (Page Up)" disabled={shown[0] <= 0} onClick={() => go(turned(page, fit.per, -1, laid.total))}><ChevronLeftIcon size={15} /></button>
        <span className="bkNum" role="status">{says}</span>
        <button type="button" className="bkIcon" aria-label="The next page" title="The next page (Page Down)" disabled={shown[shown.length - 1] >= laid.total - 1} onClick={() => go(turned(page, fit.per, 1, laid.total))}><ChevronRightIcon size={15} /></button>
      </div>
    </div>
  )
})
