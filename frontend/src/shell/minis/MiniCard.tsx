import { useContext, useEffect, type ReactNode } from 'react'
import { MiniSummary } from './miniSlot'

// A minimized interface (the shell round, SH2; a tile's body since the shell's round 2, SR6): what it shows while minimized. Its name, its
// buttons and its line about itself (`summary`) are its tile's title bar (shell/InterfaceTiles.tsx), which this tells the line to.
function MiniCard({ id, title, summary, children }: {
  id: string
  title: string
  summary?: string
  children?: ReactNode
}) {
  const report = useContext(MiniSummary)
  useEffect(() => { report?.(id, summary) }, [report, id, summary])
  return (
    <section className={`miniCard miniCard--${id} wr`} aria-label={`${title}, minimized`}>
      {children}
    </section>
  )
}

export default MiniCard
