import { Plugin, PluginKey, type EditorState } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { posOf, type Layout } from './text'

// What is drawn on the text without being in it: marked passages, footnote numbers, what a search found, words spelled wrong, what the analysis points at, the sentence a
// plotpoint is held over, the plot's entries named in it (the desk). Each is a layer of its own, replaced whole; between two replacements its ranges move with the text as it is typed.

export interface TextRange {
  // Characters of the saved text.
  start: number
  end: number
  className: string
  title?: string
  // Its own name, for a click on it (`data-mark`).
  id?: string
  // Words set after it (a footnote's number).
  after?: string
}
export const LAYERS = ['marks', 'find', 'spell', 'look', 'drop', 'known'] as const
export type LayerName = (typeof LAYERS)[number]

const keys = Object.fromEntries(LAYERS.map(n => [n, new PluginKey<DecorationSet>(`layer-${n}`)])) as Record<LayerName, PluginKey<DecorationSet>>

function decorate(state: EditorState, layout: Layout, ranges: TextRange[]): DecorationSet {
  return DecorationSet.create(state.doc, ranges.flatMap(r => {
    const from = posOf(layout, r.start), to = posOf(layout, r.end, 'end')
    const out: Decoration[] = []
    if (to > from && r.className) out.push(Decoration.inline(from, to, { class: r.className, ...(r.title ? { title: r.title } : {}), ...(r.id ? { 'data-mark': r.id } : {}) }))
    if (r.after) {
      out.push(Decoration.widget(to, () => {
        const el = document.createElement('sup')
        el.className = 'bkFootMark'
        el.textContent = r.after!
        if (r.id) el.dataset.mark = r.id
        if (r.title) el.title = r.title
        return el
      }, { side: 1, key: `${r.id}:${r.after}` }))
    }
    return out
  }))
}

export const layerPlugins = (): Plugin[] => LAYERS.map(name => new Plugin<DecorationSet>({
  key: keys[name],
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, set) => (tr.getMeta(keys[name]) as DecorationSet | undefined) ?? (tr.docChanged ? set.map(tr.mapping, tr.doc) : set),
  },
  props: { decorations(state) { return keys[name].getState(state) } },
}))
export const layerMeta = (state: EditorState, name: LayerName, layout: Layout, ranges: TextRange[]): [PluginKey<DecorationSet>, DecorationSet] => [keys[name], decorate(state, layout, ranges)]
// Where the ranges of a layer are now, in the editor's places.
export const layerRanges = (state: EditorState, name: LayerName): Array<{ from: number; to: number; id?: string }> =>
  (keys[name].getState(state)?.find() ?? []).map(d => ({ from: d.from, to: d.to, id: (d as unknown as { type: { attrs?: Record<string, string> } }).type.attrs?.['data-mark'] }))
