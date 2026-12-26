// Where the three sections of an open project are (the Writer as a desk, D2; docs/requirements/wui-v1.md): Project and Outline at the left, the Draft in
// the centre, Plot and Notes at the right. The sections do not move. A side keeps its width (dragged at its inner edge); it widens over the Draft for
// an editor of its own, and the Draft stays where it is beneath. In a window too narrow for three, or while only the page is wanted, the sides fold to
// their tab strips and slide back over the Draft as drawers. Pure geometry in pixels; Desk.tsx draws it, and going from one to another is the
// sections' own transition.

export interface Box { x: number; y: number; w: number; h: number }
export type Side = 'left' | 'right'
// A side widened over the Draft: to so many pixels, or as far as it may go.
export type Wide = number | 'full' | null
export type SideState = 'open' | 'wide' | 'strip' | 'drawer'

export const DESK_PAD = 4
export const DESK_GAP = 4
export const STRIP_W = 32
export const LEFT_W = 292
export const RIGHT_W = 332
export const SIDE_MIN = 240
export const SIDE_MAX = 520
// The narrowest the Draft is left beside two open sides; a window with no room for that folds the sides.
export const DRAFT_MIN = 480
export const NARROW_UNDER = 2 * DESK_PAD + 2 * SIDE_MIN + 2 * DESK_GAP + DRAFT_MIN

export interface DeskIn {
  width: number
  height: number
  // The sides' widths as they were left.
  lw: number
  rw: number
  wide: Record<Side, Wide>
  // Only the page: the sides fold whatever the width.
  fold: boolean
  // A folded side slid back over the Draft.
  drawer: Side | null
}
export interface DeskSide {
  state: SideState
  box: Box
  // Its tab strip, while it is folded.
  strip: Box | null
  // The width what is in it is laid out at (its box is narrower while it slides).
  inner: number
}
export interface DeskFrame {
  // The window is too narrow for three sections; the sides are folded (for that, or for only the page).
  narrow: boolean
  folded: boolean
  left: DeskSide
  right: DeskSide
  draft: Box
  // The strips a side's width is dragged by (none while it is folded or widened).
  dividers: Record<Side, Box | null>
  // The sides' widths as they are drawn, and what each may be dragged between.
  lw: number
  rw: number
  range: Record<Side, { min: number; max: number }>
}

export const isNarrow = (width: number): boolean => width < NARROW_UNDER
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

// The two sides' widths with room left for the Draft: as they were left, each within its limits, and both taken in (the wider by more) when together
// they would leave the Draft too little.
function sideWidths(width: number, lw: number, rw: number): { lw: number; rw: number } {
  const room = Math.max(2 * SIDE_MIN, width - 2 * DESK_PAD - 2 * DESK_GAP - DRAFT_MIN)
  let l = clamp(lw, SIDE_MIN, SIDE_MAX), r = clamp(rw, SIDE_MIN, SIDE_MAX)
  const over = l + r - room
  if (over > 0) {
    const spare = l - SIDE_MIN + (r - SIDE_MIN)
    const takeL = spare > 0 ? (over * (l - SIDE_MIN)) / spare : 0
    l -= takeL
    r -= over - takeL
  }
  return { lw: Math.round(l), rw: Math.round(r) }
}

// A widened side's width: at least its own column, at most `most`.
const widened = (wide: Wide, own: number, most: number): number => clamp(wide === 'full' || wide === null ? most : wide, Math.min(own, most), most)

export function deskFrame({ width, height, lw, rw, wide, fold, drawer }: DeskIn): DeskFrame {
  const y = DESK_PAD, h = Math.max(0, height - 2 * DESK_PAD)
  const narrow = isNarrow(width), folded = narrow || fold
  const range = (other: number) => ({ min: SIDE_MIN, max: Math.max(SIDE_MIN, Math.min(SIDE_MAX, width - 2 * DESK_PAD - 2 * DESK_GAP - DRAFT_MIN - other)) })

  if (folded) {
    const draft: Box = { x: DESK_PAD + STRIP_W + DESK_GAP, y, w: Math.max(0, width - 2 * (DESK_PAD + STRIP_W + DESK_GAP)), h }
    const kept = { left: clamp(lw, SIDE_MIN, SIDE_MAX), right: clamp(rw, SIDE_MIN, SIDE_MAX) }
    const side = (which: Side): DeskSide => {
      const out = drawer === which
      // A drawer is as wide as its side was left (or as it is widened), and never wider than the Draft it lies over.
      const inner = Math.min(draft.w, wide[which] === null ? kept[which] : widened(wide[which], kept[which], draft.w))
      const w = out ? inner : 0
      const strip: Box = { x: which === 'left' ? DESK_PAD : width - DESK_PAD - STRIP_W, y, w: STRIP_W, h }
      return { state: out ? 'drawer' : 'strip', box: { x: which === 'left' ? draft.x : draft.x + draft.w - w, y, w, h }, strip, inner }
    }
    return { narrow, folded, left: side('left'), right: side('right'), draft, dividers: { left: null, right: null }, lw: kept.left, rw: kept.right, range: { left: range(kept.right), right: range(kept.left) } }
  }

  const own = sideWidths(width, lw, rw)
  const span = width - 2 * DESK_PAD
  const draft: Box = { x: DESK_PAD + own.lw + DESK_GAP, y, w: Math.max(0, span - own.lw - own.rw - 2 * DESK_GAP), h }
  let l = own.lw, r = own.rw
  if (wide.left !== null && wide.right !== null) {
    // Both widened: the Draft gives way and they share the room, each what it asks for when there is room for both, else in the same shares.
    const room = span - DESK_GAP
    const wantL = widened(wide.left, own.lw, room), wantR = widened(wide.right, own.rw, room)
    const fit = wantL + wantR > room ? room / (wantL + wantR) : 1
    l = Math.round(wantL * fit)
    r = wantL + wantR > room ? room - l : wantR
  } else if (wide.left !== null) l = widened(wide.left, own.lw, span - own.rw - DESK_GAP)
  else if (wide.right !== null) r = widened(wide.right, own.rw, span - own.lw - DESK_GAP)

  const left: DeskSide = { state: wide.left !== null ? 'wide' : 'open', box: { x: DESK_PAD, y, w: l, h }, strip: null, inner: l }
  const right: DeskSide = { state: wide.right !== null ? 'wide' : 'open', box: { x: width - DESK_PAD - r, y, w: r, h }, strip: null, inner: r }
  return {
    narrow, folded, left, right, draft,
    dividers: {
      left: wide.left === null && wide.right === null ? { x: DESK_PAD + own.lw, y, w: DESK_GAP, h } : null,
      right: wide.left === null && wide.right === null ? { x: width - DESK_PAD - own.rw - DESK_GAP, y, w: DESK_GAP, h } : null,
    },
    lw: own.lw, rw: own.rw, range: { left: range(own.rw), right: range(own.lw) },
  }
}

// A side's width after its inner edge is dragged by so many pixels (toward the Draft is wider), within what it may be.
export function dragSide(frame: DeskFrame, side: Side, by: number): number {
  const was = side === 'left' ? frame.lw : frame.rw, { min, max } = frame.range[side]
  return Math.round(clamp(was + (side === 'left' ? by : -by), min, max))
}
