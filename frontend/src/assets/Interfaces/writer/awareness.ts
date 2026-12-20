import type { Awareness } from '../../../api/types'

// What a writer knows about a plotpoint placed on a moment: whether the
// audience and the characters know of it. Clicking the eye steps through the
// four states in AWARENESS_ORDER; a plotpoint starts front-stage.
export const AWARENESS_ORDER: Awareness[] = ['front', 'back', 'mid', 'off']
export const DEFAULT_AWARENESS: Awareness = 'front'

export const AWARENESS_LABEL: Record<Awareness, string> = {
  front: 'Front-stage', back: 'Back-stage', mid: 'Mid-stage', off: 'Off-stage',
}
export const AWARENESS_KNOWN: Record<Awareness, string> = {
  front: 'Known to the audience and the characters',
  back: 'Known to the audience, unknown to the characters',
  mid: 'Known to the characters, unknown to the audience',
  off: 'Unknown to the audience and the characters',
}
export const awarenessTitle = (state: Awareness) => `${AWARENESS_LABEL[state]}: ${AWARENESS_KNOWN[state].toLowerCase()}. Click to change.`

export function awarenessNext(state: Awareness | null | undefined): Awareness {
  const at = AWARENESS_ORDER.indexOf(state ?? DEFAULT_AWARENESS)
  return AWARENESS_ORDER[(at + 1) % AWARENESS_ORDER.length]
}
