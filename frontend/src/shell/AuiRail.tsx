// AUI's rail (the shell round, 2026-12-06): its console buttons, down one side of the screen. They are AUI's own console tabs (its TileArea's
// tab bar, drawn here: AUI.tsx's `barHost`), so a console is opened, closed and reordered from the rail; with none open, AUI's panel folds
// away and the rail is all of AUI.
// Its mark at the top (the shell's round 2, SR5) opens the panel's header alone, for its help and settings.
function AuiRail({ onHost, headOpen = false, onHead }: { onHost: (el: HTMLElement | null) => void; headOpen?: boolean; onHead?: () => void }) {
  return (
    <nav className="shellRail shellRail--aui" aria-label="Admin">
      {onHead && (
        <button type="button" className={`shellRailBtn shellRailMark${headOpen ? ' shellRailBtn--on' : ''}`} aria-pressed={headOpen} aria-label="Admin: the panel's header, with its help and settings" title="Admin: help and settings" onClick={onHead}>
          A
        </button>
      )}
      <div ref={onHost} className="shellRailTabs" />
    </nav>
  )
}

export default AuiRail
