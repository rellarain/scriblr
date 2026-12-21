import { useState } from 'react'
import { emptyItem, type GoalPart, type GoalPreset, type GoalRule, type MeasuredGoal, type RuleOp, type SchedulePlan } from '../../api/scheduleApi'
import { PRESET_LABELS, measure, presetGoal } from '../../lib/schedule/goals'
import { CloseIcon, GoalIcon, PlusIcon, TrashIcon } from '../../assets/icons'
import { freshId } from './edits'
import type { Edit } from './planEdits'
import type { ProjectFacts } from './projectFacts'

interface Props {
  plan: SchedulePlan
  phaseId: string | null
  /** The goal changed; none for a new one. */
  itemId: string | null
  facts?: ProjectFacts
  today: string
  onSave: (fn: (plan: SchedulePlan) => Edit, done: string) => void
  onClose: () => void
}

const PRESETS = Object.keys(PRESET_LABELS) as GoalPreset[]
const PLOT: GoalPreset[] = ['plotline', 'character', 'item', 'place']
const KEYS: Record<'plot' | 'chapter', string[]> = {
  plot: ['title', 'description', 'keywords', 'plotpoints', 'chapters', 'assigned', 'picture'],
  chapter: ['description', 'plotpoints', 'place', 'words', 'status', 'revisions', 'read'],
}
const KEY_SAYS: Record<string, string> = {
  title: 'A title', description: 'A description', keywords: 'Keywords', plotpoints: 'Plotpoints', chapters: 'Chapters it is in', assigned: 'Placed in the outline',
  picture: 'A picture', place: 'A place', words: 'Words (its goal when no number)', status: 'Status (1 outlined, 2 drafted, 3 revised)', revisions: 'Revisions open', read: 'Read through',
}
const OPS: Array<[RuleOp, string]> = [['required', 'Required'], ['optional', 'Optional'], ['atLeast', 'At least'], ['between', 'Between']]

// The measured-goal builder (docs/requirements/schedule-v1.md, Goals measured from the project; roadmap GS7): one builder, from a preset or from
// blank. It counts a part of the project (all of it, a category or element of the plot, or a book), by rules a thing meets to be complete; a
// category can count differently. What it reads now is shown as it is changed.
export default function GoalBuilder({ plan, phaseId, itemId, facts, today, onSave, onClose }: Props) {
  const item = itemId ? plan.items.find(i => i.id === itemId) ?? null : null
  const [goal, setGoal] = useState<MeasuredGoal>(item?.goal ?? presetGoal('plotline'))
  const [title, setTitle] = useState(item?.title ?? '')
  const [cat, setCat] = useState('')
  const plot = PLOT.includes(goal.preset)
  const keys = KEYS[plot ? 'plot' : 'chapter']
  const parts = facts?.parts
  const partsOf: Array<[GoalPart, string]> = goal.preset === 'words' ? [['all', 'The whole project'], ['book', 'A book']]
    : plot ? [['all', 'All of them'], ['category', 'A category'], ['element', 'An element']] : [['all', 'Every chapter'], ['book', 'A book']]
  const options = goal.part === 'category' ? parts?.categories ?? [] : goal.part === 'element' ? parts?.elements ?? [] : goal.part === 'book' ? parts?.books ?? [] : []
  const shown = facts ? measure(goal, facts.facts) : null
  const name = title.trim() || (goal.preset === 'words' ? `${(goal.words ?? 0).toLocaleString()} words` : `Every ${PRESET_LABELS[goal.preset][0].toLowerCase()}`)

  const pick = (preset: GoalPreset | 'blank') => setGoal(preset === 'blank' ? { ...presetGoal('plotline'), rules: [] } : { ...presetGoal(preset), words: preset === 'words' ? 50000 : null })
  const setRules = (rules: GoalRule[], forCat?: string) => setGoal(g => (forCat ? { ...g, categoryRules: { ...g.categoryRules, [forCat]: rules } } : { ...g, rules }))
  const save = () => {
    const at: [number, number] = item?.at ?? [0.6, 1]
    onSave(pl => {
      if (item) return { ...pl, items: pl.items.map(i => (i.id === item.id ? { ...i, title: name, goal } : i)) }
      const rows = pl.items.filter(i => i.phaseId === phaseId).map(i => i.row)
      return { ...pl, items: [...pl.items, { ...emptyItem(freshId('goal'), 'goal', name), phaseId, at, row: rows.length ? Math.max(...rows) + 1 : 0, goal, addedOn: today }] }
    }, item ? `Changed ${name}.` : `Made the measured goal ${name}${phaseId ? ` in ${phaseId}` : ''}.`)
  }

  const ruleRows = (rules: GoalRule[], forCat?: string) => (
    <>
      {rules.map((r, k) => (
        <div key={`${r.key}${k}`} className="sgRow sgGbRule">
          <select aria-label="What it reads" value={r.key} onChange={e => setRules(rules.map((x, j) => (j === k ? { ...x, key: e.target.value } : x)), forCat)}>
            {keys.map(key => <option key={key} value={key}>{KEY_SAYS[key]}</option>)}
          </select>
          <select aria-label="How" value={r.op} onChange={e => setRules(rules.map((x, j) => (j === k ? { ...x, op: e.target.value as RuleOp } : x)), forCat)}>
            {OPS.map(([op, label]) => <option key={op} value={op}>{label}</option>)}
          </select>
          {(r.op === 'atLeast' || r.op === 'between') && <input type="number" min={0} className="sgShort" aria-label="At least" value={r.min ?? ''} placeholder={r.key === 'words' ? 'goal' : '0'} onChange={e => setRules(rules.map((x, j) => (j === k ? { ...x, min: e.target.value === '' ? null : Number(e.target.value) } : x)), forCat)} />}
          {r.op === 'between' && <><span>to</span><input type="number" min={0} className="sgShort" aria-label="At most" value={r.max ?? ''} onChange={e => setRules(rules.map((x, j) => (j === k ? { ...x, max: e.target.value === '' ? null : Number(e.target.value) } : x)), forCat)} /></>}
          <button type="button" className="sgIb sgIb--sm" aria-label="Take the rule out" title="Take the rule out" onClick={() => setRules(rules.filter((_x, j) => j !== k), forCat)}><TrashIcon size={12} /></button>
        </div>
      ))}
      <button type="button" className="sgBtn" onClick={() => setRules([...rules, { key: keys.find(key => !rules.some(r => r.key === key)) ?? keys[0], op: 'required', min: null, max: null }], forCat)}><PlusIcon size={12} />A rule</button>
    </>
  )

  return (
    <section className="sgFloat sgGb" aria-label="A measured goal">
      <div className="sgFHead"><GoalIcon size={16} /><h3 className="sgGrow">{item ? 'The measured goal' : 'A measured goal'}</h3>
        <button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button></div>
      <div className="sgFBody">
        <label className="sgFld"><span>Start from</span>
          <select value={goal.rules.length || goal.preset === 'words' ? goal.preset : 'blank'} onChange={e => pick(e.target.value as GoalPreset | 'blank')}>
            {PRESETS.map(p => <option key={p} value={p}>{PRESET_LABELS[p][0]}</option>)}
            <option value="blank">From blank</option>
          </select></label>
        {goal.rules.length === 0 && goal.preset !== 'words' && (
          <label className="sgFld"><span>What it counts</span>
            <select value={goal.preset} onChange={e => setGoal(g => ({ ...g, preset: e.target.value as GoalPreset }))}>
              {PRESETS.filter(p => p !== 'words').map(p => <option key={p} value={p}>{PRESET_LABELS[p][1]}</option>)}
            </select></label>
        )}
        <div className="sgFld"><span>Which</span>
          <div className="sgSeg" role="group" aria-label="Which part of the project">
            {partsOf.map(([part, label]) => <button key={part} type="button" aria-pressed={goal.part === part} onClick={() => setGoal(g => ({ ...g, part, partIds: [] }))}>{label}</button>)}
          </div>
          {goal.part !== 'all' && (
            <div className="sgWrap">
              {options.map(o => <button key={o.id} type="button" className="sgBtn" aria-pressed={goal.partIds.includes(o.id)} onClick={() => setGoal(g => ({ ...g, partIds: g.partIds.includes(o.id) ? g.partIds.filter(x => x !== o.id) : [...g.partIds, o.id] }))}>{o.title}</button>)}
              {!parts && <span className="sgHint">Reading the project…</span>}
              {parts && !options.length && <span className="sgHint">There are none yet.</span>}
            </div>
          )}
        </div>
        {goal.preset === 'words' ? (
          <label className="sgFld"><span>Words</span><input type="number" min={0} step={1000} className="sgMid" value={goal.words ?? ''} onChange={e => setGoal(g => ({ ...g, words: Number(e.target.value) || null }))} /></label>
        ) : (
          <>
            <div className="sgSec"><span className="sgLab">Complete when</span>{ruleRows(goal.rules)}</div>
            {plot && parts && parts.categories.length > 0 && (
              <div className="sgSec"><span className="sgLab">A category that counts differently</span>
                <select aria-label="The category" value={cat} onChange={e => { setCat(e.target.value); if (e.target.value && !goal.categoryRules[e.target.value]) setRules(goal.rules.map(r => ({ ...r })), e.target.value) }}>
                  <option value="">None</option>
                  {parts.categories.map(c => <option key={c.id} value={c.id}>{c.title}{goal.categoryRules[c.id]?.length ? ' (its own rules)' : ''}</option>)}
                </select>
                {cat && ruleRows(goal.categoryRules[cat] ?? [], cat)}
              </div>
            )}
            <label className="sgCk"><input type="checkbox" checked={goal.partial} onChange={() => setGoal(g => ({ ...g, partial: !g.partial }))} /><span>Count a thing partly there for the share it has met (10 of 20 plotpoints counts half)</span></label>
          </>
        )}
        <label className="sgFld"><span>Its name</span><input value={title} placeholder={name} onChange={e => setTitle(e.target.value)} /></label>
        <div className="sgSec"><span className="sgLab">Now</span>
          {!shown && <span className="sgHint">Reading the project…</span>}
          {shown && (
            <>
              <b>{goal.preset === 'words' ? `${shown.have.toLocaleString()} of ${shown.of.toLocaleString()} words` : `${Math.round(shown.have * 10) / 10} of ${shown.of} ${PRESET_LABELS[goal.preset][1]}`} · {Math.round(shown.share * 100)}%</b>
              {shown.rows.filter(r => r.share < 1).slice(0, 5).map(r => <span key={r.id} className="sgHint">{r.title || 'Untitled'}: {Math.round(r.share * 100)}%{r.missing.length ? `, short of ${r.missing.map(k => KEY_SAYS[k]?.toLowerCase() ?? k).join(', ')}` : ''}</span>)}
            </>
          )}
        </div>
      </div>
      <div className="sgFFoot"><span className="sgGrow" />
        <button type="button" className="sgBtn" onClick={onClose}>Cancel</button>
        <button type="button" className="sgBtn sgBtn--main" onClick={save}>{item ? 'Save' : 'Make it'}</button>
      </div>
    </section>
  )
}
