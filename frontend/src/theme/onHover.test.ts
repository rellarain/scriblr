import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import * as sass from 'sass'
import { describe, expect, it } from 'vitest'

// A control that is on, under the pointer. The plain control's hover is usually written `:hover:not(:disabled)`, which outranks an on rule of
// one class or one attribute; where that hover sets only a ground and the on rule sets a fill with its own ink, the pointer takes the fill
// and leaves its ink on the hover's wash. The readability round of 2026-12-27 found 18 such rules, at 1.0 to 1.3:1 (a pressed verb chip, the
// open tab of a console's tile, the Reader's filled buttons): the moment after a control is pressed, the pointer is still on it.
// This reads every stylesheet as built and fails on a pair where one of the two is swapped without the other. The cure is the on rule's own
// hover, written inside it (the fill's hover shade, or the fill).

const SRC = path.resolve(__dirname, '..')

const sheets = (dir: string): string[] => readdirSync(dir).flatMap(entry => {
  const full = path.join(dir, entry)
  if (statSync(full).isDirectory()) return entry === 'node_modules' ? [] : sheets(full)
  return /\.scss$/.test(entry) && !entry.startsWith('_') ? [full] : []
})

interface Rule { selector: string; ground?: string; ink?: string; order: number; file: string }

/** The style rules of a built sheet, each selector of a list on its own, with the ground and ink it sets. */
function rulesOf(css: string, file: string, out: Rule[]): void {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const walk = (from: number, to: number) => {
    let i = from
    while (i < to) {
      const open = text.indexOf('{', i)
      if (open < 0 || open >= to) return
      let depth = 1
      let close = open + 1
      for (; close < to && depth > 0; close++) { if (text[close] === '{') depth++; else if (text[close] === '}') depth-- }
      const prelude = text.slice(i, open).trim()
      const [bodyFrom, bodyTo] = [open + 1, close - 1]
      if (prelude.startsWith('@')) {
        if (/^@(media|supports|container|layer)\b/.test(prelude)) walk(bodyFrom, bodyTo)
      } else {
        const body = text.slice(bodyFrom, bodyTo)
        const decl = (name: string) => { const m = body.match(new RegExp(`(?:^|;|\\s)${name}\\s*:\\s*([^;]+)`)); return m ? m[1].trim() : undefined }
        const ground = decl('background') ?? decl('background-color')
        const ink = decl('color')
        if (ground !== undefined || ink !== undefined) {
          for (const selector of prelude.split(/,(?![^()]*\))/)) out.push({ selector: selector.replace(/\s+/g, ' ').trim(), ground, ink, order: out.length, file })
        }
      }
      i = close
    }
  }
  walk(0, text.length)
}

const ON_ATTR = /\[aria-(?:pressed|selected|checked|current|expanded)(?:=["']?(?:true|page|date|step|location)["']?)?\]/g
const VARIANT = /\.([A-Za-z_][\w-]*?)--[A-Za-z]\w*(?![\w-])/g
const NOISE = /:not\(:disabled\)|:not\(\[disabled\]\)|:enabled/g
const isOn = (s: string) => new RegExp(ON_ATTR.source).test(s) || new RegExp(VARIANT.source).test(s)
/** What a selector is of, with its state taken off: the on rule and the hover rule of one control come to the same words. */
const baseOf = (s: string) => s.replace(ON_ATTR, '').replace(VARIANT, '.$1').replace(/:hover/g, '').replace(NOISE, '').replace(/\s+/g, ' ').replace(/\.([\w-]+)\.\1(?![\w-])/g, '.$1').trim()
function specificity(selector: string): number {
  let s = selector.replace(/:where\([^)]*\)/g, '')
  const ids = (s.match(/#[\w-]+/g) ?? []).length
  const classes = (s.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)(?!not\(|is\()[\w-]+(?:\([^)]*\))?/g) ?? []).length
  s = s.replace(/#[\w-]+|\.[\w-]+|\[[^\]]+\]|::?[\w-]+(?:\([^)]*\))?/g, ' ')
  return ids * 10000 + classes * 100 + (s.match(/[A-Za-z][\w-]*/g) ?? []).length
}

export function swappedUnderThePointer(rules: Rule[]): string[] {
  const by = new Map<string, Rule[]>()
  for (const r of rules) by.set(baseOf(r.selector), [...(by.get(baseOf(r.selector)) ?? []), r])
  const outranks = (a: Rule, b: Rule) => specificity(a.selector) > specificity(b.selector) || (specificity(a.selector) === specificity(b.selector) && a.order > b.order)
  const found = new Set<string>()
  for (const list of by.values()) {
    const ons = list.filter(r => isOn(r.selector) && !r.selector.includes(':hover'))
    const hovers = list.filter(r => r.selector.includes(':hover') && !isOn(r.selector))
    const both = list.filter(r => isOn(r.selector) && r.selector.includes(':hover'))
    for (const on of ons) for (const hover of hovers) {
      if (!outranks(hover, on)) continue
      // The hover takes the ground and leaves the on rule's ink; or takes the ink and leaves its ground.
      const ground = hover.ground !== undefined && hover.ink === undefined && on.ink !== undefined && on.ground !== undefined
      const ink = hover.ink !== undefined && hover.ground === undefined && on.ground !== undefined
      if (!ground && !ink) continue
      // Only this control's own on-and-hover rule answers for it (another variant's does not).
      const own = both.some(b => b.selector.replace(/:hover/g, '').replace(NOISE, '').replace(/\s+/g, ' ').trim() === on.selector && (ground ? b.ground !== undefined : b.ink !== undefined) && outranks(b, hover))
      if (!own) found.add(`${on.file}: ${on.selector} { ${on.ground}; ${on.ink} } under ${hover.selector} { ${ground ? hover.ground : hover.ink} }`)
    }
  }
  return [...found]
}

describe('a control that is on, under the pointer', () => {
  it('finds a hover that takes the ground from under an on rule\'s ink, and passes one that carries its own hover', () => {
    const bad: Rule[] = []
    rulesOf('.chip { background: grey; color: black; } .chip:hover:not(:disabled) { background: silver; } .chip[aria-pressed=true] { background: navy; color: white; }', 'a.scss', bad)
    expect(swappedUnderThePointer(bad)).toHaveLength(1)
    const good: Rule[] = []
    rulesOf('.chip:hover:not(:disabled) { background: silver; } .chip[aria-pressed=true] { background: navy; color: white; } .chip[aria-pressed=true]:hover:not(:disabled) { background: blue; }', 'a.scss', good)
    expect(swappedUnderThePointer(good)).toEqual([])
    // A variant with its own fill is the same case (a primary button over the plain button's hover); another variant's hover does not answer for it.
    const variant: Rule[] = []
    rulesOf('.btn:hover:not(:disabled) { background: silver; } .btn--pri { background: navy; color: white; } .btn--ghost:hover:not(:disabled) { background: blue; }', 'a.scss', variant)
    expect(swappedUnderThePointer(variant)).toHaveLength(1)
  })

  it('keeps its fill in every stylesheet of the app', () => {
    const files = sheets(SRC)
    expect(files.length).toBeGreaterThan(40)
    const rules: Rule[] = []
    for (const file of files) {
      const css = sass.compile(file, { style: 'expanded', loadPaths: [path.dirname(file)], quietDeps: true, silenceDeprecations: ['import', 'global-builtin'], logger: sass.Logger.silent } as sass.Options<'sync'>).css
      rulesOf(css, path.relative(SRC, file).replace(/\\/g, '/'), rules)
    }
    expect(rules.length).toBeGreaterThan(1500)
    expect(swappedUnderThePointer(rules)).toEqual([])
  }, 120000)
})
