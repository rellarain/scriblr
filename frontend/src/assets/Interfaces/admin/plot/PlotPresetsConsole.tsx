import { useRef, useState, type ChangeEvent } from 'react'
import { SaveCluster } from '../../../../components/SaveCluster'
import { focusNodeField } from '../../../../lib/nodeKeys'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import type { PlotElement, PresetEntry } from '../../../../api/types'
import { ElementCardPane } from './ElementCardPane'
import { PresetList } from './PresetList'
import { PresetPane } from './PresetPane'
import { PresetFileError, downloadTextFile, exportFileName, parsePresetFile, readFileText, serializePresets } from './presetFile'
import { blankFor, randomId } from './presetModel'
import { usePlotPresets } from './usePlotPresets'
import './plotPresets.scss'
import { ADMIN_ELEMENTS, ELEMENT_LABEL } from '../../writer/plotElements'

// What the presets shown are for (SL4): Custom (the presets the Writer's + Preset offers), or one of the six built-in elements, whose categories
// stand locked in every project once published.
function ForChoice({ value, onChange }: { value: PlotElement; onChange: (e: PlotElement) => void }) {
  const options: PlotElement[] = ['custom', ...ADMIN_ELEMENTS]
  return (
    <div className="plpFor" role="group" aria-label="What the presets are for">
      {options.map(e => (
        <button key={e} type="button" className={value === e ? 'plpFor--on' : undefined} aria-pressed={value === e} onClick={() => onChange(e)}>
          {e === 'custom' ? 'Presets (for Custom)' : ELEMENT_LABEL[e]}
        </button>
      ))}
    </div>
  )
}

// What an import did, shown until it is dismissed.
interface ImportNotice { tone: 'ok' | 'error'; lines: string[] }

// AUI > Configuration > Plot: the plot presets the Writer's "+ Preset" offers, and (SL4) the categories of the six built-in elements, which stand
// locked in every project once published; the choice above the list says which. An element chosen shows its own card first (PE3: what every
// project's element gets, locked), then its categories. A list of presets and, beside it, the open one as a tree of cards;
// edits save to the draft the way the Writer's do (the Save button, and autosave when the user has turned it on), and each preset is published
// on its own.
function PlotPresetsConsole() {
  const presets = usePlotPresets()
  const { ui } = useSettings()
  const [element, setElement] = useState<PlotElement>('custom')
  const forElement = element !== 'custom'
  const entries = presets.entries.filter(e => (e.draft.element ?? 'custom') === element)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [notice, setNotice] = useState<ImportNotice | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const current: PresetEntry | undefined = entries.find(e => e.id === selectedId) ?? entries[0]

  function select(id: string) {
    setSelectedId(id)
    setListOpen(false)
  }

  function create() {
    const id = presets.addPreset(blankFor(element))
    select(id)
    focusNodeField(id, 'first')
  }

  function remove(id: string) {
    const at = entries.findIndex(e => e.id === id)
    const next = entries[at + 1] ?? entries[at - 1]
    presets.removePreset(id)
    setSelectedId(next?.id ?? null)
  }

  function exportEntries(list: PresetEntry[]) {
    const contents = list.map(e => e.draft)
    downloadTextFile(exportFileName(contents), serializePresets(contents))
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const { presets: found, skipped } = parsePresetFile(await readFileText(file))
      const added = await presets.importPresets(found)
      if (added[0]) select(added[0].id)
      const skippedLines = skipped.map(s => `Skipped: ${s}`)
      setNotice(added.length === 0
        ? { tone: 'error', lines: ['Nothing in the file could be imported.', ...skippedLines] }
        : {
          tone: 'ok',
          lines: [`Imported ${added.length} preset${added.length === 1 ? '' : 's'} as drafts. They stay unpublished until you publish them.`, added.map(a => a.name).join(' · '), ...skippedLines],
        })
    } catch (err) {
      setNotice({ tone: 'error', lines: [err instanceof PresetFileError ? err.message : 'The file could not be read.'] })
    }
  }

  if (presets.status === 'loading') return <p className="plpNote" role="status">Loading the plot presets…</p>
  if (presets.status === 'error') {
    return (
      <div className="plpNote" role="alert">
        <p>{presets.loadError ?? 'The plot presets could not be loaded.'}</p>
        <button type="button" className="plpBtn" onClick={() => void presets.reload()}>Try again</button>
      </div>
    )
  }

  return (
    <div className="plpPage">
      <div className="plpBar">
        <h2 className="plpBarTitle">{forElement ? `The ${ELEMENT_LABEL[element]} element` : 'Plot presets'}</h2>
        <SaveCluster
          status={presets.saveStatus} onSave={() => { void presets.saveNow() }} scope=".plpPage"
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: presets.saveCountdown.nextSaveAt, wait: presets.saveCountdown.wait }}
        />
      </div>
      {notice && (
        <div className={`plpToast${notice.tone === 'error' ? ' plpToast--error' : ''}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <p><b>{notice.lines[0]}</b></p>
          {notice.lines.slice(1).map(line => <small key={line}>{line}</small>)}
          <button type="button" className="plpLink" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}
      <ForChoice value={element} onChange={e => { setElement(e); setSelectedId(null); setListOpen(false) }} />
      <input ref={fileInput} type="file" accept=".json,application/json" hidden aria-label="Import plot presets from a file" onChange={e => void onFile(e)} />
      {forElement && <ElementCardPane element={element} presets={presets} />}
      {forElement && <h3 className="plpSubTitle">{ELEMENT_LABEL[element]}: categories</h3>}
      {entries.length === 0 ? (
        <div className="plpEmpty">
          <h3>{forElement ? `No categories in ${ELEMENT_LABEL[element]} yet` : 'No presets yet'}</h3>
          <p>{forElement
            ? `A category of ${ELEMENT_LABEL[element]}, with its subcategories, clusters and fields, stands locked in every project's plot once published; writers add plotlines under it.`
            : 'A preset is a ready-made category with its description, keywords, fields, subcategories and clusters. Create one, or import a file.'}</p>
          <div className="plpFoot">
            <button type="button" className="plpBtn plpBtn--primary" onClick={create}>{forElement ? 'New category' : 'New preset'}</button>
            <button type="button" className="plpBtn" onClick={() => fileInput.current?.click()}>Import</button>
          </div>
        </div>
      ) : (
        <div className="plpSplit">
          <PresetList
            entries={entries} current={current} open={listOpen} onToggle={() => setListOpen(o => !o)} onSelect={select}
            onNew={create} onImport={() => fileInput.current?.click()} onExportAll={() => exportEntries(entries)} onMove={presets.movePreset}
            title={forElement ? 'Categories' : 'Presets'}
          />
          {current && (
            <PresetPane
              entry={current} presets={presets} makeId={randomId} onSelect={select} onRemove={remove} onExport={e => exportEntries([e])}
            />
          )}
        </div>
      )}
    </div>
  )
}

export default PlotPresetsConsole
