import { createContext, useContext } from 'react'
import { CloseIcon } from '../assets/icons'

// One interface is open at a time (the user's word, 2026-12-20): it fills the centre with no title bar of the shell's, and closes from a button of its
// own, in its own header or rail, back to All Interfaces. The shell says here what is open and how to close it; an interface drawn anywhere else (a
// preview, a test) has nothing to close and draws no button.
export interface InterfaceClose { title: string; close: () => void }
export const InterfaceCloseContext = createContext<InterfaceClose | null>(null)

export function CloseInterfaceButton({ className, size = 18 }: { className: string; size?: number }) {
  const open = useContext(InterfaceCloseContext)
  if (!open) return null
  const label = `Close ${open.title}`
  return (
    <button type="button" className={className} aria-label={label} title={`${label}: back to All Interfaces`} onClick={open.close}>
      <CloseIcon size={size} />
    </button>
  )
}
