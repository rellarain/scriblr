import type { OutlineNode, PlotNode } from '../../../../../api/types'

// What the Setting tree and a map say of a place at a glance (ST4).

// The outline's nodes set at each place (a scene, a chapter, a book: its `placeIds`), counted for the place and for every place it is in (a scene at an
// inn is set in its town too). Hidden texts (a free draft) are not counted.
export function setHere(outline: readonly OutlineNode[], byId: Map<string, PlotNode>): Map<string, OutlineNode[]> {
  const out = new Map<string, OutlineNode[]>()
  for (const n of outline) {
    if (n.freeDraft || !(n.placeIds ?? []).length) continue
    const reached = new Set<string>()
    for (const id of n.placeIds ?? []) {
      for (let at = byId.get(id), guard = 0; at && at.kind === 'place' && guard < 16; guard += 1) {
        reached.add(at.id)
        at = at.parentId ? byId.get(at.parentId) : undefined
      }
    }
    for (const id of reached) out.set(id, [...(out.get(id) ?? []), n])
  }
  return out
}

// The places right inside a place (null: the top places of Setting).
export const placesIn = (children: Map<string | null, PlotNode[]>, id: string | null): PlotNode[] => (children.get(id) ?? []).filter(n => n.kind === 'place')

// "3 places, 2 set here" (what is left out is nothing).
export function glanceSay(places: number, set: number): string {
  const parts = [places ? `${places} ${places === 1 ? 'place' : 'places'}` : '', set ? `${set} set here` : ''].filter(Boolean)
  return parts.join(', ')
}
