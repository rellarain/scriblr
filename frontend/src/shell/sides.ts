import type { Handedness } from '../interfaceShellTypes'

// The side interfaces, each a rail of console buttons with its panel beside it (the shell round, 2026-12-06: shell-v1.md).
export type SideInterface = 'aui' | 'hui'

// The side interfaces on each side of the screen, outermost first: each is on the side the user picked for it, shown only to whom it belongs
// (HUI to a person with helper time, AUI to an admin). Where both are on one side, AUI is outermost (at the screen's edge) and HUI nearer the page.
export function railsBySide(shown: Record<SideInterface, boolean>, sides: Record<SideInterface, Handedness>): Record<Handedness, SideInterface[]> {
  const out: Record<Handedness, SideInterface[]> = { left: [], right: [] }
  for (const id of ['aui', 'hui'] as const) if (shown[id]) out[sides[id]].push(id)
  return out
}

// A rail's width (every rail 40 px, the shell's round 2: SR1); its panel opens beside it, toward the page.
export const RAIL_W = 40
