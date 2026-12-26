import { useEffect, useState } from 'react'
import { getAdminGuides, putAdminGuides, type AdminGuide } from '../../../../api/guidesApi'
import { BUILT_IN_GUIDES, type Guide } from '../../../../lib/desk/guides'
import { OutlineIcon } from '../../../icons'
import GuideEditor from '../../writer/desk/guides/GuideEditor'
import { loadGuides } from '../../writer/desk/guides/useGuides'
import '../dictionary/dictionary.scss'

// Configuration > Guides (the Writer as a desk, D11): the structure guides the admin offers every writer, beside the built-in set and each
// writer's own. A guide is a draft until it is published; published, it is in the Outline's guide picker under From Scriblr. A guide is only
// ever looked at (markers over a book's chapters), so changing or taking one back changes nothing a writer has written.
type Edited = Guide & { published: boolean }
const edited = (g: AdminGuide): Edited => ({ ...g, source: 'admin' })
const kept = ({ id, name, about, beats, published }: Edited): AdminGuide => ({ id, name, about: about ?? '', published: !!published, beats: beats.map(b => ({ id: b.id, name: b.name, at: b.at, to: b.to ?? null, about: b.about ?? '' })) })

export default function GuidesConsole() {
  const [guides, setGuides] = useState<Edited[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    getAdminGuides().then(list => { if (live) setGuides((Array.isArray(list) ? list : []).map(edited)) }, () => { if (live) setError('The guides could not be read. Check that Scriblr is running, then try again.') })
    return () => { live = false }
  }, [])
  const save = (next: Edited[]) => {
    setGuides(next)
    setError(null)
    putAdminGuides(next.map(kept)).then(list => { setGuides((Array.isArray(list) ? list : []).map(edited)); loadGuides(true) }, () => setError('The guides could not be saved.'))
  }
  if (!guides) return <p className="dcHint">{error ?? 'Reading the guides\u2026'}</p>
  const out = guides.filter(g => g.published).length
  return (
    <div className="dcConsole">
      <section className="dcSection" aria-label="Structure guides">
        <h3 className="dcHead"><OutlineIcon size={14} />Structure guides · {guides.length}</h3>
        <p className="dcHint">A guide lays its beats over a book&rsquo;s chapters as markers, by share of the book&rsquo;s words. Writers choose one in the Outline; it is only to look at. {out === 0 ? 'None is published yet.' : `${out} ${out === 1 ? 'is' : 'are'} published.`}</p>
        {error && <p className="dcError" role="alert">{error}</p>}
        <GuideEditor
          guides={guides} source="admin" copyFrom={BUILT_IN_GUIDES} none="No guides of your own yet. Start one, or start from a built-in one and change it."
          says={g => (g.published ? 'Published' : 'A draft')}
          extra={(draft, set) => <label className="gdRow"><input type="checkbox" checked={!!draft.published} onChange={e => set({ published: e.target.checked })} /><span>Published: writers can choose it</span></label>}
          onChange={save}
        />
      </section>
    </div>
  )
}
