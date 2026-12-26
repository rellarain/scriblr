import { useState, type ReactNode } from 'react'
import { MAX_GUIDE_BEATS, cleanGuide, type Guide, type GuideBeat } from '../../../../../lib/desk/guides'
import { CheckIcon, CopyIcon, PencilIcon, PlusIcon, TrashIcon } from '../../../../icons'
import './guides.scss'

// A list of structure guides, edited (the Writer as a desk, D11): the writer's own in the writer's settings, and the admin's on the Admin UI's
// Guides page. A guide is a name, a line about it, and its beats: each a name, where in the book it is (a share of its words, as a percentage),
// where it ends when it is a stretch, and a line about it. One guide is open at a time; what is typed is kept when Keep is pressed, so a guide
// is never saved half typed. A new one starts empty or as a copy of one there is.

const idOf = (what: string) => `${what}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
const pct = (share: number) => Math.round(share * 100)
const share = (text: string): number | null => { const n = Number(text); return text.trim() === '' || !Number.isFinite(n) ? null : Math.min(100, Math.max(0, n)) / 100 }

// Where a guide's beats are in a book, as a strip: a tick for a point, a bar for a stretch.
export function GuideStrip({ guide }: { guide: Pick<Guide, 'beats'> }) {
  return (
    <div className="gdStrip" role="img" aria-label={`Where its ${guide.beats.length} ${guide.beats.length === 1 ? 'beat is' : 'beats are'} in a book`}>
      {guide.beats.map(b => (b.to !== null && b.to !== undefined && b.to > b.at
        ? <i key={b.id} className="gdStripSpan" style={{ left: `${pct(b.at)}%`, width: `${pct(b.to) - pct(b.at)}%` }} />
        : <i key={b.id} style={{ left: `${Math.min(99, pct(b.at))}%` }} />))}
    </div>
  )
}

function Open<G extends Guide>({ guide, extra, onKeep, onClose }: { guide: G; extra?: (draft: G, set: (patch: Partial<G>) => void) => ReactNode; onKeep: (guide: G) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<G>(guide)
  const set = (patch: Partial<G>) => setDraft(prev => ({ ...prev, ...patch }))
  const setBeat = (id: string, patch: Partial<GuideBeat>) => setDraft(prev => ({ ...prev, beats: prev.beats.map(b => (b.id === id ? { ...b, ...patch } : b)) }))
  const full = draft.beats.length >= MAX_GUIDE_BEATS
  return (
    <form className="gdGuide" aria-label={`Edit ${guide.name || 'the new guide'}`} onSubmit={e => { e.preventDefault(); if (draft.name.trim()) onKeep(cleanGuide(draft) as G) }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <label className="gdField"><span>Name</span><input autoFocus value={draft.name} maxLength={120} onChange={e => set({ name: e.target.value } as Partial<G>)} /></label>
      <label className="gdField"><span>About it</span><input value={draft.about ?? ''} maxLength={500} placeholder="A line on the shape, if any" onChange={e => set({ about: e.target.value } as Partial<G>)} /></label>
      {extra?.(draft, set)}
      <div className="gdBeat gdBeatHead" aria-hidden="true"><span>Beat</span><span>At %</span><span>To %</span><span /></div>
      <ul className="gdBeats">
        {draft.beats.map((b, i) => {
          const n = `beat ${i + 1}`
          return (
            <li key={b.id} className="gdBeat">
              <input value={b.name} maxLength={120} aria-label={`Name of ${n}`} placeholder="Its name" onChange={e => setBeat(b.id, { name: e.target.value })} />
              <input type="number" min={0} max={100} step={1} value={pct(b.at)} aria-label={`Where ${n} is, as a percentage of the book`} onChange={e => setBeat(b.id, { at: share(e.target.value) ?? 0 })} />
              <input type="number" min={0} max={100} step={1} value={b.to === null || b.to === undefined ? '' : pct(b.to)} aria-label={`Where ${n} ends, when it is a stretch`} placeholder="point" onChange={e => setBeat(b.id, { to: share(e.target.value) })} />
              <button type="button" className="gdIcon" aria-label={`Remove ${n}`} title="Remove" onClick={() => setDraft(prev => ({ ...prev, beats: prev.beats.filter(x => x.id !== b.id) }))}><TrashIcon size={13} /></button>
              <input className="gdBeatAbout" value={b.about ?? ''} maxLength={500} aria-label={`About ${n}`} placeholder="What it is, in a line" onChange={e => setBeat(b.id, { about: e.target.value })} />
            </li>
          )
        })}
      </ul>
      <div className="gdRow">
        <button type="button" className="gdBtn" disabled={full} title={full ? `A guide has at most ${MAX_GUIDE_BEATS} beats` : undefined} onClick={() => setDraft(prev => ({ ...prev, beats: [...prev.beats, { id: idOf('beat'), name: '', at: prev.beats.length ? Math.min(1, Math.max(...prev.beats.map(b => b.at)) + 0.1) : 0, to: null, about: '' }] }))}><PlusIcon size={13} /> Beat</button>
        <span className="gdSoft">A beat is at a share of the book&rsquo;s words. To % makes it a stretch.</span>
      </div>
      <GuideStrip guide={cleanGuide(draft)} />
      <div className="gdRow">
        <button type="submit" className="gdBtn gdBtn--main" disabled={!draft.name.trim()}><CheckIcon size={13} /> Keep</button>
        <button type="button" className="gdBtn" onClick={onClose}>Not now</button>
      </div>
    </form>
  )
}

export default function GuideEditor<G extends Guide>({ guides, source, copyFrom, none, says, extra, onChange }: {
  guides: G[]
  source: G['source']
  // Guides a new one can start as a copy of (the built-in set).
  copyFrom: Guide[]
  // Said when there are none.
  none: string
  // What is said beside a guide's name (the admin's: published or a draft).
  says?: (guide: G) => string
  extra?: (draft: G, set: (patch: Partial<G>) => void) => ReactNode
  // The whole list, as it is to be kept.
  onChange: (guides: G[]) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [fresh, setFresh] = useState<G | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const start = (from: Guide | null) => {
    const id = idOf('guide')
    const made = { ...(from ?? { name: '', about: '', beats: [] }), id, source, name: from ? `${from.name}, changed` : '', beats: (from?.beats ?? []).map(b => ({ ...b, id: idOf('beat') })) } as G
    setFresh(made)
    setOpen(id)
  }
  const keep = (guide: G) => { onChange(guides.some(g => g.id === guide.id) ? guides.map(g => (g.id === guide.id ? guide : g)) : [...guides, guide]); setOpen(null); setFresh(null) }
  const close = () => { setOpen(null); setFresh(null) }
  return (
    <div className="gdEdit">
      {guides.length === 0 && !fresh && <p className="gdSoft">{none}</p>}
      {guides.map(g => (open === g.id ? <Open key={g.id} guide={g} extra={extra} onKeep={keep} onClose={close} /> : (
        <div key={g.id} className="gdGuide" role="group" aria-label={g.name}>
          <div className="gdHead">
            <b title={g.name}>{g.name}</b>
            {sure === g.id ? (
              <><button type="button" className="gdBtn gdBtn--main" onClick={() => { setSure(null); onChange(guides.filter(x => x.id !== g.id)) }}>Delete</button><button type="button" className="gdBtn" autoFocus onClick={() => setSure(null)}>Keep it</button></>
            ) : (
              <>
                <button type="button" className="gdIcon" aria-label={`Change ${g.name}`} title="Change" onClick={() => { setFresh(null); setOpen(g.id) }}><PencilIcon size={13} /></button>
                <button type="button" className="gdIcon" aria-label={`A copy of ${g.name}`} title="A copy to change" onClick={() => start(g)}><CopyIcon size={13} /></button>
                <button type="button" className="gdIcon" aria-label={`Delete ${g.name}`} title="Delete" onClick={() => setSure(g.id)}><TrashIcon size={13} /></button>
              </>
            )}
          </div>
          <span className="gdSoft">{[`${g.beats.length} ${g.beats.length === 1 ? 'beat' : 'beats'}`, says?.(g), g.about].filter(Boolean).join(' \u00b7 ')}</span>
          <GuideStrip guide={g} />
        </div>
      )))}
      {fresh && open === fresh.id && <Open key={fresh.id} guide={fresh} extra={extra} onKeep={keep} onClose={close} />}
      {!fresh && (
        <div className="gdRow">
          <button type="button" className="gdBtn" onClick={() => start(null)}><PlusIcon size={13} /> Guide</button>
          {copyFrom.length > 0 && (
            <select aria-label="Start a guide as a copy of" value="" onChange={e => { const from = copyFrom.find(g => g.id === e.target.value); if (from) start(from) }} style={{ width: 'auto', flex: '1 1 140px' }}>
              <option value="">Or start from{'\u2026'}</option>
              {copyFrom.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          )}
        </div>
      )}
    </div>
  )
}
