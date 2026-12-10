import { useEffect, useRef, type ReactNode } from 'react'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { useStoredState } from '../storage'
import { clampSideWidth, setSideAvailable, shelvesVars, sideVars, useSidebar } from '../sidebarState'
import BookScope from '../BookScope'
import { OpenChapterProvider, openChapterProps } from '../draft/openChapter'
import LevelPanel from './LevelPanel'
import SideResizer from './SideResizer'
import { ProjectMin, ProjectTiles } from './levelBodies'
import { DashMin } from './levelMins'
import { useDashTabs } from './dashTabs'
import { useProjectTabs } from './projectTabs'
import { LEVELS, focusOf, levelSizes, type Level, type LevelSize, type SizeOverrides } from './levelSizes'

// The Writer: two stacked levels, the Dash and the open project (the four consoles, R2), one of them focused (Max) and the other Mid or Min --
// see levelSizes.ts. Opening a project moves the focus to it; its book and chapter open in its Outline, Draft and Review consoles. Clicking a
// level's title brings the focus back to it, and its header strip opens a Min level to Mid.
function WriterLevels({ w, pagesComponent, onPagesComponent }: {
  w: WriterWorkspace
  pagesComponent: string
  onPagesComponent: (key: string) => void
}) {
  const [overrides, setOverrides] = useStoredState<SizeOverrides>('scriblr.writer.levelSizes', {})
  const focus = focusOf(w.activeConsole)
  const sizes = levelSizes(focus, overrides)
  // The side column (the levels beside the focused one): its width, and whether it is hidden. While it is dragged the width goes
  // straight to the element's CSS variables (no React render per mouse move); the stored width is set on release.
  const side = useSidebar()
  const levelsRef = useRef<HTMLDivElement>(null)
  const sideWidth = side.width
  const dragSide = (width: number | null) => {
    const style = levelsRef.current?.style
    if (!style) return
    if (width === null) for (const name of Object.keys(sideVars(0))) style.removeProperty(name)
    else for (const [name, value] of Object.entries(sideVars(width))) style.setProperty(name, value)
  }
  // The project shelves beside the Dash have a width of their own, dragged the same way (from the shelves' left edge).
  const [shelvesWidth, setShelvesWidth] = useStoredState<number | null>('scriblr.writer.shelvesWidth', null)
  const dragShelves = (width: number | null) => {
    const style = levelsRef.current?.style
    if (!style) return
    if (width === null) for (const name of Object.keys(shelvesVars(0))) style.removeProperty(name)
    else for (const [name, value] of Object.entries(shelvesVars(width))) style.setProperty(name, value)
  }
  const sideShown = focus !== 'dash' && !side.hidden
  useEffect(() => {
    setSideAvailable(focus !== 'dash')
    return () => setSideAvailable(false)
  }, [focus])
  // Each level's tabs, in its header.
  const dashTabs = useDashTabs(w, sizes.dash === 'hidden' ? 'min' : sizes.dash)
  const projectTabs = useProjectTabs(w, sizes.project === 'hidden' ? 'min' : sizes.project, { pagesComponent, onPagesComponent })

  const setSize = (level: Level) => (size: 'min' | 'mid') => setOverrides(prev => ({ ...prev, [level]: size }))

  function panel(level: Level, size: Exclude<LevelSize, 'hidden'>): ReactNode {
    switch (level) {
      case 'dash': {
        // While the Project level is the editor, the collapsed Dash also holds every project's shelf, to switch the project being edited.
        const shelves = focus === 'project'
        return (
          <LevelPanel
            key={level} level={level} size={size} title="Writer Dashboard" headerExtras={dashTabs.headerExtras} onPromote={w.showDash} onSetSize={setSize(level)}
            className={shelves ? 'wrDashShelves' : undefined}
            minBody={<DashMin w={w}>{shelves && <ProjectTiles w={w} />}</DashMin>}
          >
            {dashTabs.body}
          </LevelPanel>
        )
      }
      case 'project': {
        // Beside the Dash, the Project level is a tile for every project.
        if (focus === 'dash') {
          return (
            <LevelPanel
              key={level} level={level} size="min" title="Project Shelves" hue={w.projectHue} locked headerless className="wrProjectsColumn"
              onPromote={w.showProject} onSetSize={setSize(level)} minBody={<ProjectTiles w={w} />}
            />
          )
        }
        // The open chapter's draft (and the Draft console's free draft), one copy for the header's Save and Undo and the Draft and Review consoles
        // (draft/openChapter.tsx).
        return (
          <OpenChapterProvider key={level} {...openChapterProps(w)}>
            <LevelPanel
              level={level} size={size} title={w.activeProject?.title ?? 'Project'} hue={w.projectHue}
              headerExtras={projectTabs.headerExtras}
              onPromote={w.showProject} onSetSize={setSize(level)} minBody={<ProjectMin w={w} />}
            >
              {w.outlineStatus === 'loading' && <p className="wrMuted">Loading project…</p>}
              {w.outlineStatus === 'error' && <p className="wrError">{w.outlineError ?? 'Failed to load the project.'}</p>}
              {w.saveError && <p className="wrError">{w.saveError}</p>}
              {w.warnings.length > 0 && <p className="wrMuted">{w.warnings.join(' ')}</p>}
              {w.outlineStatus !== 'loading' && w.outlineStatus !== 'error' && projectTabs.body}
            </LevelPanel>
          </OpenChapterProvider>
        )
      }
    }
  }

  // Every level re-tints what is inside it with its own colour (backgrounds, text, inputs, buttons), except where a child has a colour of its own
  // (a book's or a chapter's, in the project's consoles: projectConsoles.tsx): the project is the project's; the Dash is the app theme itself.
  const scoped = (level: Level, node: ReactNode) => {
    if (level === 'project') return <BookScope key={level} code={w.projectHue} flow>{node}</BookScope>
    return node
  }

  const shown = LEVELS.filter(l => sizes[l] !== 'hidden')
  let body: ReactNode
  if (focus === 'dash') {
    body = <>{shown.map(l => (l === 'project'
      ? (
        <div key={l} className="wrLevelsShelves">
          <SideResizer
            edge="left" label="Shelves width" what="the project shelves" clamp={clampSideWidth}
            onDrag={dragShelves} onCommit={setShelvesWidth} onReset={() => { setShelvesWidth(null); dragShelves(null) }}
          />
          {scoped(l, panel(l, sizes[l] as Exclude<LevelSize, 'hidden'>))}
        </div>
      )
      : scoped(l, panel(l, sizes[l] as Exclude<LevelSize, 'hidden'>))))}</>
  } else {
    const above = shown.filter(l => l !== focus)
    // Hidden, the focused level has the whole width.
    body = sideShown ? (
      <>
        <div className="wrLevelsSide">
          {above.map(l => scoped(l, panel(l, sizes[l] as Exclude<LevelSize, 'hidden'>)))}
          <SideResizer onDrag={dragSide} onCommit={side.setWidth} onReset={() => { side.setWidth(null); dragSide(null) }} />
        </div>
        {scoped(focus, panel(focus, 'max'))}
      </>
    ) : scoped(focus, panel(focus, 'max'))
  }

  return (
    <div
      ref={levelsRef}
      className={`wrLevels wrLevels--focus-${focus}${focus !== 'dash' && !sideShown ? ' wrLevels--noside' : ''}`} data-focus={focus}
      style={sideShown ? (sideWidth !== null ? sideVars(sideWidth) : undefined) : (focus === 'dash' && shelvesWidth !== null ? shelvesVars(shelvesWidth) : undefined)}
    >
      {body}
    </div>
  )
}

export default WriterLevels
