import type { Meter as MeterData } from '../../lib/schedule/pledge'
import { GearIcon } from '../../assets/icons'
import { duration } from './words'

interface Props {
  meter: MeterData
  /** Standing up between a banner on the left and the grid (a wide tile), or lying across (a tall one). */
  upright: boolean
  label?: string
  onSettings?: () => void
  /** Each project's line (its title and what it has used of its share). */
  shares?: string[]
}

const h1 = (x: number) => String(Math.round(x * 10) / 10)

// The pledge meter (docs/requirements/schedule-v1.md, The pledge): the week's time used against the pledged range, with its two ends marked, and
// what is still to go.
export default function Meter({ meter, upright, label = 'Pledged', onSettings, shares = [] }: Props) {
  const max = Math.max(meter.high * 1.2, meter.usedMinutes / 60, 1)
  const pct = (hours: number) => `${Math.min(100, (hours / max) * 100)}%`
  const of = `of ${h1(meter.low)}–${h1(meter.high)} h`
  const left = meter.usedMinutes >= meter.high * 60 && meter.high > 0 ? 'Pledge met'
    : `${meter.toLow > 0 ? `${duration(meter.toLow)}–` : ''}${duration(meter.toHigh)} to go`
  const said = `${label} this week: ${duration(meter.usedMinutes)} ${of}. ${left}.${shares.length ? ` ${shares.join(' · ')}` : ''}`
  const used = meter.usedMinutes / 60
  return (
    <div className={upright ? 'sgMeter sgMeter--up' : 'sgMeter'} role="meter" aria-label={said} aria-valuemin={0} aria-valuemax={Math.round(max * 60)} aria-valuenow={meter.usedMinutes} title={said}>
      <span className="sgLab">{label}</span>
      <b className="sgNum">{duration(meter.usedMinutes)}</b>
      <span className="sgNum sgSmall">{of}</span>
      <div className="sgTrack">
        <i className="sgFill" style={upright ? { height: pct(used) } : { width: pct(used) }} />
        <i className="sgTick" style={upright ? { bottom: pct(meter.low) } : { left: pct(meter.low) }} />
        <i className="sgTick" style={upright ? { bottom: pct(meter.high) } : { left: pct(meter.high) }} />
      </div>
      <span className="sgNum sgSmall">{left}</span>
      {onSettings && <button type="button" className="sgIb" aria-label="Change the pledge in Writer settings" title="Change the pledge in Writer settings" onClick={onSettings}><GearIcon size={14} /></button>}
    </div>
  )
}
