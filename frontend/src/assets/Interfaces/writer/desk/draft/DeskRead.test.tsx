import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../../deskSwitch', () => ({ DESK: true }))
// (The other tabs of the desk are not what is looked at here.)
vi.mock('../../bookcase/plot/PlotTile', () => ({ default: () => null }))
vi.mock('../plot/PlotTab', () => ({ default: () => null }))
vi.mock('../notes/NotesTab', () => ({ default: () => null }))
vi.mock('../../bookcase/settings/SettingsTile', () => ({ default: () => null }))

import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import OpenShelf from '../../bookcase/OpenShelf'
import { NO_BARS } from '../../bookcase/shelfBars'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'

// The desk's Read (D9) in the open shelf, on the real workspace with a stand-in for the server: the text in pages to be read and not changed, its looks,
// the notes on a sentence, the page's set-up, the findings and the export. (There is no layout here: how the text falls into pages is the browser's.)

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'),
  outlineNode('c1', 'chapter', 'b1', 'The ferry'), free('t1', 'c1'),
  outlineNode('c2', 'chapter', 'b1', 'The vault', 1), outlineNode('s1', 'scene', 'c2', 'The door'), free('f1', 's1'),
]
const TEXTS = { c1: { t1: 'The ferry came in. Wenna saw the lantern, the lantern, the lantern.' }, c2: { f1: 'The door was brass. It was cold.' } }
const PLOT = [plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job')]

let w: WriterWorkspace
function Harness() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={1400} height={800} pen="Jordan Ellis" bars={NO_BARS} onClose={() => {}} onQuiet={() => {}} /> : null
}
async function open(picked: string) {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend(TEXTS)
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    if (path.endsWith('/desk')) return { stoppedAt: null, next: '' }
    if (path.endsWith('/notes')) return []
    return draft.answer(path, method, init)
  })
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  act(() => w.pickOutline(picked))
  await waitFor(() => expect(document.querySelector('.bkDraft .dkc')).toBeTruthy())
  const user = userEvent.setup()
  await user.click(page().getByRole('button', { name: 'Read' }))
  await page().findByRole('document')
  return { server: draft.server, user }
}
const page = () => within(document.querySelector<HTMLElement>('.bkDraft')!)
const read = () => document.querySelector<HTMLElement>('.dkRead')!
const sentence = (words: string) => [...document.querySelectorAll<HTMLElement>('.dkRead [data-sentence]')].find(el => el.textContent?.includes(words))!
const said = () => document.querySelector('.bkDSaid')?.textContent ?? ''
const setup = () => w.activeProject?.settings.draftFormat

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })

describe('the Draft as a desk is written or read', () => {
  it('Read sets the text in pages, to be read and not changed', async () => {
    const { user } = await open('c2')
    expect(within(page().getByRole('group', { name: 'How the draft shows' })).getAllByRole('button').map(b => `${b.getAttribute('aria-label')}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`)).toEqual(['Write', 'Read*'])
    // A page is drawn round the text, and the pages are turned under it.
    expect(document.querySelectorAll('.dkRead .dkLeaf')).toHaveLength(1)
    expect(within(page().getByRole('group', { name: 'Pages' })).getByRole('status').textContent).toBe('Page 1 of 1')
    expect(page().getByRole('button', { name: 'The next page' })).toBeDisabled()
    // The chapter opens it; the words are there, and nothing of them can be typed in.
    expect(page().getByRole('heading', { name: 'The vault' })).toBeTruthy()
    expect(sentence('The door was brass.')).toBeTruthy()
    expect(page().queryByRole('textbox', { name: /, draft$/ })).toBeNull()
    expect(document.querySelector('.dkRead [contenteditable="true"]')).toBeNull()
    // Back to writing.
    await user.click(page().getByRole('button', { name: 'Write' }))
    expect(document.querySelector('.dkRead')).toBeNull()
    expect(await page().findByRole('textbox', { name: /^Scene 1.*, draft$/ })).toBeTruthy()
  })

  it('has its looks: a book\u2019s page, a manuscript, an e-reader, another typeface, a night page', async () => {
    const { user } = await open('c2')
    const looks = within(page().getByRole('group', { name: 'How the page looks' }))
    expect(looks.getByRole('button', { name: 'Book' })).toHaveAttribute('aria-pressed', 'true')
    expect(read().className).toContain('dkRead--book')
    const leaf = () => document.querySelector<HTMLElement>('.dkRead .dkLeaf')!.style
    expect([leaf().width, leaf().height]).toEqual(['528px', '816px'])
    await user.click(looks.getByRole('button', { name: 'Manuscript' }))
    expect(read().className).toContain('dkRead--manuscript')
    expect([leaf().width, leaf().height]).toEqual(['816px', '1056px'])
    // A manuscript's page says whose it is, and its number.
    expect(document.querySelector('.dkRead .dkLeafHead')?.textContent).toBe('Ellis / LOW WATER / 1')
    await user.click(looks.getByRole('button', { name: 'E-reader' }))
    expect(read().className).toContain('dkRead--ereader')
    await user.selectOptions(page().getByRole('combobox', { name: 'Typeface' }), 'sans')
    expect(read().className).toContain('dkRead--faced')
    await user.click(page().getByRole('button', { name: 'Night page' }))
    expect(document.querySelector('.bkPaper')?.className).toContain('bkPaper--night')
    // The look is kept for the next reading.
    await user.click(page().getByRole('button', { name: 'Write' }))
    await user.click(page().getByRole('button', { name: 'Read' }))
    expect(read().className).toContain('dkRead--ereader')
  })

  it('a sentence pressed is noted: a flag type with a message or none, or how it is liked', async () => {
    const { server, user } = await open('c2')
    fireEvent.mouseUp(sentence('It was cold.'), { button: 0 })
    const pop = within(await screen.findByRole('dialog', { name: 'Notes on these words' }))
    const hearts = within(pop.getByRole('group', { name: 'How these words are' })).getAllByRole('button')
    expect(hearts.map(b => b.getAttribute('aria-label'))).toEqual(['Like', 'Love', 'Dislike', 'Hate'])
    await user.click(hearts[1])
    await waitFor(() => expect(server.marks.map(m => [m.kind, m.value, m.start, m.end])).toEqual([['reaction', 2, 20, 32]]))
    await user.click(pop.getByRole('button', { name: 'Remove' }))
    await user.type(pop.getByRole('textbox'), 'We know it is cold.')
    await user.click(pop.getByRole('button', { name: /Add note/ }))
    await waitFor(() => expect(server.flags.map(f => [f.type, f.note, f.snippet])).toEqual([['remove', 'We know it is cold.', 'It was cold.']]))
    expect(said()).toBe('Added. It is in Notes.')
  })
})

describe('the page\u2019s set-up, beside the page', () => {
  it('sets the page, how a chapter opens, the running heads and the numbers', async () => {
    const { user } = await open('c2')
    await user.click(page().getByRole('button', { name: 'The page\u2019s set-up' }))
    const col = within(page().getByRole('complementary', { name: 'The page' }))
    await user.selectOptions(col.getByRole('combobox', { name: 'Page size' }), '6x9')
    await waitFor(() => expect(setup()?.page).toMatchObject({ size: '6x9', chapterNewPage: true, chapterSink: 'third' }))
    expect(document.querySelector<HTMLElement>('.dkRead .dkLeaf')!.style.width).toBe('576px')
    fireEvent.change(col.getByRole('spinbutton', { name: 'Inside margin, in inches' }), { target: { value: '1' } })
    await waitFor(() => expect(setup()?.page?.marginInside).toBe(1))
    // How a chapter opens is seen on the page at once.
    expect(read().className).toContain('dkRead--opens')
    expect(read().className).toContain('dkRead--head-number-title')
    await user.selectOptions(col.getByRole('combobox', { name: 'What a chapter\u2019s heading says' }), 'title')
    await user.click(col.getByRole('checkbox', { name: 'On a new page' }))
    await user.click(col.getByRole('checkbox', { name: 'With a large first letter' }))
    await waitFor(() => expect(setup()?.page).toMatchObject({ chapterHead: 'title', chapterNewPage: false, dropCap: true }))
    expect(read().className).toContain('dkRead--head-title')
    expect(read().className).toContain('dkRead--dropcap')
    expect(read().className).not.toContain('dkRead--opens')
    await user.selectOptions(col.getByRole('combobox', { name: 'At the head of a right-hand page' }), 'chapter')
    await user.selectOptions(col.getByRole('combobox', { name: 'Where the page number is' }), 'none')
    await waitFor(() => expect(setup()?.page).toMatchObject({ runningRight: 'chapter', runningLeft: 'author', pageNumber: 'none' }))
    // The text's own look is set here too, and the column closes.
    expect(col.getByRole('group', { name: 'How the text looks' })).toBeTruthy()
    await user.click(col.getByRole('button', { name: 'Close the page' }))
    expect(page().queryByRole('complementary', { name: 'The page' })).toBeNull()
  })

  it('gives a book its front and back pages', async () => {
    const { user } = await open('b1')
    await user.click(page().getByRole('button', { name: 'The page\u2019s set-up' }))
    const col = within(page().getByRole('complementary', { name: 'The page' }))
    expect(document.querySelector('.dkRead .dkMatter')).toBeNull()
    await user.click(col.getByRole('checkbox', { name: 'A title page' }))
    const title = within(await page().findByRole('region', { name: 'Title page' }))
    expect(title.getByRole('heading', { name: 'Low Water' })).toBeTruthy()
    expect(title.getByText('Jordan Ellis')).toBeTruthy()
    await user.click(col.getByRole('checkbox', { name: 'A copyright page' }))
    expect(within(page().getByRole('region', { name: 'Copyright page' })).getByText(/^Copyright \u00a9 \d{4} Jordan Ellis$/)).toBeTruthy()
    fireEvent.change(col.getByRole('textbox', { name: 'The copyright page\u2019s words' }), { target: { value: 'All rights reserved.\n\nFirst edition.' } })
    await waitFor(() => expect([...page().getByRole('region', { name: 'Copyright page' }).querySelectorAll('p')].map(p => p.textContent)).toEqual(['All rights reserved.', 'First edition.']))
    await user.click(col.getByRole('checkbox', { name: 'A dedication' }))
    fireEvent.change(col.getByRole('textbox', { name: 'The dedication' }), { target: { value: 'For Wenna.' } })
    expect(await within(page().getByRole('region', { name: 'Dedication' })).findByText('For Wenna.')).toBeTruthy()
    // The contents: the book's chapters.
    await user.click(col.getByRole('checkbox', { name: 'Contents' }))
    expect([...page().getByRole('region', { name: 'Contents' }).querySelectorAll('li span:first-child')].map(s => s.textContent)).toEqual(['Chapter 1: The ferry', 'Chapter 2: The vault'])
    await user.click(col.getByRole('checkbox', { name: 'About the author, at the end' }))
    fireEvent.change(col.getByRole('textbox', { name: 'About the author' }), { target: { value: 'Jordan Ellis lives by a harbour.' } })
    expect(await within(page().getByRole('region', { name: 'About the author' })).findByText('Jordan Ellis lives by a harbour.')).toBeTruthy()
    expect(setup()?.matter).toMatchObject({ titlePage: true, copyright: true, copyrightText: 'All rights reserved.\n\nFirst edition.', dedication: true, contents: true, about: true })
    // They are a book's: a manuscript has none.
    await user.click(within(page().getByRole('group', { name: 'How the page looks' })).getByRole('button', { name: 'Manuscript' }))
    expect(document.querySelector('.dkRead .dkMatter')).toBeNull()
  })
})

describe('what a reading-over found, beside the page', () => {
  it('is a list: a finding goes to its sentence, and can be made a note', async () => {
    const { server, user } = await open('c1')
    await user.click(page().getByRole('button', { name: 'Findings' }))
    const col = within(page().getByRole('complementary', { name: 'Findings' }))
    expect(col.getByText(/marks nothing on the page/)).toBeTruthy()
    await user.click(col.getByRole('button', { name: 'Read this text over' }))
    const words = within(col.getByRole('list', { name: 'Repeated words' }))
    const lantern = words.getByRole('button', { name: /^lantern/ })
    expect(lantern.textContent).toContain('\u00d73')
    // Nothing is marked on the page; the finding pressed goes to its sentence, the next place at each press.
    expect(document.querySelector('.dkRead .bkFound')).toBeNull()
    await user.click(lantern)
    await waitFor(() => expect(document.querySelector('.dkRead .bkHere')?.textContent).toContain('Wenna saw the lantern'))
    expect(lantern.textContent).toContain('1 of 3')
    await user.click(lantern)
    expect(lantern.textContent).toContain('2 of 3')
    await user.click(words.getByRole('button', { name: 'Make a note of lantern' }))
    await waitFor(() => expect(server.flags.map(f => [f.scope, f.type, f.note, f.momentId])).toEqual([['passage', 'review', 'A repeated word: \u201clantern\u201d, 3 times in this chapter.', 't1']]))
    expect(server.flags[0].snippet).toBe('Wenna saw the lantern, the lantern, the lantern.')
    expect(said()).toBe('Noted. It is in Notes.')
    expect(col.getByText(/^\d+% dialogue/)).toBeTruthy()
  })
})

describe('the export', () => {
  it('opens from Read\u2019s bar, with its own form', async () => {
    const { user } = await open('c2')
    await user.click(page().getByRole('button', { name: 'Export' }))
    const col = within(page().getByRole('complementary', { name: 'Export' }))
    expect(col.getByRole('combobox', { name: 'Page size' })).toBeTruthy()
    await user.click(col.getByRole('button', { name: 'Close export' }))
    expect(page().queryByRole('complementary', { name: 'Export' })).toBeNull()
  })
})
