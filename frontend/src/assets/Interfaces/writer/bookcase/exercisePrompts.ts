import type { OutlineNode, PlotNode } from '../../../../api/types'
import type { PlanItem } from '../../../../lib/facets'

// What a timed writing exercise can be about: the writer's own prompts first, then ones made from the project: a plotpoint not placed anywhere yet, and a character
// who has been away for a while (two chapters or more after they were last there).

const named = (s: string) => s.trim().replace(/[.\s]+$/, '')

export function exercisePrompts(items: PlanItem[], plot: PlotNode[], outline: OutlineNode[]): string[] {
  const own = items.filter(i => i.exercise && i.doneOn === null).map(i => i.notes.trim() || i.label.trim()).filter(Boolean)
  const byId = new Map(outline.map(n => [n.id, n]))
  const children = new Map<string | null, OutlineNode[]>()
  for (const n of outline) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
  const chapters: OutlineNode[] = []
  const walk = (id: string | null) => { for (const n of [...(children.get(id) ?? [])].sort((a, b) => a.order - b.order)) { if (n.kind === 'chapter') chapters.push(n); else walk(n.id) } }
  walk(null)
  const chapterOf = (id: string): number => { for (let n = byId.get(id), guard = 0; n && guard < 12; n = n.parentId ? byId.get(n.parentId) : undefined, guard += 1) if (n.kind === 'chapter') return chapters.indexOf(n); return -1 }
  const points = plot.filter(p => p.kind === 'plotpoint' && named(p.title))
  // (The answers to a choice or a short-text field are not beats.)
  const answers = new Set(plot.flatMap(n => (n.customFieldDefs ?? []).filter(d => d.kind).map(d => d.id)))
  const loose = points.filter(p => !(p.placements ?? []).length && !(p.fieldId && answers.has(p.fieldId))).map(p => `Write the moment when: ${named(p.title)}`)
  const away = plot.filter(l => l.kind === 'plotline' && l.characterId).flatMap(l => {
    const at = [...new Set(points.filter(p => p.parentId === l.id).flatMap(p => (p.placements ?? []).map(x => chapterOf(x.targetId))))].filter(i => i >= 0).sort((a, b) => a - b)
    if (at.length === 0) return []
    const ends = [...at, chapters.length]
    const gap = at.findIndex((from, i) => ends[i + 1] - from > 2)
    if (gap < 0) return []
    const missing = chapters[at[gap] + 1]
    return [`Where is ${named(l.title) || 'this character'} during ${named(missing.title) || `chapter ${at[gap] + 2}`}?`]
  })
  return [...own, ...loose, ...away]
}
