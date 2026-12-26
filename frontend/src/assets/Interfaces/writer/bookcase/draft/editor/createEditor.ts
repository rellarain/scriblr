import { baseKeymap, chainCommands, createParagraphNear, deleteSelection, joinBackward, liftEmptyBlock, newlineInCode, selectNodeBackward, splitBlock, toggleMark } from 'prosemirror-commands'
import { history, redo, redoDepth, undo, undoDepth } from 'prosemirror-history'
import { ellipsis, emDash, inputRules, InputRule, smartQuotes, undoInputRule } from 'prosemirror-inputrules'
import { keymap } from 'prosemirror-keymap'
import { Fragment, Slice, type Node as PMNode } from 'prosemirror-model'
import { EditorState, Plugin, Selection, TextSelection, type Command, type Transaction } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { DESK } from '../../../../../../deskSwitch'
import { layerMeta, layerPlugins, layerRanges, type LayerName, type TextRange } from './layers'
import { bodyOf, layoutOf, offsetOf, parseBody, pastedBlocks, posOf, schema, type Layout, type ParagraphStyle } from './text'

// One text of the draft in an editor (ProseMirror): plain paragraphs, with a heading, a quotation and a scene break, and the typing a page needs. It is told what to
// draw on the text and says what is typed, chosen and pressed; React holds it through DraftText.tsx. As a desk (D4) words can be bold or italic (Ctrl+B, Ctrl+I),
// and the keys that work on the node the text is of (a new one after it, joining it to the one above, moving it) are told to the page.

export interface Chosen { start: number; end: number; text: string; rect: { left: number; right: number; top: number; bottom: number } | null }
// The desk's keys on the node a text is of (lib/desk/treeMoves.ts): Enter in a text with nothing in it, Shift+Enter, Ctrl+Enter, Ctrl+Shift+Enter, Backspace at
// the very start, Alt and an arrow, F2.
export type NodeKey = 'blank' | 'after' | 'parent' | 'break' | 'join' | 'up' | 'down' | 'out' | 'in' | 'head'
export type InlineStyle = 'bold' | 'italic'
export interface EditorHost {
  onChange: (body: string) => void
  // What is selected: a range, or the caret (`start` = `end`).
  onSelect?: (chosen: Chosen) => void
  onFocus?: () => void
  // Tab and Shift+Tab, and the down and up keys past the last and the first line.
  onLeave?: (by: -1 | 1) => void
  onFind?: () => void
  // A click on something drawn on the text (its name), or Ctrl and the full stop with the caret in it, with the screen box of it.
  onMark?: (id: string, rect: DOMRect) => void
  smart?: () => boolean
  // A key on the text's node, with where the caret is in the text. False: the key is not taken, and does what it does in any text.
  onKey?: (key: NodeKey, offset: number) => boolean
}
export interface EditorHandle {
  view: EditorView
  body: () => string
  layout: () => Layout
  setBody: (body: string) => void
  // Replace characters of the text, undone like typing.
  replace: (start: number, end: number, text: string) => void
  insert: (text: string) => void
  focus: (at?: 'start' | 'end' | number) => void
  select: (start: number, end: number) => void
  selection: () => { start: number; end: number }
  // Ranges measured in `body` (the text they were measured in, when it may have changed since: then those drawn before stay, moved with the text).
  draw: (layer: LayerName, ranges: TextRange[], body?: string) => void
  drawn: (layer: LayerName) => Array<{ start: number; end: number; id?: string }>
  style: () => ParagraphStyle
  setStyle: (style: ParagraphStyle) => void
  // Bold and italic (the desk): what the words chosen are, and making them so or plain again.
  inline: () => Record<InlineStyle, boolean>
  toggle: (style: InlineStyle) => void
  // A scene break after the paragraph the caret is in, and a new paragraph to go on in.
  addBreak: () => void
  offsetAt: (x: number, y: number) => number | null
  topOf: (offset: number) => number | null
  undo: () => boolean
  redo: () => boolean
  canUndo: () => boolean
  canRedo: () => boolean
  destroy: () => void
}

const styleAt = (state: EditorState): ParagraphStyle => (state.selection.$from.parent.attrs.style as ParagraphStyle | undefined) ?? 'body'
const setStyleCommand = (style: ParagraphStyle): Command => (state, dispatch) => {
  const { from, to } = state.selection
  const tr = state.tr
  state.doc.nodesBetween(from, to, (node, pos) => { if (node.type === schema.nodes.paragraph && node.attrs.style !== style) tr.setNodeMarkup(pos, undefined, { style }) })
  if (!tr.docChanged) return false
  dispatch?.(tr)
  return true
}
// Enter: the next paragraph, plain after a heading, the same again in a quotation until an empty line of it.
const enter: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  const style = styleAt(state)
  if (empty && style !== 'body' && $from.parent.content.size === 0) return setStyleCommand('body')(state, dispatch)
  if (empty && style !== 'body' && $from.parentOffset === $from.parent.content.size) {
    if (dispatch) { const tr = state.tr.insert($from.after(), schema.nodes.paragraph.create({ style: style === 'quote' ? 'quote' : 'body' })); dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.after() + 1)).scrollIntoView()) }
    return true
  }
  return chainCommands(newlineInCode, createParagraphNear, liftEmptyBlock, splitBlock)(state, dispatch)
}
const newline: Command = (state, dispatch) => { dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true }
// Backspace at the start of a heading or a quotation makes it plain before it joins the one above.
const plainFirst: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  return empty && $from.parentOffset === 0 && styleAt(state) !== 'body' ? setStyleCommand('body')(state, dispatch) : false
}

const styleRule = (match: RegExp, style: ParagraphStyle) => new InputRule(match, (state, _m, start, end) => {
  const $start = state.doc.resolve(start)
  return $start.parent.attrs.style === 'body' ? state.tr.delete(start, end).setNodeMarkup($start.before(), undefined, { style }) : null
})
const breakRule = new InputRule(/^\*\*\*$/, (state, _m, start) => {
  const $start = state.doc.resolve(start)
  const tr = state.tr.replaceWith($start.before(), $start.after(), [schema.nodes.scene_break.create(), schema.nodes.paragraph.create()])
  return tr.setSelection(Selection.near(tr.doc.resolve($start.before() + 2)))
})
const addBreakCommand: Command = (state, dispatch) => {
  const at = state.selection.$to.after(1), next = state.doc.nodeAt(at)
  const tr = state.tr.insert(at, next ? [schema.nodes.scene_break.create()] : [schema.nodes.scene_break.create(), schema.nodes.paragraph.create()])
  dispatch?.(tr.setSelection(Selection.near(tr.doc.resolve(at + 1))).scrollIntoView())
  return true
}
// With nothing in it at all: one paragraph, plain, with no words.
const isBlank = (state: EditorState) => state.doc.childCount === 1 && state.doc.firstChild!.type === schema.nodes.paragraph && state.doc.firstChild!.content.size === 0 && styleAt(state) === 'body'
const atVeryStart = (state: EditorState) => { const { $from, empty } = state.selection; return empty && $from.depth === 1 && $from.parentOffset === 0 && $from.before(1) === 0 }
const MARK_OF: Record<InlineStyle, string> = { bold: 'strong', italic: 'em' }
const hasMark = (state: EditorState, style: InlineStyle): boolean => {
  const type = schema.marks[MARK_OF[style]], { from, to, $from, empty } = state.selection
  if (!type) return false
  return empty ? !!type.isInSet(state.storedMarks ?? $from.marks()) : state.doc.rangeHasMark(from, to, type)
}
const whenSmart = (rule: InputRule, smart: () => boolean): InputRule => {
  const inner = rule as unknown as { match: RegExp; handler: (state: EditorState, match: RegExpMatchArray, start: number, end: number) => Transaction | null }
  return new InputRule(inner.match, (state, match, start, end) => (smart() ? inner.handler(state, match, start, end) : null))
}

// What is drawn on the text at the caret.
const markAt = (view: EditorView): HTMLElement | null => {
  const at = view.domAtPos(view.state.selection.from), el = at.node instanceof HTMLElement ? at.node.childNodes[at.offset] ?? at.node : at.node
  return (el instanceof HTMLElement ? el : el.parentElement)?.closest<HTMLElement>('[data-mark]') ?? null
}

export function createEditor(place: HTMLElement, body: string, host: EditorHost, label: string | (() => string)): EditorHandle {
  const first = parseBody(body)
  // The text as it was saved, and where its words are, until it is changed here (tidied or typed in).
  let saved: { doc: PMNode; body: string; layout: Layout } = { doc: first.doc, body, layout: first.layout }
  const smart = () => host.smart?.() ?? true
  const leave = (by: -1 | 1): Command => () => { if (!host.onLeave) return false; host.onLeave(by); return true }
  const edge = (by: -1 | 1): Command => (state, _dispatch, view) => {
    const { $head, empty } = state.selection
    if (!empty || !host.onLeave || !view) return false
    const last = by > 0 ? $head.after(1) === state.doc.content.size : $head.before(1) === 0
    if (!last || !view.endOfTextblock(by > 0 ? 'down' : 'up')) return false
    host.onLeave(by)
    return true
  }
  // A key on the text's node: the page takes it or not.
  const node = (key: NodeKey, when?: (state: EditorState) => boolean): Command => state => !!host.onKey && (!when || when(state)) && host.onKey(key, offsetOf(layout(), state.selection.from))
  const state = EditorState.create({
    doc: first.doc,
    plugins: [
      inputRules({ rules: [styleRule(/^#{1,6}\s$/, 'heading'), styleRule(/^>\s$/, 'quote'), breakRule, ...[...smartQuotes, ellipsis, emDash].map(r => whenSmart(r, smart))] }),
      keymap({
        Enter: chainCommands(node('blank', isBlank), enter), 'Shift-Enter': chainCommands(node('after'), newline), 'Mod-Enter': node('parent'), 'Shift-Mod-Enter': node('break'),
        'Alt-ArrowUp': node('up'), 'Alt-ArrowDown': node('down'), 'Alt-ArrowLeft': node('out'), 'Alt-ArrowRight': node('in'), F2: node('head'),
        ...(DESK ? { 'Mod-b': toggleMark(schema.marks.strong), 'Mod-i': toggleMark(schema.marks.em) } : {}),
        Tab: leave(1), 'Shift-Tab': leave(-1), ArrowDown: edge(1), ArrowUp: edge(-1),
        'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo, 'Mod-.': (_state, _dispatch, v) => { const el = v ? markAt(v) : null; if (!el || !host.onMark) return false; host.onMark(el.dataset.mark!, el.getBoundingClientRect()); return true },
        'Mod-f': () => { if (!host.onFind) return false; host.onFind(); return true },
        Backspace: chainCommands(undoInputRule, plainFirst, node('join', atVeryStart), deleteSelection, joinBackward, selectNodeBackward),
      }),
      keymap(baseKeymap),
      history(),
      ...layerPlugins(),
      new Plugin({
        props: {
          attributes: () => ({ role: 'textbox', 'aria-multiline': 'true', 'aria-label': typeof label === 'string' ? label : label(), class: 'bkProse', spellcheck: 'false' }),
          clipboardTextParser: text => new Slice(Fragment.from(pastedBlocks(text)), 1, 1),
          handleClick: (_view, _pos, event) => {
            const el = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-mark]')
            if (!el || !host.onMark) return false
            host.onMark(el.dataset.mark!, el.getBoundingClientRect())
            return false
          },
        },
      }),
    ],
  })
  const layout = (): Layout => (view.state.doc === saved.doc ? saved.layout : layoutOf(view.state.doc))
  const current = (): string => (view.state.doc === saved.doc ? saved.body : bodyOf(view.state.doc))
  const choose = (): Chosen => {
    const { from, to } = view.state.selection, at = layout()
    const start = offsetOf(at, from), end = to === from ? start : offsetOf(at, to, 'end')
    let rect: Chosen['rect'] = null
    try { const a = view.coordsAtPos(from), b = view.coordsAtPos(to); rect = { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) } } catch { /* Not laid out (a test). */ }
    return { start, end, text: current().slice(start, end), rect }
  }
  const view: EditorView = new EditorView(place, {
    state,
    dispatchTransaction: tr => {
      const before = view.state
      view.updateState(before.apply(tr))
      if (tr.docChanged && !tr.getMeta('outside')) host.onChange(bodyOf(view.state.doc))
      if (tr.selectionSet || tr.docChanged) host.onSelect?.(choose())
    },
    handleDOMEvents: { focus: () => { host.onFocus?.(); host.onSelect?.(choose()); return false } },
  })
  const run = (command: Command) => command(view.state, view.dispatch, view)
  return {
    view, body: current, layout,
    setBody: next => {
      if (next === current()) return
      const parsed = parseBody(next)
      // Only what differs is replaced, so the caret and the rest of the text stay where they are.
      const from = view.state.doc.content.findDiffStart(parsed.doc.content)
      if (from !== null) {
        const ends = view.state.doc.content.findDiffEnd(parsed.doc.content)!
        const overlap = from - Math.min(ends.a, ends.b)
        const a = ends.a + Math.max(0, overlap), b = ends.b + Math.max(0, overlap)
        view.dispatch(view.state.tr.replace(from, a, parsed.doc.slice(from, b)).setMeta('outside', true).setMeta('addToHistory', false))
      }
      saved = { doc: view.state.doc, body: next, layout: parsed.layout }
    },
    replace: (start, end, text) => {
      const at = layout(), tr = view.state.tr
      if (text.includes('\n\n')) { tr.replace(posOf(at, start), posOf(at, end, 'end'), new Slice(Fragment.from(pastedBlocks(text)), 1, 1)) } else tr.insertText(text, posOf(at, start), posOf(at, end, 'end'))
      view.dispatch(tr)
    },
    insert: text => view.dispatch(view.state.tr.insertText(text).scrollIntoView()),
    focus: at => {
      if (at !== undefined) {
        const { doc } = view.state
        const selection = at === 'start' ? Selection.atStart(doc) : at === 'end' ? Selection.atEnd(doc) : Selection.near(doc.resolve(posOf(layout(), at)))
        view.dispatch(view.state.tr.setSelection(selection).scrollIntoView())
      }
      view.focus()
    },
    select: (start, end) => {
      const at = layout()
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, posOf(at, start), posOf(at, end, 'end'))).scrollIntoView())
      view.focus()
    },
    selection: () => { const at = layout(), { from, to } = view.state.selection, start = offsetOf(at, from); return { start, end: to === from ? start : offsetOf(at, to, 'end') } },
    draw: (layer, ranges, measuredIn) => {
      if (measuredIn !== undefined && measuredIn !== current()) return
      view.dispatch(view.state.tr.setMeta(...layerMeta(view.state, layer, layout(), ranges)))
    },
    drawn: layer => { const at = layout(); return layerRanges(view.state, layer).map(r => ({ start: offsetOf(at, r.from), end: r.to === r.from ? offsetOf(at, r.from) : offsetOf(at, r.to, 'end'), id: r.id })) },
    style: () => styleAt(view.state),
    setStyle: style => { run(setStyleCommand(style)); view.focus() },
    inline: () => ({ bold: hasMark(view.state, 'bold'), italic: hasMark(view.state, 'italic') }),
    toggle: style => { const type = schema.marks[MARK_OF[style]]; if (type) run(toggleMark(type)); view.focus() },
    addBreak: () => { run(addBreakCommand); view.focus() },
    offsetAt: (x, y) => { try { const found = view.posAtCoords({ left: x, top: y }); return found ? offsetOf(layout(), found.pos) : null } catch { return null } },
    topOf: offset => { try { return view.coordsAtPos(posOf(layout(), offset)).top } catch { return null } },
    undo: () => run(undo), redo: () => run(redo), canUndo: () => undoDepth(view.state) > 0, canRedo: () => redoDepth(view.state) > 0,
    destroy: () => view.destroy(),
  }
}
