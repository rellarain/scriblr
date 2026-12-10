import { useMemo, type CSSProperties, type ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { outlineSat, stripeColorCss } from '../../../../theme/bookColors'
import { chapterDatesOf, fullDate, shortDate } from '../chapterDates'
import { buildChildIndex, descendantsOf } from '../outlineTree'
import { nodeLabel } from '../plotTree'
import { countWords, formatWords } from '../wordCount'
import { StatsLine } from '../outline/CardHeader'
import HueSlider from '../HueSlider'
import { V2_FEATURES } from '../../../../features'
import { DraftIcon } from '../../../icons'
import StyleAidsSettings from './StyleAidsSettings'
import { chapterHasDraft, parentTrail } from './draftModel'
import { useOpenChapter } from './openChapter'

const KIND_WORD: Partial<Record<OutlineNode['kind'], string>> = { series: 'Series', book: 'Book', arc: 'Arc', chapter: 'Chapter' }

// The Draft's own part of the project's Settings column (the four consoles, R5: wui-v1.md, The four consoles): the open chapter's facts (where it is,
// its words against the chapter goal, what it holds, when it was made and last written in) and the draft's settings (the chapter's colour, the
// style aids). Its title and synopsis are edited in the Outline's chapter editor; Undo and Save are in the level's header.
export function DraftSettings({ w }: { w: WriterWorkspace }) {
  const chapter = w.activeChapter
  const open = useOpenChapter()
  const nodeById = useMemo(() => new Map(w.outlineNodes.map(n => [n.id, n])), [w.outlineNodes])
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const section = (body: ReactNode) => (
    <section className="wrShelfSection wrDraftSettings" aria-label="Draft">
      <h4 className="wrShelfSectionHead"><DraftIcon size={14} />{chapter ? 'The open chapter' : 'Drafting'}</h4>
      <div className="wrShelfSectionBody">{body}</div>
    </section>
  )
  if (!chapter) return section(<><p className="wrHint">Open a chapter in the Draft to see its facts here.</p><StyleAidsSettings /></>)
  const trail = parentTrail(chapter.id, nodeById)
  const number = w.activeBookChapters.findIndex(c => c.id === chapter.id) + 1
  const bodies = open?.draft.bodies ?? {}
  const words = Object.values(bodies).reduce((sum, body) => sum + countWords(body), 0)
  const hasDraft = chapterHasDraft(bodies)
  const meta = chapterDatesOf(chapter, w.activeProject, hasDraft ? open?.draft.editedAt ?? null : null, open?.pubs.publications ?? [])
  const goal = w.activeProject?.settings.chapterWordCountTarget ?? null
  const percent = goal && goal > 0 ? Math.min(100, Math.round((words / goal) * 100)) : 0
  const inside = descendantsOf(index, chapter.id).filter(n => !n.freeDraft)
  const count = (kind: OutlineNode['kind'], one: string) => { const n = inside.filter(x => x.kind === kind).length; return `${n} ${one}${n === 1 ? '' : 's'}` }
  const tint = (node: OutlineNode) => ({ '--wr-node-tint': w.levelTintOf(node), '--wr-node-accent': stripeColorCss(w.levelHueOf(node), outlineSat(node.kind)) } as CSSProperties)
  return section(
    <>
      <div className="wrDraftFacts" aria-label="Chapter facts">
        <div className="wrParentStack">
          {trail.map(node => (
            <span key={node.id} className="wrParentTag" style={tint(node)}>
              <span className="wrParentKind">{KIND_WORD[node.kind]}</span>
              <span className="wrParentTitle">{nodeLabel(node)}</span>
            </span>
          ))}
        </div>
        <strong className="wrDraftFactsTitle">{number > 0 ? `Chapter ${number} · ` : ''}{nodeLabel(chapter)}</strong>
        <div className="wrChapterTileWords">
          <span className="wrStatLabel">Words</span>
          <span className="wrStatValue">{words.toLocaleString()}{goal ? ` of ${goal.toLocaleString()}` : ''}</span>
        </div>
        {goal ? (
          <span className="wrStatBar" role="progressbar" aria-label="Chapter words" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} title={`${percent}%`}>
            <span className="wrStatBarFill" style={{ width: `${percent}%` }} />
          </span>
        ) : null}
        <StatsLine items={[count('act', 'act'), count('scene', 'scene'), count('moment', 'moment'), formatWords(words)]} />
        <div className="wrPageMetaRow">
          {meta.created && <span title={fullDate(meta.created)}>Created {shortDate(meta.created)}</span>}
          {meta.edited && <span title={fullDate(meta.edited)}>Edited {shortDate(meta.edited)}</span>}
          {V2_FEATURES && meta.published && <span title={fullDate(meta.published)}>Published {shortDate(meta.published)}</span>}
        </div>
      </div>
      <HueSlider label="Chapter colour" className="wrNodeHue" {...w.hueSliderOf(chapter)} />
      <StyleAidsSettings />
    </>,
  )
}

export default DraftSettings
