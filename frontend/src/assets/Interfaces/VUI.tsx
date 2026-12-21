import type { ReactNode } from 'react'
import { CloseInterfaceButton } from '../../shell/interfaceClose'

// The Welcome (VUI): its consoles come with the VUI round. Until then, the page and its close button.
function VUI({ children }: { children?: ReactNode }) {
  return (
    <main className="vUI">
      <CloseInterfaceButton className="vClose" />
      {children}
      VUI
    </main>
  )
}

export default VUI
