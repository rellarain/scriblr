import { useCallback, useEffect, useRef, useState } from 'react'
import { getDesk, patchDesk } from '../../../../api/deskApi'
import type { DeskState, StoppedAt } from '../../../../api/types'

// Where the writing stopped (the Writer as a desk, D2), kept in the project's file so that it follows the project: the text the caret was in and how
// far into it. Read once as the project opens; told of the caret as it moves, and sent after it has rested a while and when the desk is left (the
// project closed, the Writer left, the window closed). With it is kept the line the writer leaves for next time (`next`, D5), sent a moment after it is typed.

export const PLACE_REST_MS = 4000
const NEXT_REST_MS = 700

export function useStoppedAt(projectId: string, on: boolean) {
  const [read, setRead] = useState<{ projectId: string; desk: DeskState | null } | null>(null)
  useEffect(() => {
    if (!on) return undefined
    let gone = false
    // (A project whose place cannot be read opens as it always did.)
    getDesk(projectId).then(desk => { if (!gone) setRead({ projectId, desk }) }, () => { if (!gone) setRead({ projectId, desk: null }) })
    return () => { gone = true }
  }, [projectId, on])

  const waiting = useRef<{ nodeId: string | null; offset: number } | null>(null)
  const sent = useRef('')
  // The place as it was last sent (the Project tab says where the writing stopped while the project is open).
  const [latest, setLatest] = useState<{ projectId: string; at: StoppedAt } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const send = useCallback(() => {
    clearTimeout(timer.current)
    const at = waiting.current
    waiting.current = null
    if (!at) return
    const said = `${at.nodeId ?? ''}\n${at.offset}`
    if (said === sent.current) return
    sent.current = said
    setLatest({ projectId, at: { nodeId: at.nodeId, offset: at.offset, at: new Date().toISOString() } })
    patchDesk(projectId, { stoppedAt: at }).catch(() => { if (sent.current === said) sent.current = '' })
  }, [projectId])
  // The caret is in the text of `nodeId` (none: the project's own), `offset` characters in.
  const note = useCallback((nodeId: string | null, offset: number) => {
    waiting.current = { nodeId, offset }
    clearTimeout(timer.current)
    timer.current = setTimeout(send, PLACE_REST_MS)
  }, [send])
  // The line for next time, as it is typed.
  const [typed, setTyped] = useState<{ projectId: string; text: string } | null>(null)
  const nextWaiting = useRef<string | null>(null)
  const nextTimer = useRef<ReturnType<typeof setTimeout>>()
  const sendNext = useCallback(() => {
    clearTimeout(nextTimer.current)
    const text = nextWaiting.current
    nextWaiting.current = null
    if (text !== null) patchDesk(projectId, { next: text }).catch(() => {})
  }, [projectId])
  const setNext = useCallback((text: string) => {
    setTyped({ projectId, text })
    nextWaiting.current = text
    clearTimeout(nextTimer.current)
    nextTimer.current = setTimeout(sendNext, NEXT_REST_MS)
  }, [projectId, sendNext])
  useEffect(() => {
    if (!on) return undefined
    const leave = () => { send(); sendNext() }
    window.addEventListener('pagehide', leave)
    return () => { window.removeEventListener('pagehide', leave); leave() }
  }, [on, send, sendNext])

  const mine = read?.projectId === projectId ? read : null
  const stoppedAt: StoppedAt | null = (latest?.projectId === projectId ? latest.at : null) ?? mine?.desk?.stoppedAt ?? null
  return { loaded: mine !== null, stoppedAt, next: typed?.projectId === projectId ? typed.text : mine?.desk?.next ?? '', setNext, note }
}
