import type { WuiConsole } from '../useWriterWorkspace'

// The Writer is two stacked levels -- the Dash and the open project (the four consoles, R2: wui-v1.md, The four consoles) -- each shown Min,
// Mid or Max. Exactly one level has the focus (Max). With the project focused the Dash is Mid beside it; with the Dash focused the project
// shelves sit beside it as a Min list. The project's book and chapter open in its Outline, Draft and Review consoles, not in levels of their own.
export type Level = 'dash' | 'project'
export type LevelSize = 'hidden' | 'min' | 'mid' | 'max'
// A level's own Min/Mid toggle (the focused level is always Max).
export type SizeOverrides = Partial<Record<Level, 'min' | 'mid'>>

export const LEVELS: Level[] = ['dash', 'project']

export function focusOf(console: WuiConsole): Level {
  return console === 'shelves' ? 'dash' : 'project'
}

const DEFAULT_SIZES: Record<Level, Record<Level, LevelSize>> = {
  dash: { dash: 'max', project: 'min' },
  project: { dash: 'mid', project: 'max' },
}

export function levelSizes(focus: Level, overrides: SizeOverrides = {}): Record<Level, LevelSize> {
  const sizes = { ...DEFAULT_SIZES[focus] }
  for (const level of LEVELS) {
    const override = overrides[level]
    if (!override || level === focus || sizes[level] === 'hidden') continue
    // At Dash focus the Project level is the project list, which has no Mid.
    if (focus === 'dash' && level === 'project') continue
    sizes[level] = override
  }
  return sizes
}
