import { slotTime, type ActivityEvent, type FacetActivityData } from '../../../../../lib/facets'

// What was done, as the Schedule's Activity says it: a line for each thing worked on in a day, newest first ("Wrote 640 words in The vault").

export interface ActivityLine { key: string; date: string; slot: number; text: string; projectId: string | null }

const count = (n: number) => n.toLocaleString('en-US')
const many = (n: number, one: string, more = `${one}s`) => (n === 1 ? `1 ${one}` : `${count(n)} ${more}`)
const name = (e: ActivityEvent) => e.label?.trim() || (e.kind ? `a ${e.kind}` : 'the project')

function sentence(e: ActivityEvent, amount: number, things: number): string {
  if (e.action === 'words') return amount >= 0 ? `Wrote ${many(amount, 'word')} in ${name(e)}` : `Cut ${many(-amount, 'word')} from ${name(e)}`
  if (e.kind === 'exercise') return `Exercise, ${many(amount, 'word')}: ${e.label ?? ''}`.replace(/: $/, '')
  const on = things > 1 ? many(things, e.kind ?? 'item') : e.label?.trim() ? (e.kind ? `the ${e.kind} ${e.label.trim()}` : e.label.trim()) : `a ${e.kind ?? 'part'}`
  switch (e.action) {
    case 'create': return `Added ${on}`
    case 'edit': return `Changed ${on}`
    case 'delete': return `Removed ${on}`
    case 'flag': return `Marked ${many(things, 'revision')}${e.label ? ` in ${e.label}` : ''}`
    case 'resolve': return `Resolved ${many(things, 'revision')}${e.label ? ` in ${e.label}` : ''}`
    case 'tick': return `Ticked off ${things > 1 ? many(things, 'item') : name(e)}`
    case 'setting': return e.label?.trim() || 'Changed the settings'
    default: return `Read ${name(e)}`
  }
}

// Several things of one kind made or removed on a day are one line; words are a line for each thing written in.
export function activityLines(list: Array<{ projectId: string | null; data: FacetActivityData }>, limit: number): ActivityLine[] {
  const groups = new Map<string, { first: ActivityEvent; slot: number; amount: number; nodes: Set<string>; projectId: string | null }>()
  for (const { projectId, data } of list) {
    for (const e of data.events ?? []) {
      const own = e.action === 'words' || e.kind === 'exercise' || e.action === 'edit' || e.action === 'setting'
      const key = [projectId ?? '', e.date, e.facet, e.action, e.kind ?? '', own ? e.nodeId ?? e.label ?? '' : ''].join('|')
      const g = groups.get(key)
      if (!g) groups.set(key, { first: e, slot: e.slot, amount: e.amount, nodes: new Set([e.nodeId ?? `${e.ts}${e.label ?? ''}`]), projectId })
      else { g.amount += e.amount; g.slot = Math.max(g.slot, e.slot); g.nodes.add(e.nodeId ?? `${e.ts}${e.label ?? ''}`) }
    }
  }
  return [...groups].filter(([, g]) => g.first.action !== 'words' || g.amount !== 0)
    .map(([key, g]) => ({ key, date: g.first.date, slot: g.slot, text: sentence(g.first, g.amount, g.nodes.size), projectId: g.projectId }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.slot - a.slot).slice(0, limit)
}

const dayText = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
export function whenText(date: string, slot: number, today: string, yesterday: string): string {
  return date === today ? `Today, ${slotTime(slot)}` : date === yesterday ? `Yesterday, ${slotTime(slot)}` : dayText(date)
}
