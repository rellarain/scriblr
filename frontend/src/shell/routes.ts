import type { MainInterface } from '../interfaceShellTypes'

// What the centre shows (the shell round, SH2): All Interfaces (`/`, nothing selected: every interface minimized), the Welcome (VUI, `/welcome`),
// or one main interface expanded (`/write`, `/read`, `/learn`).
export type CentreView = 'home' | 'welcome' | MainInterface

export const MAIN_PATH: Record<MainInterface, string> = { reader: '/read', learning: '/learn', writer: '/write' }
export const VIEW_PATH: Record<CentreView, string> = { ...MAIN_PATH, home: '/', welcome: '/welcome' }

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`)
// Learning was Training, at /train: an old address (a bookmark) is Learning's, and is moved to its new one.
const isOldLearningPath = (pathname: string) => under(pathname, '/train')

export function viewOf(pathname: string): CentreView {
  if (under(pathname, '/read')) return 'reader'
  if (under(pathname, '/learn') || isOldLearningPath(pathname)) return 'learning'
  if (under(pathname, '/write')) return 'writer'
  if (pathname === '/welcome') return 'welcome'
  return 'home'
}

const ALL_PAGES: MainInterface[] = ['writer', 'reader', 'learning']
// Where an address that is not a view's own goes: Learning's old one to its new one; an interface the plan does not open (UUI U1), and any
// address the app does not know, to All Interfaces.
export function redirectOf(pathname: string, pages: MainInterface[] = ALL_PAGES): string | null {
  if (isOldLearningPath(pathname)) return MAIN_PATH.learning + pathname.slice('/train'.length)
  const view = viewOf(pathname)
  if (view === 'home') return pathname === '/' ? null : '/'
  if (view !== 'welcome' && !pages.includes(view)) return '/'
  return null
}
