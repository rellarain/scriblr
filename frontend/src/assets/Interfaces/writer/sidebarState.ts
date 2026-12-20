import { useStoredState } from './storage'

// Learning's side column (the levels behind the focused one: learning/LearningLevels.tsx): its width, kept on this machine (`scriblr.writer.sidebar`:
// the Writer had the same column until it became a bookcase). null = the default, clamp(280px, 32%, 460px); otherwise pixels, held between SIDE_MIN_W and
// 60% of the page's width.

export const SIDE_MIN_W = 200
export const SIDE_MAX_FRACTION = 0.6
const KEY = 'scriblr.writer.sidebar'

interface SideSetting { width: number | null }
const DEFAULT_SETTING: SideSetting = { width: null }

// A dragged width, held between the minimum and 60% of the container (never under the minimum, however narrow the window).
export const clampSideWidth = (width: number, containerWidth: number): number =>
  Math.round(Math.min(Math.max(width, SIDE_MIN_W), Math.max(SIDE_MIN_W, containerWidth * SIDE_MAX_FRACTION)))

// The CSS variables that give the column its width: the same limits again in CSS, so shrinking the window holds a stored width too.
export function sideVars(width: number): Record<string, string> {
  return {
    '--wr-side-w': `min(max(${width}px, ${SIDE_MIN_W}px), ${SIDE_MAX_FRACTION * 100}%)`,
    '--wr-side-px': `clamp(${SIDE_MIN_W}px, ${width}px, ${SIDE_MAX_FRACTION * 100}cqw)`,
  }
}

export function useSidebar() {
  const [setting, setSetting] = useStoredState<SideSetting>(KEY, DEFAULT_SETTING)
  return { width: setting.width, setWidth: (width: number | null) => setSetting(prev => ({ ...prev, width })) }
}
