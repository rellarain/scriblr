import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

// A popup beside some words of the page: under them, or over them when there is no room, inside `root`. Escape and a press anywhere else close it; the down key goes
// into it from the text. It follows its own size (what is in it may change), not the page: the page closes it when it is scrolled.
export function usePopover(at: { left: number; top: number; bottom: number }, root: RefObject<HTMLElement>, wide: number, onClose: () => void): { box: RefObject<HTMLDivElement>; spot: CSSProperties } {
  const box = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<CSSProperties>({ visibility: 'hidden', width: wide })
  useLayoutEffect(() => {
    const place = () => {
      const r = root.current?.getBoundingClientRect(), h = box.current?.offsetHeight ?? 0
      if (!r) return
      const under = at.bottom - r.top + 6, over = at.top - r.top - h - 6
      setSpot({ width: wide, left: Math.max(4, Math.min(r.width - wide - 4, at.left - r.left)), top: under + h <= r.height ? under : over >= 4 ? over : Math.max(4, r.height - h - 4) })
    }
    place()
    if (!box.current || typeof ResizeObserver === 'undefined') return undefined
    const seen = new ResizeObserver(place)
    seen.observe(box.current)
    return () => seen.disconnect()
  }, [at.left, at.top, at.bottom, root, wide])
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close.current() }
    const key = (e: KeyboardEvent) => {
      const inside = box.current?.contains(document.activeElement)
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current() }
      else if (e.key === 'ArrowDown' && !inside) { e.preventDefault(); e.stopPropagation(); box.current?.querySelector<HTMLElement>('button:not([aria-label="Close"]), textarea, select')?.focus() }
    }
    // (Not by the press that opened it.)
    const t = setTimeout(() => document.addEventListener('pointerdown', away), 0)
    document.addEventListener('keydown', key, true)
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key, true) }
  }, [])
  return { box, spot }
}
