// The parts of `root` with one of the attributes (a selector) that are under a point of the screen, the innermost first. What is scrolled out of sight is not under
// it. (Where the page cannot be asked, in the tests' jsdom, by their boxes.)
export function underPointer(root: HTMLElement, selector: string, x: number, y: number): HTMLElement[] {
  const out: HTMLElement[] = []
  const top = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null
  if (top) {
    for (let el = top.closest<HTMLElement>(selector); el && root.contains(el); el = el.parentElement?.closest<HTMLElement>(selector) ?? null) out.push(el)
    return out
  }
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect()
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) out.unshift(el)
  }
  return out
}
