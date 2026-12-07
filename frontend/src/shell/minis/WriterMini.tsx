import { useEffect, useState, type CSSProperties } from 'react'
import { getProjectsOverview, PROJECTS_CHANGED } from '../../api/projectsApi'
import type { ProjectIndex, ProjectOverview } from '../../api/types'
import { PencilIcon } from '../../assets/icons'
import { Shelf } from '../../assets/Interfaces/writer/Shelf'
import { shelfGroups } from '../../assets/Interfaces/writer/outlineTree'
import { defaultProjectHue } from '../../assets/Interfaces/writer/levelHues'
import { fillColorCss } from '../../theme/bookColors'
import { useThemeState } from '../../theme/useTheme'
import MiniCard from './MiniCard'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// The Writer minimized (the shell round, SH2): the Writer Dashboard as a bar (the projects and books), then a card per project, each its shelf
// of series dividers and book spines in the project's colour, as the Dash shows them. A project (or one of its books) opens the Writer on it.
function WriterMini({ onExpand, onOpenProject }: { onExpand: () => void; onOpenProject: (projectId: string) => void }) {
  const [overview, setOverview] = useState<ProjectOverview[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    const load = () => getProjectsOverview().then(o => { if (live) { setOverview(o); setError(null) } }, () => { if (live) setError('The projects could not be read.') })
    void load()
    window.addEventListener(PROJECTS_CHANGED, load)
    return () => { live = false; window.removeEventListener(PROJECTS_CHANGED, load) }
  }, [])
  const { settings, activeZone } = useThemeState()
  const appHue = settings.zones[activeZone].palette.theme.h
  const hueOf = (p: ProjectIndex): number => (p.settings.hueInherit ? appHue : p.settings.themeHue ?? defaultProjectHue(appHue))
  const projects = overview ?? []
  const shelves = projects.map(o => ({ o, groups: shelfGroups(o.outline) }))
  const books = shelves.reduce((n, s) => n + s.groups.reduce((m, g) => m + g.books.length, 0), 0)
  return (
    <MiniCard id="writer" title="Writer" Icon={PencilIcon} summary={overview ? plural(projects.length, 'project') : undefined} onExpand={onExpand}>
      <div className="miniDash">
        <b>Writer Dashboard</b>
        <span>{overview ? `${plural(projects.length, 'project')} · ${plural(books, 'book')}` : error ?? 'Loading…'}</span>
      </div>
      {shelves.map(({ o, groups }) => {
        const hue = hueOf(o.index)
        const count = groups.reduce((n, g) => n + g.books.length, 0)
        return (
          <div key={o.index.projectId} className="wrProjectTile miniShelf" style={{ '--wr-fill': fillColorCss(hue) } as CSSProperties}>
            <Shelf
              label={o.index.title} meta={plural(count, 'book')} groups={groups} projectHue={hue} progress={o.progress} activeBookId={null}
              onOpenBook={() => onOpenProject(o.index.projectId)} onOpen={() => onOpenProject(o.index.projectId)}
            />
          </div>
        )
      })}
      {overview && projects.length === 0 && <p className="miniNote">No projects yet: expand the Writer to start one.</p>}
    </MiniCard>
  )
}

export default WriterMini
