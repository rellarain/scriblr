import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Dictionary } from '../../../../api/dictionaryApi'
import { mockFetchBy } from '../../../../test/mockFetch'
import DictionaryConsole from './DictionaryConsole'

// Configuration > Dictionary (the four consoles, R7) against a backend that keeps one dictionary: the words (found, added, edited, taken out), the
// rules saved together (or discarded), a sentence to try them on, and the starter set put back.

const START: Dictionary = {
  schemaVersion: 1, updatedAt: null,
  parts: [{ id: 'noun', name: 'noun' }, { id: 'verb', name: 'verb' }, { id: 'article', name: 'article' }, { id: 'adverb', name: 'adverb' }],
  words: { the: ['article'], frost: ['noun'], came: ['verb'], early: ['adverb'], fall: ['noun', 'verb'] },
  phrases: [{ id: 'subject', name: 'Subject phrase', position: 'beforeVerb', slots: [{ parts: ['article'], repeat: 'optional' }, { parts: ['noun'], repeat: 'one' }] }],
  clauses: { punctuation: [',', ';'], conjunctions: ['and', 'because'] },
}

let current: Dictionary
let calls: Array<{ method: string; url: string; body: unknown }>

beforeEach(() => {
  current = structuredClone(START)
  calls = []
  mockFetchBy((url, init) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (method !== 'GET') calls.push({ method, url, body })
    const word = url.match(/\/dictionary\/words\/([^/?]+)/)?.[1]
    if (word && method === 'PUT') {
      const key = decodeURIComponent(word).toLowerCase()
      if (body.parts.length) current.words[key] = body.parts
      else delete current.words[key]
    } else if (word && method === 'DELETE') delete current.words[decodeURIComponent(word)]
    else if (url.endsWith('/dictionary/rules')) current = { ...current, ...body }
    else if (url.endsWith('/dictionary/reset')) current = structuredClone(START)
    return structuredClone(current)
  })
})

const words = () => screen.getByRole('region', { name: 'Words' })
const rowOf = (word: string) => within(words()).getByText(word, { selector: 'b' }).closest('li') as HTMLElement

describe('the words', () => {
  it('lists each word with its parts of speech, counts them, and finds one', async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    expect(await screen.findByText('Words · 5')).toBeTruthy()
    expect(within(rowOf('fall')).getAllByText(/noun|verb/).map(t => t.textContent)).toEqual(['noun', 'verb'])
    await user.type(within(words()).getByRole('searchbox', { name: 'Find a word' }), 'fr')
    expect(within(words()).getAllByRole('listitem').map(li => li.querySelector('b')?.textContent)).toEqual(['frost'])
  })

  it('adds a word with its parts, the first chosen first', async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    await screen.findByText('Words · 5')
    const add = within(words()).getByRole('group', { name: 'Add a word' })
    await user.type(within(add).getByRole('textbox', { name: 'New word' }), 'Thaw')
    await user.click(within(add).getByRole('button', { name: 'verb' }))
    await user.click(within(add).getByRole('button', { name: 'noun' }))
    await user.click(within(add).getByRole('button', { name: /Word/ }))
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/dictionary/words/Thaw', body: { parts: ['verb', 'noun'] } })
    expect(await screen.findByText('Words · 6')).toBeTruthy()
    expect(rowOf('thaw')).toBeTruthy()
  })

  it("edits a word's parts, and takes one out once asked", async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    await screen.findByText('Words · 5')
    await user.click(within(rowOf('fall')).getByRole('button', { name: 'Edit fall' }))
    await user.click(within(rowOf('fall')).getByRole('button', { name: /noun/ }))
    await user.click(within(rowOf('fall')).getByRole('button', { name: 'Save fall' }))
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', body: { parts: ['verb'] } })
    await user.click(within(rowOf('frost')).getByRole('button', { name: 'Delete frost' }))
    expect(calls.at(-1)?.method).toBe('PUT')
    await user.click(within(rowOf('frost')).getByRole('button', { name: 'Take frost out' }))
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: '/api/dictionary/words/frost' })
    expect(await screen.findByText('Words · 4')).toBeTruthy()
  })
})

describe('the rules', () => {
  it('are saved together, or put back as they were', async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    await screen.findByText('Words · 5')
    const save = screen.getAllByRole('button', { name: 'Save rules' })[0]
    expect(save).toBeDisabled()
    const phrase = screen.getByRole('group', { name: 'Subject phrase' })
    await user.clear(within(phrase).getByRole('textbox', { name: 'Phrase type name' }))
    await user.type(within(phrase).getByRole('textbox', { name: 'Phrase type name' }), 'Subject')
    await user.click(within(screen.getByRole('group', { name: 'Part 2 of Subject' })).getByRole('button', { name: 'verb' }))
    expect(within(screen.getByRole('group', { name: 'Subject' })).getByLabelText('Pattern').textContent).toBe('article? + noun | verb')
    await user.clear(screen.getByRole('textbox', { name: 'Clause words' }))
    await user.type(screen.getByRole('textbox', { name: 'Clause words' }), 'and, but because')
    await user.click(save)
    const sent = calls.at(-1)!
    expect(sent).toMatchObject({ method: 'PUT', url: '/api/dictionary/rules' })
    expect((sent.body as Dictionary).phrases[0]).toMatchObject({ name: 'Subject', slots: [{ parts: ['article'] }, { parts: ['noun', 'verb'] }] })
    expect((sent.body as Dictionary).clauses.conjunctions).toEqual(['and', 'but', 'because'])
    expect(await screen.findByText('The rules are saved.')).toBeTruthy()
  })

  it('discards changes not saved', async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    await screen.findByText('Words · 5')
    await user.click(screen.getByRole('button', { name: 'Delete adverb' }))
    expect(screen.getByText('The rules have changes not saved yet.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('textbox', { name: 'Name of adverb' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('try a sentence: its words, clauses and phrases as the rules have them', async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    await screen.findByText('Words · 5')
    const box = screen.getByRole('textbox', { name: 'A sentence to try' })
    await user.clear(box)
    await user.type(box, 'The frost came early, and')
    const spans = within(screen.getByRole('list', { name: 'Its clauses and phrases' })).getAllByRole('listitem').map(li => li.textContent)
    expect(spans).toEqual(['Clause The frost came early', 'Clause and', 'Subject phrase The frost'])
  })

  it('puts the starter set back once asked', async () => {
    const user = userEvent.setup()
    render(<DictionaryConsole />)
    await screen.findByText('Words · 5')
    await user.click(screen.getByRole('button', { name: /The starter English set/ }))
    expect(calls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Put the starter set back' }))
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/dictionary/reset' })
  })
})
