import type { CSSProperties } from 'react'
import type { ModelColour, ModelContent, ModelSlot, ModelSwatch } from '../../../../api/types'
import { BookmarkIcon, DiceIcon, LockIcon, UndoIcon, UnlockIcon } from '../../../icons'
import {
  SCHEMES, UNDERTONES, dyeChanceFor, dyeColours, genresOf, hexHsl, naturalColours, rampOf, rampSteps, slotById, slotColour, slotsOf, type Scheme, type SlotChoice, type SlotChoices,
} from './engine/colour'
import { slotLockKey } from './engine/roll'

// The Colour palettes section (slice 9f-4) in the shape editor's Overview: the test character's genre, a row of swatches for every colour slot with a lock, the undertone of a slot
// that has one (with the ramp the chosen colour makes), the dyes of a slot that has them, the eyebrows' choice of the hair's colour or their own, and the scheme the clothes' accent
// is rolled in. And the Roll section under it: one Roll for the forms and the colours. The Overview chooses; the Colour tab makes the palettes. Nothing here changes the model.

export interface PaletteChoiceActions {
  colours: SlotChoices
  palette: ModelSwatch[]
  genre: string | null
  locks: string[]
  scheme: Scheme | null
  setGenre: (genreId: string | null) => void
  choose: (slotId: string, choice: SlotChoice | null) => void
  toggleLock: (key: string) => void
  setScheme: (scheme: Scheme | null) => void
}

export interface RollActions {
  seed: number | null
  canRollBack: boolean
  roll: () => void
  rollBack: () => void
  // keep the look as a variant of the model (it shows in the tree)
  save?: () => void
}

const label = (name: string, fallback: string) => name.trim() || fallback
const css = (v: string) => ({ '--sw': v }) as CSSProperties
const oneIn = (pct: number) => (pct <= 0 ? 'never' : pct >= 100 ? 'always' : `1 in ${Math.round(100 / pct)}`)

// The colour of a slot nearest a colour (eyebrows of their own start at the colour nearest the hair's).
function nearest(list: ModelColour[], hex: string): ModelColour | undefined {
  const [h, s, l] = hexHsl(hex)
  let best: ModelColour | undefined, far = Infinity
  for (const k of list) {
    const [kh, ks, kl] = hexHsl(k.hex), dh = Math.min(Math.abs(kh - h), 360 - Math.abs(kh - h))
    const d = (kl - l) ** 2 + ((ks - s) * 0.5) ** 2 + (dh * 0.3) ** 2
    if (d < far) { far = d; best = k }
  }
  return best
}

function Swatches({ slot, list, on, name, onPick }: { slot: ModelSlot; list: ModelColour[]; on: (k: ModelColour) => boolean; name: string; onPick: (k: ModelColour) => void }) {
  const title = label(slot.name, 'the slot')
  return (
    <div className="cmSwatches" role="group" aria-label={name}>
      {list.map(k => {
        const pressed = on(k)
        return <button key={k.id} type="button" className={`cmSwatch${pressed ? ' cmSwatch--on' : ''}`} style={css(k.hex)} aria-pressed={pressed} aria-label={`${title}: ${label(k.name, k.hex)}`} title={label(k.name, k.hex)} onClick={() => onPick(k)} />
      })}
      {list.length === 0 && <span className="cmInsText">No colour fits this genre.</span>}
    </div>
  )
}

function SlotRow({ content, slot, actions }: { content: ModelContent; slot: ModelSlot; actions: PaletteChoiceActions }) {
  const title = label(slot.name, 'Untitled slot'), choice = actions.colours[slot.id], key = slotLockKey(slot.id), locked = actions.locks.includes(key)
  const naturals = naturalColours(slot, actions.genre), dyes = dyeColours(slot, actions.genre)
  const followed = slot.follows ? slotById(content, slot.follows) : undefined
  const painted = slotColour(content, { choices: actions.colours, palette: actions.palette }, slot)
  // a new colour keeps the brightness, opacity and undertone set for the slot; a natural colour drops the dye
  const pick = (k: ModelColour) => {
    if (choice?.src === 'colour' && choice.id === k.id && !choice.dye) { actions.choose(slot.id, null); return }
    actions.choose(slot.id, { src: 'colour', id: k.id, ...(choice?.l !== undefined ? { l: choice.l } : {}), ...(choice?.a !== undefined ? { a: choice.a } : {}), ...(choice?.under ? { under: choice.under } : {}) })
  }
  const dye = (k: ModelColour) => {
    const natural = choice?.src === 'colour' ? choice : naturals[0] ? { src: 'colour' as const, id: naturals[0].id } : null
    if (!natural) return
    actions.choose(slot.id, choice?.dye === k.id ? { ...natural, dye: undefined } : { ...natural, dye: k.id })
  }
  const steps = painted.chosen ? rampSteps(painted.css, rampOf(slot)) : null
  return (
    <div className="cmPalRow" role="group" aria-label={title}>
      <div className="cmFormRowHead">
        <span className="cmBodyHead">{title}</span>
        <button type="button" className={`cmIconBtn cmIconBtn--small${locked ? ' cmIconBtn--on' : ''}`} aria-pressed={locked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${title}`}
          title={locked ? 'Locked: Roll leaves it' : 'Lock it: Roll leaves it'} onClick={() => actions.toggleLock(key)}>{locked ? <LockIcon size={12} /> : <UnlockIcon size={12} />}</button>
      </div>
      {followed ? (
        <>
          <div className="cmChips" role="group" aria-label={`Colour of ${title}`}>
            <button type="button" className={`cmChip cmChip--wide${!choice ? ' cmChip--on' : ''}`} aria-pressed={!choice} onClick={() => actions.choose(slot.id, null)}>Same as {label(followed.name, 'its slot').toLowerCase()}</button>
            <button type="button" className={`cmChip cmChip--wide${choice ? ' cmChip--on' : ''}`} aria-pressed={!!choice}
              onClick={() => { if (choice) return; const k = (painted.chosen ? nearest(naturals, painted.css) : undefined) ?? naturals[0]; if (k) actions.choose(slot.id, { src: 'colour', id: k.id }) }}>Their own</button>
          </div>
          {choice && <Swatches slot={slot} list={naturals} name={`Colours of ${title}`} on={k => choice.src === 'colour' && choice.id === k.id} onPick={pick} />}
        </>
      ) : <Swatches slot={slot} list={naturals} name={`Colours of ${title}`} on={k => choice?.src === 'colour' && choice.id === k.id} onPick={pick} />}
      {(slot.undertone ?? 0) > 0 && (
        <div className="cmPalLine">
          <span className="cmBodyLabel">Undertone</span>
          <div className="cmChips" role="group" aria-label={`Undertone of ${title}`}>
            {UNDERTONES.map(u => {
              const on = (choice?.under ?? null) === u.id
              return <button key={u.name} type="button" className={`cmChip${on ? ' cmChip--on' : ''}`} aria-pressed={on} disabled={!choice} onClick={() => choice && actions.choose(slot.id, { ...choice, under: u.id ?? undefined })}>{u.name}</button>
            })}
          </div>
          {steps && <span className="cmRamp" role="img" aria-label={`Ramp of ${title}: light, the colour, shadow`}><i style={css(steps.light)} /><i style={css(steps.base)} /><i style={css(steps.shadow)} /></span>}
        </div>
      )}
      {dyes.length > 0 && (
        <div className="cmPalLine cmPalLine--wrap">
          <span className="cmBodyLabel">Dyes <small>{oneIn(dyeChanceFor(slot, actions.genre))}</small></span>
          <Swatches slot={slot} list={dyes} name={`Dyes of ${title}`} on={k => choice?.dye === k.id} onPick={dye} />
        </div>
      )}
      {slot.accentOf && slotById(content, slot.accentOf) && (
        <>
          <div className="cmPalLine">
            <span className="cmBodyLabel">Scheme</span>
            <div className="cmChips" role="group" aria-label={`Scheme of ${title}`}>
              {SCHEMES.map(s => {
                const on = actions.scheme === s.id
                return <button key={s.id} type="button" className={`cmChip cmChip--wide${on ? ' cmChip--on' : ''}`} aria-pressed={on} title={`${s.name}: ${s.note}${on ? ' (press again: Roll picks any scheme)' : ''}`} onClick={() => actions.setScheme(on ? null : s.id)}>{s.name}</button>
              })}
            </div>
          </div>
          <p className="cmInsText">Roll picks the pair together, as the scheme says ({actions.scheme ? 'this one' : 'none chosen: any of the three'}). Lock {label(slotById(content, slot.accentOf)!.name, 'the main colour')} and Roll finds an accent that fits it.</p>
        </>
      )}
    </div>
  )
}

export function hasPalettes(c: ModelContent): boolean {
  return slotsOf(c).length > 0
}

export function PalettesSection({ content, actions }: { content: ModelContent; actions: PaletteChoiceActions }) {
  const genres = genresOf(content), slots = slotsOf(content)
  return (
    <div className="cmDraw" role="group" aria-label="Colour palettes">
      <h3 className="cmInsSub">Colour palettes</h3>
      {genres.length > 0 && (
        <div className="cmPalLine">
          <span className="cmBodyLabel">Genre</span>
          <div className="cmChips" role="group" aria-label="Genre">
            {genres.map(g => {
              const on = actions.genre === g.id
              return <button key={g.id} type="button" className={`cmChip cmChip--wide${on ? ' cmChip--on' : ''}`} aria-pressed={on} title={on ? 'Press again: every genre' : undefined} onClick={() => actions.setGenre(on ? null : g.id)}>{label(g.name, 'Untitled genre')}</button>
            })}
          </div>
        </div>
      )}
      <p className="cmInsText">The swatches and Roll keep to the colours of the genre (a colour may fit several, or every genre){actions.genre ? '' : '; with none chosen, every colour is offered'}.</p>
      {slots.map(s => <SlotRow key={s.id} content={content} slot={s} actions={actions} />)}
    </div>
  )
}

export function RollSection({ actions }: { actions: RollActions }) {
  return (
    <div className="cmDraw" role="group" aria-label="Roll">
      <h3 className="cmInsSub">Roll</h3>
      <div className="cmInline">
        <button type="button" className="cmBtn cmBtn--small cmBtn--accent" onClick={actions.roll}><DiceIcon size={12} /> Roll</button>
        <button type="button" className="cmBtn cmBtn--small" disabled={!actions.canRollBack} onClick={actions.rollBack}><UndoIcon size={12} /> Roll back</button>
        {actions.seed !== null && <span className="cmCount" aria-label="Seed of the roll">seed {actions.seed}</span>}
        {actions.save && <button type="button" className="cmBtn cmBtn--small" title="Keep this look (forms and colours) as a variant of the model: it shows in the tree" onClick={actions.save}><BookmarkIcon size={12} /> Save as a variant</button>}
      </div>
      <p className="cmInsText">Forms and colours together, within the genre: locked rows stay, each axis changes by its own chance, and the body sliders stay as they are.</p>
    </div>
  )
}
