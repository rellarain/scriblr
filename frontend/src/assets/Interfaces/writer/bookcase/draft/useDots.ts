import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { EditorHandle } from './editor/createEditor'

// Where the marks with these names are in a text, for the dots in the margin beside them: how far down, and how many come before it on the same line.
export interface Dot { id: string; top: number; n: number }
export function useDots(handle: EditorHandle | null, ids: string[], box: RefObject<HTMLElement>): { dots: Dot[]; measure: () => void } {
  const [dots, setDots] = useState<Dot[]>([])
  const key = ids.join(' ')
  const run = useRef(() => {})
  run.current = () => {
    const el = box.current
    if (!handle || !el || !key) { setDots(prev => (prev.length ? [] : prev)); return }
    const top = el.getBoundingClientRect().top, want = new Set(key.split(' ')), lines = new Map<number, number>()
    const next: Dot[] = []
    for (const r of handle.drawn('marks')) {
      if (!r.id || !want.has(r.id) || next.some(d => d.id === r.id)) continue
      const at = handle.topOf(r.start)
      const line = Math.round((at ?? top) - top), n = lines.get(line) ?? 0
      lines.set(line, n + 1)
      next.push({ id: r.id, top: line, n })
    }
    setDots(prev => (prev.length === next.length && prev.every((d, i) => d.id === next[i].id && d.top === next[i].top && d.n === next[i].n) ? prev : next))
  }
  const frame = useRef(0)
  const measure = useCallback(() => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => run.current()) }, [])
  useLayoutEffect(() => {
    measure()
    if (!handle || !key || typeof ResizeObserver === 'undefined') return undefined
    const seen = new ResizeObserver(measure)
    seen.observe(handle.view.dom)
    return () => seen.disconnect()
  }, [handle, key, measure])
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), [])
  return { dots, measure }
}
