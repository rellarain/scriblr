import { useCallback, useEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import { underPointer } from '../underPointer'
import type { EditorHandle } from './editor/createEditor'

// When the page gets wider or narrower its lines break elsewhere, and what was being read would slide away: the words that were in view (those at the caret, when it
// is in view) stay where they were. Gives back what is to be told that the page was scrolled or the caret moved.
export function useKeepPlace(paper: RefObject<HTMLElement>, handles: MutableRefObject<Map<string, EditorHandle>>, caret: MutableRefObject<{ key: string } | null>): () => void {
  const at = useRef<{ key: string; offset: number; y: number } | null>(null)
  const width = useRef(0)
  const frame = useRef(0)

  const look = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const el = paper.current
      if (!el || Math.abs(el.clientWidth - width.current) > 1) return
      const box = el.getBoundingClientRect()
      const mine = caret.current && handles.current.get(caret.current.key)
      if (mine && mine.view.hasFocus()) {
        const offset = mine.selection().start, top = mine.topOf(offset)
        if (top !== null && top >= box.top && top < box.bottom) { at.current = { key: caret.current!.key, offset, y: top - box.top }; return }
      }
      for (const down of [24, 120, 260]) {
        const key = underPointer(el, '[data-text]', box.left + box.width / 3, box.top + down)[0]?.dataset.text, handle = key ? handles.current.get(key) : undefined
        const offset = handle?.offsetAt(box.left + box.width / 3, box.top + down), top = handle && offset != null ? handle.topOf(offset) : null
        if (key && offset != null && top !== null) { at.current = { key, offset, y: top - box.top }; return }
      }
      at.current = null
    })
  }, [paper, handles, caret])

  // (The page is another element when the book's colour comes or goes: followed by a look at each drawing.)
  const watched = useRef<{ el: HTMLElement; seen: ResizeObserver } | null>(null)
  useEffect(() => {
    const el = paper.current
    if (el === watched.current?.el || typeof ResizeObserver === 'undefined') return
    watched.current?.seen.disconnect()
    watched.current = null
    if (!el) return
    width.current = el.clientWidth
    const seen = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - width.current) <= 1) return
      width.current = el.clientWidth
      const was = at.current, top = was ? handles.current.get(was.key)?.topOf(was.offset) : null
      if (was && top != null) el.scrollTop += top - el.getBoundingClientRect().top - was.y
    })
    seen.observe(el)
    watched.current = { el, seen }
  })
  useEffect(() => () => { watched.current?.seen.disconnect(); watched.current = null; cancelAnimationFrame(frame.current) }, [])
  return look
}
