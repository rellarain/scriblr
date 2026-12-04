import { requestTab } from '../levels/levelNav'
import { requestOpen } from '../links/worldNav'

// Opens an item in Project > Items from anywhere: the Items tab is asked for (its tile opens), the item waits there until the console has loaded, and `showProject`
// (the workspace's, when the link is on another level) brings the Project level up.
export function openItem(id: string, showProject?: () => void) {
  requestOpen('item', id)
  requestTab('scriblr.writer.project', 'items')
  showProject?.()
}
