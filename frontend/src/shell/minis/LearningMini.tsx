import { useEffect } from 'react'
import { FlagIcon, GraduationCapIcon } from '../../assets/icons'
import { loadLearning, useLearning } from '../../assets/Interfaces/learning/learningStore'
import { continueOrder, nextStep } from '../../assets/Interfaces/learning/learningPlan'
import { reviewItems } from '../../assets/Interfaces/learning/learningSitting'
import MiniCard from './MiniCard'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// Learning minimized (the shell round, SH2): the Desk's Continue (each course enrolled in with its next step, the one worked on last first) and
// To review (what wrong answers point back to), as the Desk has them. Each opens Learning.
function LearningMini({ onExpand }: { onExpand: () => void }) {
  const data = useLearning()
  useEffect(() => { void loadLearning() }, [])
  const training = data.training
  const courses = training ? continueOrder(training.content, training.progress) : []
  const going = courses.map(c => ({ c, step: nextStep(c, training!.progress) })).filter(x => x.step)
  const review = training ? courses.flatMap(c => reviewItems(c, training.progress).map(i => ({ c, i }))) : []
  return (
    <MiniCard id="learning" title="Learning" Icon={GraduationCapIcon} summary={training ? plural(courses.length, 'course') : undefined} onExpand={onExpand}>
      {!training && <p className="miniNote">{data.status === 'error' ? data.error ?? 'Learning could not be read.' : 'Loading…'}</p>}
      {training && (
        <>
          <h3 className="miniLabel">Continue</h3>
          {going.length === 0 && <p className="miniNote">No course in progress: expand Learning for the catalog.</p>}
          <ul className="miniRows" aria-label="Continue">
            {going.slice(0, 3).map(({ c, step }) => (
              <li key={c.id}>
                <button type="button" className="miniRow" onClick={onExpand}>
                  <span className="miniRowText"><b>{c.title}</b><small>Next: {step!.words}</small></span>
                </button>
              </li>
            ))}
          </ul>
          {review.length > 0 && (
            <>
              <h3 className="miniLabel">To review</h3>
              <ul className="miniRows" aria-label="To review">
                {review.slice(0, 3).map(({ c, i }) => (
                  <li key={`${c.id}-${i.id}`}>
                    <button type="button" className="miniRow" onClick={onExpand}>
                      <FlagIcon size={14} />
                      <span className="miniRowText"><b>{i.words}</b><small>{c.title} · {i.kind === 'refresh' ? 'Refresh' : 'To review'}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </MiniCard>
  )
}

export default LearningMini
