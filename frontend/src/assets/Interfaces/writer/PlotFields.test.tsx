import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SAT_QUIET, themeColorCss } from '../../../theme/bookColors'
import { __resetSettingsForTests } from '../../../settings/settingsStore'
import type { OutlineNode, PlotNode } from '../../../api/types'
import { holdTile } from '../../../test/tileDrag'
import { PlotEditor, OUTLINE, outlineNode, placing, plotNode, startingPlot, useFakeWorkspace } from './plotTestWorkspace'
import { syncReferences } from './plotFields'
import { ELEMENT_LABEL, PLOT_ELEMENTS } from './plotElements'

function Editor({ start = startingPlot(), focused = 'line', onNodes, outline }: { start?: PlotNode[]; focused?: string; onNodes?: (n: PlotNode[]) => void; outline?: OutlineNode[] }) {
  const { w, plotNodes } = useFakeWorkspace(start, focused, outline)
  onNodes?.(plotNodes)
  return <PlotEditor w={w} />
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}$`)) as HTMLInputElement
const toggle = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const titles = () => screen.queryAllByLabelText(/value title$/).map(i => (i as HTMLInputElement).value)
const openAll = () => screen.queryAllByRole('button', { expanded: false, name: /^Expand/ }).forEach(b => fireEvent.click(b))
// The console's tiles are regions too; the field groups are the others.
const TILES = ['Plot tree', 'Editor']
const fieldGroups = () => screen.getAllByRole('region').map(g => g.getAttribute('aria-label')).filter(l => !TILES.includes(l ?? ''))
const tile = (name: string) => within(screen.getByRole('region', { name }))

describe('the plotline editor: fields and values', () => {
  it('groups the fields: the plotline\'s on top, the category\'s at the bottom, each group open and each field collapsed', () => {
    render(<Editor />)
    const groups = fieldGroups()
    expect(groups).toEqual(['Plotline fields', 'From category: Romance'])
    expect(screen.getByDisplayValue('Setback')).toBeInTheDocument()
    expect(titles()).toEqual([]) // fields start collapsed
    toggle(/^Expand Setback/)
    expect(titles()).toEqual(['Missed train'])
  })

  it('shows unassigned / total on a field and a reference to a category value under its field', () => {
    render(<Editor />)
    expect(screen.getAllByText('1 / 1')).toHaveLength(2) // Setback and Theme
    toggle(/^Expand Theme/)
    expect(screen.getByText('Trust')).toBeInTheDocument() // a read-only reference, not an input
    expect(screen.queryByLabelText('Theme value title')).toBeNull()
  })

  it('hides placed values with Not assigned only', () => {
    const start = startingPlot().map(n => (n.id === 'own' ? { ...n, placements: [placing('ch1')] } : n))
    render(<Editor start={start} />)
    toggle(/^Expand Setback/)
    expect(titles()).toEqual(['Missed train'])
    fireEvent.click(screen.getByRole('button', { name: 'Not assigned only' }))
    expect(titles()).toEqual([])
    expect(screen.getByText('Everything here is assigned.')).toBeInTheDocument()
  })

  it('adds a value from the button, and takes the title up to 50 characters', () => {
    render(<Editor />)
    toggle(/^Expand Setback/)
    fireEvent.click(screen.getByRole('button', { name: /Value/ }))
    const input = screen.getAllByLabelText('Setback value title')[1] as HTMLInputElement
    expect(input.maxLength).toBe(50)
    fireEvent.change(input, { target: { value: 'Loses the key' } })
    expect(titles()).toEqual(['Missed train', 'Loses the key'])
  })

  it('always shows a description under the title, which grows with its text and takes up to 255 characters', () => {
    const onNodes = vi.fn()
    render(<Editor onNodes={onNodes} />)
    toggle(/^Expand Setback/)
    const body = screen.getByLabelText('Setback value description') as HTMLTextAreaElement
    expect(body.tagName).toBe('TEXTAREA')
    expect(body).toHaveAttribute('placeholder', 'Description')
    expect(body.maxLength).toBe(255)
    expect(body).toHaveClass('wrPointBody')
    fireEvent.change(body, { target: { value: 'On a rainy platform' } })
    expect(onNodes.mock.lastCall?.[0].find((n: PlotNode) => n.id === 'own').body).toBe('On a rainy platform')
  })

  it('lets a plotline describe an inherited value under its original\'s description', () => {
    const onNodes = vi.fn()
    const start = startingPlot().map(n => (n.id === 'val' ? { ...n, body: 'Earned slowly' } : n))
    render(<Editor start={start} onNodes={onNodes} />)
    toggle(/^Expand Theme/)
    const card = screen.getByText('Trust').closest('.wrPlotValue') as HTMLElement
    expect(card).toHaveTextContent('Earned slowly')
    const own = within(card).getByLabelText('Theme value description')
    fireEvent.change(own, { target: { value: 'Here, through the storm' } })
    const ref = onNodes.mock.lastCall?.[0].find((n: PlotNode) => n.refId && n.parentId === 'line')
    expect(ref.body).toBe('Here, through the storm')
    expect(ref.title).toBe('')
  })

  it('heads a value card with category › subcategory at the top right, then the plotline and the field', () => {
    render(<Editor />)
    toggle(/^Expand Setback/)
    const card = screen.getByLabelText('Setback value title').closest('.wrPlotValue') as HTMLElement
    expect(card.querySelector('.wrPlotValuePlace')).toHaveTextContent('Romance › Slow burn')
    expect(card.querySelector('.wrValueHead')?.textContent).toBe('Meet cute · Setback')
    expect(card.querySelector('.wrValueHolder')).toHaveTextContent('Meet cute')
    expect(card.querySelector('.wrValueField')).toHaveTextContent('Setback')
  })

  it('discards a new value left blank when focus leaves it', () => {
    render(<Editor />)
    toggle(/^Expand Setback/)
    fireEvent.click(screen.getByRole('button', { name: /Value/ }))
    expect(titles()).toHaveLength(2)
    fireEvent.blur(screen.getAllByLabelText('Setback value title')[1])
    expect(titles()).toEqual(['Missed train'])
  })

  it('will not clear a title while it has a description', () => {
    const start = startingPlot().map(n => (n.id === 'own' ? { ...n, body: 'On a rainy platform' } : n))
    render(<Editor start={start} />)
    toggle(/^Expand Setback/)
    fireEvent.change(screen.getByLabelText('Setback value title'), { target: { value: '' } })
    expect(titles()).toEqual(['Missed train'])
  })
})

describe('keyboard', () => {
  it('Enter adds the next value in the field and focuses it', async () => {
    render(<Editor />)
    toggle(/^Expand Setback/)
    fireEvent.keyDown(screen.getByLabelText('Setback value title'), { key: 'Enter' })
    await waitFor(() => expect(screen.getAllByLabelText('Setback value title')).toHaveLength(2))
    await waitFor(() => expect(screen.getAllByLabelText('Setback value title')[1]).toHaveFocus())
  })

  it('Shift+Enter on a plotline\'s title adds a value in its first field, even a collapsed one', async () => {
    render(<Editor />)
    fireEvent.keyDown(screen.getByPlaceholderText('Plotline title'), { key: 'Enter', shiftKey: true })
    await waitFor(() => expect(screen.getAllByLabelText('Setback value title')).toHaveLength(2))
  })

  it('Ctrl+Enter in a value adds a field after its field, and Enter in the empty name removes it', async () => {
    render(<Editor />)
    toggle(/^Expand Setback/)
    fireEvent.keyDown(screen.getByLabelText('Setback value title'), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(screen.getAllByLabelText('Field name')).toHaveLength(2))
    const blank = screen.getAllByLabelText('Field name')[1]
    await waitFor(() => expect(blank).toHaveFocus())
    fireEvent.keyDown(blank, { key: 'Enter' })
    await waitFor(() => expect(screen.getAllByLabelText('Field name')).toHaveLength(1))
  })

  it('Backspace in an empty value removes it, but never an assigned one', async () => {
    render(<Editor />)
    toggle(/^Expand Setback/)
    fireEvent.keyDown(screen.getByLabelText('Setback value title'), { key: 'Enter' })
    await waitFor(() => expect(screen.getAllByLabelText('Setback value title')).toHaveLength(2))
    fireEvent.keyDown(screen.getAllByLabelText('Setback value title')[1], { key: 'Backspace' })
    await waitFor(() => expect(screen.getAllByLabelText('Setback value title')).toHaveLength(1))
  })
})

describe('field editing', () => {
  it('renames a field, and deleting one with an unassigned value removes it', async () => {
    render(<Editor />)
    fireEvent.change(field('Field name'), { target: { value: 'Obstacle' } })
    expect(field('Field name').value).toBe('Obstacle')
    const head = field('Field name').closest('.wrFieldHead') as HTMLElement
    fireEvent.click(within(head).getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(screen.queryByLabelText('Field name')).toBeNull())
  })

  it('a category\'s editor lists its own fields and their values', () => {
    render(<Editor focused="cat" />)
    expect(screen.getByLabelText('Field name')).toHaveValue('Theme')
    openAll()
    expect(screen.getByLabelText('Theme value title')).toHaveValue('Trust')
  })
})

// A second moment under the same scene as the first (OUTLINE has the moment 'm1').
const outlineMoment2 = outlineNode('m2', 'moment', 'scene', { order: 1 })

describe('placing a value many times', () => {
  const several = () => startingPlot().map(n => (n.id === 'own' ? { ...n, placements: [placing('ch1'), placing('ch2')] } : n))
  const dataTransfer = () => { const data = new Map<string, string>(); return { setData: (k: string, v: string) => data.set(k, v), getData: (k: string) => data.get(k) ?? '', effectAllowed: '', setDragImage: () => {} } }

  it('cannot be deleted while it has a placement, and says how many', () => {
    render(<Editor start={several()} />)
    toggle(/^Expand Setback/)
    const card = screen.getByLabelText('Setback value title').closest('.wrPlotValue') as HTMLElement
    expect(within(card).queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(card.querySelector('.wrPlotValueLock')).toHaveAttribute('title', expect.stringContaining('Placed 2 times'))
  })
})

describe('the chapter page tiles', () => {
  const nodes = startingPlot().map(n => (n.id === 'own' ? { ...n, placements: [placing('ch1')] } : n))
  function Tile(props: { variant: 'margin' | 'placed'; onMoment?: boolean; count?: number; position?: { n: number; of: number } }) {
    const { w } = useFakeWorkspace(props.onMoment ? nodes.map(n => (n.id === 'own' ? { ...n, placements: [placing('m1', 'front')] } : n)) : nodes)
    const point = w.plotNodeById.get('own')!
  }

  it('says nothing of its place when it is the only one', () => {
    render(<Tile variant="placed" position={{ n: 1, of: 1 }} />)
    expect(screen.queryByText(/ of /)).toBeNull()
  })
})

describe('deleting', () => {
  it('a plotline with a placed plotpoint cannot be deleted', () => {
    const start = startingPlot().map(n => (n.id === 'own' ? { ...n, placements: [placing('ch1')] } : n))
    render(<Editor start={start} />)
    expect(screen.getByRole('button', { name: 'Delete (unavailable)' })).toBeDisabled()
  })

  it('an unassigned reference has a lock in place of a delete button', () => {
    render(<Editor />)
    toggle(/^Expand Theme/)
    const card = screen.getByText('Trust').closest('.wrPlotValue') as HTMLElement
    expect(within(card).queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(card.querySelector('.wrPlotValueLock')).not.toBeNull()
  })
})

// The starting plot with a cluster ("Household") between the subcategory and the plotline.
const clustered = () => startingPlot().map(n => (n.id === 'line' ? { ...n, parentId: 'clu' } : n)).concat(
  plotNode('clu', 'cluster', 'sub', { title: 'Household', hue: 170, customFieldDefs: [{ id: 'fMotive', name: 'Motive' }] }),
  plotNode('mv', 'plotpoint', 'clu', { title: 'Greed', fieldId: 'fMotive' }),
)

describe('clusters', () => {
  it('adds a cluster from the subcategory, and a plotline from the cluster', () => {
    render(<Editor focused="sub" />)
    fireEvent.click(screen.getByRole('button', { name: /Cluster$/ }))
    expect(screen.getByPlaceholderText('Cluster title')).toBeInTheDocument() // the new cluster's pane
    fireEvent.click(screen.getByRole('button', { name: /Plotline$/ }))
    expect(screen.getByPlaceholderText('Plotline title')).toBeInTheDocument()
  })

  it('shows a cluster\'s field on the plotlines under it, between the plotline\'s and the category\'s', () => {
    render(<Editor start={clustered()} />)
    expect(fieldGroups()).toEqual(['Plotline fields', 'From cluster: Household', 'From category: Romance'])
  })

  it('shows the cluster\'s own fields in its editor, with a colour slider within 30 degrees of its subcategory', () => {
    render(<Editor start={clustered()} focused="clu" />)
    expect(screen.getByRole('slider', { name: 'Cluster colour' })).toBeInTheDocument()
    expect(screen.queryByText(/within 30°/)).toBeNull() // no label or hint over the slider
    expect(screen.getByDisplayValue('Motive')).toBeInTheDocument()
  })
})

describe('the plot contents', () => {
  const margin = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.wrNavRow:not(.wrNavRow--element)')].map(r => [r.className.match(/wrNavRow--(\w+)/)![1], r.style.marginLeft])

  it('has no tick boxes: Compare picks its plotlines in Review (R3)', () => {
    render(<Editor start={clustered()} />)
    expect(screen.queryAllByRole('checkbox', { name: /^Select / })).toHaveLength(0)
  })
})

// Two plotlines under the same subcategory, with values placed in different chapters.
const twoLines = () => syncReferences([
  ...startingPlot().map(n => (n.id === 'own' ? { ...n, placements: [placing('ch2')] } : n)),
  plotNode('line2', 'plotline', 'sub', { title: 'Second thread', order: 1, customFieldDefs: [{ id: 'fTwist', name: 'Twist' }] }),
  plotNode('twist', 'plotpoint', 'line2', { title: 'Betrayal reveal', fieldId: 'fTwist', placements: [placing('ch1'), placing('ch2')] }),
  plotNode('loose', 'plotpoint', 'line2', { title: 'Loose end', fieldId: 'fTwist', order: 1 }),
], new Map(OUTLINE.map(n => [n.id, n])))

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })
afterEach(() => { vi.unstubAllGlobals() })

// The parents above an editor's title: read-only chips, top-down, each with its description.
const described = (nodes: PlotNode[]) => nodes.map(n => (n.id === 'cat' ? { ...n, body: 'Two people, slowly.' } : n.id === 'sub' ? { ...n, body: 'It takes a whole winter.' } : n))

describe('fields inherited down the tree', () => {
  // The starting plot: Romance (Theme) > Slow burn > Meet cute. Clustered: Household (Motive) sits between Slow burn and Meet cute.
  const regions = () => fieldGroups().filter(l => /^(Fields|From )/.test(l ?? ''))

  it('shows the fields of a category as its own only', () => {
    render(<Editor focused="cat" />)
    expect(regions()).toEqual(['Fields'])
  })

  it('gives a subcategory the fields of its category, read-only, under its own', () => {
    render(<Editor focused="sub" />)
    expect(regions()).toEqual(['Fields', 'From category: Romance'])
    const group = screen.getByRole('region', { name: 'From category: Romance' })
    expect(group.querySelector('.wrFieldGroupOrigin')).toHaveTextContent(/^Category$/)
    expect(within(group).getByText('Theme')).toBeInTheDocument()
    expect(within(group).queryByLabelText('Field name')).toBeNull() // defined above: not renamed here
  })

  it('gives a cluster the fields of its subcategory and its category, nearest first', () => {
    const sub = clustered().map(n => (n.id === 'sub' ? { ...n, customFieldDefs: [{ id: 'fPace', name: 'Pace' }] } : n))
    render(<Editor start={sub} focused="clu" />)
    expect(regions()).toEqual(['Fields', 'From subcategory: Slow burn', 'From category: Romance'])
    expect(within(screen.getByRole('region', { name: 'From subcategory: Slow burn' })).getByText('Pace')).toBeInTheDocument()
  })

  it('lets a subcategory answer an inherited field with values of its own, which its plotlines then show as references', () => {
    const seen: { nodes: PlotNode[] } = { nodes: [] }
    render(<Editor focused="sub" onNodes={n => { seen.nodes = n }} />)
    const group = screen.getByRole('region', { name: 'From category: Romance' })
    expect(within(group).queryByText('Trust')).toBeNull() // the category's own value is the category's
    fireEvent.click(within(group).getByRole('button', { name: /^Expand Theme/ }))
    fireEvent.click(within(group).getByRole('button', { name: /Value/ }))
    const held = seen.nodes.filter(n => n.kind === 'plotpoint' && n.fieldId === 'fTheme' && n.parentId === 'sub' && !n.refId)
    expect(held).toHaveLength(1)
    // the plotline under it holds a reference to that value as well as to the category's
    expect(seen.nodes.filter(n => n.parentId === 'line' && n.fieldId === 'fTheme' && n.refId).map(n => n.refId).sort()).toEqual([held[0].id, 'val'].sort())
  })
})

describe('inherited field groups', () => {
  it('put the parent\'s title first and its kind ("Category") at the far right of the head', () => {
    render(<Editor />)
    const head = screen.getByRole('region', { name: 'From category: Romance' }).querySelector('.wrFieldGroupHead') as HTMLElement
    expect(head.querySelector('.wrFieldGroupName')).toHaveTextContent('Romance')
    expect(head.lastElementChild).toHaveClass('wrFieldGroupOrigin')
    expect(head.lastElementChild).toHaveTextContent(/^Category$/)
  })
})

describe('fieldsets', () => {
  // The category keeps Theme loose and has a set, "Setting", holding Place.
  const withSet = (): PlotNode[] => startingPlot().map(n => (n.id === 'cat'
    ? { ...n, customFieldSets: [{ id: 'sSet', name: 'Setting' }], customFieldDefs: [{ id: 'fTheme', name: 'Theme' }, { id: 'fPlace', name: 'Place', setId: 'sSet' }] }
    : n))
  const twoSets = (): PlotNode[] => withSet().map(n => (n.id === 'cat'
    ? { ...n, customFieldSets: [...n.customFieldSets!, { id: 'sMood', name: 'Mood' }], customFieldDefs: [...n.customFieldDefs, { id: 'fTone', name: 'Tone', setId: 'sMood' }] }
    : n))
  const set = (name: string) => screen.getByRole('group', { name: `Fieldset ${name}` })
  const values = (els: HTMLElement[]) => els.map(e => (e as HTMLInputElement).value)
  // jsdom has no layout, so a group's rows are given one (each 40px tall, 46px apart from the top of the group, which sits at `top` on the page), and the
  // pointer's place is said by the row it is over: `upperHalf(0)` is the top of the first row, `lowerHalf(2)` the bottom of the third.
  const AWAY = { x: 2000, y: 2000 }
  const box = (el: Element, left: number, top: number, width: number, height: number) => {
    (el as HTMLElement).getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) })
  }
  const layOut = (group: Element, top = 0) => {
    [...group.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !!el.dataset.field).forEach((row, i) => {
      Object.defineProperty(row, 'offsetTop', { value: i * 46, configurable: true })
      Object.defineProperty(row, 'offsetHeight', { value: 40, configurable: true })
    })
    box(group, 0, top, 500, 300)
    return group
  }
  const upperHalf = (row: number, top = 0) => ({ x: 20, y: top + row * 46 + 5 })
  const lowerHalf = (row: number, top = 0) => ({ x: 20, y: top + row * 46 + 35 })
  const to = (held: ReturnType<typeof holdTile>, p: { x: number; y: number }) => held.moveTo(p.x, p.y)
  const bodyOf = (name: string, top = 0) => layOut(set(name).querySelector('.wrFieldSetBody')!, top)

  it('lists the loose fields, then each set with its fields and a count', () => {
    render(<Editor start={withSet()} focused="cat" />)
    expect(values(screen.getAllByLabelText('Field name'))).toEqual(['Theme', 'Place'])
    expect(within(set('Setting')).getByLabelText('Field name')).toHaveValue('Place')
    expect(within(set('Setting')).getByLabelText('Fieldset name')).toHaveValue('Setting')
    expect(set('Setting').querySelector('.wrFieldCount')).toHaveTextContent('1')
  })

  it('folds a set, open at first, and remembers the fold', () => {
    const { unmount } = render(<Editor start={withSet()} focused="cat" />)
    fireEvent.click(within(set('Setting')).getByRole('button', { name: 'Collapse Setting' }))
    expect(within(set('Setting')).queryByLabelText('Field name')).toBeNull()
    unmount()
    render(<Editor start={withSet()} focused="cat" />)
    expect(within(set('Setting')).queryByLabelText('Field name')).toBeNull()
    fireEvent.click(within(set('Setting')).getByRole('button', { name: 'Expand Setting' }))
    expect(within(set('Setting')).getByLabelText('Field name')).toHaveValue('Place')
  })

  it('+ Fieldset makes a set whose name takes focus; left blank and empty it is dropped, named it stays', async () => {
    render(<Editor focused="cat" />)
    fireEvent.click(screen.getByRole('button', { name: 'Fieldset' }))
    const blank = screen.getByLabelText('Fieldset name')
    await waitFor(() => expect(blank).toHaveFocus())
    expect((blank as HTMLInputElement).maxLength).toBe(30)
    fireEvent.blur(blank)
    expect(screen.queryByLabelText('Fieldset name')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Fieldset' }))
    fireEvent.change(screen.getByLabelText('Fieldset name'), { target: { value: 'Mood' } })
    fireEvent.blur(screen.getByLabelText('Fieldset name'))
    expect(screen.getByLabelText('Fieldset name')).toHaveValue('Mood')
  })

  it('adds a field to a set from its + Field, and the set counts it', () => {
    render(<Editor start={withSet()} focused="cat" />)
    fireEvent.click(within(set('Setting')).getByRole('button', { name: 'Add a field to Setting' }))
    expect(within(set('Setting')).getAllByLabelText('Field name')).toHaveLength(2)
    expect(set('Setting').querySelector('.wrFieldCount')).toHaveTextContent('2')
    expect(values(screen.getAllByLabelText('Field name')).slice(0, 1)).toEqual(['Theme'])
  })

  it('deleting a set says its fields stay, and keeps them as loose fields', async () => {
    render(<Editor start={withSet()} focused="cat" />)
    fireEvent.click(within(set('Setting').querySelector<HTMLElement>('.wrFieldSetHead')!).getByRole('button', { name: 'Delete' }))
    expect(screen.getByText(/Its field stays/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Fieldset Setting' })).toBeNull())
    expect(values(screen.getAllByLabelText('Field name'))).toEqual(['Theme', 'Place'])
  })

  it('shows a category\'s set on its plotlines, read-only, inside the category\'s group', () => {
    render(<Editor start={withSet()} />)
    const group = within(screen.getByRole('region', { name: 'From category: Romance' })).getByRole('group', { name: 'Fieldset Setting' })
    expect(within(group).queryByLabelText('Fieldset name')).toBeNull()
    expect(within(group).getByText('Place')).toBeInTheDocument()
    expect(group.querySelector('.wrFieldSetHead')!.querySelector('.wrTrashBtn')).toBeNull()
    expect(within(group).queryByRole('button', { name: /Add a field/ })).toBeNull()
    expect(within(group).queryByLabelText('Drag to reorder fieldsets')).toBeNull()
  })

  it('lets a plotline make its own set, and put a field in it', () => {
    render(<Editor />)
    const own = screen.getByRole('region', { name: 'Plotline fields' })
    fireEvent.click(within(own).getByRole('button', { name: 'Fieldset' }))
    fireEvent.change(within(own).getByLabelText('Fieldset name'), { target: { value: 'Clues' } })
    fireEvent.click(within(own).getByRole('button', { name: 'Add a field to Clues' }))
    expect(within(set('Clues')).getAllByLabelText('Field name')).toHaveLength(1)
    expect(values(within(own).getAllByLabelText('Field name'))).toEqual(['Setback', ''])
  })

  it('drags a field into a set, and out again onto the spot that appears', () => {
    render(<Editor start={withSet()} focused="cat" />)
    box(set('Setting'), 0, 100, 500, 200) // the set as a whole: its head, away from its rows
    let held = holdTile(screen.getAllByLabelText('Drag to reorder fields')[0], AWAY)
    held.moveTo(250, 110)
    held.drop()
    expect(values(within(set('Setting')).getAllByLabelText('Field name'))).toEqual(['Place', 'Theme'])
    expect(document.querySelector('.wrFieldLoose')).toBeNull()

    held = holdTile(within(set('Setting')).getAllByLabelText('Drag to reorder fields')[1], AWAY)
    const out = screen.getByText('Drop here to take it out of its set')
    box(out, 0, 500, 500, 30)
    held.moveTo(250, 510)
    held.drop()
    expect(values(within(set('Setting')).getAllByLabelText('Field name'))).toEqual(['Place'])
    expect(values([...document.querySelectorAll<HTMLElement>('.wrFieldLoose [aria-label="Field name"]')])).toEqual(['Theme'])
  })

  it('opens the take-it-out spot below the sets once a field of a set is dragged', () => {
    render(<Editor start={twoSets()} focused="cat" />)
    expect(screen.queryByText('Drop here to take it out of its set')).toBeNull()
    const held = holdTile(within(set('Setting')).getAllByLabelText('Drag to reorder fields')[0], AWAY)
    const out = screen.getByText('Drop here to take it out of its set')
    expect(out.previousElementSibling).toBe(set('Mood'))
    held.cancel()
    expect(screen.queryByText('Drop here to take it out of its set')).toBeNull()
  })

  it('drops a field on another field to sit before it, in that field\'s set', () => {
    render(<Editor start={twoSets()} focused="cat" />)
    const held = holdTile(screen.getAllByLabelText('Drag to reorder fields')[0], AWAY) // Theme
    bodyOf('Mood', 300)
    to(held, upperHalf(0, 300))
    held.drop()
    expect(values(within(set('Mood')).getAllByLabelText('Field name'))).toEqual(['Theme', 'Tone'])
  })

  describe('sorting a field among its group: the rows slide out of the way', () => {
    // Setting holds Place, Era and Light, in that order; Theme is loose.
    const three = (): PlotNode[] => withSet().map(n => (n.id === 'cat'
      ? { ...n, customFieldDefs: [...n.customFieldDefs, { id: 'fEra', name: 'Era', setId: 'sSet' }, { id: 'fLight', name: 'Light', setId: 'sSet' }] }
      : n))
    const rowOf = (name: string) => within(set('Setting')).getAllByDisplayValue(name).find(el => !el.closest('.dragPicture'))!.closest('.wrFieldBlock') as HTMLElement
    const gripOf = (name: string) => within(rowOf(name)).getByLabelText('Drag to reorder fields')
    const slide = (name: string) => rowOf(name).style.transform
    const order = () => values(within(set('Setting')).getAllByLabelText('Field name').filter(el => !el.closest('.dragPicture')))

    it('slides the rows a field passes down, into the room it leaves, when it is dragged up, and the field itself leaves its place', () => {
      render(<Editor start={three()} focused="cat" />)
      const body = bodyOf('Setting')
      const held = holdTile(gripOf('Light'), AWAY)
      expect(body).not.toHaveClass('wrFieldRows--sliding') // nothing moves until the pointer is over the rows
      expect(rowOf('Light')).toHaveClass('wrFieldBlock--dragging')
      to(held, upperHalf(0))
      expect(body).toHaveClass('wrFieldRows--sliding')
      expect([slide('Place'), slide('Era'), slide('Light')]).toEqual(['translateY(40px)', 'translateY(40px)', ''])
      expect(rowOf('Light')).toHaveClass('wrFieldBlock--lifted')
      // a dashed gap where it will land: the first row's place
      const gap = body.querySelector<HTMLElement>('.dragGap')!
      expect([gap.style.top, gap.style.height]).toEqual(['0px', '40px'])
      // the pointer in the middle: only the row it passes
      to(held, upperHalf(1))
      expect([slide('Place'), slide('Era')]).toEqual(['', 'translateY(40px)'])
      held.cancel()
    })

    it('slides the rows it passes up when a field is dragged down, and all below it when it goes last', () => {
      render(<Editor start={three()} focused="cat" />)
      bodyOf('Setting')
      const held = holdTile(gripOf('Place'), AWAY)
      to(held, upperHalf(2))
      expect([slide('Place'), slide('Era'), slide('Light')]).toEqual(['', 'translateY(-40px)', ''])
      to(held, lowerHalf(2))
      expect([slide('Era'), slide('Light')]).toEqual(['translateY(-40px)', 'translateY(-40px)'])
      held.cancel()
    })

    it('moves nothing while the pointer holds the field\'s own place', () => {
      render(<Editor start={three()} focused="cat" />)
      bodyOf('Setting')
      const held = holdTile(gripOf('Era'), AWAY)
      to(held, upperHalf(1))
      expect([slide('Place'), slide('Era'), slide('Light')]).toEqual(['', '', ''])
      held.drop()
      expect(order()).toEqual(['Place', 'Era', 'Light'])
    })

    it('drops where the gap is: in front of a row, or last, which used to change nothing in the field\'s own set', () => {
      render(<Editor start={three()} focused="cat" />)
      bodyOf('Setting')
      let held = holdTile(gripOf('Light'), AWAY)
      to(held, upperHalf(0))
      held.drop()
      expect(order()).toEqual(['Light', 'Place', 'Era'])
      expect([slide('Place'), slide('Era'), slide('Light')]).toEqual(['', '', '']) // the slides are gone once it has dropped

      bodyOf('Setting')
      held = holdTile(gripOf('Light'), AWAY)
      to(held, lowerHalf(2))
      held.drop()
      expect(order()).toEqual(['Place', 'Era', 'Light'])
    })

    it('draws a line, not a slide, over another group, and drops the field there in front of that row', () => {
      render(<Editor start={three()} focused="cat" />)
      bodyOf('Setting')
      const held = holdTile(screen.getAllByLabelText('Drag to reorder fields')[0], AWAY) // Theme, loose
      to(held, upperHalf(1))
      expect(rowOf('Era')).toHaveClass('wrFieldBlock--before')
      expect([slide('Place'), slide('Era'), slide('Light')]).toEqual(['', '', ''])
      expect(document.querySelector('.dragGap')).toBeNull() // another group: a line, as a slide there would grow it
      to(held, lowerHalf(2))
      expect(rowOf('Era')).not.toHaveClass('wrFieldBlock--before')
      expect(rowOf('Light')).toHaveClass('wrFieldBlock--after')
      to(held, upperHalf(1))
      held.drop()
      expect(order()).toEqual(['Place', 'Theme', 'Era', 'Light'])
    })

    it('puts the slides away when the pointer leaves the group, and when the drag ends', () => {
      render(<Editor start={three()} focused="cat" />)
      const body = bodyOf('Setting')
      const held = holdTile(gripOf('Light'), AWAY)
      to(held, upperHalf(0))
      expect(slide('Place')).toBe('translateY(40px)')
      held.moveTo(AWAY.x, AWAY.y)
      expect([slide('Place'), slide('Era')]).toEqual(['', ''])
      expect(rowOf('Light')).not.toHaveClass('wrFieldBlock--lifted')
      to(held, upperHalf(0))
      held.cancel() // Escape
      expect(body).not.toHaveClass('wrFieldRows--sliding')
      expect([slide('Place'), slide('Era')]).toEqual(['', ''])
    })

    it('sorts the loose fields among themselves too', () => {
      const loose = three().map(n => (n.id === 'cat' ? { ...n, customFieldDefs: [{ id: 'fTheme', name: 'Theme' }, { id: 'fMood', name: 'Mood' }, ...n.customFieldDefs.slice(1)] } : n))
      render(<Editor start={loose} focused="cat" />)
      const group = layOut(document.querySelector('.wrFieldLoose')!)
      const looseOrder = () => values([...document.querySelectorAll<HTMLElement>('.wrFieldLoose [aria-label="Field name"]')].filter(el => !el.closest('.dragPicture')))
      const held = holdTile(screen.getAllByLabelText('Drag to reorder fields')[0], AWAY) // Theme
      to(held, lowerHalf(1))
      expect((group.querySelector('[data-field="fMood"]') as HTMLElement).style.transform).toBe('translateY(-40px)')
      held.drop()
      expect(looseOrder()).toEqual(['Mood', 'Theme'])
    })
  })

  it('drags a set above another, and to the end', () => {
    render(<Editor start={twoSets()} focused="cat" />)
    const names = () => values(screen.getAllByLabelText('Fieldset name').filter(el => !el.closest('.dragPicture')))
    box(set('Setting'), 0, 0, 500, 100)
    let held = holdTile(within(set('Mood')).getByLabelText('Drag to reorder fieldsets'), AWAY)
    held.moveTo(250, 50)
    held.drop()
    expect(names()).toEqual(['Mood', 'Setting'])

    held = holdTile(within(set('Mood')).getByLabelText('Drag to reorder fieldsets'), AWAY)
    const last = screen.getByText('Drop here to move it last')
    box(last, 0, 500, 500, 30)
    held.moveTo(250, 510)
    held.drop()
    expect(names()).toEqual(['Setting', 'Mood'])
  })

  it('Ctrl+Enter in a value adds the next field into the same set', async () => {
    const start = syncReferences(withSet().concat(plotNode('pv', 'plotpoint', 'cat', { title: 'Harbour', fieldId: 'fPlace' })), new Map(OUTLINE.map(n => [n.id, n])))
    render(<Editor start={start} focused="cat" />)
    toggle(/^Expand Place/)
    fireEvent.keyDown(screen.getByLabelText('Place value title'), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(within(set('Setting')).getAllByLabelText('Field name')).toHaveLength(2))
  })
})

describe('the plot tree', () => {
  const dataTransfer = () => { const data = new Map<string, string>(); return { setData: (k: string, v: string) => data.set(k, v), getData: (k: string) => data.get(k) ?? '', effectAllowed: '', setDragImage: () => {} } }

  it('drags a plotpoint from the open plotline as the Writer\'s own drag, for the Outline\'s scenes and moments to take', () => {
    function Dragging() {
      const { w } = useFakeWorkspace(startingPlot())
      return <><PlotEditor w={w} /><span data-testid="drag">{w.plotDragId ?? ''}</span></>
    }
    render(<Dragging />)
    toggle(/^Expand Setback/)
    const grip = screen.getByLabelText('Drag plotpoint')
    fireEvent.dragStart(grip, { dataTransfer: dataTransfer() })
    expect(screen.getByTestId('drag').textContent).toBe('own')
    fireEvent.dragEnd(grip)
    expect(screen.getByTestId('drag').textContent).toBe('')
  })
})

// A node's links, kept on both ends (plotLinks.ts): typed into the Keywords field after @ (PlotChipField.tsx), shown as chips there, on the parent
// chips when they are expanded and on the child rows.
describe('linked plot nodes', () => {
  const links = (label: string) => within(screen.getByRole('list', { name: `Links of ${label}` }))
  const box = () => screen.getByRole('combobox', { name: /^Add a keyword or a link to / })
  const withLink = (a: string, b: string) => (nodes: PlotNode[]) =>
    nodes.map(n => (n.id === a ? { ...n, links: [b] } : n.id === b ? { ...n, links: [a] } : n))

  it('has no link picker of its own: the Keywords box links after @', () => {
    render(<Editor start={clustered()} />)
    expect(screen.queryByRole('combobox', { name: 'Add link' })).toBeNull()
    expect(screen.queryByText('Linked')).toBeNull()
    expect(box()).toHaveAttribute('placeholder', 'Add keyword or @link…')
  })

  it('links the plotline to a cluster of another category from @, as a chip in that node colour, and the cluster shows it too', () => {
    const start = startingPlot().concat(
      plotNode('cat2', 'category', null, { title: 'Heist', hue: 20 }),
      plotNode('crew', 'cluster', 'cat2', { title: 'Crew', hue: 40, body: 'The team.' }),
    )
    render(<Editor start={start} />)
    fireEvent.change(box(), { target: { value: '@cr' } })
    const picker = within(screen.getByRole('listbox', { name: 'Link Meet cute to' }))
    expect(picker.getAllByRole('option').map(o => o.textContent)).toEqual(['CrewclusterHeist'])
    fireEvent.keyDown(box(), { key: 'Enter' })
    const chip = screen.getByRole('button', { name: 'Open Crew' }).closest('.wrLinkChip') as HTMLElement
    expect(chip).toHaveClass('wrLinkChip--cluster', 'wrChip') // a keyword chip in the cluster's hue
    expect(chip.querySelector('svg')).toBeNull()
    expect(chip.style.getPropertyValue('--wr-link-hue')).toBe(themeColorCss(40, SAT_QUIET)) // the cluster's own hue, at the quiet saturation
    expect(box()).toHaveValue('')
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open Crew' }))
    expect(screen.getByRole('button', { name: 'Open Meet cute' }).closest('.wrLinkChip')).not.toBeNull()
  })

  it('asks before removing a link, and removes it from both ends', () => {
    const start = withLink('line', 'cold')(startingPlot().concat(plotNode('cold', 'plotline', 'cat', { title: 'Cold open' })))
    render(<Editor start={start} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove the link to Cold open' }))
    expect(screen.getByRole('group', { name: 'Remove the link to Cold open?' })).toHaveTextContent("It also leaves Cold open's links.")
    fireEvent.click(within(screen.getByRole('group', { name: 'Remove the link to Cold open?' })).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Open Cold open' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove the link to Cold open' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Remove the link to Cold open?' })).getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByRole('button', { name: 'Open Cold open' })).toBeNull()
  })
})

describe("the admin's locked nodes (SL4)", () => {
  const locked = (adds: Array<'cluster' | 'plotline'>): PlotNode[] => [
    ...startingPlot(),
    plotNode('cast', 'category', null, {
      title: 'Main cast', body: 'Who the story follows.', element: 'conflict', locked: true, writerAdds: adds,
      customFieldDefs: [{ id: 'fRole', name: 'Role', kind: 'dropdown', options: [{ id: 'o1', label: 'Protagonist' }, { id: 'o2', label: 'Foil' }] }],
    }),
    plotNode('leads', 'subcategory', 'cast', { title: 'Leads', locked: true, writerAdds: adds }),
  ]

  it('reads the name, description and fields, and adds only what the admin allows', () => {
    render(<Editor start={locked(['plotline'])} focused="cast" />)
    const editor = tile('Editor')
    expect(editor.getByRole('heading', { name: 'Main cast' })).toBeInTheDocument()
    expect(editor.queryByRole('textbox', { name: /title/i })).toBeNull()
    expect(editor.getByText(/Set up by the admin. You add plotlines under it./)).toBeInTheDocument()
    expect(editor.getByText('Who the story follows.')).toBeInTheDocument()
    expect(editor.getByText('a choice: Protagonist, Foil')).toBeInTheDocument()
    expect(editor.queryByRole('button', { name: /Delete/ })).toBeNull()
    expect(editor.queryByRole('button', { name: /Subcategory/ })).toBeNull()
    expect(editor.getByRole('button', { name: /Plotline/ })).toBeInTheDocument()
    expect(editor.getByRole('slider', { name: /Category colour/ })).toBeInTheDocument() // the colour stays the writer's
  })

  it('lets the writer add groups under a subcategory when the admin allows them', () => {
    render(<Editor start={locked(['cluster', 'plotline'])} focused="leads" />)
    const editor = tile('Editor')
    expect(editor.getByText(/You add plotlines and groups \(clusters\) under it/)).toBeInTheDocument()
    expect(editor.getByRole('button', { name: /Cluster/ })).toBeInTheDocument()
  })
})

describe('an element as a level (PE2): its editor, its fields and values', () => {
  // The seven element nodes; Conflict holds a field with a value; Tension, a category of Conflict, with a plotline; the starting plot in Custom.
  const elements = (over: Partial<Record<string, Partial<PlotNode>>> = {}) =>
    PLOT_ELEMENTS.map((e, i) => plotNode(`el-${e}`, 'element', null, { title: ELEMENT_LABEL[e], element: e, order: i, ...over[e] }))
  const plot = (over: Partial<Record<string, Partial<PlotNode>>> = {}): PlotNode[] => syncReferences([
    ...startingPlot(),
    ...elements({ conflict: { customFieldDefs: [{ id: 'fTurns', name: 'Turning points' }] }, ...over }),
    plotNode('turn', 'plotpoint', 'el-conflict', { title: 'The tithe falls due', fieldId: 'fTurns' }),
    plotNode('tension', 'category', null, { title: 'Tension', element: 'conflict', customFieldDefs: [{ id: 'fStakes', name: 'Stakes' }] }),
    plotNode('poison', 'plotline', 'tension', { title: 'Who poisoned the frost?' }),
  ])
  const editor = () => tile('Editor')

  it('takes a description, keywords (no links) and fields of its own', () => {
    let nodes: PlotNode[] = []
    render(<Editor start={plot()} focused="el-conflict" onNodes={n => { nodes = n }} />)
    const el = () => nodes.find(n => n.id === 'el-conflict')!
    fireEvent.change(editor().getByPlaceholderText('Description'), { target: { value: 'What is at stake.' } })
    expect(el().body).toBe('What is at stake.')
    const box = editor().getByLabelText('Add a keyword to Conflict')
    fireEvent.change(box, { target: { value: '@Rom' } })
    expect(screen.queryByRole('listbox')).toBeNull() // an element links to nothing
    fireEvent.change(box, { target: { value: 'tension' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(el().keywords).toEqual(['tension'])
    fireEvent.change(box, { target: { value: 'conflict' } }) // its name again: nothing
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(el().keywords).toEqual(['tension'])
    fireEvent.click(editor().getByRole('button', { name: /Field$/ }))
    expect(el().customFieldDefs.length).toBe(2)
    expect(editor().getByText('Each value here appears on every plotline under this element.')).toBeInTheDocument()
  })

  it('lists its categories, and adds one of the writer\u2019s own, in an admin\u2019s element too', () => {
    let nodes: PlotNode[] = []
    const { unmount } = render(<Editor start={plot()} focused="el-conflict" onNodes={n => { nodes = n }} />)
    expect(editor().getByRole('button', { name: 'Tension' })).toBeInTheDocument()
    fireEvent.click(editor().getByRole('button', { name: /^Category$/ }))
    expect(nodes.filter(n => n.kind === 'category' && n.element === 'conflict').map(n => n.title)).toEqual(['Tension', ''])
    unmount()
    render(<Editor start={plot()} focused="el-custom" onNodes={n => { nodes = n }} />)
    expect(editor().getByRole('button', { name: 'Romance' })).toBeInTheDocument()
    const before = nodes.filter(n => n.kind === 'category').length
    fireEvent.click(editor().getByRole('button', { name: /^Category$/ }))
    expect(nodes.filter(n => n.kind === 'category').length).toBe(before + 1)
    expect(screen.getByPlaceholderText('Category title')).toBeInTheDocument() // the new one is open
  })

  it("shows the admin's description and keywords locked, and the writer's notes and keywords beside them", () => {
    let nodes: PlotNode[] = []
    render(<Editor start={plot({ conflict: { adminBody: 'Tension and its payoff.', adminKeywords: ['tension'], keywords: ['the frost'] } })} focused="el-conflict" onNodes={n => { nodes = n }} />)
    expect(editor().getByText('Tension and its payoff.')).toBeInTheDocument()
    expect(editor().getByText('Your notes')).toBeInTheDocument()
    expect(editor().getByRole('img', { name: "Keyword tension: the admin's, locked" })).toBeInTheDocument()
    expect(editor().queryByRole('button', { name: 'Remove tension' })).toBeNull()
    expect(editor().getByRole('button', { name: 'Remove the frost' })).toBeInTheDocument()
    const box = editor().getByLabelText('Add a keyword to Conflict')
    fireEvent.change(box, { target: { value: 'Tension' } }) // the admin's already
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(nodes.find(n => n.id === 'el-conflict')!.keywords).toEqual(['the frost'])
  })

  it('is never deleted from the keys', () => {
    let nodes: PlotNode[] = []
    render(<Editor start={plot()} focused="el-items" onNodes={n => { nodes = n }} />)
    fireEvent.keyDown(editor().getByPlaceholderText('Description'), { key: 'Delete', ctrlKey: true, shiftKey: true })
    expect(nodes.some(n => n.id === 'el-items')).toBe(true)
  })
})

describe("the admin's element (PE3): its parts locked in the element's editor", () => {
  const ADMIN: Partial<PlotNode> = {
    adminBody: 'Everyone the story follows.', adminKeywords: ['cast'],
    customFieldDefs: [
      { id: 'el-character-f-role', name: 'Role', kind: 'dropdown', options: [{ id: 'o1', label: 'Lead' }, { id: 'o2', label: 'Foil' }], locked: true },
      { id: 'el-character-f-speech', name: 'Speech', kind: 'text', setId: 'el-character-s-voice', locked: true },
      { id: 'mine', name: 'Debts owed' },
    ],
    customFieldSets: [{ id: 'el-character-s-voice', name: 'Voice', locked: true }],
  }
  const plot = (character: Partial<PlotNode> = ADMIN): PlotNode[] => syncReferences([
    ...startingPlot(),
    ...PLOT_ELEMENTS.map((e, i) => plotNode(`el-${e}`, 'element', null, { title: ELEMENT_LABEL[e], element: e, order: i, ...(e === 'character' ? character : {}) })),
    plotNode('cast', 'category', null, { title: 'Leads', element: 'character' }),
    plotNode('wren', 'plotline', 'cast', { title: 'Wren Ashby' }),
  ])
  const editor = () => tile('Editor')

  it("lists the admin's fields, each fieldset's under its name, apart from the writer's own, which stay editable", () => {
    render(<Editor start={plot()} focused="el-character" />)
    const admin = within(editor().getByRole('region', { name: "The admin's fields" }))
    expect(admin.getByText('Role')).toBeInTheDocument()
    expect(admin.getByText('a choice: Lead, Foil')).toBeInTheDocument()
    expect(admin.getByText('Voice')).toBeInTheDocument()
    expect(admin.getByText('Speech')).toBeInTheDocument()
    expect(admin.queryByRole('textbox')).toBeNull()
    const own = within(editor().getByRole('region', { name: 'Your fields' }))
    expect(own.getByDisplayValue('Debts owed')).toBeInTheDocument()
    expect(own.queryByDisplayValue('Role')).toBeNull()
    expect(own.queryByDisplayValue('Voice')).toBeNull()
  })

  it("gives the plotlines under the element the admin's fields to answer", () => {
    render(<Editor start={plot()} focused="wren" />)
    expect(fieldGroups()).toContain('From element: Character')
    expect(editor().getByText('Role')).toBeInTheDocument()
    expect(editor().getByText('Debts owed')).toBeInTheDocument()
  })
})
