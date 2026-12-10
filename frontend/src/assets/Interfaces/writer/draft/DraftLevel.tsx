import { useMemo, useState, type ReactNode } from 'react'
import { useStoredState } from '../storage'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { BagIcon, DraftIcon, EyeIcon, GearIcon, HelpIcon, PencilIcon, PlotIcon } from '../../../icons'
import type { SplitNode } from '../../../../components/tiles/splitTree'
import { SaveCluster } from '../../../../components/SaveCluster'
import { combineCountdown, combineSaveStatus } from '../../../../lib/useAutosave'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { chapterDatesOf, type ChapterMeta } from '../chapterDates'
import EdgeTabs from '../EdgeTabs'
import HueSlider from '../HueSlider'
import HelpTile from '../../../../components/help/HelpTile'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import { PublishControl } from '../PublishControl'
import { V2_FEATURES } from '../../../../features'
import { Placeholder } from '../shared'
import SplitArea from '../SplitArea'
import { SideColumn, SideSplit } from '../../../../components/SideColumn'
import { useChapterDraft } from '../useChapterDraft'
import { usePublications } from '../usePublications'
import { countWords } from '../wordCount'
import ChapterPoints from './ChapterPoints'
import ChapterItems from '../items/ChapterItems'
import ChapterTile from './ChapterTile'
import DraftCards from './DraftCards'
import StyleAidsSettings from './StyleAidsSettings'
import PreviewPane from './PreviewPane'
import { chapterHasDraft } from './draftModel'

// Draft | Preview, at the top right of the page. Preview is only available once there is
// draft text to preview.
export function DraftPreviewToggle({ preview, hasDraft, onDraft, onPreview }: {
  preview: boolean
  hasDraft: boolean
  onDraft: () => void
  onPreview: () => void
}) {
  // Icons only; the selected one expands to show its name.
  return (
    <div className="wrSegmented" role="group" aria-label="Chapter view">
      <button type="button" title="Draft" aria-label="Draft" aria-pressed={!preview} className={!preview ? 'wrSegBtn wrSegBtn--active' : 'wrSegBtn'} onClick={onDraft}>
        <DraftIcon size={16} /><span className="wrSegLabel">Draft</span>
      </button>
      <button
        type="button" disabled={!hasDraft && !preview} aria-label="Preview" aria-pressed={preview}
        title={hasDraft || preview ? 'Preview' : 'Write some draft text to preview it'}
        className={preview ? 'wrSegBtn wrSegBtn--active' : 'wrSegBtn'} onClick={onPreview}
      >
        <EyeIcon size={16} /><span className="wrSegLabel">Preview</span>
      </button>
    </div>
  )
}

// Where the page's tiles sit until one is moved: the chapter on top, the plotpoints above the draft, the chapter's items beside it.
const DRAFT_LAYOUT: SplitNode = {
  dir: 'col', ratio: 0.19, a: { id: 'chapter' },
  b: { dir: 'col', ratio: 0.18, a: { id: 'points' }, b: { dir: 'row', ratio: 0.66, a: { id: 'draft' }, b: { id: 'items' } } },
}

const DRAFT_HELP_FALLBACK = 'The Draft level is the open chapter as an open book: write each moment in its card, and switch to Preview to read the chapter as it will be published.'

// The Draft level's Help and Settings (the shell's round 2, SR4): help, then the gear, at the end of the chapter tile's tools (the chapter tile is the
// level's header). Pressed, it opens as a column, the full height of the page, along its right side, the tiles narrowing beside it (round 3, SC1);
// pressed again, Close, or Escape in it, it folds.
type DraftBand = 'settings' | 'help'
function DraftPanelButtons({ band, onBand }: { band: DraftBand | null; onBand: (b: DraftBand | null) => void }) {
  const btn = (id: DraftBand, label: string, icon: ReactNode) => (
    <button type="button" className={`wrTabBtn${band === id ? ' wrTabBtn--on' : ''}`} aria-label={label} title={label} aria-expanded={band === id} onClick={() => onBand(band === id ? null : id)}>{icon}</button>
  )
  return (
    <span className="wrTabBar" onKeyDown={e => { if (e.key === 'Escape' && band && !e.defaultPrevented) { e.preventDefault(); onBand(null) } }}>
      {btn('help', 'Help', <HelpIcon size={18} />)}{btn('settings', 'Settings', <GearIcon size={18} />)}
    </span>
  )
}

// The Draft level at Max: the open chapter as an open book: the left page, which is just the strip of
// paper under the other levels' tiles, the crease beside it, and the right page, which holds three tiles on a
// split grid (drag a title bar to move one, a divider to resize; remembered): the chapter title tile (what the
// chapter is, and the page tools), the chapter's plotpoints and its draft (or, from the toggle, its preview or
// its settings or help), with the arcs' and chapters' tabs on the edge.
function DraftPage({ w, chapter, pagesComponent, onPagesComponent }: {
  w: WriterWorkspace
  chapter: OutlineNode
  pagesComponent: string
  onPagesComponent: (key: string) => void
}) {
  // The tiles the user turned off in the rail; and the band open over the page (its Settings or Help), for this visit.
  const [closed, setClosed] = useStoredState<string[]>('scriblr.writer.draft.closed', [])
  const [band, setBand] = useState<DraftBand | null>(null)
  const setClosedTile = (id: string, off: boolean) => setClosed(prev => (off ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter(x => x !== id)))
  const draft = useChapterDraft(w.activeProjectId, chapter.id)
  const pubs = usePublications(w.activeProjectId, chapter.id)
  const preview = w.activeConsole === 'pages'
  const hasDraft = chapterHasDraft(draft.bodies)
  const chapterWords = useMemo(() => Object.values(draft.bodies).reduce((sum, body) => sum + countWords(body), 0), [draft.bodies])
  const meta: ChapterMeta = chapterDatesOf(chapter, w.activeProject, hasDraft ? draft.editedAt : null, pubs.publications)

  const status = combineSaveStatus(w.saveStatus, { dirty: draft.dirty, saving: draft.saving, error: draft.saveError, lastSavedAt: draft.lastSavedAt })
  const saveAll = () => { void Promise.all([w.saveNow(), draft.flush()]) }
  const { ui } = useSettings()
  const countdown = combineCountdown(w.saveCountdown, { nextSaveAt: draft.nextSaveAt, wait: draft.wait })
  // Undo and Redo act on the tile last used: the draft text, or the chapter's own fields (title, synopsis, dates).
  const [focusedTile, setFocusedTile] = useState<string>('draft')
  const onText = focusedTile === 'draft'
  const history = {
    canUndo: onText ? draft.canUndo : w.history.canUndo('outline'),
    canRedo: onText ? draft.canRedo : w.history.canRedo('outline'),
    onUndo: () => { if (onText) draft.undo(); else w.history.undo('outline') },
    onRedo: () => { if (onText) draft.redo(); else w.history.redo('outline') },
  }

  // An arc's tab goes to its first chapter.
  const firstChapterOf = (arcId: string) => w.outlineNodes
    .filter(n => n.parentId === arcId && n.kind === 'chapter').sort((a, b) => a.order - b.order)[0]

  return (
    <div className="wrDraftLevel">
      <div className="wrDraftBody">
        <div className="wrPage wrPage--chapter wrSpread">
          <div className="wrSpreadLeft" aria-hidden="true" />
          <div className="wrCrease" aria-hidden="true" />
          <div className="wrSpreadRight">
            <SideSplit side={band && (
              <SideColumn
                kind={band} label={band === 'settings' ? 'Chapter settings' : 'Draft help'} title={band === 'settings' ? 'Settings' : 'Help'}
                onClose={() => setBand(null)} className="wrDraftSide" bodyClassName="wrDraftPanel"
              >
                {band === 'settings'
                  ? <><HueSlider label="Chapter colour" className="wrNodeHue" {...w.hueSliderOf(chapter)} /><StyleAidsSettings /></>
                  : <HelpTile target={HELP_TARGETS.writerDraft} fallback={DRAFT_HELP_FALLBACK} />}
              </SideColumn>
            )}>
            {/* The page's tiles on a split grid: drag a title bar to move one, a divider to resize. */}
            <SplitArea
              gridId="scriblr.writer.draft" label="Chapter tiles" bar defaultTree={DRAFT_LAYOUT} onFocusTile={setFocusedTile}
              minimized={closed} onMinimizedChange={setClosedTile}
              tiles={[
                {
                  id: 'chapter', title: 'Chapter', Icon: PencilIcon, bodyClassName: 'wrDraftTileBody',
                  children: (
                    <ChapterTile
                      w={w} chapter={chapter} chapterWords={chapterWords} meta={meta}
                      error={w.saveStatus.error ?? draft.error ?? pubs.error}
                      tools={(
                        <>
                          <SaveCluster
                            status={status} onSave={saveAll} buttonClassName="wrSmallBtn wrSaveBtn" history={history}
                            autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: countdown.nextSaveAt, wait: countdown.wait }}
                          />
                          {V2_FEATURES && (
                            <PublishControl
                              disabled={!hasDraft} busy={pubs.publishing}
                              title={hasDraft ? 'Publish this chapter' : 'Write some draft text to publish it'}
                              // Publish what is saved: let any waiting edit land first.
                              onPublish={async () => { await Promise.all([w.saveNow(), draft.flush()]); await pubs.publish() }}
                            />
                          )}
                          <DraftPreviewToggle preview={preview} hasDraft={hasDraft} onDraft={w.showDraft} onPreview={w.showPreview} />
                          <DraftPanelButtons band={band} onBand={setBand} />
                        </>
                      )}
                    />
                  ),
                },
                {
                  id: 'points', title: 'Plotpoints', Icon: PlotIcon, bodyClassName: 'wrDraftTileBody wrDraftTileBody--padded',
                  children: <ChapterPoints w={w} chapter={chapter} />,
                },
                {
                  id: 'draft', title: preview ? 'Preview' : 'Draft', Icon: preview ? EyeIcon : DraftIcon, bodyClassName: 'wrDraftTileBody wrDraftTileBody--flush',
                  children: preview
                    ? <PreviewPane w={w} chapter={chapter} draft={draft} pubs={pubs} component={pagesComponent} onComponent={onPagesComponent} />
                    : <div className="wrSpreadScroll"><DraftCards w={w} chapter={chapter} draft={draft} /></div>,
                },
                {
                  // The chapter's items, beside the draft (items/ChapterItems.tsx).
                  id: 'items', title: 'Items', Icon: BagIcon, bodyClassName: 'wrDraftTileBody wrDraftTileBody--padded',
                  children: <ChapterItems w={w} chapter={chapter} bodies={draft.bodies} />,
                },
              ]}
            />
            </SideSplit>
          </div>
        </div>
        <EdgeTabs
          w={w} activeChapterId={chapter.id}
          onChapter={id => w.selectChapter(id)}
          onArc={arcId => { const first = firstChapterOf(arcId); if (first) w.selectChapter(first.id) }}
        />
      </div>
    </div>
  )
}

function DraftLevel({ w, pagesComponent, onPagesComponent }: { w: WriterWorkspace; pagesComponent: string; onPagesComponent: (key: string) => void }) {
  const chapter = w.activeChapter
  if (!chapter) return <Placeholder title="Chapter" body="Open a chapter from the book editor to draft it." />
  return <DraftPage key={chapter.id} w={w} chapter={chapter} pagesComponent={pagesComponent} onPagesComponent={onPagesComponent} />
}

export default DraftLevel
