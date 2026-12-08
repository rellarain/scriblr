import { createContext, useContext } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

// Where the Reader is and how it moves: its pages are addresses (readerRoutes.ts).
export interface ReaderNav {
  pathname: string
  navigate: (to: string, options?: { replace?: boolean }) => void
}

// The Reader's own address while it is open in its tile on All Interfaces (the shell's round 2, SR7: shell/InterfaceTiles.tsx), so working in it
// never changes the window's address (which would maximize it). Maximized, it has no such address and uses the window's.
export const ReaderNavContext = createContext<ReaderNav | null>(null)

export function useReaderNav(): ReaderNav {
  const own = useContext(ReaderNavContext)
  const location = useLocation()
  const navigate = useNavigate()
  return own ?? { pathname: location.pathname, navigate }
}
