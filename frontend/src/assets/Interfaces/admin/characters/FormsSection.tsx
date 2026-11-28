import type { ModelContent } from '../../../../api/types'
import { DiceIcon, LockIcon, UndoIcon, UnlockIcon } from '../../../icons'
import { amountOf, blendBase, chosenForm, formKey, isBlend, type Amounts, type Choices } from './engine/forms'
import { FormThumb, formThumbs } from './FormThumbs'

// The Forms section (slice 9f-3) in the shape editor's Overview: the test character's form on every axis (a picture of each), an amount for a blend axis's form, a lock on
// each row, and one Roll that changes the forms and the colours within the genre, leaving what is locked and keeping the seed. Nothing here changes the model.

export interface FormsChoiceActions {
  choices: Choices
  amounts: Amounts
  locks: string[]
  seed: number | null
  canRollBack: boolean
  choose: (key: string, formId: string) => void
  setAmount: (key: string, amount: number) => void
  toggleLock: (key: string) => void
  roll: () => void
  rollBack: () => void
}

const label = (name: string, fallback: string) => name.trim() || fallback

export function hasForms(c: ModelContent): boolean {
  return c.objects.some(o => !o.mirrorOf && (o.axes ?? []).length > 0)
}

export function FormsSection({ content, actions }: { content: ModelContent; actions: FormsChoiceActions }) {
  const rows = content.objects.filter(o => !o.mirrorOf).flatMap(o => (o.axes ?? []).map(axis => ({ o, axis })))
  return (
    <div className="cmDraw" role="group" aria-label="Forms">
      <h3 className="cmInsSub">Forms</h3>
      <p className="cmInsText">A form for each axis; a blend axis also takes an amount. A locked row stays when you roll.</p>
      {rows.map(({ o, axis }) => {
        const key = formKey(o.id, axis.id), name = `${label(o.name, 'Untitled object')} · ${label(axis.name, 'Untitled axis')}`
        const chosen = chosenForm(o, axis, actions.choices), locked = actions.locks.includes(key)
        const thumbs = formThumbs(content, o, axis, actions.choices)
        const amount = amountOf(actions.amounts, key)
        const mixes = isBlend(axis) && !!chosen && chosen.id !== blendBase(axis)?.id
        return (
          <div key={key} className="cmFormRow" role="group" aria-label={name}>
            <div className="cmFormRowHead">
              <span className="cmBodyHead">{name}</span>
              <button type="button" className={`cmIconBtn cmIconBtn--small${locked ? ' cmIconBtn--on' : ''}`} aria-pressed={locked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${name}`}
                title={locked ? 'Locked: Roll leaves it' : 'Lock it: Roll leaves it'} onClick={() => actions.toggleLock(key)}>{locked ? <LockIcon size={12} /> : <UnlockIcon size={12} />}</button>
            </div>
            <div className="cmFormChips">
              {axis.options.map((f, i) => {
                const on = chosen?.id === f.id
                return (
                  <button key={f.id} type="button" className={`cmFormChip${on ? ' cmFormChip--on' : ''}`} aria-pressed={on} onClick={() => actions.choose(key, f.id)}>
                    <FormThumb thumbs={thumbs} index={i} className="cmFormChipThumb" />
                    <span>{label(f.name, 'Untitled form')}</span>
                  </button>
                )
              })}
            </div>
            {mixes && chosen && (
              <div className="cmBodyRow">
                <label className="cmBodyLabel" htmlFor={`amount-${key}`}>Amount</label>
                <span className="cmBodyTrack">
                  <input id={`amount-${key}`} type="range" min={0} max={100} step={5} value={amount} aria-valuetext={`${label(chosen.name, 'the form')} at ${amount} %`}
                    onChange={e => actions.setAmount(key, Number(e.target.value))} />
                </span>
                <span className="cmBodyValue">{amount} %</span>
              </div>
            )}
            {!isBlend(axis) && <p className="cmInsText">A swap axis: one form at a time.</p>}
          </div>
        )
      })}
      <div className="cmInline">
        <button type="button" className="cmBtn cmBtn--small cmBtn--accent" onClick={actions.roll}><DiceIcon size={12} /> Roll</button>
        <button type="button" className="cmBtn cmBtn--small" disabled={!actions.canRollBack} onClick={actions.rollBack}><UndoIcon size={12} /> Roll back</button>
        {actions.seed !== null && <span className="cmCount" aria-label="Seed of the roll">seed {actions.seed}</span>}
      </div>
      <p className="cmInsText">Roll changes the forms and the colours together, within the genre: locked rows stay, each axis changes by its own chance, and the body sliders stay as they are.</p>
    </div>
  )
}
