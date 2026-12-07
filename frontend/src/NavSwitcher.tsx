import type { ComponentType } from 'react'
import type { MainInterface } from './interfaceShellTypes'
import { BookFaceIcon, GraduationCapIcon, PencilIcon, type IconProps } from './assets/icons'

interface NavSwitcherProps {
  active: MainInterface
  onSelect: (next: MainInterface) => void
  vuiOpen: boolean
  // The pages the account's plan opens (UUI U1: one it does not open is not shown).
  pages?: MainInterface[]
}

const PAGES: Array<{ key: MainInterface; label: string; Icon: ComponentType<IconProps> }> = [
  { key: 'writer', label: 'Writer', Icon: PencilIcon },
  { key: 'reader', label: 'Reader', Icon: BookFaceIcon },
  { key: 'learning', label: 'Learning', Icon: GraduationCapIcon },
]

// The UUI bar's page buttons (WUI, RUI, LUI), one of which is the page. The side interfaces (AUI, HUI) are rails of their own since the shell
// round (2026-12-06); the pages give way to All Interfaces in SH2.
function NavSwitcher({ active, onSelect, vuiOpen, pages }: NavSwitcherProps) {
  return (
    <nav className="navSwitcher" aria-label="Interfaces">
      <div className="navSwitcherGroup" role="group" aria-label="Pages">
        {PAGES.filter(p => !pages || pages.includes(p.key)).map(({ key, label, Icon }) => {
          // VUI is showing in place of whichever page is "active": no page is on screen then, so none is marked.
          const isActive = key === active && !vuiOpen
          return (
            <button
              key={key}
              type="button"
              className={isActive ? 'navSwitcherBtn navSwitcherBtn--active' : 'navSwitcherBtn'}
              aria-pressed={isActive}
              aria-label={label}
              title={label}
              onClick={() => onSelect(key)}
            >
              <Icon size={21} />
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export default NavSwitcher
