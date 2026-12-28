import type { MapLevel } from '../../../../../api/types'
import { levelPlain, levelSays } from '../../settingLevels'

// What a place is, in a plain word for each level it can be at (R0 FX3, from the world down): the one it is at is pressed, and another is one press.
// The level's own name and what a map of it holds are in each one's title.
export default function LevelChips({ levels, value, label, busy = false, onPick }: {
  levels: MapLevel[]
  value: MapLevel
  // What the group is, said to a screen reader ("What Brenford is").
  label: string
  busy?: boolean
  onPick: (level: MapLevel) => void
}) {
  return (
    <div className="bkSeg bkSeg--wrap dkPLevels" role="group" aria-label={label}>
      {levels.map(l => (
        <button key={l} type="button" aria-pressed={l === value} title={levelSays(l)} disabled={busy} onClick={() => { if (l !== value) onPick(l) }}>{levelPlain(l)}</button>
      ))}
    </div>
  )
}
