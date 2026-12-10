import type { ComponentType } from 'react'
import { BookFaceIcon, GlobeIcon, GraduationCapIcon, TypewriterIcon, type IconProps } from '../assets/icons'
import { useStoredState } from '../assets/Interfaces/writer/storage'
import type { MainInterface } from '../interfaceShellTypes'

// An interface in the centre: the Welcome (VUI) or a main one.
export type InterfaceId = 'welcome' | MainInterface

export const INTERFACES: ReadonlyArray<{ id: InterfaceId; title: string; Icon: ComponentType<IconProps> }> = [
  { id: 'reader', title: 'Reader', Icon: BookFaceIcon },
  { id: 'welcome', title: 'Welcome', Icon: GlobeIcon },
  { id: 'learning', title: 'Learning', Icon: GraduationCapIcon },
  { id: 'writer', title: 'Writer', Icon: TypewriterIcon },
]

// The interfaces the account's plan opens (the Welcome always), in their order.
export const shownInterfaces = (pages: readonly MainInterface[]) => INTERFACES.filter(i => i.id === 'welcome' || pages.includes(i.id))

// The interfaces open whole in their tiles on All Interfaces (Open here, the shell's round 2, SR7), kept per user; the others show minimized.
export function useOpenInterfaces() {
  return useStoredState<InterfaceId[]>('scriblr.shell.interfaces.open', [])
}
