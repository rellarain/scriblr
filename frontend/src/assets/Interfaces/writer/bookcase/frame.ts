// Where everything in the bookcase is: the Schedule column, the shelves (stacked at the right, or one of them open over the rest), and at the far right
// the rail of Help and Settings with its one-column console. Pure geometry in pixels; Bookcase.tsx draws it, and the change from one to the other is the
// opening and closing movement.

export interface Box { x: number; y: number; w: number; h: number }
export const EDGE = 6
export const RAIL = 36
// The rail in a sitting (the desk, D2): a thin edge that comes back at the pointer.
export const RAIL_EDGE = 4
export const CONSOLE_W = 300
export const CASE_W = 258
export const SHELF_GAP = 8
export const MIN_SHELVES = 300
export const DEFAULT_SHELVES = 396
// The narrowest an open shelf may be beside the Schedule while a console is open too; under it the Schedule steps aside.
export const SHELF_NEEDS = 640
const NEW_ROW = 36
// A mini shelf's height: what fits, between these.
const SHELF_H = { min: 168, max: 244 }

export interface FrameIn {
  width: number
  height: number
  // The projects in their order, and the open one.
  order: readonly string[]
  open: string | null
  shelvesW: number
  hideCase: boolean
  console: boolean
  // A sitting: the rail is its thin edge.
  edge?: boolean
  // What a closed shelf is taller by (the desk: its Continue line).
  taller?: number
}
export interface Frame {
  schedule: Box
  // The Schedule column is not shown: hidden by the writer, or stepped aside for want of room.
  scheduleHidden: boolean
  aside: boolean
  shelves: Record<string, Box>
  // The height all the shelves take when they are stacked (they scroll past the frame's).
  stackH: number
  newRow: Box
  resizer: Box
  rail: Box
  console: Box
  // The widths the shelves' column may be dragged between.
  shelvesRange: { min: number; max: number }
  shelvesW: number
}

export function bookcaseFrame({ width, height, order, open, shelvesW, hideCase, console: on, edge = false, taller = 0 }: FrameIn): Frame {
  const h = Math.max(0, height - 2 * EDGE)
  const railW = edge ? RAIL_EDGE : RAIL
  // Where the shelves end: before the rail, and before its console while one is open.
  const end = width - EDGE - railW - EDGE - (on ? CONSOLE_W + EDGE : 0)
  const max = Math.max(MIN_SHELVES, end * 0.5)
  const stack = Math.max(MIN_SHELVES, Math.min(shelvesW, max))
  const aside = open !== null && on && end - EDGE - CASE_W - EDGE < SHELF_NEEDS
  const scheduleHidden = open !== null && (hideCase || aside)
  const caseW = scheduleHidden ? 0 : CASE_W
  const left = end - stack
  const each = Math.max(SHELF_H.min + taller, Math.min(SHELF_H.max + taller, (h - NEW_ROW - SHELF_GAP * order.length) / Math.max(1, order.length)))
  const shelves: Record<string, Box> = {}
  order.forEach((id, i) => {
    shelves[id] = id === open
      ? { x: EDGE + (caseW ? caseW + EDGE : 0), y: EDGE, w: Math.max(0, end - EDGE - (caseW ? caseW + EDGE : 0)), h }
      : { x: left, y: EDGE + i * (each + SHELF_GAP), w: stack, h: each }
  })
  const stackH = order.length * (each + SHELF_GAP) + NEW_ROW
  return {
    schedule: { x: EDGE, y: EDGE, w: open === null ? Math.max(0, left - SHELF_GAP - EDGE) : CASE_W, h },
    scheduleHidden, aside, shelves, stackH,
    newRow: { x: left, y: EDGE + order.length * (each + SHELF_GAP), w: stack, h: NEW_ROW },
    resizer: { x: left - SHELF_GAP, y: EDGE, w: SHELF_GAP, h },
    rail: { x: width - EDGE - railW, y: EDGE, w: railW, h },
    console: { x: width - EDGE - railW - EDGE - CONSOLE_W, y: EDGE, w: CONSOLE_W, h },
    shelvesRange: { min: MIN_SHELVES, max }, shelvesW: stack,
  }
}

// The place a shelf dragged down (or up) by so many pixels would take.
export const shelfPlace = (at: number, by: number, each: number, count: number) => Math.max(0, Math.min(count - 1, at + Math.round(by / (each + SHELF_GAP))))

// The projects in the writer's order: the ones they have put in order, then the others as they come.
export function shelfOrder(saved: readonly string[], projects: readonly string[]): string[] {
  const known = new Set(projects)
  const kept = [...new Set(saved)].filter(id => known.has(id))
  return [...kept, ...projects.filter(id => !kept.includes(id))]
}
export function moveShelf(order: readonly string[], id: string, to: number): string[] {
  const rest = order.filter(x => x !== id)
  return [...rest.slice(0, to), id, ...rest.slice(to)]
}
