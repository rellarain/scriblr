import type { Notice, NoticeKinds, NotificationsView } from '../notifications/notificationStore'

// The pretend notifications (UUI U4) the design system and tests read: one or two of each kind, the newest unread.
export interface MockNotices { items: Notice[]; kinds: NoticeKinds }

const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString()
const notice = (id: string, kind: Notice['kind'], text: string, hoursAgo: number, read: boolean, open: Notice['open']): Notice =>
  ({ id, key: `${kind}:${id}`, kind, text, at: at(hoursAgo), open, read, dismissed: false })

export function mockNotices(): MockNotices {
  return {
    kinds: { feedback: true, schedule: true, requests: true, goals: true },
    items: [
      notice('n1', 'schedule', 'Draft session “Chapter 12” starts at 1:45 PM.', 0.2, false, { page: 'writer', target: 'schedule', label: 'Open the schedule' }),
      notice('n2', 'goals', 'Streak at risk: a little work today keeps your 12-day streak.', 3, false, { page: 'writer', target: '', label: 'Open the Writer' }),
      notice('n3', 'feedback', 'Staff asked about your feedback “Search inside the library”: Which words did you search for?', 30, false, { page: 'user', target: 'feedback:fb-3', label: 'Answer' }),
      notice('n4', 'goals', 'Goal reached: Harbour Lights’s draft goal (80,000 of 80,000).', 60, true, { page: 'writer', target: 'goals', label: 'Open the goals' }),
      notice('n5', 'schedule', 'Missed: Revision session “Tighten dialogue” at 6:00 PM. Move it or let it go.', 70, true, { page: 'writer', target: 'schedule', label: 'Open the schedule' }),
    ],
  }
}

export function noticesView(m: MockNotices): NotificationsView {
  const shown = m.items.filter(n => !n.dismissed && m.kinds[n.kind])
  return { items: shown, unread: shown.filter(n => !n.read).length, kinds: m.kinds }
}

// The notifications routes (`/api/notifications...`) on a pretend store: read, mark read or dismissed, mark all read, the kinds, and notices the
// app posts (kept once by key).
export function createMockNotifications(start: MockNotices = mockNotices()) {
  let m = start
  let next = 100
  function route(method: string, parts: string[], body: unknown): { status: number; body: unknown } {
    if (method === 'PUT' && parts[0] === 'kinds') m = { ...m, kinds: body as NoticeKinds }
    else if (method === 'PUT' && parts[0]) {
      if (!m.items.some(n => n.id === parts[0])) return { status: 404, body: { detail: 'No such notice.' } }
      const change = body as { read?: boolean; dismissed?: boolean }
      m = { ...m, items: m.items.map(n => (n.id === parts[0] ? { ...n, ...change, read: change.read ?? (n.read || !!change.dismissed) } : n)) }
    } else if (method === 'POST' && parts[0] === 'read') {
      const kind = (body as { kind?: Notice['kind'] | null })?.kind ?? null
      m = { ...m, items: m.items.map(n => (kind === null || n.kind === kind ? { ...n, read: true } : n)) }
    } else if (method === 'POST') {
      for (const n of body as Array<Pick<Notice, 'key' | 'kind' | 'text' | 'open'>>) {
        const known = m.items.find(x => x.key === n.key)
        m = known
          ? { ...m, items: m.items.map(x => (x.key === n.key ? { ...x, text: n.text, open: n.open } : x)) }
          : { ...m, items: [{ ...n, id: `n${next++}`, at: new Date().toISOString(), read: false, dismissed: false }, ...m.items] }
      }
    }
    return { status: 200, body: noticesView(m) }
  }
  return { route, state: () => m }
}
