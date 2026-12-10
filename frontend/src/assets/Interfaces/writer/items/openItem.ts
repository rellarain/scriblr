import { requestTab } from '../levels/levelNav'
import { requestOpen } from '../links/worldNav'

// Opens an item from anywhere: the item waits until the Plot console has loaded, which opens the item's plotline in the Items element (the item's
// console inside it: PlotView.tsx, its Item | Beats switch), and the Plot console is asked for (the four consoles: there is no Items tab). `showProject`
// (the workspace's, when the link is elsewhere) brings the project up.
export function openItem(id: string, showProject?: () => void) {
  requestOpen('item', id)
  requestTab('scriblr.writer.project', 'plot')
  showProject?.()
}
