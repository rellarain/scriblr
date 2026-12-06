import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { TrainingCourse } from '../api/types'
import './portfolio.scss'

// A certificate for a course finished (UUI U7): on the Writer's paper (its ground and ink, audited as the paper's), with the learner's name, the
// course and the day it was complete. Viewed in Portfolio; "Save as PDF" prints it alone (the system's print dialog saves a PDF).

const longDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

export function CertificateSheet({ name, course, at, curricula }: { name: string; course: TrainingCourse; at: string; curricula: string[] }) {
  return (
    <div className="pfCert" aria-label={`Certificate: ${course.title}`}>
      <span className="pfCertKicker">Scriblr Learning</span>
      <h3 className="pfCertTitle">Certificate of completion</h3>
      <p>This certifies that</p>
      <p className="pfCertName">{name}</p>
      <p>completed the course</p>
      <p className="pfCertCourse">{course.title}</p>
      {curricula.length > 0 && <p className="pfCertMuted">in {curricula.join(' and ')}</p>}
      <p>on {longDate(at)}</p>
    </div>
  )
}

// Prints the sheet alone: it is put at the end of the page and everything else is hidden while it prints (.pfPrinting on the body).
export function PrintCertificate(props: { name: string; course: TrainingCourse; at: string; curricula: string[]; onDone: () => void }) {
  const { onDone } = props
  useEffect(() => {
    document.body.classList.add('pfPrinting')
    const done = () => {
      document.body.classList.remove('pfPrinting')
      onDone()
    }
    const timer = window.setTimeout(() => {
      try { window.print() } catch { /* no print here */ }
      done()
    }, 0)
    return () => { window.clearTimeout(timer); document.body.classList.remove('pfPrinting') }
  }, [onDone])
  return createPortal(<div className="pfPrintSheet"><CertificateSheet {...props} /></div>, document.body)
}
