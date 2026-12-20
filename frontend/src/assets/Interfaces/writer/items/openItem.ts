import { requestOpen } from '../links/worldNav'

// Opens an item from a character's or a place's tools: the Plot opens the item's plotline, with the item's own tools in it (plotEditing.ts: usePlotLinks).
export function openItem(id: string) {
  requestOpen('item', id)
}
