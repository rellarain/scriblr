import type { CharacterDoc, CharacterLibrary, PlotNode } from '../../../../../api/types'
import { lookOf } from '../creator/look'
import { describeLook } from '../creator/words'
import { areaOfField, fieldId } from './areas'

// What a character's sheet says in words (R3): the plotpoints the writer wrote, joined by field. The backend's `character_rules.sheet_texts` is the same rule (a
// plotpoint written from the look is left out; a long text cut into several plotpoints reads as one again). Pure.

export function writtenTexts(nodes: readonly PlotNode[], lineId: string): Map<string, string> {
  const out = new Map<string, string[]>()
  const mine = nodes.filter(n => n.kind === 'plotpoint' && n.parentId === lineId && n.fieldId && !n.trait?.made && !n.refId).sort((a, b) => a.order - b.order)
  for (const n of mine) {
    const title = n.title.trim(), body = n.body.trim()
    const text = body && title && !body.startsWith(title.replace(/\u2026$/, '')) ? `${title}: ${body}` : body || title
    if (!text) continue
    const list = out.get(n.fieldId!)
    if (list) list.push(text); else out.set(n.fieldId!, [text])
  }
  return new Map([...out].map(([k, v]) => [k, v.join('\n')]))
}

// The words of the sheet saved as a picture: who they are under the name, and two columns of what is written. With nothing written of how they look, the look in
// words stands there.
export interface SheetWords { sub: string; left: Array<[string, string]>; right: Array<[string, string]> }
export function sheetWords(lib: Pick<CharacterLibrary, 'parts' | 'palettes'> | null, doc: CharacterDoc, nodes: readonly PlotNode[], line: PlotNode | undefined): SheetWords {
  const texts = line ? writtenTexts(nodes, line.id) : new Map<string, string>()
  const of = (area: string) => texts.get(fieldId(area)) ?? ''
  const one = (area: string) => of(area).split('\n')[0]
  const own = [...texts].filter(([field]) => !areaOfField(field)).map(([field, text]): [string, string] => [line?.customFieldDefs.find(d => d.id === field)?.name ?? nodes.flatMap(n => n.customFieldDefs).find(d => d.id === field)?.name ?? 'Note', text])
  return {
    sub: [one('role'), doc.profile.age && `age ${doc.profile.age}`, one('occupation')].filter(Boolean).join(' \u00b7 '),
    left: [['In a sentence', of('in-a-sentence')], ['Appearance', of('in-words') || (lib ? describeLook(lib, lookOf(doc), doc.name).appearance : '')], ['Personality', of('personality')], ['History', of('history')]],
    right: [
      ['Wants', of('what-they-want')], ['Because', of('why-they-want-it')], ['Fears', of('what-they-fear')], ['Flaw', of('their-flaw')], ['Strength', of('their-strength')], ['Voice', of('voice')], ['Bearing', of('bearing')],
      ...own, ['Belongings', of('belongings')], ['Other names', (line?.keywords ?? []).join(', ')],
    ],
  }
}
