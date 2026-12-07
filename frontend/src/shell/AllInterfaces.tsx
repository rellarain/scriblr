import type { CSSProperties } from 'react'
import type { MainInterface } from '../interfaceShellTypes'
import WriterMini from './minis/WriterMini'
import ReaderMini from './minis/ReaderMini'
import LearningMini from './minis/LearningMini'
import WelcomeMini from './minis/WelcomeMini'
import type { CentreView } from './routes'

// All Interfaces (the shell round, SH2: shell-v1.md): the centre when no interface is selected. Every interface the account's plan opens,
// minimized, each with its expand button: the Reader on the left, the Welcome (VUI) over Learning in the middle, the Writer on the right, as the
// 12/6 drawing has them; an interface the plan does not open is hidden. Narrow, they stack.
function AllInterfaces({ pages, onExpand, onOpenProject }: {
  pages: MainInterface[]
  onExpand: (view: CentreView) => void
  onOpenProject: (projectId: string) => void
}) {
  const has = (p: MainInterface) => pages.includes(p)
  // The middle column (the Welcome over Learning) is a little wider than the others, as drawn.
  const template = [has('reader') && 'minmax(0, 1fr)', 'minmax(0, 1.35fr)', has('writer') && 'minmax(0, 1fr)'].filter(Boolean).join(' ')
  return (
    <main className="shellHome wr" aria-label="All Interfaces" style={{ '--home-template': template } as CSSProperties}>
      <div className="shellHomeGrid">
        {has('reader') && <ReaderMini onExpand={() => onExpand('reader')} />}
        <div className="shellHomeMiddle">
          <WelcomeMini onExpand={() => onExpand('welcome')} />
          {has('learning') && <LearningMini onExpand={() => onExpand('learning')} />}
        </div>
        {has('writer') && <WriterMini onExpand={() => onExpand('writer')} onOpenProject={onOpenProject} />}
      </div>
    </main>
  )
}

export default AllInterfaces
