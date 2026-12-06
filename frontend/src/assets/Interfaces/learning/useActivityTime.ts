import { useEffect } from 'react'
import type { TrainingTimeWhere } from '../../../api/types'
import { noteTime } from './learningStore'

// Learning time (LUI L6): while a course is open on a Learning page (`learning`), or its project is open in the Writer (`writer`), activity in
// the page (a click or tap, a key, the wheel, scrolling, typing) counts the 10-minute slot it falls in for that course. Opening it counts too.
// Only what happens in the page itself (its `main`) counts, not the side panels or the header over it. `courseId` null: nothing is counted.

const EVENTS = ['pointerdown', 'keydown', 'wheel', 'input', 'scroll'] as const
const inPage = (e: Event): boolean => e.target instanceof Element && e.target.closest('main') !== null

export function useActivityTime(courseId: string | null, where: TrainingTimeWhere): void {
  useEffect(() => {
    if (!courseId) return
    const note = (e: Event) => { if (inPage(e)) void noteTime(courseId, where) }
    void noteTime(courseId, where)
    const options = { capture: true, passive: true }
    for (const name of EVENTS) document.addEventListener(name, note, options)
    return () => { for (const name of EVENTS) document.removeEventListener(name, note, options) }
  }, [courseId, where])
}

// While a check is being taken (its sitting open, not yet submitted), every minute counts, whether or not anything is clicked.
export function useCheckTime(courseId: string | null, open: boolean): void {
  useEffect(() => {
    if (!courseId || !open) return
    void noteTime(courseId, 'learning')
    const every = setInterval(() => { void noteTime(courseId, 'learning') }, 60_000)
    return () => clearInterval(every)
  }, [courseId, open])
}
