import { useMemo, useState } from 'react'
import { deleteWord, putRules, putWord, resetDictionary, type Dictionary, type DictionaryRules, type PhrasePosition, type PhraseType, type SlotRepeat } from '../../../../api/dictionaryApi'
import { setDictionary, useDictionary } from '../../../../dictionary/dictionaryStore'
import { partNames, sentenceParts } from '../../../../lib/sentenceParts'
import { BookOpenIcon, CheckIcon, CloseIcon, ListIcon, PencilIcon, PlusIcon, RestoreIcon, SearchIcon, SplitParagraphIcon, TrashIcon } from '../../../icons'
import './dictionary.scss'

// Configuration > Dictionary (the four consoles, R7: docs/requirements/aui-v1.md, The dictionary): the dictionary Review chooses words, phrases and
// clauses with. The words (each with the parts of speech it can be, the likeliest first), saved one at a time; the rules (the parts of speech, the
// phrase types, the clause rules), saved together; a sentence to try them on; and the starter English set to go back to.

const SHOWN = 120
const REPEATS: Array<{ id: SlotRepeat; label: string; mark: string }> = [{ id: 'one', label: 'once', mark: '' }, { id: 'optional', label: 'one or none', mark: '?' }, { id: 'many', label: 'any number', mark: '*' }]
const POSITIONS: Array<{ id: PhrasePosition; label: string }> = [{ id: 'any', label: 'anywhere' }, { id: 'beforeVerb', label: 'before the verb' }, { id: 'afterVerb', label: 'after the verb' }]

const rulesOf = (d: Dictionary): DictionaryRules => ({ parts: d.parts, phrases: d.phrases, clauses: d.clauses })
const words = (text: string) => text.split(/[\s,]+/).map(w => w.trim()).filter(Boolean)
const freshId = (name: string, taken: string[]) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : '')).replace(/^[^a-z]+/, '') || 'part'
  let id = base
  for (let n = 2; taken.includes(id); n += 1) id = `${base}${n}`
  return id
}

// A part of speech chip to toggle (in a word's editor, or a phrase type's slot).
function PartChips({ dictionary, chosen, onToggle, label }: { dictionary: DictionaryRules; chosen: string[]; onToggle: (id: string) => void; label: string }) {
  return (
    <span className="dcChips" role="group" aria-label={label}>
      {dictionary.parts.map(p => (
        <button key={p.id} type="button" className={chosen.includes(p.id) ? 'dcChip dcChip--on' : 'dcChip'} aria-pressed={chosen.includes(p.id)} onClick={() => onToggle(p.id)}>
          {chosen.includes(p.id) && chosen.length > 1 && <small>{chosen.indexOf(p.id) + 1}</small>}{p.name}
        </button>
      ))}
    </span>
  )
}

const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])

function WordRow({ word, parts, dictionary, run }: { word: string; parts: string[]; dictionary: Dictionary; run: (work: () => Promise<Dictionary>) => Promise<boolean> }) {
  const [editing, setEditing] = useState<string[] | null>(null)
  const [confirming, setConfirming] = useState(false)
  return (
    <li className="dcWord">
      <b className="dcWordText">{word}</b>
      {editing ? (
        <>
          <PartChips dictionary={dictionary} chosen={editing} onToggle={id => setEditing(prev => toggled(prev ?? [], id))} label={`Parts of speech of ${word}`} />
          <button type="button" className="dcIconBtn" aria-label={`Save ${word}`} title="Save" onClick={() => void run(() => putWord(word, editing)).then(ok => ok && setEditing(null))}><CheckIcon size={14} /></button>
          <button type="button" className="dcIconBtn" aria-label="Cancel" title="Cancel" onClick={() => setEditing(null)}><CloseIcon size={14} /></button>
        </>
      ) : (
        <>
          <span className="dcWordParts">{parts.map(p => <span key={p} className="dcTag">{partNames([p], dictionary)}</span>)}</span>
          <button type="button" className="dcIconBtn" aria-label={`Edit ${word}`} title="Edit its parts of speech" onClick={() => setEditing(parts)}><PencilIcon size={14} /></button>
          {confirming ? (
            <>
              <button type="button" className="dcIconBtn dcIconBtn--alert" aria-label={`Take ${word} out`} title="Take it out" onClick={() => void run(() => deleteWord(word))}><CheckIcon size={14} /></button>
              <button type="button" className="dcIconBtn" aria-label="Keep it" title="Keep it" onClick={() => setConfirming(false)}><CloseIcon size={14} /></button>
            </>
          ) : <button type="button" className="dcIconBtn" aria-label={`Delete ${word}`} title="Take it out of the dictionary" onClick={() => setConfirming(true)}><TrashIcon size={14} /></button>}
        </>
      )}
    </li>
  )
}

function Words({ dictionary, run }: { dictionary: Dictionary; run: (work: () => Promise<Dictionary>) => Promise<boolean> }) {
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState('')
  const [addParts, setAddParts] = useState<string[]>([])
  const all = useMemo(() => Object.keys(dictionary.words).sort(), [dictionary.words])
  const q = search.trim().toLowerCase()
  const found = q ? all.filter(w => w.includes(q)).sort((a, b) => Number(!b.startsWith(q)) - Number(!a.startsWith(q)) || a.localeCompare(b)) : all
  const add = async () => {
    if (!adding.trim() || addParts.length === 0) return
    if (await run(() => putWord(adding.trim(), addParts))) { setSearch(adding.trim().toLowerCase()); setAdding(''); setAddParts([]) }
  }
  return (
    <section className="dcSection dcSection--words" aria-label="Words">
      <h3 className="dcHead"><BookOpenIcon size={14} />Words · {all.length.toLocaleString()}</h3>
      <label className="dcSearch"><SearchIcon size={14} /><input type="search" aria-label="Find a word" placeholder="Find a word…" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <div className="dcAdd" role="group" aria-label="Add a word">
        <input className="dcInput" aria-label="New word" placeholder="A new word" value={adding} onChange={e => setAdding(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void add() }} />
        <PartChips dictionary={dictionary} chosen={addParts} onToggle={id => setAddParts(prev => toggled(prev, id))} label="The new word's parts of speech" />
        <button type="button" className="dcBtn" disabled={!adding.trim() || addParts.length === 0} onClick={() => void add()}><PlusIcon size={14} />Word</button>
      </div>
      <ul className="dcWords">
        {found.slice(0, SHOWN).map(w => <WordRow key={w} word={w} parts={dictionary.words[w]} dictionary={dictionary} run={run} />)}
      </ul>
      {found.length > SHOWN && <p className="dcHint">{(found.length - SHOWN).toLocaleString()} more: find one to see it.</p>}
      {found.length === 0 && <p className="dcHint">No word like that. Add it above.</p>}
      <p className="dcHint">A word may be several parts of speech, the likeliest first: the phrase types pick the one that fits. A word not here has none.</p>
    </section>
  )
}

function PhraseEditor({ phrase, rules, onChange, onDelete }: { phrase: PhraseType; rules: DictionaryRules; onChange: (next: PhraseType) => void; onDelete: () => void }) {
  const setSlot = (i: number, patch: Partial<PhraseType['slots'][number]>) => onChange({ ...phrase, slots: phrase.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  return (
    <div className="dcPhrase" role="group" aria-label={phrase.name || 'Untitled phrase type'}>
      <div className="dcPhraseHead">
        <input className="dcInput dcPhraseName" aria-label="Phrase type name" value={phrase.name} placeholder="Phrase type" onChange={e => onChange({ ...phrase, name: e.target.value })} />
        <select className="dcInput" aria-label={`Where ${phrase.name || 'it'} stands`} value={phrase.position} onChange={e => onChange({ ...phrase, position: e.target.value as PhrasePosition })}>
          {POSITIONS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <button type="button" className="dcIconBtn" aria-label={`Delete ${phrase.name || 'this phrase type'}`} title="Delete" onClick={onDelete}><TrashIcon size={14} /></button>
      </div>
      <p className="dcPattern" aria-label="Pattern">
        {phrase.slots.map((s, i) => (
          <span key={i}>{i > 0 && <i> + </i>}<b>{s.parts.map(p => rules.parts.find(x => x.id === p)?.name ?? p).join(' | ') || '…'}</b>{REPEATS.find(r => r.id === s.repeat)?.mark}</span>
        ))}
      </p>
      {phrase.slots.map((s, i) => (
        <div key={i} className="dcSlot">
          <span className="dcSlotNo">{i + 1}</span>
          <PartChips dictionary={rules} chosen={s.parts} onToggle={id => setSlot(i, { parts: toggled(s.parts, id) })} label={`Part ${i + 1} of ${phrase.name || 'the phrase'}`} />
          <select className="dcInput" aria-label={`How many times part ${i + 1} comes`} value={s.repeat} onChange={e => setSlot(i, { repeat: e.target.value as SlotRepeat })}>
            {REPEATS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <button type="button" className="dcIconBtn" aria-label={`Take part ${i + 1} out`} title="Take it out" disabled={phrase.slots.length <= 1} onClick={() => onChange({ ...phrase, slots: phrase.slots.filter((_, j) => j !== i) })}><CloseIcon size={14} /></button>
        </div>
      ))}
      <button type="button" className="dcBtn dcBtn--quiet" onClick={() => onChange({ ...phrase, slots: [...phrase.slots, { parts: [], repeat: 'one' }] })}><PlusIcon size={14} />Part</button>
    </div>
  )
}

// A list typed as words (marks or clause words, split at spaces and commas), read when the field is left.
function ListField({ label, aria, list, rows, onList }: { label: string; aria: string; list: string[]; rows?: number; onList: (next: string[]) => void }) {
  const joined = list.join(' ')
  const [text, setText] = useState(joined)
  const [seen, setSeen] = useState(joined)
  if (seen !== joined) { setSeen(joined); setText(joined) }
  const props = { className: 'dcInput', 'aria-label': aria, value: text, onChange: (e: { target: { value: string } }) => setText(e.target.value), onBlur: () => onList(words(text)) }
  return <label className="dcField"><span>{label}</span>{rows ? <textarea rows={rows} {...props} /> : <input {...props} />}</label>
}

function Tester({ dictionary }: { dictionary: Dictionary }) {
  const [text, setText] = useState('She ran, because the frost came early, and hid behind the cider press.')
  const parts = useMemo(() => sentenceParts(text, dictionary), [text, dictionary])
  return (
    <section className="dcSection dcSection--try" aria-label="Try a sentence">
      <h3 className="dcHead"><SplitParagraphIcon size={14} />Try a sentence</h3>
      <textarea className="dcInput dcTry" aria-label="A sentence to try" rows={2} value={text} onChange={e => setText(e.target.value)} />
      <div className="dcPos" aria-label="Its words">
        {parts.words.map((w, i) => <span key={i} className={w.parts.length ? undefined : 'dcPos--none'}>{w.text}<small>{w.parts.length ? partNames([w.parts[0]], dictionary) : '—'}</small></span>)}
      </div>
      <ul className="dcSpans" aria-label="Its clauses and phrases">
        {parts.clauses.map((c, i) => <li key={`c${i}`}><b>Clause</b> {text.slice(c.start, c.end)}</li>)}
        {parts.phrases.map((p, i) => <li key={`p${i}`}><b>{p.name}</b> {text.slice(p.start, p.end)}</li>)}
      </ul>
    </section>
  )
}

export default function DictionaryConsole() {
  const { dictionary, status } = useDictionary()
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<DictionaryRules | null>(null)
  const [newPart, setNewPart] = useState('')
  const [resetting, setResetting] = useState(false)

  async function run(work: () => Promise<Dictionary>): Promise<boolean> {
    setError(null)
    try {
      setDictionary(await work())
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The dictionary could not be saved.')
      return false
    }
  }

  if (!dictionary) return <p className="dcHint">{status === 'error' ? 'The dictionary could not be read. Check that Scriblr is running, then try again.' : 'Reading the dictionary…'}</p>
  const rules = draft ?? rulesOf(dictionary)
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(rulesOf(dictionary))
  const edit = (patch: Partial<DictionaryRules>) => setDraft({ ...rules, ...patch })
  const setPhrase = (i: number, next: PhraseType) => edit({ phrases: rules.phrases.map((p, j) => (j === i ? next : p)) })

  return (
    <div className="dcConsole">
      {error && <p className="dcError" role="alert">{error}</p>}
      <div className="dcGrid">
        <Words dictionary={dictionary} run={run} />
        <div className="dcRules">
          <div className="dcRulesBar">
            <span className="dcHint">{dirty ? 'The rules have changes not saved yet.' : 'The rules are saved.'}</span>
            <button type="button" className="dcBtn dcBtn--quiet" disabled={!dirty} onClick={() => setDraft(null)}>Discard</button>
            <button type="button" className="dcBtn dcBtn--main" disabled={!dirty} onClick={() => void run(() => putRules(rules)).then(ok => ok && setDraft(null))}>Save rules</button>
          </div>
          <section className="dcSection" aria-label="Parts of speech">
            <h3 className="dcHead"><ListIcon size={14} />Parts of speech</h3>
            <ul className="dcParts">
              {rules.parts.map((p, i) => (
                <li key={p.id}>
                  <input className="dcInput" aria-label={`Name of ${p.name || p.id}`} value={p.name} onChange={e => edit({ parts: rules.parts.map((q, j) => (j === i ? { ...q, name: e.target.value } : q)) })} />
                  <button
                    type="button" className="dcIconBtn" aria-label={`Delete ${p.name || p.id}`} title="Delete it (and take it off every word, once saved)" disabled={rules.parts.length <= 1}
                    onClick={() => edit({ parts: rules.parts.filter(q => q.id !== p.id), phrases: rules.phrases.map(ph => ({ ...ph, slots: ph.slots.map(s => ({ ...s, parts: s.parts.filter(x => x !== p.id) })) })) })}
                  >
                    <TrashIcon size={14} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="dcAdd">
              <input className="dcInput" aria-label="New part of speech" placeholder="A new part of speech" value={newPart} onChange={e => setNewPart(e.target.value)} />
              <button
                type="button" className="dcBtn" disabled={!newPart.trim()}
                onClick={() => { edit({ parts: [...rules.parts, { id: freshId(newPart, rules.parts.map(p => p.id)), name: newPart.trim() }] }); setNewPart('') }}
              >
                <PlusIcon size={14} />Part
              </button>
            </div>
          </section>
          <section className="dcSection" aria-label="Phrase types">
            <h3 className="dcHead"><ListIcon size={14} />Phrase types</h3>
            {rules.phrases.map((ph, i) => (
              <PhraseEditor key={ph.id} phrase={ph} rules={rules} onChange={next => setPhrase(i, next)} onDelete={() => edit({ phrases: rules.phrases.filter((_, j) => j !== i) })} />
            ))}
            <button
              type="button" className="dcBtn"
              onClick={() => edit({ phrases: [...rules.phrases, { id: freshId('phrase', rules.phrases.map(p => p.id)), name: 'New phrase', position: 'any', slots: [{ parts: [], repeat: 'one' }] }] })}
            >
              <PlusIcon size={14} />Phrase type
            </button>
            <p className="dcHint">Each type: the parts of speech that make it, in order, with how many times each comes (? one or none, * any number).</p>
          </section>
          <section className="dcSection" aria-label="Clause rules">
            <h3 className="dcHead"><SplitParagraphIcon size={14} />Clause rules</h3>
            <ListField label="A clause ends at" aria="Clause marks" list={rules.clauses.punctuation} onList={punctuation => edit({ clauses: { ...rules.clauses, punctuation } })} />
            <ListField label="A clause begins at" aria="Clause words" rows={3} list={rules.clauses.conjunctions} onList={conjunctions => edit({ clauses: { ...rules.clauses, conjunctions } })} />
          </section>
          <Tester dictionary={{ ...dictionary, ...rules }} />
          <div className="dcRulesBar">
            {resetting ? (
              <>
                <span className="dcHint">Every word and rule changed goes back to the starter set.</span>
                <button type="button" className="dcBtn dcBtn--main" onClick={() => void run(resetDictionary).then(() => { setResetting(false); setDraft(null) })}>Put the starter set back</button>
                <button type="button" className="dcBtn dcBtn--quiet" onClick={() => setResetting(false)}>Keep it</button>
              </>
            ) : <button type="button" className="dcBtn dcBtn--quiet" onClick={() => setResetting(true)}><RestoreIcon size={14} />The starter English set</button>}
          </div>
        </div>
      </div>
    </div>
  )
}
