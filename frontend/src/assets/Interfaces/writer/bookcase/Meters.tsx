import type { CSSProperties } from 'react'
import { DraftIcon, PlotIcon } from '../../../icons'
import { stripeColorCss } from '../../../../theme/bookColors'
import { placedOf, wordsLine, wordsTitle, type ShelfBars } from './shelfBars'

// The two bars at the top of every shelf: the draft's words against the goal (in the alert colour once past it), and the plot, a part for each plotline in
// its own colour, filling as its plotpoints are assigned. Each opens its component.
export default function Meters({ bars, projectHue, onDraft, onPlot }: { bars: ShelfBars; projectHue: number; onDraft: () => void; onPlot: () => void }) {
  const { words, plotlines } = bars
  const past = words.total > 0 && words.done > words.total
  const { placed, total } = placedOf(plotlines)
  const plotTitle = total > 0 ? `Plot: ${placed} of ${total} plotpoints assigned` : 'Plot: no plotpoints yet'
  return (
    <>
      <button type="button" className={past ? 'bkMeter bkMeter--past' : 'bkMeter'} aria-label={`${wordsTitle(words)}. Open the Draft`} title={wordsTitle(words)} onClick={onDraft}>
        <DraftIcon size={12} />
        <span className="bkTrack"><i style={{ width: `${words.total > 0 ? Math.min(100, (words.done / words.total) * 100) : 0}%` }} /></span>
        <span className="bkMeterSay">{wordsLine(words)}</span>
      </button>
      <button type="button" className="bkMeter" aria-label={`${plotTitle}. Open the Plot`} title={plotTitle} onClick={onPlot}>
        <PlotIcon size={12} />
        <span className="bkSegs">
          {plotlines.map(l => (
            <span key={l.id} title={`${l.title.trim() || 'Untitled plotline'}: ${l.placed} of ${l.total} plotpoints assigned`} style={{ flexGrow: l.total, '--c': stripeColorCss(l.hue ?? projectHue) } as CSSProperties}>
              <i style={{ width: `${(l.placed / l.total) * 100}%` }} />
            </span>
          ))}
        </span>
        <span className="bkMeterSay">{`${placed} / ${total}`}</span>
      </button>
    </>
  )
}
