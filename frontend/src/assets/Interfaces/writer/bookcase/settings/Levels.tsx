import { useMemo, useState } from 'react'
import { OUTLINE_KIND_ORDER, type OutlineNodeKind } from '../../../../../api/types'
import { LockIcon } from '../../../../icons'
import { planStore } from '../../schedule/planStore'
import { getPlanner } from '../../schedule/scheduleApi'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHold, useShelfMarks } from '../draft/DraftsProvider'
import { usedLevels } from '../outline/levels'
import { Section, Switch } from './parts'

const MANY: Record<OutlineNodeKind, string> = { series: 'Series', book: 'Books', arc: 'Arcs', chapter: 'Chapters', act: 'Acts', scene: 'Scenes', moment: 'Moments' }
const ALWAYS: OutlineNodeKind[] = ['book', 'chapter']
// What is asked before a level in use goes: what its nodes hold, and where that goes.
const GOES: Partial<Record<OutlineNodeKind, string>> = {
  series: 'Their books stand on the shelf by themselves, and the titles and descriptions of the series are added to the project\u2019s.',
  arc: 'Their chapters go straight into the book, with the arcs\u2019 plotlines, and the arcs\u2019 titles and descriptions are added to the book\u2019s.',
  act: 'Their scenes, text, plotpoints and revisions go into the chapter, and the acts\u2019 titles and descriptions are added to the chapter\u2019s.',
  scene: 'Their moments, text, plotpoints and revisions go into the act or the chapter they are in, their places and times to the chapter, and their titles to its description.',
  moment: 'Their text, plotpoints and revisions go into what they are in, and their titles are added to the description of the act or the chapter.',
}

// The levels the outline has: books and chapters always, the others switched on. One that is in use is asked about before it goes, since what is in it moves up.
export default function Levels({ w }: { w: WriterWorkspace }) {
  const drafts = useDraftsHold(), { marks, flags } = useShelfMarks()
  const used = useMemo(() => usedLevels(w.activeProject?.settings.outlineLevels, w.outlineNodes), [w.activeProject?.settings.outlineLevels, w.outlineNodes])
  const count = (kind: OutlineNodeKind) => w.outlineNodes.filter(n => n.kind === kind && !n.freeDraft).length
  const [ask, setAsk] = useState<OutlineNodeKind | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const turn = async (kind: OutlineNodeKind, on: boolean) => {
    const id = w.activeProjectId!
    setBusy(true); setProblem(null); setAsk(null); setSaid('')
    try {
      planStore.flush([id])
      await drafts.current.flush()
      const changed = await w.switchLevel(kind, on)
      if (!on) {
        drafts.current.take(changed)
        await Promise.all([marks.reload(), flags.reload(), getPlanner(id).then(p => planStore.load(id, p))])
      }
      setSaid(`${MANY[kind]} are ${on ? 'on' : 'off'}.`)
    } catch (err) {
      setProblem(err instanceof Error && err.message ? err.message : 'The level could not be switched. Nothing was changed.')
    } finally { setBusy(false) }
  }
  return (
    <Section name="Outline levels">
      <div className="bkLevels">
        {OUTLINE_KIND_ORDER.map(kind => {
          const always = ALWAYS.includes(kind), n = count(kind), on = used.has(kind)
          return (
            <div key={kind} className="bkRow bkLevel">
              {always ? <span className="bkSwitchLock" title="Always there"><LockIcon size={16} /></span>
                : <Switch on={on} label={`${MANY[kind]}: ${on ? 'switch off' : 'switch on'}`} disabled={busy} onChange={next => { if (!next && n > 0) { setProblem(null); setAsk(kind) } else void turn(kind, next) }} />}
              <span><b>{MANY[kind]}</b><span className="bkSoft">{always ? 'Always there' : n ? `${n} in the outline` : 'None yet'}</span></span>
            </div>
          )
        })}
      </div>
      {ask && (
        <div className="bkDetails" role="alertdialog" aria-label={`Switch ${MANY[ask].toLowerCase()} off?`} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAsk(null) } }}>
          <b>{ask === 'series' ? `There ${count(ask) === 1 ? 'is 1' : `are ${count(ask)}`} series in the outline.` : `There ${count(ask) === 1 ? `is 1 ${ask}` : `are ${count(ask)} ${ask}s`} in the outline.`}</b>
          <span>{GOES[ask]} Nothing is deleted, but Undo does not put the {ask === 'series' ? 'series' : `${ask}s`} back.</span>
          <div className="bkRow bkRow--wrap"><button type="button" className="bkBtn bkBtn--main" onClick={() => void turn(ask, false)}>Switch off and move up</button><button type="button" className="bkBtn" autoFocus onClick={() => setAsk(null)}>Keep them</button></div>
        </div>
      )}
      {busy && <p role="status">{'Moving what is in it\u2026'}</p>}
      {!busy && said && <p role="status" className="bkSoft">{said}</p>}
      {problem && <p role="alert">{problem}</p>}
    </Section>
  )
}
