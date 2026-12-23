import { describe, expect, it, vi } from 'vitest'
import { getBookProgress } from './bookProgressApi'
import { ApiError } from './client'
import { getChapterDraft, getWordCounts, putMomentDraft } from './draftFetch'
import {
  getOutlineSnapshot, getPlotSnapshot, getProjectSettingsLog, getRevisionSnapshot, getUserSettingsLog, listOutlineHistory, listPlotHistory,
  listRevisionSummaries,
} from './historyFetch'
import { emptyStory } from '../assets/Interfaces/writer/characters/story'
import { getExtrasPreview, getReaderExtras } from './bookPublishing'
import { getBookExtras } from './reader'
import { createCharacter, deleteCharacter, getCharacter, listAllCharacters, listCharacters, putCharacter } from './charactersApi'
import { discardBiomeChanges, getBiomeCatalog, getProjectBiomes, getPublishedBiomes, publishBiomes, putBiomeDraft, putProjectBiomes, restoreBiomeVersion } from './mapBiomesApi'
import { createItem, deleteItem, getItem, getItemKinds, listAllItems, listItems, putItem } from './itemsApi'
import { getCharacterLibrary } from './characterLibraryApi'
import { createMap, deleteMap, getMap, listMaps, listOutlines, listPlaces, makePlaceOfShape, putMap, createMapVersion } from './mapsApi'
import { getOutline, putOutline } from './outlineApi'
import { getPlot, putPlot } from './plotApi'
import { createProject, deleteProject, getProject, getProjectsOverview, updateProject } from './projectsApi'
import {
  discardElementCardChanges, discardPresetChanges, getPresets, getPublishedPresets, publishElementCard, publishPreset, putPresets, restoreElementCardVersion,
  restorePresetVersion, unpublishElementCard, unpublishPreset,
} from './presetsApi'
import { listPublications, publishChapter } from './publicationFetch'
import { emptyPlan, getPlan, getWriterSchedule, putLibrary, putOwn, putPlan, putPledge } from './scheduleApi'
import { clearCompleted, enrol, getTraining, leave, recordAttempt, recordExercises, saveTrainingContent, setCompleted } from './trainingApi'

// Each call to the backend asks for the route, with the verb and body, the backend expects: a table of them, with an id that needs escaping
// so that a path never changes shape (an id such as "a/b c" must stay one path segment).

const ID = 'a/b c'
const ESC = 'a%2Fb%20c'

function answerWith(body: unknown = {}, init: { ok?: boolean; status?: number } = {}) {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: init.ok ?? true, status: init.status ?? 200, statusText: 'x', json: async () => body }))
  vi.stubGlobal('fetch', fn)
  return fn
}

const TREE = { schemaVersion: 2, nodes: [] }
const MAP = { schemaVersion: 2, id: ID, title: 'W', level: 'planetary' as const, mapFormat: 2, base: { biome: 'saltwater', height: -3000 }, units: 'metric' as const, parentId: null, order: 0, width: 2, height: 2, cellSize: 1, unit: 'cells', pace: null, layers: [], symbols: [], labels: [], shapes: [], scaleBar: true, compass: true, legend: false, updatedAt: '2026-01-01T00:00:00Z' }
const ITEM = { schemaVersion: 2, id: ID, name: 'Key', order: 0, kind: 'tool', description: '', notes: '', color: '', counted: false, holdings: [], states: [], setAside: [], updatedAt: '2026-01-01T00:00:00Z' }
const CHARACTER = { schemaVersion: 2, id: ID, name: 'Ada', order: 0, portrait: {}, ...emptyStory(), updatedAt: '2026-01-01T00:00:00Z' }
const CASES: Array<[string, () => Promise<unknown>, string, string, unknown?]> = [
  ['getTraining', () => getTraining(), 'GET', '/api/training'],
  ['saveTrainingContent', () => saveTrainingContent({ curricula: [], courses: [] }), 'PUT', '/api/training/content', { curricula: [], courses: [] }],
  ['enrol', () => enrol(ID), 'PUT', `/api/training/enrolments/${ESC}`],
  ['leave', () => leave(ID), 'DELETE', `/api/training/enrolments/${ESC}`],
  ['setCompleted', () => setCompleted(ID), 'PUT', `/api/training/completions/${ESC}`],
  ['clearCompleted', () => clearCompleted(ID), 'DELETE', `/api/training/completions/${ESC}`],
  ['recordAttempt', () => recordAttempt(ID, 80), 'POST', `/api/training/attempts/${ESC}`, { score: 80, answers: [] }],
  ['recordExercises', () => recordExercises(ID, [{ key: 'e#q1', credit: 1, text: 'face' }], true), 'POST', `/api/training/exercises/${ESC}`, { answers: [{ key: 'e#q1', credit: 1, text: 'face' }], done: true }],
  ['getProjectsOverview', () => getProjectsOverview(), 'GET', '/api/projects/overview'],
  ['createProject', () => createProject('Title'), 'POST', '/api/projects', { title: 'Title' }],
  ['getProject', () => getProject(ID), 'GET', `/api/projects/${ESC}`],
  ['updateProject', () => updateProject(ID, { themeHue: 5 }), 'PATCH', `/api/projects/${ESC}`, { themeHue: 5 }],
  ['deleteProject', () => deleteProject(ID), 'DELETE', `/api/projects/${ESC}`],
  ['getOutline', () => getOutline(ID), 'GET', `/api/projects/${ESC}/outline`],
  ['getPlan', () => getPlan(ID), 'GET', `/api/projects/${ESC}/plan`],
  ['putPlan', () => putPlan(ID, emptyPlan()), 'PUT', `/api/projects/${ESC}/plan`, emptyPlan()],
  ['getWriterSchedule', () => getWriterSchedule(), 'GET', '/api/writer-schedule'],
  ['putPledge', () => putPledge({ low: 1, high: 2, per: 'week', times: [], shares: {} }), 'PUT', '/api/writer-schedule/pledge', { low: 1, high: 2, per: 'week', times: [], shares: {} }],
  ['putLibrary', () => putLibrary([]), 'PUT', '/api/writer-schedule/library', []],
  ['putOwn', () => putOwn({ items: [], occurrences: [] }), 'PUT', '/api/writer-schedule/own', { items: [], occurrences: [] }],
  ['putOutline', () => putOutline(ID, TREE), 'PUT', `/api/projects/${ESC}/outline`, TREE],
  ['getPlot', () => getPlot(ID), 'GET', `/api/projects/${ESC}/plot`],
  ['putPlot', () => putPlot(ID, TREE), 'PUT', `/api/projects/${ESC}/plot`, TREE],
  ['listMaps', () => listMaps(ID), 'GET', `/api/projects/${ESC}/maps`],
  ['createMap', () => createMap(ID, { title: 'W' }), 'POST', `/api/projects/${ESC}/maps`, { title: 'W' }],
  ['getMap', () => getMap(ID, ID), 'GET', `/api/projects/${ESC}/maps/${ESC}`],
  ['putMap', () => putMap(ID, MAP), 'PUT', `/api/projects/${ESC}/maps/${ESC}`, MAP],
  ['listPlaces', () => listPlaces(ID), 'GET', `/api/projects/${ESC}/maps/places/all`],
  ['listOutlines', () => listOutlines(ID), 'GET', `/api/projects/${ESC}/maps/outlines/all`],
  ['makePlaceOfShape', () => makePlaceOfShape(ID, 'm 1', 's 1', { title: 'Fen' }), 'POST', `/api/projects/${ESC}/maps/m%201/shapes/s%201/place`, { title: 'Fen' }],
  ['getProjectBiomes', () => getProjectBiomes(ID), 'GET', `/api/projects/${ESC}/map-biomes`],
  ['putProjectBiomes', () => putProjectBiomes(ID, []), 'PUT', `/api/projects/${ESC}/map-biomes`, { biomes: [] }],
  ['getBiomeCatalog', () => getBiomeCatalog(), 'GET', '/api/map-biomes'],
  ['putBiomeDraft', () => putBiomeDraft([]), 'PUT', '/api/map-biomes', { biomes: [] }],
  ['getPublishedBiomes', () => getPublishedBiomes(), 'GET', '/api/map-biomes/published'],
  ['publishBiomes', () => publishBiomes(), 'POST', '/api/map-biomes/publish'],
  ['discardBiomeChanges', () => discardBiomeChanges(), 'POST', '/api/map-biomes/discard'],
  ['restoreBiomeVersion', () => restoreBiomeVersion(3), 'POST', '/api/map-biomes/restore/3'],
  ['deleteMap', () => deleteMap(ID, ID), 'DELETE', `/api/projects/${ESC}/maps/${ESC}`],
  ['listCharacters', () => listCharacters(ID), 'GET', `/api/projects/${ESC}/characters`],
  ['listAllCharacters', () => listAllCharacters(ID), 'GET', `/api/projects/${ESC}/characters/all`],
  ['createCharacter', () => createCharacter(ID, { name: 'Ada' }), 'POST', `/api/projects/${ESC}/characters`, { name: 'Ada' }],
  ['getCharacter', () => getCharacter(ID, ID), 'GET', `/api/projects/${ESC}/characters/${ESC}`],
  ['putCharacter', () => putCharacter(ID, CHARACTER), 'PUT', `/api/projects/${ESC}/characters/${ESC}`, CHARACTER],
  ['deleteCharacter', () => deleteCharacter(ID, ID), 'DELETE', `/api/projects/${ESC}/characters/${ESC}`],
  ['listItems', () => listItems(ID), 'GET', `/api/projects/${ESC}/items`],
  ['listAllItems', () => listAllItems(ID), 'GET', `/api/projects/${ESC}/items/all`],
  ['createItem', () => createItem(ID, { name: 'Key' }), 'POST', `/api/projects/${ESC}/items`, { name: 'Key' }],
  ['getItem', () => getItem(ID, ID), 'GET', `/api/projects/${ESC}/items/${ESC}`],
  ['putItem', () => putItem(ID, ITEM), 'PUT', `/api/projects/${ESC}/items/${ESC}`, ITEM],
  ['deleteItem', () => deleteItem(ID, ID), 'DELETE', `/api/projects/${ESC}/items/${ESC}`],
  ['getItemKinds', () => getItemKinds(), 'GET', '/api/item-kinds'],
  ['getCharacterLibrary', () => getCharacterLibrary(), 'GET', '/api/character-library'],
  ['createMapVersion', () => createMapVersion(ID, ID, { title: 'Later', appliesFrom: 'c2' }), 'POST', `/api/projects/${ESC}/maps/${ESC}/versions`, { title: 'Later', appliesFrom: 'c2' }],
  ['getReaderExtras', () => getReaderExtras(ID), 'GET', `/api/projects/${ESC}/reader-extras`],
  ['getExtrasPreview', () => getExtrasPreview(ID, ID, 3), 'GET', `/api/projects/${ESC}/books/${ESC}/extras-preview?chapter=3`],
  ['getBookExtras', () => getBookExtras(ID), 'GET', `/api/reader/books/${ESC}/extras`],
  ['getBookProgress', () => getBookProgress(ID), 'GET', `/api/projects/${ESC}/book-progress`],
  ['listOutlineHistory', () => listOutlineHistory(ID), 'GET', `/api/projects/${ESC}/outline/history`],
  ['getOutlineSnapshot', () => getOutlineSnapshot(ID, ID), 'GET', `/api/projects/${ESC}/outline/history/${ESC}`],
  ['listPlotHistory', () => listPlotHistory(ID), 'GET', `/api/projects/${ESC}/plot/history`],
  ['getPlotSnapshot', () => getPlotSnapshot(ID, ID), 'GET', `/api/projects/${ESC}/plot/history/${ESC}`],
  ['listRevisionSummaries', () => listRevisionSummaries(ID, ID), 'GET', `/api/projects/${ESC}/revisions/${ESC}`],
  ['getRevisionSnapshot', () => getRevisionSnapshot(ID, ID, ID), 'GET', `/api/projects/${ESC}/revisions/${ESC}/${ESC}`],
  ['getProjectSettingsLog', () => getProjectSettingsLog(ID), 'GET', `/api/projects/${ESC}/settings-log`],
  ['getUserSettingsLog', () => getUserSettingsLog(), 'GET', '/api/user-settings/activity'],
  ['listPublications', () => listPublications(ID, ID), 'GET', `/api/projects/${ESC}/publications/${ESC}`],
  ['publishChapter', () => publishChapter(ID, ID), 'POST', `/api/projects/${ESC}/publications/${ESC}`, {}],
  ['getPresets', () => getPresets(), 'GET', '/api/presets'],
  ['putPresets', () => putPresets({ presets: [] }), 'PUT', '/api/presets', { presets: [] }],
  ['getPublishedPresets', () => getPublishedPresets(), 'GET', '/api/presets/published'],
  ['publishPreset', () => publishPreset(ID), 'POST', `/api/presets/${ESC}/publish`],
  ['unpublishPreset', () => unpublishPreset(ID), 'POST', `/api/presets/${ESC}/unpublish`],
  ['discardPresetChanges', () => discardPresetChanges(ID), 'POST', `/api/presets/${ESC}/discard`],
  ['restorePresetVersion', () => restorePresetVersion(ID, 3), 'POST', `/api/presets/${ESC}/restore/3`],
  ['publishElementCard', () => publishElementCard('character'), 'POST', '/api/presets/elements/character/publish'],
  ['unpublishElementCard', () => unpublishElementCard('character'), 'POST', '/api/presets/elements/character/unpublish'],
  ['discardElementCardChanges', () => discardElementCardChanges('theme'), 'POST', '/api/presets/elements/theme/discard'],
  ['restoreElementCardVersion', () => restoreElementCardVersion('theme', 2), 'POST', '/api/presets/elements/theme/restore/2'],
  ['putMomentDraft', () => putMomentDraft(ID, ID, ID, 'Text'), 'PUT', `/api/projects/${ESC}/draft/chapter/${ESC}/moment/${ESC}`, { outlineNodeId: ID, body: 'Text' }],
]

describe('api: the routes', () => {
  it.each(CASES)('%s', async (_name, call, method, url, body) => {
    const fetchMock = answerWith({ perChapter: [], perBook: [] })
    await call()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [sentUrl, init] = fetchMock.mock.calls[0]
    expect(sentUrl).toBe(url)
    expect(init?.method ?? 'GET').toBe(method)
    expect(init?.body === undefined ? undefined : JSON.parse(String(init.body))).toEqual(body)
  })
})

describe('api: a chapter\'s draft', () => {
  it('is read from the chapter\'s draft route', async () => {
    const fetchMock = answerWith({ schemaVersion: 2, chapterId: 'c1', updatedAt: 't', moments: { m1: { body: 'Hi' } } })
    const draft = await getChapterDraft('p1', 'c1')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/projects/p1/draft/chapter/c1')
    expect(draft.moments).toEqual({ m1: { body: 'Hi' } })
  })

  it('is empty, not an error, when the chapter has never been written in', async () => {
    answerWith({ detail: 'No draft' }, { ok: false, status: 404 })
    const draft = await getChapterDraft('p1', 'c1')
    expect(draft).toMatchObject({ schemaVersion: 2, chapterId: 'c1', moments: {} })
    expect(typeof draft.updatedAt).toBe('string')
  })

  it('passes on any other failure', async () => {
    answerWith({ detail: 'Damaged' }, { ok: false, status: 409 })
    const error = await getChapterDraft('p1', 'c1').catch(e => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
  })
})

describe('api: word counts', () => {
  it('are keyed by chapter, by book and by every node, from the analytics', async () => {
    const fetchMock = answerWith({
      perChapter: [{ nodeId: 'c1', wordCount: 120 }, { nodeId: 'c2', wordCount: 80 }],
      perBook: [{ nodeId: 'b1', wordCount: 200 }],
      nodeWordCounts: { m1: 70, m2: 50 },
    })
    const counts = await getWordCounts('p1')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/projects/p1/analytics')
    expect(counts).toEqual({ chapters: { c1: 120, c2: 80 }, books: { b1: 200 }, nodes: { m1: 70, m2: 50 } })
  })

  it('have no node counts when the backend gives none', async () => {
    answerWith({ perChapter: [], perBook: [] })
    expect((await getWordCounts('p1')).nodes).toEqual({})
  })
})
