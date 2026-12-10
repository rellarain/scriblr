import type { ComponentType } from 'react'
import { ReactionIcon, FlagIcon, FootnoteIcon, ExportIcon, type IconProps } from '../../icons'

export interface ComponentDef {
  key: string
  label: string
  Icon: ComponentType<IconProps>
  // Shown for components that are not built yet.
  body?: string
}

// The formatted copy's tools (Review's chapter tab, draft/PreviewPane.tsx).
export const PAGES_COMPONENTS: ComponentDef[] = [
  { key: 'reaction', label: 'Reaction', Icon: ReactionIcon },
  { key: 'flag', label: 'Flag', Icon: FlagIcon },
  { key: 'footnote', label: 'Footnote', Icon: FootnoteIcon },
  { key: 'export', label: 'Export', Icon: ExportIcon },
]
