// AUI's rail (the shell round, 2026-12-06): its console buttons, down one side of the screen. They are AUI's own console tabs (its TileArea's
// tab bar, drawn here: AUI.tsx's `barHost`), so a console is opened, closed and reordered from the rail; with none open, AUI's panel folds
// away and the rail is all of AUI.
function AuiRail({ onHost }: { onHost: (el: HTMLElement | null) => void }) {
  return (
    <nav className="shellRail shellRail--aui" aria-label="Admin">
      <div ref={onHost} className="shellRailTabs" />
    </nav>
  )
}

export default AuiRail
