import { useMemo, useState } from 'react'
import { TrashIcon } from '../../../../icons'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { countWords } from '../../wordCount'
import { useDraftsHold } from '../draft/DraftsProvider'
import { useAssigning } from '../plot/assignTool'
import { textsOf } from './MakeInto'
import type { Removed, RemovedText } from './useRemoved'

// What was taken out of the outline with words in it: put at the end of another text, or deleted for good (asked for twice).
export default function RemovedTexts({ w, removed }: { w: WriterWorkspace; removed: Removed }) {
  const ix = useAssigning()!.index, drafts = useDraftsHold()
  const texts = useMemo(() => textsOf(ix), [ix])
  const [sure, setSure] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const guard = async (work: () => Promise<void>) => { setProblem(null); try { await work() } catch (err) { setProblem(err instanceof Error && err.message ? err.message : 'That did not work. Nothing was changed.') } }
  const put = (text: RemovedText, key: string) => guard(async () => {
    const to = texts.find(t => t.key === key)
    if (!to) return
    await drafts.current.flush()
    const momentId = to.at.momentId ?? w.addFreeDraft(to.at.ownerId), chapterId = to.at.chapterId || momentId
    // (How long the text there is, as it is on the server.)
    if (to.at.momentId && drafts.current.status(chapterId) !== 'ready') { drafts.current.need([chapterId]); for (let n = 0; n < 100 && drafts.current.status(chapterId) !== 'ready'; n += 1) await new Promise(r => setTimeout(r, 50)) }
    if (to.at.momentId && drafts.current.status(chapterId) !== 'ready') throw new Error('That text could not be read. Nothing was changed.')
    const changed = await removed.putIn(text, { chapterId, momentId, length: drafts.current.body(momentId).length })
    drafts.current.take(changed)
    await w.saveNow()
  })
  return (
    <>
      <p className="bkSoft">Their rows were taken out of the outline. The words are kept here.</p>
      {removed.list.map(t => {
        const words = countWords(t.body), name = t.title.trim() || t.where || 'Untitled'
        return (
          <div key={t.momentId} className="bkCard">
            <div className="bkRow"><b className="bkGrow bkClip">{name}</b><span className="bkNum">{words} {words === 1 ? 'word' : 'words'}</span></div>
            {t.where && t.title.trim() && <span className="bkSoft">{t.where}</span>}
            <p className="bkSerif bkRemoved">{t.body}</p>
            <div className="bkRow bkRow--wrap">
              <select className="bkGrow" aria-label={`Put ${name} at the end of`} value="" disabled={texts.length === 0} onChange={e => { if (e.target.value) void put(t, e.target.value) }}><option value="">Put it at the end of{'\u2026'}</option>{texts.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
              {sure === t.momentId
                ? <><button type="button" className="bkBtn bkBtn--main" onClick={() => void guard(() => removed.drop(t))}>Delete for good</button><button type="button" className="bkBtn" onClick={() => setSure(null)}>Keep it</button></>
                : <button type="button" className="bkIcon" aria-label={`Delete ${name} for good`} title="Delete for good" onClick={() => setSure(t.momentId)}><TrashIcon size={14} /></button>}
            </div>
          </div>
        )
      })}
      {(problem ?? removed.error) && <p role="alert">{problem ?? removed.error}</p>}
    </>
  )
}
