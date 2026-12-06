import { useEffect, useMemo, useRef, useState } from 'react'
import { saveTrainingContent } from '../../../../api/trainingApi'
import { getStaffState } from '../../../../feedback/staffStore'
import { combineCountdown, combineSaveStatus, useAutosave } from '../../../../lib/useAutosave'
import { adoptLearning, loadLearning, useLearning } from '../../learning/learningStore'
import * as model from './instructorModel'
import type { PracticeCheck } from '../../../../api/types'
import type { Draft, Fault, Fields, Kind, MakeRandom } from './instructorModel'

// The Instructor console's state: the Learning courses as a draft of its own (copied from the store once it has loaded: the server trims what it saves,
// and what Training does meanwhile -- an enrolment -- replaces the store's courses, neither of which must reach what is being typed), edits that
// save the way the Writer's do (lib/useAutosave.ts: the Save button, and autosave when the user has turned it on), and the operations of
// instructorModel.ts. A save the server would refuse (a blank title) is not sent: it fails with the reason, which rings the Save button. What the
// server answers with is handed to the Training store, so a Training page that is open shows the new courses at once.
export function useInstructor(random: MakeRandom = Math.random) {
  const data = useLearning()
  const [draft, setDraft] = useState<Draft | null>(null)
  const ref = useRef<Draft | null>(null)

  useEffect(() => { void loadLearning() }, [])
  useEffect(() => {
    if (ref.current === null && data.status === 'ready' && data.training) {
      ref.current = model.draftOf(data.training.content)
      setDraft(ref.current)
    }
  }, [data.status, data.training])

  const faults: Fault[] = useMemo(() => (draft ? model.faults(draft) : []), [draft])

  const autosave = useAutosave<Draft>({
    save: async value => {
      const problems = model.faults(value)
      if (problems.length > 0) throw new Error(`Cannot save yet: ${problems[0].message}${problems.length > 1 ? ` (and ${problems.length - 1} more)` : ''}`)
      // every bank's and every article's exercises' questions get their permanent ids as it is saved, and the editors show them
      const ided = model.withQuestionIds(value)
      if (ided !== value && ref.current === value) {
        ref.current = ided
        setDraft(ided)
      }
      adoptLearning(await saveTrainingContent(ided, getStaffState().adminId))
    },
  })

  // Take a changed draft: a text edit waits like typing, a structural one is kept waiting too and goes with the next save.
  function commit(next: Draft, immediate: boolean) {
    if (next === ref.current) return
    ref.current = next
    setDraft(next)
    if (immediate) void autosave.saveNow(next)
    else autosave.schedule(next)
  }
  const current = () => ref.current as Draft

  return {
    status: data.status === 'idle' ? 'loading' as const : data.status === 'ready' && draft === null ? 'loading' as const : data.status,
    loadError: data.error,
    reload: () => { void loadLearning(true) },
    draft,
    faults,
    faultOf: (id: string) => faults.find(f => f.id === id)?.message,

    // A new item inside `parentId`; the new id (null when a cap stops it).
    add(kind: Kind, parentId: string | null): string | null {
      const r = model.add(current(), kind, parentId, random)
      if (r.id) commit(r.draft, true)
      return r.id
    },
    // A change of one thing's fields. Typing (a title, a description, the material, a pass mark) waits; a choice (a colour) is a structural edit.
    edit(id: string, fields: Partial<Fields>, immediate = false) { commit(model.patch(current(), id, fields), immediate) },
    remove(id: string) { commit(model.remove(current(), id), true) },
    move(id: string, beforeId: string | null) { commit(model.moveItem(current(), id, beforeId), true) },
    nudge(id: string, dir: -1 | 1) { commit(model.nudgeItem(current(), id, dir), true) },
    moveTo(id: string, parentId: string) { commit(model.moveTo(current(), id, parentId), true) },
    setMembership(courseId: string, curriculumId: string, on: boolean) { commit(model.setMembership(current(), courseId, curriculumId, on), true) },
    reorderRefs(ownerId: string, refId: string, beforeId: string | null) { commit(model.reorderRefs(current(), ownerId, refId, beforeId), true) },
    nudgeRef(ownerId: string, refId: string, dir: -1 | 1) { commit(model.nudgeRef(current(), ownerId, refId, dir), true) },
    setRequires(id: string, ids: string[]) { commit(model.setRequires(current(), id, ids), true) },
    setCovers(courseId: string, key: string, items: string[]) { commit(model.setCovers(current(), courseId, key, items), true) },
    addCheck(practiceId: string) { commit(model.addCheck(current(), practiceId), true) },
    // A check's count or text waits like typing; a choice (its area, what it counts) is saved with the next structural edit.
    patchCheck(practiceId: string, checkId: string, fields: Partial<Omit<PracticeCheck, 'id'>>, immediate = false) { commit(model.patchCheck(current(), practiceId, checkId, fields), immediate) },
    removeCheck(practiceId: string, checkId: string) { commit(model.removeCheck(current(), practiceId, checkId), true) },

    saveStatus: combineSaveStatus(autosave),
    saveCountdown: combineCountdown(autosave),
    saveNow: autosave.flush,
  }
}

export type Instructor = ReturnType<typeof useInstructor>
