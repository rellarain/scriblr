import { useEffect, useRef, useState, type ReactNode } from 'react'

// What the sections of Project settings are made of.

export function Section({ name, tools, children }: { name: string; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className="bkCard bkSec" aria-label={name}>
      <div className="bkRow"><h3 className="bkLab bkGrow">{name}</h3>{tools}</div>
      {children}
    </section>
  )
}

// On or off.
export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" className="bkSwitch" aria-checked={on} aria-label={label} title={label} disabled={disabled} onClick={() => onChange(!on)} />
}

// Drawn once it has been scrolled to (what it shows is asked of the server, and most visits to the page are for something else).
export function Later({ children }: { children: () => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (seen || !box.current) return undefined
    const watch = new IntersectionObserver(found => { if (found.some(f => f.isIntersecting)) setSeen(true) })
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [seen])
  return <div ref={box} className={seen ? undefined : 'bkLater'}>{seen && children()}</div>
}

export const dayText = (d: string, year = false) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) })
