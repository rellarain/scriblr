import { useSyncExternalStore } from 'react'
import { api } from '../api/client'
import type { NewNotice, NoticeKind, NoticeOpen } from './notices'

// The user's notifications (UUI U4), read as the app starts and every minute, shared by the header card (the unread count) and Dashboard ›
// Notifications. The backend keeps them (notifications.json) and works out the feedback ones itself; the app posts the schedule and goal ones
// (notices.ts), each once: a key posted this session is not sent again.

export interface Notice { id: string; key: string; kind: NoticeKind; text: string; at: string; open: NoticeOpen; read: boolean; dismissed: boolean }
export type NoticeKinds = Record<NoticeKind, boolean>
export interface NotificationsView { items: Notice[]; unread: number; kinds: NoticeKinds }

export const KIND_LABEL: Record<NoticeKind, string> = { feedback: 'Feedback', schedule: 'Schedule', requests: 'Requests', goals: 'Goals and streaks' }
export const KIND_SETTING: Record<NoticeKind, string> = {
  feedback: 'Feedback replies', schedule: 'Schedule reminders', requests: 'Requests and answers', goals: 'Goals and streaks',
}
export const NOTICE_KINDS: NoticeKind[] = ['feedback', 'schedule', 'requests', 'goals']

interface Data { status: 'idle' | 'loading' | 'ready' | 'error'; view: NotificationsView | null; error: string | null }
const EMPTY: Data = { status: 'idle', view: null, error: null }
let data: Data = EMPTY
let posted = new Set<string>()
const listeners = new Set<() => void>()
const set = (next: Partial<Data>) => {
  data = { ...data, ...next }
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export const useNotifications = (): Data => useSyncExternalStore(subscribe, () => data, () => data)
export const notificationsSnapshot = (): Data => data

async function run(call: () => Promise<NotificationsView>, fallback: string): Promise<string | null> {
  try {
    const view = await call()
    if (!view || !Array.isArray(view.items) || !view.kinds) throw new Error(fallback) // an older backend, or a stand-in without the route
    set({ status: 'ready', view, error: null })
    return null
  } catch (err) {
    const why = message(err, fallback)
    set({ status: data.view ? 'ready' : 'error', error: why })
    return why
  }
}

export const loadNotifications = () => run(() => api.get<NotificationsView>('/notifications'), 'The notifications could not be read.')
export const markNotice = (id: string, change: { read?: boolean; dismissed?: boolean }) =>
  run(() => api.put<NotificationsView>(`/notifications/${encodeURIComponent(id)}`, change), 'The notification could not be changed.')
export const markAllRead = (kind: NoticeKind | null = null) => run(() => api.post<NotificationsView>('/notifications/read', { kind }), 'The notifications could not be marked read.')
export const setNoticeKinds = (kinds: NoticeKinds) => run(() => api.put<NotificationsView>('/notifications/kinds', kinds), 'The kinds could not be saved.')

// Post the notices worked out here that were not posted yet this session (the backend keeps each once by its key in any case).
export async function postNotices(notices: NewNotice[]): Promise<void> {
  const fresh = notices.filter(n => !posted.has(n.key)).slice(0, 50)
  if (fresh.length === 0) return
  for (const n of fresh) posted.add(n.key)
  const why = await run(() => api.post<NotificationsView>('/notifications', fresh), 'The notifications could not be saved.')
  if (why) for (const n of fresh) posted.delete(n.key)
}

// For tests: forget everything (test/setup.ts calls it after each test).
export function __resetNotificationsForTests(): void {
  data = EMPTY
  posted = new Set()
  for (const l of listeners) l()
}
