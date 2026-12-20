import { useState } from 'react'
import { useWriterWorkspace } from './writer/useWriterWorkspace'
import WriterLevels from './writer/levels/WriterLevels'
import Bookcase from './writer/bookcase/Bookcase'
import { BOOKCASE } from '../../features'
import { PAGES_COMPONENTS } from './writer/consoleDefs'
import './writer/writer.scss'

// The Writer page: the Dash, then the open project with its Plot, Outline, Draft and Review consoles (writer/levels/; the four consoles). The tool of
// Review's formatted copy is kept here; it starts on Flag, so a click on a sentence opens the flag pane in the margin (R8).
function WUI() {
  const workspace = useWriterWorkspace()
  const [pagesComponent, setPagesComponent] = useState<string>(PAGES_COMPONENTS.find(c => c.key === 'flag')?.key ?? PAGES_COMPONENTS[0].key)

  return (
    <main className="wUI wr">
      {BOOKCASE ? <Bookcase w={workspace} /> : <WriterLevels w={workspace} pagesComponent={pagesComponent} onPagesComponent={setPagesComponent} />}
    </main>
  )
}

export default WUI
