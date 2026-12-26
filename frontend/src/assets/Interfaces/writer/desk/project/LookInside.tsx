import { useEffect, useMemo, useState } from 'react'
import { getGlance, type DeskGlance } from '../../../../../api/deskApi'
import type { OutlineNode, ProjectIndex } from '../../../../../api/types'
import { ChevronRightIcon, PlayIcon } from '../../../../icons'
import { outlineIndex, type OutlineIndex } from '../../bookcase/plot/assigning'
import { placeName } from '../../bookcase/plot/assignTool'
import { dayText } from '../../bookcase/settings/parts'
import { placedOf, wordsTitle, type ShelfBars } from '../../bookcase/shelfBars'
import type { ShelfOpening } from '../../bookcase/MiniShelf'
import './projectTab.scss'

// The bookcase as a desk (the Writer as a desk, D10): shelves with a look inside. A closed project's glance is read from the server (where the
// writing stopped, the line left, and what is left that its outline does not say), once for each project and again when one is closed or saved.

export function useGlances(projectIds: readonly string[], on: boolean, after: unknown): Record<string, DeskGlance> {
  const [glances, setGlances] = useState<Record<string, DeskGlance>>({})
  const ids = projectIds.join('\n')
  useEffect(() => {
    if (!on || !ids) return undefined
    let live = true
    for (const id of ids.split('\n')) getGlance(id).then(g => { if (live && g && typeof g.next === 'string') setGlances(prev => ({ ...prev, [id]: g })) }, () => {})
    return () => { live = false }
  }, [ids, on, after])
  return glances
}

// Where the writing stopped, in words: the node's place in the outline (none: the project's own text; a node that is gone: nowhere).
export function stoppedWhere(ix: OutlineIndex, glance: DeskGlance | undefined): string | null {
  const at = glance?.stoppedAt
  if (!at) return null
  if (!at.nodeId) return 'the project\u2019s draft'
  const node = ix.byId.get(at.nodeId)
  return node ? placeName(ix, node) : null
}

const num = (n: number) => Math.round(n).toLocaleString('en-US')

// One line of what is left: how many of what; a press opens the project on the part that has them.
function Left({ n, one, more, onGo }: { n: number; one: string; more: string; onGo: () => void }) {
  if (n === 0) return null
  return <li><button type="button" className="dkpRow" onClick={onGo}><b className="bkNum">{num(n)}</b><span className="bkGrow">{n === 1 ? one : more}</span><ChevronRightIcon size={12} /></button></li>
}

// The pointed-at project at the left of the shelves: its Project tab's resting state, without opening it.
export default function LookInside({ project, outline, glance, bars, pen, onOpen }: {
  project: ProjectIndex
  outline: OutlineNode[]
  glance: DeskGlance | undefined
  bars: ShelfBars
  pen: string
  onOpen: (at: ShelfOpening) => void
}) {
  const ix = useMemo(() => outlineIndex(outline), [outline])
  const where = stoppedWhere(ix, glance)
  const count = (kind: OutlineNode['kind']) => outline.filter(n => n.kind === kind && !n.freeDraft && !n.loose).length
  const books = count('book'), chapters = count('chapter'), scenes = count('scene')
  const meta = [pen, `${books} ${books === 1 ? 'book' : 'books'}`, `${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}`, scenes > 0 && `${scenes} ${scenes === 1 ? 'scene' : 'scenes'}`].filter(Boolean).join(' \u00b7 ')
  const placed = placedOf(bars.plotlines)
  const left = glance ? glance.placeholders + glance.looseScenes + glance.openNotes + glance.unpaidSetups : 0
  const description = project.settings?.description?.trim()
  return (
    <div className="dkLook bkEdit">
      <header className="dkLookHead">
        <h2>{project.title}</h2>
        <span className="bkSoft">{meta}</span>
        {description && <p className="bkSerif dkpNextSaid">{description}</p>}
      </header>
      <div className="dkLookCols">
        <section className="bkCard bkSec" aria-label="Next">
          <h3 className="bkLab">Next</h3>
          {glance?.next.trim() ? <p className="bkSerif dkpNextSaid">{glance.next}</p> : <span className="bkSoft">No line was left for next time.</span>}
          <div className="bkRow bkRow--wrap">
            <span className="bkGrow bkSoft">{where ? <>You stopped in <b>{where}</b>{glance?.stoppedAt?.at ? `, ${dayText(glance.stoppedAt.at.slice(0, 10))}` : ''}.</> : 'Not written in yet.'}</span>
            <button type="button" className="bkBtn bkBtn--main" onClick={() => onOpen(where ? { tile: 'draft' } : {})}><PlayIcon size={14} /> {where ? 'Continue' : 'Open'}</button>
          </div>
        </section>
        <section className="bkCard bkSec" aria-label="What is left">
          <h3 className="bkLab">What is left</h3>
          {!glance ? <span className="bkSoft">Reading{'\u2026'}</span> : left === 0 ? <span className="bkSoft">Nothing is left open: no placeholders, no loose scenes, no open notes.</span> : (
            <ul className="dkpLeft">
              <Left n={glance.placeholders} one="placeholder to fill" more="placeholders to fill" onGo={() => onOpen({ tile: 'scratch' })} />
              <Left n={glance.looseScenes} one="loose scene to place" more="loose scenes to place" onGo={() => onOpen({ tile: 'outline' })} />
              <Left n={glance.openNotes} one="open note" more="open notes" onGo={() => onOpen({ tile: 'scratch' })} />
              <Left n={glance.unpaidSetups} one="set-up with no payoff" more="set-ups with no payoff" onGo={() => onOpen({ tile: 'settings' })} />
            </ul>
          )}
        </section>
        <section className="bkCard bkSec" aria-label="Goal and pace">
          <h3 className="bkLab">Goal and pace</h3>
          <div className="dkpMeasure">
            <b>{wordsTitle(bars.words)}</b>
            {bars.words.total > 0 && <span className="dkpBar" aria-hidden="true"><i style={{ width: `${Math.round(Math.min(1, bars.words.done / bars.words.total) * 100)}%` }} /></span>}
          </div>
          {placed.total > 0 && <span className="bkSoft">{num(placed.placed)} of {num(placed.total)} plotpoints are placed in the outline.</span>}
          <div><button type="button" className="bkBtn" onClick={() => onOpen({ tile: 'settings' })}>Open its Project tab</button></div>
        </section>
      </div>
    </div>
  )
}
