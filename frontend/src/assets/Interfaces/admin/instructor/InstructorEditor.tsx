import { useEffect, useRef, useState } from 'react'
import type { CurriculumService, PracticeArea, StaffRole, TrainingCourse, TrainingCurriculum, TrainingPractice } from '../../../../api/types'
import { ROLES, ROLE_WORD } from '../../../../staff/roleGates'
import { parseCached } from '../../../../lib/markup/parse'
import DragGap from '../../../../components/DragGap'
import MarkupEditor from '../../../../components/markup/MarkupEditor'
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, GripIcon, PlusIcon, TrashIcon, UndoIcon } from '../../../icons'
import HueSlider from '../../writer/HueSlider'
import { useReorder } from '../plot/useReorder'
import { AREA_LABEL, PRACTICE_AREAS, PRACTICE_WHAT, WITHIN_LABEL, describeCheck, whatLabel } from '../../learning/practiceChecks'
import {
  CHILD_KINDS, FIELD_MAX, KIND_LABEL, LIMITS, WAIT_MAX, canAdd, coverChoices, find, homeOf, inheritedHue, isBlank, labelOf, parentChoices, questionsOf, requireChoices,
  type Draft, type Kind,
} from './instructorModel'
import { KIND_ICON } from './InstructorTree'
import type { Instructor } from './useInstructor'

type Item = { id: string; title: string; description: string }

// An ordered list of things a curriculum or a course, module or lesson names (its courses, what it requires), each with a button to take it out.
function RefList({ ownerId, ids, label, ins, nameOf, removeLabel, onRemove }: {
  ownerId: string
  ids: string[]
  label: string
  ins: Instructor
  nameOf: (id: string) => string
  removeLabel: (name: string) => string
  onRemove: (id: string) => void
}) {
  const drag = useReorder<string>((id, before) => ins.reorderRefs(ownerId, id, before), (id, dir) => ins.nudgeRef(ownerId, id, dir))
  if (ids.length === 0) return null
  return (
    <ul className="instRefs" aria-label={label} ref={drag.listRef}>
      <DragGap rect={drag.gap} />
      {ids.map(id => (
        <li key={id} className={`instRef${drag.dragId === id ? ' instItem--dragging' : ''}`} {...drag.item(id)}>
          <span className="instGrip" role="button" tabIndex={0} aria-label={`Move ${nameOf(id)} (Alt+Up or Down)`} title={`Move ${nameOf(id)} (Alt+Up or Down)`} {...drag.grip(id)}><GripIcon size={12} /></span>
          <span className="instRefName">{nameOf(id)}</span>
          <button type="button" className="instIconBtn" aria-label={removeLabel(nameOf(id))} title={removeLabel(nameOf(id))} onClick={() => onRemove(id)}><CloseIcon size={14} /></button>
        </li>
      ))}
    </ul>
  )
}

// A curriculum's or a course's colour. A course with no colour of its own follows its first curriculum's (the Inherit square); with none to follow, or a
// curriculum, the colour is chosen, or taken away.
function HueField({ label, hue, parentHue, onChange }: { label: string; hue: number | null; parentHue: number | null; onChange: (hue: number | null) => void }) {
  if (parentHue !== null) {
    return (
      <HueSlider
        label={label} hue={hue ?? parentHue} centre={parentHue} range={180} inherit={hue === null}
        onChange={h => onChange(h)} onInherit={on => onChange(on ? null : parentHue)}
      />
    )
  }
  if (hue === null) {
    return (
      <p className="instHueNone">
        <span>No colour of its own: it takes the theme&apos;s.</span>
        <button type="button" className="instIconBtn" aria-label={`Choose ${label.toLowerCase()}`} title={`Choose ${label.toLowerCase()}`} onClick={() => onChange(200)}><PlusIcon size={14} /></button>
      </p>
    )
  }
  return (
    <div className="instHueSet">
      <HueSlider label={label} hue={hue} centre={null} range={360} onChange={h => onChange(h)} />
      <button type="button" className="instIconBtn" aria-label={`Remove ${label.toLowerCase()}`} title={`Remove ${label.toLowerCase()}`} onClick={() => onChange(null)}><UndoIcon size={14} /></button>
    </div>
  )
}

// A markup field of an item: a lesson's introduction, an article's reading, a practice's task, a bank's or exercises' questions.
function MarkupField({ id, label, value, field, rows, ins, placeholder }: {
  id: string
  label: string
  value: string
  field: 'intro' | 'body' | 'text'
  rows: number
  ins: Instructor
  placeholder?: string
}) {
  return (
    <div className="instField">
      <span className="instLabel">{label}</span>
      <MarkupEditor label={label} baseLevel={3} rows={rows} maxLength={FIELD_MAX.body} value={value} onChange={text => ins.edit(id, { [field]: text })} placeholder={placeholder} training={ins.draft ?? undefined} />
    </div>
  )
}

// What a course needs first (other courses), or a module or lesson (what comes before it in its course): an ordered list and a select to add.
function Requires({ id, draft, ins, requires, what }: { id: string; draft: Draft; ins: Instructor; requires: string[]; what: string }) {
  const choices = requireChoices(draft, id)
  const name = (rid: string) => choices.find(c => c.id === rid)?.label ?? rid
  const rest = choices.filter(c => !requires.includes(c.id))
  return (
    <div className="instField">
      <span className="instLabel">Requires</span>
      <RefList
        ownerId={id} ids={requires} label={`What ${what} requires`} ins={ins} nameOf={name}
        removeLabel={n => `Stop requiring ${n}`} onRemove={rid => ins.setRequires(id, requires.filter(x => x !== rid))}
      />
      {requires.length === 0 && <p className="instNote">Nothing: it can be started at once.</p>}
      <select className="instSelect" aria-label={`Add something ${what} requires`} value="" disabled={rest.length === 0 || requires.length >= LIMITS.requires} onChange={e => { if (e.target.value) ins.setRequires(id, [...requires, e.target.value]) }}>
        <option value="">{rest.length === 0 ? (choices.length === 0 ? 'Nothing comes before it' : 'Everything is in') : 'Add…'}</option>
        {rest.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </div>
  )
}

// A number field (the wait in hours, the questions a sitting draws), kept in bounds.
function NumberField({ label, value, max, suffix, note, onChange }: { label: string; value: number; max: number; suffix: string; note?: string; onChange: (n: number) => void }) {
  return (
    <label className="instField instNumber">
      <span className="instLabel">{label}</span>
      <span className="instNumberRow">
        <input className="instInput instInput--short" type="number" min={0} max={max} aria-label={label} value={value} onChange={e => onChange(Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))))} />
        <span>{suffix}</span>
      </span>
      {note && <span className="instNote">{note}</span>}
    </label>
  )
}

// What each question of a bank or of an article's exercises covers: where it was written, unless tagged with articles, lessons or modules of
// its course (a wrong answer flags what it covers for review).
function Covers({ ownerId, text, courseId, draft, ins }: { ownerId: string; text: string; courseId: string; draft: Draft; ins: Instructor }) {
  const course = draft.courses.find(c => c.id === courseId)
  if (!course) return null
  const questions = questionsOf(ownerId, text)
  const choices = coverChoices(course)
  const name = (id: string) => choices.find(c => c.id === id)?.label ?? id
  const home = homeOf(draft, ownerId)
  return (
    <div className="instField">
      <span className="instLabel">What each question covers</span>
      <p className="instNote">A question covers {home ? <b>{home}</b> : 'where it was written'} unless it is tagged. New questions are listed once saved.</p>
      {questions.length > 0 && (
        <ul className="instCovers" aria-label="What each question covers">
          {questions.map(q => {
            const tagged = course.covers[q.key] ?? []
            const rest = choices.filter(c => !tagged.includes(c.id))
            return (
              <li key={q.key} className="instCover">
                <span className="instCoverQ" title={q.prompt}>{q.prompt || q.id}</span>
                <span className="instChips">
                  {tagged.length === 0 && <span className="instChip instChip--home">{home || 'Its home'}</span>}
                  {tagged.map(t => (
                    <span key={t} className="instChip">
                      {name(t)}
                      <button type="button" className="instIconBtn" aria-label={`Take ${name(t)} off ${q.prompt || q.id}`} title="Take this tag off" onClick={() => ins.setCovers(courseId, q.key, tagged.filter(x => x !== t))}><CloseIcon size={12} /></button>
                    </span>
                  ))}
                </span>
                <select className="instSelect" aria-label={`Tag ${q.prompt || q.id}`} value="" disabled={rest.length === 0} onChange={e => { if (e.target.value) ins.setCovers(courseId, q.key, [...tagged, e.target.value]) }}>
                  <option value="">Tag…</option>
                  {rest.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const bankSize = (text: string) => parseCached(text).blocks.filter(b => b.kind === 'question' || b.kind === 'pullin').length

// A practice's checks: what Learning checks on the course project, each in words under its row.
function Checks({ practice, ins }: { practice: TrainingPractice; ins: Instructor }) {
  return (
    <div className="instField">
      <span className="instLabel">Checks on the course project</span>
      {practice.checks.length === 0 && <p className="instNote">No checks yet: add what Learning should find on the project.</p>}
      <ul className="instChecksList" aria-label="Checks on the course project">
        {practice.checks.map((c, i) => {
          const n = i + 1
          return (
            <li key={c.id} className="instCheckRow">
              <span className="instCheckFields">
                <select className="instSelect" aria-label={`Check ${n}: area`} value={c.area} onChange={e => ins.patchCheck(practice.id, c.id, { area: e.target.value as PracticeArea }, true)}>
                  {PRACTICE_AREAS.map(a => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
                </select>
                <input className="instInput instInput--short" type="number" min={1} aria-label={`Check ${n}: at least`} value={c.count} onChange={e => ins.patchCheck(practice.id, c.id, { count: Number(e.target.value) || 1 })} />
                <select className="instSelect" aria-label={`Check ${n}: what`} value={c.what} onChange={e => ins.patchCheck(practice.id, c.id, { what: e.target.value }, true)}>
                  {PRACTICE_WHAT[c.area].map(w => <option key={w} value={w}>{whatLabel(w)}</option>)}
                </select>
                {WITHIN_LABEL[c.area] && (
                  <input className="instInput" aria-label={`Check ${n}: ${WITHIN_LABEL[c.area].toLowerCase()}`} placeholder={`${WITHIN_LABEL[c.area]} (anywhere when empty)`} maxLength={FIELD_MAX.within} value={c.within} onChange={e => ins.patchCheck(practice.id, c.id, { within: e.target.value })} />
                )}
                {(c.area === 'world' || c.what === 'keyword') && (
                  <input
                    className="instInput" aria-label={`Check ${n}: ${c.area === 'world' ? 'fields filled' : 'keywords'}`} placeholder={c.area === 'world' ? 'Fields filled, with commas (Goal, Fear)' : 'Keywords, with commas'}
                    defaultValue={c.fields.join(', ')} onBlur={e => ins.patchCheck(practice.id, c.id, { fields: e.target.value.split(',') }, true)}
                  />
                )}
                <button type="button" className="instIconBtn" aria-label={`Remove check ${n}`} title={`Remove check ${n}`} onClick={() => ins.removeCheck(practice.id, c.id)}><TrashIcon size={14} /></button>
              </span>
              <span className="instNote">{describeCheck(c)}</span>
            </li>
          )
        })}
      </ul>
      <button type="button" className="instIconBtn instAddCheck" aria-label="Add a check" title={practice.checks.length >= LIMITS.checks ? `At most ${LIMITS.checks} checks` : 'Add a check'} disabled={practice.checks.length >= LIMITS.checks} onClick={() => ins.addCheck(practice.id)}><PlusIcon size={14} /> Add a check</button>
    </div>
  )
}

// A quiz's, test's or exam's pass mark, by steps of 1 (Shift: 10).
function PassMark({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const step = (dir: -1 | 1, big: boolean) => onChange(Math.max(0, Math.min(100, value + dir * (big ? 10 : 1))))
  return (
    <div className="instStep" role="group" aria-label="Pass mark">
      <span className="instLabel">Pass mark</span>
      <button type="button" className="instIconBtn" aria-label="Lower Pass mark" title="Lower (Shift: by 10)" disabled={value <= 0} onClick={e => step(-1, e.shiftKey)}><ChevronLeftIcon size={14} /></button>
      <span className="instStepValue" aria-live="polite">{value}%</span>
      <button type="button" className="instIconBtn" aria-label="Raise Pass mark" title="Raise (Shift: by 10)" disabled={value >= 100} onClick={e => step(1, e.shiftKey)}><ChevronRightIcon size={14} /></button>
    </div>
  )
}

function CurriculumCourses({ curriculum, draft, ins }: { curriculum: TrainingCurriculum; draft: Draft; ins: Instructor }) {
  const name = (id: string) => labelOf('course', draft.courses.find(c => c.id === id)?.title ?? '')
  const rest = draft.courses.filter(c => !curriculum.courseIds.includes(c.id))
  return (
    <div className="instField">
      <span className="instLabel">Courses it collects, in order</span>
      <RefList
        ownerId={curriculum.id} ids={curriculum.courseIds} label={`Courses of ${labelOf('curriculum', curriculum.title)}`} ins={ins} nameOf={name}
        removeLabel={n => `Take ${n} out of this curriculum`} onRemove={id => ins.setMembership(id, curriculum.id, false)}
      />
      {curriculum.courseIds.length === 0 && <p className="instNote">No courses yet.</p>}
      <select className="instSelect" aria-label="Add a course to this curriculum" value="" disabled={rest.length === 0} onChange={e => { if (e.target.value) ins.setMembership(e.target.value, curriculum.id, true) }}>
        <option value="">{rest.length === 0 ? 'Every course is in' : 'Add a course…'}</option>
        {rest.map(c => <option key={c.id} value={c.id}>{labelOf('course', c.title)}</option>)}
      </select>
    </div>
  )
}

function Membership({ course, draft, ins }: { course: TrainingCourse; draft: Draft; ins: Instructor }) {
  if (draft.curricula.length === 0) return null
  return (
    <fieldset className="instField instChecks">
      <legend className="instLabel">In these curricula</legend>
      {draft.curricula.map(c => (
        <label key={c.id} className="instCheck">
          <input type="checkbox" checked={c.courseIds.includes(course.id)} onChange={e => ins.setMembership(course.id, c.id, e.target.checked)} />
          <span>{labelOf('curriculum', c.title)}</span>
        </label>
      ))}
    </fieldset>
  )
}

// What changes when something is moved or deleted that others name.
const HINT: Partial<Record<Kind, string>> = {
  course: 'It is taken out of every curriculum that collects it, and courses that require it stop requiring it.',
  module: 'What required it, and question tags naming it or what is in it, stop naming them.',
  lesson: 'What required it, and question tags naming it or what is in it, stop naming them.',
  article: 'Its exercises and practice go with it; question tags naming it are taken off.',
}

// The open item: its fields, what it holds, what can be added inside it, where it can go and Delete.
export function InstructorEditor({ draft, ins, id, focusTitle, onAdded, onRemoved }: {
  draft: Draft
  ins: Instructor
  id: string
  // Put the cursor in the title (the item was just made).
  focusTitle: boolean
  onAdded: (id: string) => void
  onRemoved: (parentId: string | null) => void
}) {
  const found = find(draft, id)
  const [confirming, setConfirming] = useState(false)
  const title = useRef<HTMLInputElement>(null)
  useEffect(() => { setConfirming(false) }, [id])
  useEffect(() => { if (focusTitle) { title.current?.focus(); title.current?.select() } }, [id, focusTitle])
  if (!found) return null

  const kind = found.kind
  const item = found.item as Item
  const Icon = KIND_ICON[kind]
  const label = labelOf(kind, item.title)
  const kids = CHILD_KINDS[kind] ?? []
  const parent = found.parentId
  const choices = parentChoices(draft, id)
  const courseId = found.courseId
  const typed = found.item as unknown as Record<string, unknown>
  const titled = kind !== 'exercises' && kind !== 'practice'

  function add(child: Kind) {
    const made = ins.add(child, id)
    if (made) onAdded(made)
  }
  function remove() {
    ins.remove(id)
    onRemoved(parent ?? null)
  }

  return (
    <section className="instEditor" aria-label={`${KIND_LABEL[kind]} editor`}>
      <header className="instEdHead">
        <span className="instKind"><Icon size={16} /> {KIND_LABEL[kind]}</span>
        <span className="instTools">
          {kids.map(k => {
            const why = canAdd(draft, k, id)
            const KidIcon = KIND_ICON[k]
            const noun = KIND_LABEL[k].toLowerCase()
            const text = `Add ${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`
            return <button key={k} type="button" className="instIconBtn" aria-label={text} title={why ?? text} disabled={!!why} onClick={() => add(k)}><KidIcon size={18} /><PlusIcon size={10} /></button>
          })}
          {confirming
            ? (
              <span className="instConfirm" role="group" aria-label={`Delete ${label}?`}>
                <span>Delete {label}{kind === 'curriculum' ? ' (its courses stay)' : kind === 'practice' ? ' and its checks' : ' and what is in it'}?</span>
                <button type="button" className="instIconBtn" aria-label="Confirm delete" title="Confirm delete" onClick={remove}><CheckIcon size={16} /></button>
                <button type="button" className="instIconBtn" aria-label="Cancel delete" title="Cancel" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
              </span>
            )
            : kind !== 'exercises' && <button type="button" className="instIconBtn" aria-label={`Delete ${label}`} title={`Delete ${label}`} onClick={() => (isBlank(draft, id) ? remove() : setConfirming(true))}><TrashIcon size={18} /></button>}
        </span>
      </header>

      {titled && (
        <>
          <label className="instField">
            <span className="instLabel">Title</span>
            <input ref={title} className="instInput" aria-label="Title" maxLength={FIELD_MAX.title} value={item.title} aria-invalid={item.title.trim() === ''} onChange={e => ins.edit(id, { title: e.target.value })} />
            {ins.faultOf(id) && <span className="instFault" role="note">{ins.faultOf(id)}</span>}
          </label>
          <div className="instField">
            <span className="instLabel">Description</span>
            <MarkupEditor label="Description" baseLevel={3} rows={3} maxLength={FIELD_MAX.description} value={item.description} onChange={description => ins.edit(id, { description })} training={ins.draft ?? undefined} />
          </div>
        </>
      )}

      {kind === 'curriculum' && (
        <>
          <div className="instField"><span className="instLabel">Colour</span><HueField label="Curriculum colour" hue={typed.hue as number | null} parentHue={null} onChange={h => ins.edit(id, { hue: h }, true)} /></div>
          <label className="instField">
            <span className="instLabel">Service</span>
            <select className="instSelect" aria-label="Service" value={(typed.service as CurriculumService | undefined) ?? 'user'} onChange={e => ins.edit(id, { service: e.target.value as CurriculumService }, true)}>
              <option value="user">User training: every plan</option>
              <option value="writer">Writer: the Writer and Both plans</option>
              <option value="reader">Reader: the Reader and Both plans</option>
            </select>
          </label>
          <CurriculumCourses curriculum={found.item as unknown as TrainingCurriculum} draft={draft} ins={ins} />
        </>
      )}
      {kind === 'course' && (
        <>
          <div className="instField"><span className="instLabel">Colour</span><HueField label="Course colour" hue={typed.hue as number | null} parentHue={inheritedHue(draft, id)} onChange={h => ins.edit(id, { hue: h }, true)} /></div>
          <Membership course={found.item as unknown as TrainingCourse} draft={draft} ins={ins} />
          <Requires id={id} draft={draft} ins={ins} requires={typed.requires as string[]} what={label} />
          <NumberField
            label="Wait after a failed test or exam" value={typed.waitHours as number} max={WAIT_MAX} suffix="hours"
            note="0: the next try opens at once. Quizzes always open again at once." onChange={waitHours => ins.edit(id, { waitHours })}
          />
          <fieldset className="instField instChecks">
            <legend className="instLabel">Needed for these staff roles</legend>
            {ROLES.map(role => {
              const roles = (typed.roles as StaffRole[] | undefined) ?? []
              return (
                <label key={role} className="instCheck">
                  <input type="checkbox" checked={roles.includes(role)} onChange={e => ins.edit(id, { roles: e.target.checked ? [...roles, role] : roles.filter(r => r !== role) }, true)} />
                  <span>{ROLE_WORD[role]}</span>
                </label>
              )
            })}
            <span className="instNote">Being made one of these roles on the Office roster needs this course complete.</span>
          </fieldset>
          <NumberField
            label="Recertify after" value={(typed.recertifyMonths as number | undefined) ?? 0} max={60} suffix="months"
            note="Only a role’s course: 0, it lasts; past it, the holder passes the post-test again to keep the role." onChange={recertifyMonths => ins.edit(id, { recertifyMonths })}
          />
        </>
      )}
      {kind === 'module' && <Requires id={id} draft={draft} ins={ins} requires={typed.requires as string[]} what={label} />}
      {kind === 'lesson' && (
        <>
          <MarkupField id={id} label="Introduction" value={typed.intro as string} field="intro" rows={8} ins={ins} />
          <Requires id={id} draft={draft} ins={ins} requires={typed.requires as string[]} what={label} />
        </>
      )}
      {kind === 'article' && <MarkupField id={id} label="Reading" value={typed.body as string} field="body" rows={14} ins={ins} />}
      {kind === 'exercises' && courseId && (
        <>
          <p className="instNote">The questions that check {homeOf(draft, id) || 'the article'}: a learner answers them on the article. A bank can pull them in.</p>
          <MarkupField id={id} label="Questions" value={typed.text as string} field="text" rows={12} ins={ins} placeholder={'???? A question\n? Type it here\n! An accepted answer'} />
          <Covers ownerId={id} text={typed.text as string} courseId={courseId} draft={draft} ins={ins} />
        </>
      )}
      {kind === 'practice' && (
        <>
          <p className="instNote">What to do on the course project to apply {homeOf(draft, id) || 'the article'}; the project gathers every article’s practice.</p>
          <MarkupField id={id} label="The task" value={typed.text as string} field="text" rows={5} ins={ins} />
          <Checks practice={found.item as unknown as TrainingPractice} ins={ins} />
        </>
      )}
      {(kind === 'quiz' || kind === 'test' || kind === 'exam') && courseId && (
        <>
          <PassMark value={typed.passMark as number} onChange={passMark => ins.edit(id, { passMark })} />
          {kind === 'exam'
            ? <p className="instNote">The exam is taken as the pre-test and the post-test; each sitting draws at least one question an article from its test bank. The pass mark is the post-test’s.</p>
            : (
              <NumberField
                label="Questions a sitting draws" value={typed.draw as number} max={500} suffix={`of ${bankSize(typed.text as string)} in the bank`}
                note="0: every question, shuffled." onChange={draw => ins.edit(id, { draw })}
              />
            )}
          <MarkupField
            id={id} label={kind === 'exam' ? 'Test bank' : 'Question bank'} value={(typed.text as string | undefined) ?? ''} field="text" rows={14} ins={ins}
            placeholder={'???? A question\n?! The right choice\n?? A wrong choice'}
          />
          <Covers ownerId={id} text={(typed.text as string | undefined) ?? ''} courseId={courseId} draft={draft} ins={ins} />
        </>
      )}
      {kind === 'project' && <p className="instNote">The project gathers every article’s practice. A writing course’s project is a Writer project of this title, made when a learner enrols.</p>}

      {choices.length > 0 && (
        <div className="instField">
          <span className="instLabel">Move to</span>
          <select className="instSelect" aria-label="Move to" value="" onChange={e => { if (e.target.value) ins.moveTo(id, e.target.value) }}>
            <option value="">Move to…</option>
            {choices.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
      )}
      {HINT[kind] && <p className="instHint">{HINT[kind]}</p>}
    </section>
  )
}
