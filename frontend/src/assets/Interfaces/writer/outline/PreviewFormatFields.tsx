import { useState } from 'react'
import type { OutlineNode, PreviewFormat } from '../../../../api/types'
import { BOOKCASE } from '../../../../features'
import { pageFormat } from '../bookcase/draft/pageFormat'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { DEFAULT_PREVIEW_FORMAT, FORMAT_LIMITS, formatOf } from '../previewFormat'

// A number held to its limits. While it is being typed the text is the field's own (a half-typed
// "2" on the way to "21" is not yet a value); a value inside the limits applies at once, and leaving
// the field puts a value outside them back inside.
function NumberField({ label, value, limits, onChange }: {
  label: string; value: number; limits: { min: number; max: number; step: number }; onChange: (n: number) => void
}) {
  const [text, setText] = useState<string | null>(null)
  const clamp = (n: number) => Math.min(limits.max, Math.max(limits.min, n))
  return (
    <label className="wrBookEdField">
      <span className="wrLabel">{label}</span>
      <input
        className="wrField" type="number" aria-label={label} value={text ?? value} min={limits.min} max={limits.max} step={limits.step}
        onChange={e => {
          setText(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value !== '' && Number.isFinite(n) && n >= limits.min && n <= limits.max) onChange(n)
        }}
        onBlur={e => {
          const n = Number(e.target.value)
          if (e.target.value !== '' && Number.isFinite(n)) onChange(clamp(n))
          setText(null)
        }}
      />
    </label>
  )
}

// How the book's chapters are laid out in the preview: font, size and styling, alignment, line
// spacing and paragraph indentation and spacing. A book with none of its own has the defaults.
// (In the bookcase it has the project's: Project settings, Draft formatting.)
export function PreviewFormatFields({ w, book }: { w: WriterWorkspace; book: OutlineNode }) {
  const format = BOOKCASE ? pageFormat(w.activeProject?.settings, book) : formatOf(book)
  return (
    <FormatFields
      name={BOOKCASE ? 'Page formatting' : 'Preview formatting'} format={format} custom={book.previewFormat != null} onChange={next => w.updateOutlineNode(book.id, { previewFormat: next })}
      resetSays={BOOKCASE ? 'Use the project\u2019s formatting' : `Reset to the defaults (${DEFAULT_PREVIEW_FORMAT.fontSize}px ${DEFAULT_PREVIEW_FORMAT.fontFamily})`} onReset={() => w.updateOutlineNode(book.id, { previewFormat: null })}
    />
  )
}

export function FormatFields({ name, format, custom, resetSays, onChange, onReset }: { name: string; format: PreviewFormat; custom: boolean; resetSays: string; onChange: (next: PreviewFormat) => void; onReset: () => void }) {
  const set = (patch: Partial<PreviewFormat>) => onChange({ ...format, ...patch })
  return (
    <fieldset className="wrBookEdField wrBookEdField--wide wrFormatFields">
      <legend className="wrLabel">{name}</legend>
      <div className="wrFormatGrid">
        <label className="wrBookEdField">
          <span className="wrLabel">Font</span>
          <select className="wrField" aria-label="Preview font" value={format.fontFamily} onChange={e => set({ fontFamily: e.target.value as PreviewFormat['fontFamily'] })}>
            <option value="serif">Serif</option><option value="sans">Sans-serif</option><option value="mono">Monospace</option>
          </select>
        </label>
        <NumberField label="Font size" value={format.fontSize} limits={FORMAT_LIMITS.fontSize} onChange={n => set({ fontSize: Math.round(n) })} />
        <div className="wrBookEdField">
          <span className="wrLabel">Style</span>
          <span className="wrFormatStyle">
            <button type="button" className={format.fontWeight === 'bold' ? 'wrSmallBtn wrSmallBtn--accent' : 'wrSmallBtn'} aria-pressed={format.fontWeight === 'bold'} aria-label="Bold" onClick={() => set({ fontWeight: format.fontWeight === 'bold' ? 'normal' : 'bold' })}><b>B</b></button>
            <button type="button" className={format.fontStyle === 'italic' ? 'wrSmallBtn wrSmallBtn--accent' : 'wrSmallBtn'} aria-pressed={format.fontStyle === 'italic'} aria-label="Italic" onClick={() => set({ fontStyle: format.fontStyle === 'italic' ? 'normal' : 'italic' })}><i>I</i></button>
          </span>
        </div>
        <label className="wrBookEdField">
          <span className="wrLabel">Alignment</span>
          <select className="wrField" aria-label="Preview alignment" value={format.textAlign} onChange={e => set({ textAlign: e.target.value as PreviewFormat['textAlign'] })}>
            <option value="justify">Justified</option><option value="left">Left</option>
          </select>
        </label>
        <NumberField label="Line spacing" value={format.lineSpacing} limits={FORMAT_LIMITS.lineSpacing} onChange={n => set({ lineSpacing: n })} />
        <NumberField label="Paragraph indent (spaces)" value={format.paragraphIndentSpaces} limits={FORMAT_LIMITS.paragraphIndentSpaces} onChange={n => set({ paragraphIndentSpaces: Math.round(n) })} />
        <NumberField label="Paragraph spacing (em)" value={format.paragraphSpacing} limits={FORMAT_LIMITS.paragraphSpacing} onChange={n => set({ paragraphSpacing: n })} />
      </div>
      <button type="button" className="wrSmallBtn" disabled={!custom} onClick={onReset}>{resetSays}</button>
    </fieldset>
  )
}
