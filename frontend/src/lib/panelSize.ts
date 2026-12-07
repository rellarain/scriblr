// The sizes of HUI's and AUI's panels (the shell round, SH3: shell-v1.md, Rails and panels), chosen by dragging the panel's inner edge (it snaps
// through them, as tiles and consoles resize), in 300px columns:
// - mini: no panel (before the shell round; App.tsx reads an older saved mini as small, and closing every console folds the panel);
// - small: one column (300px): one console showing one tile;
// - medium: two columns or more, up to the width there is: a console in each column, or one console with several tiles;
// - max: all the width there is, the consoles and tiles as the user lays them out.

export type PanelMode = 'mini' | 'small' | 'medium' | 'max'
export interface PanelSize { mode: PanelMode; columns: number }

export const PANEL_COLUMN = 300
export const PANEL_SMALL: PanelSize = { mode: 'small', columns: 1 }
// AUI's size before one is chosen (HUI starts small).
export const AUI_DEFAULT: PanelSize = { mode: 'medium', columns: 2 }

const MODES: PanelMode[] = ['mini', 'small', 'medium', 'max']

// The size a dragged width snaps to, in the width there is (`available`: the screen less the rails and the other panel). Under half a column
// is mini; reaching within half a column of the far edge is max.
export function snapPanel(rawWidth: number, available: number): PanelSize {
  if (rawWidth < PANEL_COLUMN / 2) return { mode: 'mini', columns: 0 }
  if (rawWidth >= available - PANEL_COLUMN / 2) return { mode: 'max', columns: Math.max(1, Math.floor(available / PANEL_COLUMN)) }
  const columns = Math.max(1, Math.round(rawWidth / PANEL_COLUMN))
  if (columns * PANEL_COLUMN >= available) return { mode: 'max', columns: Math.max(1, Math.floor(available / PANEL_COLUMN)) }
  return columns === 1 ? { mode: 'small', columns: 1 } : { mode: 'medium', columns }
}

// The panel's width in px for a size, in the width there is.
export function panelWidth(size: PanelSize, available: number): number {
  const room = Math.max(0, available)
  switch (size.mode) {
    case 'mini': return 0
    case 'small': return Math.min(PANEL_COLUMN, room)
    case 'medium': return Math.min(Math.max(2, size.columns) * PANEL_COLUMN, room)
    case 'max': return room
  }
}

// One step wider or narrower (the arrow keys on the panel's edge): a column at a time, mini and max at the ends.
export function stepPanel(size: PanelSize, by: 1 | -1, available: number): PanelSize {
  return snapPanel(panelWidth(size, available) + by * PANEL_COLUMN, available)
}

// A size read back from storage, or the width AUI was kept at before it had modes (`scriblr.admin.width`).
export function panelSizeOf(stored: unknown, oldWidth?: unknown, fallback: PanelSize = AUI_DEFAULT): PanelSize {
  if (stored && typeof stored === 'object') {
    const { mode, columns } = stored as Partial<PanelSize>
    if (typeof mode === 'string' && MODES.includes(mode as PanelMode)) {
      const n = typeof columns === 'number' && Number.isFinite(columns) ? Math.max(0, Math.round(columns)) : 0
      return { mode: mode as PanelMode, columns: mode === 'medium' ? Math.max(2, n) : mode === 'small' ? 1 : n }
    }
  }
  if (typeof oldWidth === 'number' && Number.isFinite(oldWidth) && oldWidth > 0) {
    const columns = Math.max(1, Math.round(oldWidth / PANEL_COLUMN))
    return columns === 1 ? PANEL_SMALL : { mode: 'medium', columns }
  }
  return fallback
}

// A panel folds away when no console is open, so its size never goes below small (an older saved "mini" is small).
export const atLeastSmall = (s: PanelSize): PanelSize => (s.mode === 'mini' ? PANEL_SMALL : s)

// How many consoles sit side by side in a panel this wide: one to a column.
export const consoleRoom = (width: number): number => Math.max(1, Math.floor(width / PANEL_COLUMN))

// Whether each open console shows one tile at a time: when it has less than two columns to itself.
export const oneTileEach = (width: number, openConsoles: number): boolean => width / Math.max(1, openConsoles) < 2 * PANEL_COLUMN

// What a size is called, for the resize handle (aria-valuetext).
export const sizeLabel = (s: PanelSize): string => (s.mode === 'medium' ? `Medium, ${s.columns} columns` : s.mode === 'max' ? 'Max' : 'Small')
