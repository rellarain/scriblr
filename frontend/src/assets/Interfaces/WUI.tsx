import Bookcase from './writer/bookcase/Bookcase'
import { useWriterWorkspace } from './writer/useWriterWorkspace'
import './writer/writer.scss'

// The Writer page: the bookcase, each project a shelf in it that opens over it (writer/bookcase/; docs/requirements/wui-v1.md, The Writer as a bookcase).
function WUI() {
  const workspace = useWriterWorkspace()
  return <main className="wUI wr"><Bookcase w={workspace} /></main>
}

export default WUI
