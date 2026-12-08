import { createContext } from 'react'

// Where a minimized interface's line about itself goes (the shell's round 2, SR6): the title bar of its tile on All Interfaces
// (shell/InterfaceTiles.tsx), which hears each mini's line as it changes.
export const MiniSummary = createContext<((id: string, summary: string | undefined) => void) | null>(null)
