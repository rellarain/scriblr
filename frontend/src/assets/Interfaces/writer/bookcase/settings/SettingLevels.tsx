import { useEffect, useMemo, useRef, useState } from 'react'
import type { MapLevel } from '../../../../../api/types'
import { LockIcon } from '../../../../icons'
import HueSlider from '../../HueSlider'
import { LEVELS } from '../../maps/mapLevels'
import { SAT_QUIET, fillColorCss } from '../../../../../theme/bookColors'
import { LEVEL_PLAIN, levelsHeld, levelsInUse, settingLevelHue } from '../../settingLevels'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { Section, Switch } from './parts'

// The Setting element's levels (ST3, docs/requirements/setting-timeline-v1.md): the levels its places are at, dimensional down to interior. Not every
// level is needed: a level switched off is not offered for a new place, and a level a place is at stays on. Each level has the hue a new place of it
// starts with (a place's colour is its own after that); Inherit gives it back its usual one.
export default function SettingLevels({ w }: { w: WriterWorkspace }) {
  const settings = w.activeProject?.settings
  const inUse = levelsInUse(settings)
  const held = useMemo(() => levelsHeld(w.plotNodes), [w.plotNodes])
  const count = (level: MapLevel) => w.plotNodes.filter(n => n.kind === 'place' && n.level === level).length
  const [hueOf, setHueOf] = useState<MapLevel | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const save = (patch: Parameters<WriterWorkspace['setSettingLevels']>[0]) => {
    setProblem(null)
    void w.setSettingLevels(patch).catch(() => setProblem('The levels could not be saved. Try again.'))
  }
  const turn = (level: MapLevel, on: boolean) => {
    const next = LEVELS.map(l => l.id).filter(l => (l === level ? on : inUse.includes(l)))
    if (next.length > 0) save({ settingLevels: next })
  }
  // A hue is saved once the slider rests (it moves through many on the way).
  const [moving, setMoving] = useState<{ level: MapLevel; hue: number } | null>(null)
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (rest.current) clearTimeout(rest.current) }, [])
  const setHue = (level: MapLevel, hue: number | null) => {
    const hues = { ...(settings?.settingLevelHues ?? {}) }
    if (hue === null) delete hues[level]
    else hues[level] = Math.round(hue)
    if (rest.current) clearTimeout(rest.current)
    if (hue === null) { setMoving(null); save({ settingLevelHues: hues }); return }
    setMoving({ level, hue: Math.round(hue) })
    rest.current = setTimeout(() => { setMoving(null); save({ settingLevelHues: hues }) }, 400)
  }
  return (
    <Section name="Setting levels">
      <span className="bkSoft">The levels of the Setting element, from a whole dimension down to one room. A new place is offered the levels in use below its parent&rsquo;s, and starts at its level&rsquo;s colour.</span>
      <div className="bkLevels">
        {LEVELS.map(level => {
          const on = inUse.includes(level.id), n = count(level.id), kept = held.has(level.id) || (on && inUse.length === 1)
          const hue = moving?.level === level.id ? moving.hue : settingLevelHue(settings, level.id)
          return (
            <div key={level.id} className="bkStack bkSettingLevel">
              <div className="bkRow bkLevel">
                {kept ? <span className="bkSwitchLock" title={n ? 'A place is at this level' : 'One level stays on'}><LockIcon size={16} /></span>
                  : <Switch on={on} label={`${level.name}: ${on ? 'switch off' : 'switch on'}`} onChange={next => turn(level.id, next)} />}
                <span><b>{level.name}</b><span className="bkSoft">{LEVEL_PLAIN[level.id]}: {n ? `${n} ${n === 1 ? 'place' : 'places'}` : level.holds.toLowerCase()}</span></span>
                <button
                  type="button" className="bkSwatch" style={{ background: fillColorCss(hue, SAT_QUIET) }} aria-expanded={hueOf === level.id}
                  aria-label={`${level.name} colour`} title={`${level.name} colour`} onClick={() => setHueOf(hueOf === level.id ? null : level.id)}
                />
              </div>
              {hueOf === level.id && (
                <HueSlider
                  label={`${level.name} colour`} hue={hue} centre={null} range={360} maxRange={360}
                  inherit={moving?.level !== level.id && settings?.settingLevelHues?.[level.id] == null}
                  onChange={h => setHue(level.id, h)} onInherit={on2 => setHue(level.id, on2 ? null : hue)}
                />
              )}
            </div>
          )
        })}
      </div>
      {problem && <p role="alert">{problem}</p>}
    </Section>
  )
}
