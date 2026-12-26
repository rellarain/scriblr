import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BUILT_IN_GUIDES, type Guide } from '../../../../../lib/desk/guides'
import { mockFetchBy } from '../../../../../test/mockFetch'
import BeatMarks from './BeatMarks'
import GuideEditor from './GuideEditor'
import GuidePicker from './GuidePicker'
import { __resetGuidesForTests, saveWriterGuides, useBookGuide, useGuides } from './useGuides'

// Structure guides as a desk (D11): the guides there are to choose from, a guide's markers at a chapter, and the editor of a list of guides.

const MINE: Guide = { id: 'mine', name: 'My shape', about: 'Two halves.', source: 'writer', beats: [{ id: 'half', name: 'The half', at: 0.5, to: null, about: 'Where it turns.' }] }
const HOUSE = { id: 'house', name: 'The house shape', about: '', beats: [{ id: 'h1', name: 'A start', at: 0, to: 0.3, about: '' }] }
let puts: unknown[] = []
beforeEach(() => {
  __resetGuidesForTests()
  puts = []
  mockFetchBy((url, init) => {
    if (url === '/api/guides/writer' && init?.method === 'PUT') { const body = JSON.parse(String(init.body)); puts.push(body); return { writer: body.guides, admin: [HOUSE] } }
    if (url === '/api/guides') return { writer: [{ id: MINE.id, name: MINE.name, about: MINE.about, beats: MINE.beats }], admin: [HOUSE] }
    return {}
  })
})

// Four chapters: the first two written (1,800 and 2,400 words), the others counted as an average one.
const CHAPTERS = [{ id: 'c1', weight: 1800 }, { id: 'c2', weight: 2400 }, { id: 'c3', weight: 0 }, { id: 'c4', weight: 0 }]
function Marks({ guideId, inside = false }: { guideId: string | null; inside?: boolean }) {
  const guide = useBookGuide(guideId, CHAPTERS)
  return <div className="wr"><div className="bk">{CHAPTERS.map((c, i) => <BeatMarks key={c.id} guide={guide} chapterId={c.id} name={`Chapter ${i + 1}`} inside={inside} />)}</div></div>
}
const marksAt = (guide: string, n: number) => { const el = screen.queryByRole('group', { name: `${guide} at Chapter ${n}` }); return el ? [...el.querySelectorAll('.dkBeat')].map(b => b.textContent) : [] }

describe('a guide laid over a book', () => {
  it('marks each chapter with the beats that begin in it, by share of the book\u2019s words', () => {
    render(<Marks guideId="three-acts" />)
    expect(marksAt('Three acts', 1)).toEqual(['Act one', 'Something happens'])
    expect(marksAt('Three acts', 2)).toEqual(['First turn', 'Act two'])
    expect(marksAt('Three acts', 3)).toEqual(['Midpoint'])
    expect(marksAt('Three acts', 4)).toEqual(['Second turn', 'Act three', 'Climax'])
    // A beat says what it is and where, and a stretch where it ends.
    expect(screen.getByText('Midpoint')).toHaveAttribute('title', 'Midpoint: What the story is really about comes into view. (at 50% of the book, by its words)')
    expect(screen.getByText('Act two')).toHaveAttribute('title', 'Act two: Trying, and what it costs. (25% to 75% of the book, by its words)')
    expect(screen.getByText('Act two')).toHaveClass('dkBeat--span')
  })

  it('says the stretches a chapter is inside, where that is asked for', () => {
    render(<Marks guideId="three-acts" inside />)
    // Chapter 3 begins at half of the book: act two began before it and ends after.
    expect(marksAt('Three acts', 3)).toEqual(['Act two', 'Midpoint'])
    expect(screen.getAllByText('Act two')[1]).toHaveClass('dkBeat--in')
  })

  it('marks nothing with no guide, or one that is gone', () => {
    const { rerender } = render(<Marks guideId={null} />)
    expect(document.querySelectorAll('.dkBeat')).toHaveLength(0)
    rerender(<Marks guideId="gone" />)
    expect(document.querySelectorAll('.dkBeat')).toHaveLength(0)
  })

  it('uses the writer\u2019s own and the admin\u2019s once they are read', async () => {
    render(<Marks guideId="mine" />)
    await waitFor(() => expect(marksAt('My shape', 3)).toEqual(['The half']))
  })
})

function Picker({ onChange }: { onChange: (id: string | null) => void }) {
  const guides = useGuides()
  return <GuidePicker guides={guides} value="mine" onChange={onChange} />
}

describe('the guides there are', () => {
  it('offers the built-in set, the admin\u2019s and the writer\u2019s own, and none', async () => {
    const user = userEvent.setup(), chosen = vi.fn()
    render(<Picker onChange={chosen} />)
    const pick = screen.getByRole('combobox', { name: 'Structure guide' })
    await waitFor(() => expect(pick).toHaveValue('mine'))
    expect([...pick.querySelectorAll('optgroup')].map(g => [g.label, [...g.querySelectorAll('option')].map(o => o.textContent)])).toEqual([
      ['Built in', BUILT_IN_GUIDES.map(g => g.name)], ['From Scriblr', ['The house shape']], ['Yours', ['My shape']],
    ])
    await user.selectOptions(pick, 'seven-points')
    expect(chosen).toHaveBeenLastCalledWith('seven-points')
    await user.selectOptions(pick, '')
    expect(chosen).toHaveBeenLastCalledWith(null)
  })

  it('keeps the writer\u2019s own on the server, clean', async () => {
    await saveWriterGuides([{ ...MINE, name: '  My shape  ', beats: [...MINE.beats, { id: 'x', name: ' ', at: 0.2 }, { id: 'end', name: 'The end', at: 2 }] }])
    expect(puts).toEqual([{ guides: [{ id: 'mine', name: '  My shape  ', about: 'Two halves.', beats: [{ id: 'half', name: 'The half', at: 0.5, to: null, about: 'Where it turns.' }, { id: 'x', name: ' ', at: 0.2, to: null, about: '' }, { id: 'end', name: 'The end', at: 2, to: null, about: '' }] }] }])
  })
})

describe('the editor of a list of guides', () => {
  const setup = (guides: Guide[] = [MINE]) => {
    const changed = vi.fn((_list: Guide[]) => {})
    render(<GuideEditor guides={guides} source="writer" copyFrom={BUILT_IN_GUIDES} none="None yet." onChange={changed} />)
    return { user: userEvent.setup(), changed }
  }

  it('makes a guide of a name and its beats, kept when Keep is pressed', async () => {
    const { user, changed } = setup([])
    expect(screen.getByText('None yet.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Guide' }))
    const form = within(screen.getByRole('form', { name: 'Edit the new guide' }))
    // Nothing is kept without a name.
    expect(form.getByRole('button', { name: 'Keep' })).toBeDisabled()
    await user.type(form.getByRole('textbox', { name: 'Name' }), 'Two halves')
    await user.click(form.getByRole('button', { name: 'Beat' }))
    await user.type(form.getByRole('textbox', { name: 'Name of beat 1' }), 'The turn')
    const at = form.getByRole('spinbutton', { name: 'Where beat 1 is, as a percentage of the book' })
    await user.clear(at)
    await user.type(at, '50')
    await user.click(form.getByRole('button', { name: 'Beat' }))
    await user.type(form.getByRole('textbox', { name: 'Name of beat 2' }), 'The first half')
    const from = form.getByRole('spinbutton', { name: 'Where beat 2 is, as a percentage of the book' })
    await user.clear(from)
    await user.type(from, '0')
    await user.type(form.getByRole('spinbutton', { name: 'Where beat 2 ends, when it is a stretch' }), '50')
    expect(changed).not.toHaveBeenCalled()
    await user.click(form.getByRole('button', { name: 'Keep' }))
    const [list] = changed.mock.calls[0]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'Two halves', source: 'writer' })
    // (Kept in order: the stretch from the start first.)
    expect(list[0].beats.map(b => [b.name, b.at, b.to])).toEqual([['The first half', 0, 0.5], ['The turn', 0.5, null]])
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('starts one as a copy of a built-in one, with ids of its own', async () => {
    const { user, changed } = setup()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Start a guide as a copy of' }), 'four-parts')
    const form = within(screen.getByRole('form', { name: 'Edit Four parts, changed' }))
    expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('Four parts, changed')
    await user.click(form.getByRole('button', { name: 'Keep' }))
    const list = changed.mock.calls[0][0]
    expect(list.map(g => g.name)).toEqual(['My shape', 'Four parts, changed'])
    expect(list[1].id).not.toBe('four-parts')
    expect(list[1].beats.map(b => b.name)).toEqual(['Introduction', 'Development', 'Turn', 'Bringing together'])
    expect(list[1].beats.some(b => b.id === 'introduce')).toBe(false)
  })

  it('changes one and leaves it as it was when Not now is pressed', async () => {
    const { user, changed } = setup()
    await user.click(screen.getByRole('button', { name: 'Change My shape' }))
    const form = within(screen.getByRole('form', { name: 'Edit My shape' }))
    await user.type(form.getByRole('textbox', { name: 'Name' }), ' again')
    await user.click(form.getByRole('button', { name: 'Not now' }))
    expect(changed).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Change My shape' }))
    await user.click(within(screen.getByRole('form', { name: 'Edit My shape' })).getByRole('button', { name: 'Remove beat 1' }))
    await user.click(within(screen.getByRole('form', { name: 'Edit My shape' })).getByRole('button', { name: 'Keep' }))
    expect(changed.mock.calls[0][0][0].beats).toEqual([])
  })

  it('asks before a guide is deleted', async () => {
    const { user, changed } = setup()
    await user.click(screen.getByRole('button', { name: 'Delete My shape' }))
    expect(changed).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    await user.click(screen.getByRole('button', { name: 'Delete My shape' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(changed).toHaveBeenCalledWith([])
  })
})
