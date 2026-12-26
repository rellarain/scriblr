import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { accountDisplayName, useAccount } from '../../../../account/accountStore'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import HelpTile from '../../../../components/help/HelpTile'
import { useContainerSize } from '../../../../components/tiles/useContainerWidth'
import { setSitting } from '../../../../shell/sittingStore'
import { fillColorCss } from '../../../../theme/bookColors'
import { CloseIcon, GearIcon, HelpIcon, ImportIcon, PlusIcon } from '../../../icons'
import { SCHEDULE_EXERCISE, hasExercise, requestMark, takeExercise } from '../../../../schedule/global/openRequest'
import type { Item as ScheduleItem } from '../../../../api/scheduleApi'
import { useTemplates } from './useTemplates'
import WriterSettings from './WriterSettings'
import { CloseInterfaceButton } from '../../../../shell/interfaceClose'
import BookScope from '../BookScope'
import { shelfGroups } from '../outlineTree'
import { LAST_OPEN_KEY, rememberTab } from '../desk/useDeskLayout'
import BringIn from '../desk/project/BringIn'
import LookInside, { stoppedWhere, useGlances } from '../desk/project/LookInside'
import { outlineIndex } from './plot/assigning'
import { hasOpenProjectRequest } from '../openProjectRequest'
import { useStoredState } from '../storage'
import { PROJECT_NAME_MAX, type WriterWorkspace } from '../useWriterWorkspace'
import { followPointer } from './followPointer'
import { DEFAULT_SHELVES, EDGE, bookcaseFrame, moveShelf, shelfOrder, shelfPlace, type Box } from './frame'
import MiniShelf, { type ShelfOpening } from './MiniShelf'
import OpenShelf from './OpenShelf'
import { NO_BARS } from './shelfBars'
import './cards.scss'
import './bookcase.scss'

type Side = 'help' | 'settings'
const at = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h })
const HELP = 'The bookcase holds your projects, each a shelf. Point at one to look inside it at the left: what comes next, what is left, how far it has come. The line under its title opens it where you stopped. Your Schedule is in the top bar. An open project is a desk of three parts that do not move: Project and Outline at the left, the Draft in the centre, Plot and Notes at the right. Drag a side’s inner edge to make it wider or narrower, and widen it over the Draft from the button at the end of its tabs. In a narrow window the sides fold to their tabs and slide back over the Draft. A project opens where you stopped writing.'

// The Writer's bookcase (docs/requirements/wui-v1.md, The bookcase and As built, D10): every project a shelf, in a column at the right, and at their
// left a look inside the one pointed at. A project opens by its shelf growing over the whole bookcase while the others slide away: it is then a
// desk (OpenShelf.tsx). Help and the writer's settings are in the rail at the far right, each one column beside the shelves, whatever is open.
// frame.ts works out where each part is; going from one state to the other is the parts' own transition. The Schedule is in the top bar.
export default function Bookcase({ w }: { w: WriterWorkspace }) {
  const [rootRef, size] = useContainerSize<HTMLDivElement>({ width: 1400, height: 860 })
  useAccount() // the pen name follows the account
  const pen = accountDisplayName()
  const [savedOrder, setSavedOrder] = useStoredState<string[]>('scriblr.writer.bookcase.order', [])
  const [shelvesW, setShelvesW] = useStoredState<number>('scriblr.writer.bookcase.shelvesWidth', DEFAULT_SHELVES)
  const [side, setSide] = useState<Side | null>(null)
  // Only the Draft's page: the Schedule and the consoles step aside while it lasts.
  const [quiet, setQuiet] = useState(false)
  // The project being opened, until it has loaded.
  const [opening, setOpening] = useState<string | null>(null)
  const open = opening ?? (w.hasOpenProject ? w.activeProjectId : null)
  const order = shelfOrder(savedOrder, w.projects.map(p => p.projectId))
  // While a part is dragged nothing eases; nor does the first drawing, which finds its size.
  const [still, setStill] = useState(true)
  useEffect(() => { const t = setTimeout(() => setStill(false), 60); return () => clearTimeout(t) }, [])
  const [lifted, setLifted] = useState<{ id: string; dy: number } | null>(null)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  // An open project has the bookcase's whole width, and in a sitting the rail is a thin edge.
  const sitting = quiet && open !== null
  const frameOf = (openId: string | null) => bookcaseFrame({ width: size.width, height: size.height, order, open: openId, shelvesW, hideCase: openId !== null, console: side !== null && !quiet, edge: sitting, taller: 24 })
  const frame = frameOf(open)
  // More shelves than fit are scrolled (by the wheel, or by tabbing to one).
  const over = Math.max(0, frame.stackH - frame.rail.h)
  const [scrolled, setScrolled] = useState(0)
  useLayoutEffect(() => { if (!open && scrolled > over) setScrolled(over) }, [open, scrolled, over])
  const scroll = Math.min(scrolled, over)
  const scrollBy = (by: number) => { if (!open) setScrolled(now => Math.max(0, Math.min(over, now + by))) }
  const reveal = (box: Box) => {
    if (open) return
    const below = box.y + box.h - EDGE - frame.rail.h, above = box.y - EDGE
    setScrolled(now => Math.max(0, Math.min(over, now < below ? below : now > above ? above : now)))
  }

  // The desk: the project whose caret is to be put back where the writing stopped (an opening that names a book, a series or another part does not ask for it).
  const [resumeFor, setResumeFor] = useState<string | null>(null)
  function openProject(id: string, { tile, bookId, seriesId }: ShelfOpening) {
    if (opening) return
    if (tile) rememberTab(id, tile)
    setResumeFor(!bookId && !seriesId && (!tile || tile === 'draft') ? id : null)
    setOpening(id)
    void w.openProject(id, bookId ?? seriesId).finally(() => setOpening(null))
  }

  // ---- the desk: the Writer opens where the writing stopped (the project that was open when it was left), and the shell steps back in a sitting
  const [lastOpen, setLastOpen] = useStoredState<string | null>(LAST_OPEN_KEY, null)
  const reopened = useRef(false)
  const listed = w.projects.length > 0
  useEffect(() => {
    if (reopened.current || !listed) return
    reopened.current = true
    if (lastOpen && !w.hasOpenProject && !hasOpenProjectRequest() && !hasExercise() && w.projects.some(p => p.projectId === lastOpen)) openProject(lastOpen, {})
  }, [listed]) // eslint-disable-line react-hooks/exhaustive-deps
  const openId = w.hasOpenProject ? w.activeProjectId : null
  useEffect(() => { if (openId) setLastOpen(openId) }, [openId, setLastOpen])
  useEffect(() => { setSitting(sitting) }, [sitting])
  useEffect(() => () => setSitting(false), [])

  // A drag with nothing easing while it lasts.
  function follow(e: PointerEvent, move: (dx: number, dy: number) => void, end: (commit: boolean) => void) {
    if (e.button !== 0) return
    e.preventDefault()
    setStill(true)
    stop.current = followPointer(e, move, commit => { setStill(false); end(commit) })
  }
  function gripShelf(e: PointerEvent, id: string, i: number) {
    let dy = 0
    follow(e, (_x, y) => { dy = y; setLifted({ id, dy }) }, commit => {
      setLifted(null)
      const to = shelfPlace(i, dy, frame.shelves[id].h, order.length)
      if (commit && to !== i) setSavedOrder(moveShelf(order, id, to))
    })
  }
  const nudgeShelf = (id: string, i: number, by: number) => {
    const to = Math.max(0, Math.min(order.length - 1, i + by))
    if (to !== i) setSavedOrder(moveShelf(order, id, to))
  }
  const within = (n: number) => Math.max(frame.shelvesRange.min, Math.min(frame.shelvesRange.max, n))
  function resizeShelves(e: PointerEvent) {
    const was = frame.shelvesW
    follow(e, dx => setShelvesW(within(was - dx)), commit => { if (!commit) setShelvesW(was) })
  }
  function resizeKey(e: KeyboardEvent) {
    const by = e.key === 'ArrowLeft' ? 24 : e.key === 'ArrowRight' ? -24 : 0
    if (by) { e.preventDefault(); setShelvesW(within(frame.shelvesW + by)) }
  }

  const templates = useTemplates()
  const [title, setTitle] = useState('')
  const [template, setTemplate] = useState('')
  function create() {
    if (!title.trim()) return
    void w.createProject(title.trim(), undefined, templates.list.some(t => t.id === template) ? template : undefined)
    setTitle('')
  }

  // ---- a timed exercise of the Schedule: the project it is for opens
  // One started from the global Schedule: its note goes to `projectId`'s Scratchpad; once kept, its time is marked done in the Schedule.
  // As a desk it is a timed sitting of the Draft, written in a loose scene of its own with the prompt as its summary (the Draft takes it once the project is open).
  const [sitAsk, setSitAsk] = useState<{ projectId: string; prompt: string; minutes: number; item: { itemId: string; mark?: { projectId: string; due: string } }; n: number } | null>(null)
  const sitN = useRef(0)
  const startScheduled = (projectId: string, item: ScheduleItem, mark: { projectId: string; due: string }) => {
    const prompt = item.exercise?.prompt.trim() || item.title, minutes = item.exercise?.minutes ?? 10
    setSitAsk({ projectId, prompt, minutes, item: { itemId: item.id, mark }, n: ++sitN.current })
    if (open !== projectId) openProject(projectId, {})
  }
  // As a desk the Schedule is in the top bar only: an exercise started there is asked for on the window, and taken once the projects are listed.
  const startNow = useRef(startScheduled)
  startNow.current = startScheduled
  useEffect(() => {
    const take = () => { const r = listed ? takeExercise() : null; if (r) startNow.current(r.projectId, r.item, r.mark) }
    take()
    window.addEventListener(SCHEDULE_EXERCISE, take)
    return () => window.removeEventListener(SCHEDULE_EXERCISE, take)
  }, [listed])
  // ---- the desk: shelves with a look inside (the project pointed at, at the left), and a text brought in as a new project
  const glances = useGlances(order, true, `${open ?? ''} ${w.savedAt ?? ''}`)
  const [pointed, setPointed] = useState<string | null>(null)
  const lookId = pointed && order.includes(pointed) ? pointed : lastOpen && order.includes(lastOpen) ? lastOpen : order[0] ?? null
  const [bringing, setBringing] = useState(false)
  const [brought, setBrought] = useState<{ projectId: string; text: string } | null>(null)
  const bring = (named: string, text: string) => {
    setBringing(false)
    setTitle('')
    void w.createProject(named, id => setBrought({ projectId: id, text }))
  }
  // A closed shelf's Continue line: where the writing stopped, and the line left.
  const goOf = (id: string) => {
    const glance = glances[id], where = glance ? stoppedWhere(outlineIndex(w.projectOutlines[id] ?? []), glance) : null
    return where ? { where, next: glance?.next.trim() ?? '' } : null
  }
  const projects = useMemo(() => w.projects.map(p => ({ id: p.projectId, title: p.title, hue: w.projectHueOf(p) })), [w.projects, w.appHue]) // eslint-disable-line react-hooks/exhaustive-deps

  const loading = w.projectsStatus === 'loading' && w.projects.length === 0
  // How far the shelves that are not open go: past the right edge.
  const away = open ? `translateX(${Math.ceil(size.width - frame.newRow.x + 20)}px)` : undefined
  const sides: Array<{ id: Side; title: string; Icon: typeof HelpIcon }> = [{ id: 'help', title: 'Help', Icon: HelpIcon }, { id: 'settings', title: 'Writer settings', Icon: GearIcon }]
  const beside = quiet ? undefined : sides.find(s => s.id === side)

  return (
    <div ref={rootRef} className={still ? 'bk bkStill' : 'bk'} data-open={open ?? undefined}>
      {(() => {
        // The left of the shelves is a look inside the project pointed at (or a text being brought in), on that project's fills.
        const look = lookId ? w.projects.find(p => p.projectId === lookId) : undefined
        const hue = look ? w.projectHueOf(look) : w.appHue
        return (
          <BookScope code={hue} flow>
            <section className={`bkCase bkLookCase wrLevel${frame.scheduleHidden ? ' bkCase--hidden' : ''}`} style={{ ...at(frame.schedule), '--wr-level-fill': fillColorCss(hue) } as CSSProperties} aria-label={look && !bringing ? `A look inside ${look.title}` : 'A look inside'}>
              <div className="bkShelfIn" style={{ width: frame.schedule.w, height: frame.schedule.h }}>
                {bringing ? <BringIn title={title} onBring={bring} onClose={() => setBringing(false)} />
                  : look ? <LookInside key={look.projectId} project={look} outline={w.projectOutlines[look.projectId] ?? []} glance={glances[look.projectId]} bars={w.shelfBars[look.projectId] ?? NO_BARS} pen={pen} onOpen={where => openProject(look.projectId, where)} />
                    : <div className="bkNote"><p>Each project is a shelf. Name one at the right to start, or bring in a text you have written elsewhere.</p></div>}
              </div>
            </section>
          </BookScope>
        )
      })()}

      {order.map((id, i) => {
        const project = w.projects.find(p => p.projectId === id)!
        const hue = w.projectHueOf(project)
        const box = frame.shelves[id]
        const isOpen = id === open
        const held = lifted?.id === id
        const ready = isOpen && w.hasOpenProject && w.activeProjectId === id && w.outlineStatus !== 'loading' && w.outlineStatus !== 'error'
        const bars = w.shelfBars[id] ?? NO_BARS
        const style = {
          ...at({ ...box, y: box.y - (isOpen ? 0 : scroll) + (held ? lifted.dy : 0) }), '--wr-level-fill': fillColorCss(hue), transform: open && !isOpen ? away : undefined,
        } as CSSProperties
        return (
          <BookScope key={id} code={hue} flow>
            <section
              className={['bkShelf wrLevel', isOpen && 'bkShelf--open', open && !isOpen && 'bkShelf--off', held && 'bkShelf--held'].filter(Boolean).join(' ')} style={style}
              aria-label={project.title} onFocus={() => { reveal(box); setPointed(id) }} onPointerEnter={() => setPointed(id)} onWheel={e => scrollBy(e.deltaY)}
            >
              {/* Laid out at the size it is going to, so what is in it does not reflow while the shelf moves. */}
              <div key={isOpen ? 'open' : 'mini'} className="bkShelfIn" style={{ width: box.w, height: box.h }}>
                {ready ? (
                  <OpenShelf w={w} width={box.w} height={box.h} pen={pen} bars={bars} resume={resumeFor === id} onQuiet={setQuiet}
                    sitAsk={sitAsk?.projectId === id ? sitAsk : null} bringIn={brought?.projectId === id ? brought.text : null} onBrought={() => setBrought(null)} onSitTaken={() => setSitAsk(null)} onSat={(item, kept) => { if (kept && item.mark) requestMark({ projectId: item.mark.projectId, itemId: item.itemId, due: item.mark.due }); w.refreshBars() }}
                    onClose={() => { setSitAsk(null); setQuiet(false); setBrought(null); setLastOpen(null); setPointed(id); w.backToShelves() }} />
                )
                  : isOpen ? (
                    <div className="bkNote" role="status">
                      <p>{w.outlineStatus === 'error' ? w.outlineError ?? 'The project could not be opened.' : `Opening ${project.title}\u2026`}</p>
                      {w.outlineStatus === 'error' && <button type="button" className="bkBtn" onClick={w.backToShelves}><CloseIcon size={14} /> Close</button>}
                    </div>
                  ) : (
                    <MiniShelf
                      project={project} bars={bars} groups={shelfGroups(w.projectOutlines[id] ?? [])} progress={w.projectProgress[id]} hue={hue} pen={pen}
                      go={goOf(id)}
                      onOpen={where => openProject(id, where)} onGrip={e => gripShelf(e, id, i)} onNudge={by => nudgeShelf(id, i, by)}
                    />
                  )}
              </div>
            </section>
          </BookScope>
        )
      })}

      <div className={open ? 'bkNew bkNew--off' : 'bkNew'} style={{ ...at({ ...frame.newRow, y: frame.newRow.y - scroll }), transform: away }} onFocus={() => reveal(frame.newRow)} onWheel={e => scrollBy(e.deltaY)}>
        <input aria-label="New project title" placeholder="New project title" value={title} maxLength={PROJECT_NAME_MAX} onChange={e => setTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') create() }} />
        {templates.list.length > 0 && (
          <select aria-label="Template" title="Start from a template" className="bkNewTpl" value={template} onChange={e => setTemplate(e.target.value)}><option value="">No template</option>{templates.list.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        )}
        <button type="button" className="bkBtn bkBtn--main" disabled={!title.trim()} onClick={create}><PlusIcon size={14} /> Project</button>
        <button type="button" className="bkIcon" aria-pressed={bringing} aria-label="Bring in a text" title="Bring in a text: a new project from words written elsewhere" onClick={() => setBringing(b => !b)}><ImportIcon size={16} /></button>
      </div>
      {!open && (
        <div
          className="bkResizer" style={at(frame.resizer)} role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Width of the shelves: drag, or use the left and right keys"
          aria-valuenow={Math.round(frame.shelvesW)} aria-valuemin={Math.round(frame.shelvesRange.min)} aria-valuemax={Math.round(frame.shelvesRange.max)} onPointerDown={resizeShelves} onKeyDown={resizeKey}
        />
      )}
      {order.length === 0 && (
        <div className="bkNote bkShelvesNote" style={{ left: frame.newRow.x, top: frame.newRow.y + frame.newRow.h, width: frame.newRow.w }} role="status">
          <p>{w.projectsStatus === 'error' ? w.projectsError ?? 'The projects could not be read.' : loading ? 'Loading projects\u2026' : 'No projects yet. Name one above to start.'}</p>
          {w.projectsStatus === 'error' && <button type="button" className="bkBtn" onClick={() => void w.loadProjects()}>Try again</button>}
        </div>
      )}

      {beside && (
        <section className="bkConsole" style={at(frame.console)} aria-label={beside.title}>
          <header className="bkCaseHead"><beside.Icon size={16} /><h2>{beside.title}</h2><button type="button" className="bkIcon" aria-label={`Close ${beside.title}`} title="Close" onClick={() => setSide(null)}><CloseIcon size={16} /></button></header>
          {beside.id === 'help' ? <div className="bkScroll bkCaseBody"><HelpTile target={open ? HELP_TARGETS.writerProject : HELP_TARGETS.writerDashboard} fallback={HELP} /></div>
            : <WriterSettings tool={templates} projects={projects} open={open} />}
        </section>
      )}
      <nav className={sitting ? 'bkSide bkSide--edge' : 'bkSide'} style={at(frame.rail)} aria-label="Writer">
        <CloseInterfaceButton className="bkRailBtn bkSideClose" />
        {sides.map(s => <button key={s.id} type="button" className="bkRailBtn" aria-pressed={beside?.id === s.id} aria-label={s.title} title={s.title} onClick={() => setSide(side === s.id ? null : s.id)}><s.Icon size={18} /></button>)}
      </nav>
    </div>
  )
}
