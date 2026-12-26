import { CheckIcon } from '../../../../icons'
import type { Tick } from './ticks'

// A tick of the desk's assigning (D7): on, off, or in part (it is so for some of what is inside). A press makes it a full tick, or takes a full tick off.
export default function TickBox({ tick, label, onPress }: { tick: Tick; label: string; onPress: () => void }) {
  const say = tick === 'on' ? 'Relevant here. Press to take it off' : tick === 'part' ? 'Relevant in part of it. Press to tick all of it' : 'Not relevant here. Press to tick it'
  return (
    <button type="button" role="checkbox" aria-checked={tick === 'on' ? true : tick === 'part' ? 'mixed' : false} aria-label={label} title={say} className={`dkTick dkTick--${tick}`} onClick={onPress}>
      {tick === 'on' ? <CheckIcon size={12} /> : tick === 'part' ? <i /> : null}
    </button>
  )
}
