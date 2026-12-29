import { useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterDoc, CharacterLibrary, OutlineNode, PlotNode, TimeMoment, TimeSystem } from '../../../../../api/types'
import { momentOf } from '../../storyTime'
import { CreatorArt } from '../creator/CreatorArt'
import { cmOf } from '../creator/figure'
import { ageText, bodyOf, lookOf } from '../creator/look'
import type { StoryPoint } from '../story'
import { ageAt } from './age'
import { FIRST, changedAreas, formName, formOf, lookAt, lookOfForm } from './forms'
import { LEFT, NARROW, WIDE, calloutsOf, lineupOf, rowsOf, standOf, type Callout } from './lineupModel'

// The lineup (R3; the board's sections 1 and "on the story's timeline"): a character's forms standing on one floor at their true heights, with height lines behind
// them and a column for every chapter of the story (wide where a form begins); under the floor each form's name, its age worked out, and the areas it changes, and
// then a row for each area that changes, mapped across the chapters and filled where the story says it. Forms outside the story stand after a dashed line. A small
// mark gets a callout. `silhouettes`: every figure in one flat colour. Pressing a form opens it. `CastLineup` is everyone at one point of the story, on the same lines.

const HEAD = 26, TALL = 300, SHORT = 200, CAP = 74, ROW = 20
// How tall the figures stand: as tall as the room the lineup has lets them (so the rows under the floor are in view too), between 200 and 300 pixels.
function useRoom(): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const seen = new ResizeObserver(() => setRoom(el.clientHeight))
    seen.observe(el)
    setRoom(el.clientHeight)
    return () => seen.disconnect()
  }, [])
  return [ref, room]
}
const tallFor = (room: number, under: number): number => (room > 0 ? Math.max(SHORT, Math.min(TALL, Math.floor(room - HEAD - CAP - under - 28))) : TALL)
const topOf = standOf
const yOf = (cm: number, top: number, H: number) => HEAD + H - (cm * H) / (top * 1.07)
// A bar's words cut to the room it has (about 6 px a letter at this size); none when hardly any fit: the bar's tooltip says them whole.
const fit = (text: string, width: number): string => { const n = Math.floor((width - 10) / 6.1); return text.length <= n ? text : n >= 4 ? `${text.slice(0, n - 1).trimEnd()}\u2026` : '' }

function Lines({ top, from, to, H }: { top: number; from: number; to: number; H: number }) {
  const marks = Array.from({ length: Math.floor(top / 10) + 1 }, (_, i) => i * 10)
  return (
    <g>
      {marks.map(cm => <line key={cm} x1={from} x2={to} y1={yOf(cm, top, H)} y2={yOf(cm, top, H)} className={cm % 50 === 0 ? 'shLine shLine--strong' : 'shLine'} />)}
      {marks.filter(cm => cm > 0 && cm % 20 === 0).map(cm => <text key={cm} x={from - 6} y={yOf(cm, top, H) + 3.5} textAnchor="end" className="shScale">{cm}</text>)}
      <line x1={from} x2={to} y1={HEAD + H} y2={HEAD + H} className="shFloor" />
    </g>
  )
}

function Callouts({ list, x, w, H }: { list: Callout[]; x: number; w: number; H: number }) {
  return (
    <g className="shCalls" aria-hidden="true">
      {list.map((c, i) => {
        const px = x - w / 2 + c.x * w, py = HEAD + c.y * H, tx = px + c.side * 18, ty = py - 11
        return (
          <g key={i}>
            <circle cx={px} cy={py} r={2.4} className="shCallDot" />
            <path d={`M${px} ${py}L${tx} ${ty}`} className="shCallLine" />
            <text x={tx + c.side * 3} y={ty + 3} textAnchor={c.side > 0 ? 'start' : 'end'} className="shCallText">{c.text}</text>
          </g>
        )
      })}
    </g>
  )
}

// A character's age at a form, in words: worked out from their birth date and the story's time there; else the age they are drawn at.
function ageWords(systems: TimeSystem[], doc: CharacterDoc, at: TimeMoment | null, stage: string, typed = ''): string {
  const years = ageAt(systems, doc.born, at)
  if (years !== null && years >= 0) return `age ${years}`
  return typed.trim() ? `age ${typed.trim()}` : ageText(stage).toLowerCase()
}

// A form's age in words (the first form's at the story's first chapter).
export function formAge(systems: TimeSystem[], doc: CharacterDoc, points: StoryPoint[], form: string, stage: string): string {
  const first = points.find(p => p.kind === 'chapter')
  const s = formOf(doc, form)
  const at = form === FIRST ? (first ? momentOf(points, { at: first.id }) : null) : s ? momentOf(points, s) : null
  return ageWords(systems, doc, at, stage, form === FIRST ? doc.profile.age : '')
}

export function Lineup({ library, doc, points, outline, nodes, systems, silhouettes, open, onOpen }: {
  library: CharacterLibrary; doc: CharacterDoc; points: StoryPoint[]; outline: OutlineNode[]
  // The character's plotpoints (to know where the story says each area); none where the plot is not at hand.
  nodes?: PlotNode[]
  systems: TimeSystem[]; silhouettes: boolean
  // The form that is open (marked), and what opens one.
  open?: string | null; onOpen: (form: string) => void
}) {
  const line = useMemo(() => lineupOf(doc, points, outline), [doc, points, outline])
  const looks = useMemo(() => new Map(line.stood.map(s => [s.form, s.form === FIRST ? lookOf(doc) : lookOfForm(doc, points, s.form)])), [doc, points, line])
  const rows = useMemo(() => rowsOf(library, doc, points, outline, line, nodes ?? []), [library, doc, points, outline, line, nodes])
  const top = topOf(Math.max(...[...looks.values()].map(l => cmOf(bodyOf(l)))))
  const [box, room] = useRoom()
  const H = tallFor(room, rows.length > 0 ? 18 + rows.length * ROW + 10 : 0)
  const figW = H * (5 / 8)
  const rowsTop = HEAD + H + CAP + 18
  const height = rows.length > 0 ? rowsTop + rows.length * ROW + 10 : HEAD + H + CAP
  const colX = (i: number) => line.columns[i]?.x ?? LEFT
  const colEnd = (i: number) => { const c = line.columns[i]; return c ? c.x + c.w : LEFT }
  const dividers = [line.stood.find(s => s.group === 'loose'), line.stood.find(s => s.group === 'outside')].filter(Boolean).map(s => s!.x - WIDE / 2 - 14)
  return (
    <div className="shLineupScroll" ref={box}>
      <div className={`shLineup${silhouettes ? ' shLineup--one' : ''}`} style={{ width: line.width, height }} role="group" aria-label={`${doc.name}: the forms, in the story's order`}>
        <svg className="shLineupBack" width={line.width} height={height} aria-hidden="true">
          {line.columns.map((c, i) => (
            <g key={c.id}>
              <rect x={c.x} y={HEAD} width={c.w} height={height - HEAD - 4} className={i % 2 === 0 ? 'shCol' : 'shCol shCol--alt'}><title>{`Chapter ${c.n}: ${c.title}`}</title></rect>
              <text x={c.x + c.w / 2} y={HEAD - 8} textAnchor="middle" className={c.forms.length > 0 ? 'shColName shColName--on' : 'shColName'}>{c.forms.length > 0 && c.w >= WIDE ? `Chapter ${c.n}` : c.w >= NARROW ? c.n : ''}</text>
            </g>
          ))}
          <Lines top={top} from={LEFT - 4} to={line.width - 6} H={H} />
          {dividers.map(x => <line key={x} x1={x} x2={x} y1={HEAD} y2={HEAD + H} className="shDivide" />)}
          {rows.length > 0 && <text x={LEFT - 8} y={rowsTop - 8} textAnchor="end" className="shScale">What changes</text>}
          {rows.map((r, k) => {
            const y = rowsTop + k * ROW
            return (
              <g key={r.area.id}>
                <text x={LEFT - 8} y={y + 13} textAnchor="end" className="shRowName">{r.area.name}</text>
                {r.bars.map(b => (
                  <g key={b.form}>
                    <rect x={colX(b.from) + 1.5} y={y + 2} width={Math.max(4, colEnd(b.to) - colX(b.from) - 3)} height={ROW - 6} rx={3} className="shBar">
                      <title>{`${r.area.name}: ${b.text}${b.hidden ? ' (placed where it is outlined; the reader is not told yet)' : b.said.length > 0 ? ' (in the story where it is filled)' : ' (not placed in the story yet)'}`}</title>
                    </rect>
                    {b.said.map(([f, t]) => <rect key={f} x={colX(f) + 1.5} y={y + 2} width={Math.max(4, colEnd(t) - colX(f) - 3)} height={ROW - 6} rx={3} className={b.hidden ? 'shBar shBar--hidden' : 'shBar shBar--said'} />)}
                    <text x={colX(b.from) + 6} y={y + 13} className={!b.hidden && b.said.some(([f]) => f === b.from) ? 'shBarText shBarText--said' : 'shBarText'}>{fit(b.text, b.said.some(([f]) => f === b.from) ? colEnd(b.said.find(([f]) => f === b.from)![1]) - colX(b.from) : (b.said[0] ? colX(b.said[0][0]) : colEnd(b.to)) - colX(b.from))}</text>
                  </g>
                ))}
              </g>
            )
          })}
        </svg>
        {line.stood.map(s => {
          const look = looks.get(s.form)!
          const name = formName(doc, points, s.form)
          const areas = s.form === FIRST ? [] : changedAreas(doc, points, s.form)
          const stage = bodyOf(look).age
          return (
            <div key={s.form} className={`shStood${s.group === 'outside' ? ' shStood--outside' : ''}`} style={{ left: s.x - WIDE / 2, width: WIDE }}>
              <button type="button" className="shStand" style={{ top: HEAD, height: H }} aria-pressed={open === s.form} aria-label={`Open ${name}`} title={`Open ${name}`} onClick={() => onOpen(s.form)}>
                <CreatorArt library={library} look={look} stand={top} label="" className="shStandArt" style={{ width: figW, height: H }} one={silhouettes ? 'currentColor' : undefined} />
              </button>
              <div className="shCap" style={{ top: HEAD + H + 4 }}>
                <b>{name}</b>
                <span>{formAge(systems, doc, points, s.form, stage)}{s.group === 'outside' ? ' \u00b7 outside the story' : s.group === 'loose' ? ' \u00b7 no chapter yet' : ''}</span>
                <span className="shChips">
                  {s.form === FIRST ? <i>Every area</i> : areas.length === 0 ? <i>Nothing of the look</i> : areas.slice(0, 3).map(a => <i key={a.id}>{a.name}</i>)}
                  {areas.length > 3 && <i>+{areas.length - 3}</i>}
                </span>
              </div>
            </div>
          )
        })}
        {!silhouettes && (
          <svg className="shLineupOver" width={line.width} height={HEAD + H} aria-hidden="true">
            {line.stood.map(s => <Callouts key={s.form} list={calloutsOf(library, looks.get(s.form)!, top)} x={s.x} w={figW} H={H} />)}
          </svg>
        )}
      </div>
    </div>
  )
}

// Everyone as they are at one point of the story (none: from the start), on one floor and the same lines.
export function CastLineup({ library, cast, points, at, systems, silhouettes, openId, onOpen }: {
  library: CharacterLibrary; cast: CharacterDoc[]; points: StoryPoint[]; at: string; systems: TimeSystem[]; silhouettes: boolean; openId?: string | null; onOpen: (characterId: string) => void
}) {
  const looks = useMemo(() => cast.map(c => ({ doc: c, look: lookAt(c, points, at).look })), [cast, points, at])
  const top = topOf(Math.max(170, ...looks.map(l => cmOf(bodyOf(l.look)))))
  const [box, room] = useRoom()
  const H = tallFor(room, 0)
  const figW = H * (5 / 8), width = LEFT + looks.length * WIDE + 12
  const moment = at ? momentOf(points, { at }) : (() => { const first = points.find(p => p.kind === 'chapter'); return first ? momentOf(points, { at: first.id }) : null })()
  return (
    <div className="shLineupScroll" ref={box}>
      <div className={`shLineup${silhouettes ? ' shLineup--one' : ''}`} style={{ width, height: HEAD + H + CAP }} role="group" aria-label="The cast at this point of the story">
        <svg className="shLineupBack" width={width} height={HEAD + H + CAP} aria-hidden="true"><Lines top={top} from={LEFT - 4} to={width - 6} H={H} /></svg>
        {looks.map(({ doc, look }, i) => (
          <div key={doc.id} className="shStood" style={{ left: LEFT + i * WIDE, width: WIDE }}>
            <button type="button" className="shStand" style={{ top: HEAD, height: H }} aria-pressed={openId === doc.id} aria-label={`Open ${doc.name}`} title={`Open ${doc.name}`} onClick={() => onOpen(doc.id)}>
              <CreatorArt library={library} look={look} stand={top} label="" className="shStandArt" style={{ width: figW, height: H }} one={silhouettes ? 'currentColor' : undefined} />
            </button>
            <div className="shCap" style={{ top: HEAD + H + 4 }}><b>{doc.name}</b><span>{ageWords(systems, doc, moment, bodyOf(look).age, doc.profile.age)} · {Math.round(cmOf(bodyOf(look)))} cm</span></div>
          </div>
        ))}
        {!silhouettes && (
          <svg className="shLineupOver" width={width} height={HEAD + H} aria-hidden="true">
            {looks.map(({ doc, look }, i) => <Callouts key={doc.id} list={calloutsOf(library, look, top)} x={LEFT + i * WIDE + WIDE / 2} w={figW} H={H} />)}
          </svg>
        )}
      </div>
    </div>
  )
}
