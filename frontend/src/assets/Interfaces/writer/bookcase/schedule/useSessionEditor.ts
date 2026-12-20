import { useState } from 'react'
import type { PlanItem, Shift } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import { diffPatch, editShift, type EditScope } from '../../../../../lib/shiftEdit'
import { newId } from '../../schedule/ids'
import type { PlanDesk, Session } from './usePlanDesk'

// The session being made or changed in the Schedule. Every change is put in the plan as it is made, worked out again from the session as it was (`orig`), so
// the days it is for can be chosen after a field, and one split into "this and following" is never split twice (`tailId` is the second part's id).

interface Editing { ownerId: string; orig: Shift; base: Shift; draft: Shift; occurrence: string; isNew: boolean; scope: EditScope; tailId: string }

export interface SessionEditor {
  editing: Editing | null
  open: (session: Session) => void
  create: (ownerId: string, date: string) => void
  change: (patch: Partial<Shift>) => void
  setScope: (scope: EditScope) => void
  // A new session is given to another project.
  give: (ownerId: string) => void
  setItems: (items: PlanItem[]) => void
  remove: () => void
  close: () => void
  // A session dragged to another day (that one alone, when it comes round).
  move: (session: Session, date: string) => void
}

const EVENING = { startSlot: 114, endSlot: 126 } // 7 to 9 in the evening

export function useSessionEditor(desk: PlanDesk): SessionEditor {
  const [editing, setEditing] = useState<Editing | null>(null)
  const setShifts = (ownerId: string, change: (shifts: Shift[]) => Shift[], items?: (items: PlanItem[]) => PlanItem[]) => {
    const o = desk.owner(ownerId)
    if (o) o.setPlanner({ ...o.planner, shifts: change(o.planner.shifts), ...(items ? { items: items(o.planner.items) } : {}) })
  }
  const letGo = (shiftId: string) => (items: PlanItem[]) => items.map(i => (i.shiftId === shiftId ? { ...i, shiftId: null } : i))

  const apply = (e: Editing, alsoGone: string | null = null) => {
    let out: Shift[] = [e.draft]
    if (e.orig.recurrence) {
      out = editShift(e.orig, e.occurrence, diffPatch(e.base, e.draft), e.scope, () => e.tailId)
      // How it comes round and its pauses are the pattern's: they go to all the days chosen (one day's own change is only a title and a time).
      if (e.scope !== 'this') {
        const i = e.scope === 'following' ? out.length - 1 : 0
        out[i] = { ...out[i], pauses: e.draft.pauses, recurrence: e.draft.recurrence ? { ...e.draft.recurrence, anchor: out[i].recurrence?.anchor ?? e.draft.recurrence.anchor } : null }
      }
    }
    setShifts(e.ownerId, shifts => [...shifts.filter(x => x.id !== e.orig.id && x.id !== e.tailId && x.id !== alsoGone), ...out])
  }
  const edit = (next: Editing) => { setEditing(next); apply(next) }
  // A session never given a name is taken away again when the panel closes.
  const blank = editing?.isNew && !editing.draft.title.trim() ? editing : null
  const close = () => {
    if (blank) setShifts(blank.ownerId, shifts => shifts.filter(x => x.id !== blank.orig.id), letGo(blank.orig.id))
    setEditing(null)
  }

  return {
    editing,
    close,
    open: s => {
      const shift = desk.owner(s.ownerId)?.planner.shifts.find(x => x.id === s.shiftId)
      if (!shift) return
      close()
      desk.loadTicks(s.ownerId, s.date)
      const base: Shift = { ...shift, date: s.date, startSlot: s.startSlot, endSlot: s.endSlot, title: s.title }
      setEditing({ ownerId: s.ownerId, orig: shift, base, draft: base, occurrence: s.date, isNew: false, scope: 'this', tailId: newId('shift') })
    },
    create: (ownerId, date) => {
      // (One change to a plan at a time: the unnamed one goes with the new one's coming when both are in the same plan.)
      if (blank && blank.ownerId !== ownerId) close()
      const shift: Shift = { id: newId('shift'), title: '', facet: 'draft', date, ...EVENING, targetNodeId: null, targetTree: null, target: null, recurrence: null, pauses: [], skipped: [], overrides: {} }
      const next: Editing = { ownerId, orig: shift, base: shift, draft: shift, occurrence: date, isNew: true, scope: 'all', tailId: newId('shift') }
      setEditing(next)
      apply(next, blank?.orig.id ?? null)
    },
    change: patch => {
      if (!editing) return
      const draft = { ...editing.draft, ...patch }
      // A pattern never starts after the day it is set on.
      if (patch.date && draft.recurrence && !editing.orig.recurrence && draft.recurrence.anchor > patch.date) draft.recurrence = { ...draft.recurrence, anchor: patch.date }
      edit({ ...editing, draft })
    },
    setScope: scope => { if (editing) edit({ ...editing, scope }) },
    give: ownerId => {
      if (!editing?.isNew || ownerId === editing.ownerId) return
      setShifts(editing.ownerId, shifts => shifts.filter(x => x.id !== editing.orig.id), letGo(editing.orig.id))
      edit({ ...editing, ownerId, draft: { ...editing.draft, targetNodeId: null, targetTree: null } })
    },
    setItems: items => { const o = editing && desk.owner(editing.ownerId); if (o) o.setPlanner({ ...o.planner, items }) },
    remove: () => {
      if (!editing) return
      const { ownerId, orig, occurrence, scope, tailId, isNew } = editing
      const whole = isNew || !orig.recurrence || scope === 'all' || (scope === 'following' && occurrence <= orig.recurrence.anchor)
      // What the panel did to the pattern is put back first: what goes is the session as it was.
      if (whole) setShifts(ownerId, shifts => shifts.filter(x => x.id !== orig.id && x.id !== tailId), letGo(orig.id))
      else {
        const left: Shift = scope === 'this' ? { ...orig, skipped: [...orig.skipped, occurrence] } : { ...orig, recurrence: { ...orig.recurrence!, until: addDays(occurrence, -1) } }
        setShifts(ownerId, shifts => [...shifts.filter(x => x.id !== orig.id && x.id !== tailId), left])
      }
      setEditing(null)
    },
    move: (s, date) => {
      if (date === s.date) return
      const shift = desk.owner(s.ownerId)?.planner.shifts.find(x => x.id === s.shiftId)
      if (!shift) return
      setShifts(s.ownerId, shifts => [...shifts.filter(x => x.id !== shift.id), ...editShift(shift, s.date, { date }, 'this', () => newId('shift'))])
      if (editing?.orig.id === shift.id) setEditing(null)
    },
  }
}
