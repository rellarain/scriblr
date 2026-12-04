import { createItem, getItem, putItem } from '../../../../api/itemsApi'
import type { ItemDoc } from '../../../../api/types'

// Changing an item from outside the Items console (a hand-over in a character's inventory or in the Draft, an item made by quick add). The console's waiting edits are
// saved first, the item is read fresh, changed and saved, and the console is told (the `scriblr:item-saved` event), so it shows the change and never saves over it.

export const ITEM_SAVED = 'scriblr:item-saved'
export interface ItemSaved { projectId: string; doc: ItemDoc }

let flushConsole: (() => Promise<void>) | null = null

// The Items console hands over its flush while it is open.
export function registerItemsFlush(flush: () => Promise<void>): () => void {
  flushConsole = flush
  return () => { if (flushConsole === flush) flushConsole = null }
}

function announce(projectId: string, doc: ItemDoc) {
  window.dispatchEvent(new CustomEvent<ItemSaved>(ITEM_SAVED, { detail: { projectId, doc } }))
}

// Change an item: `change` gets it fresh and returns the new one (null: nothing to save). The saved item, or null when nothing was saved.
export async function changeItem(projectId: string, id: string, change: (doc: ItemDoc) => ItemDoc | null): Promise<ItemDoc | null> {
  await flushConsole?.()
  const fresh = await getItem(projectId, id)
  const next = change(fresh)
  if (!next) return null
  const saved = await putItem(projectId, next)
  announce(projectId, saved)
  return saved
}

// Make an item by its name, then give it its first holding (`change` gets the new item).
export async function makeItem(projectId: string, name: string, change: (doc: ItemDoc) => ItemDoc | null): Promise<ItemDoc> {
  await flushConsole?.()
  const made = await createItem(projectId, { name: name.trim().slice(0, 120) })
  const next = change(made)
  const saved = next ? await putItem(projectId, next) : made
  announce(projectId, saved)
  return saved
}

export function __resetItemWritesForTests() { flushConsole = null }
