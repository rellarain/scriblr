import { useEffect } from 'react'
import type { StaffBundle } from '../../../feedback/feedbackTypes'
import { toCheck } from '../../../feedback/feedbackLogic'
import { useStaff } from '../../../feedback/staffStore'
import type { PlanView } from '../../../plan/planTypes'
import { myWork } from '../../../plan/planLogic'
import { usePlan } from '../../../plan/projectPlanStore'
import { loadLearning, useLearning } from '../learning/learningStore'
import type { TrainingDispute } from '../../../api/types'
import { waitingDisputes } from './office/inbox/DisputesView'

// What AUI's Outbox and Inbox meters count (the shell round, SH4: shell-v1.md, AUI's rail), from today's pieces: the Outbox is the work the
// admin has claimed or been assigned (My work's Came up to me and Mine; the late ones among them), the Inbox the work no one has claimed
// yet (feedback to check, Learning's disputes waiting, plan work to claim) and the admin's finished work, to put into use.
export interface AuiCounts { cameUp: number; mine: number; late: number; toCheck: number; disputes: number; toClaim: number; done: number }

export function auiCounts(plan: PlanView | null, bundle: StaffBundle | null, disputes: TrainingDispute[] | undefined): AuiCounts {
  const work = plan ? myWork(plan.items, plan.me) : { cameUp: [], mine: [], open: [], done: [] }
  return {
    cameUp: work.cameUp.length,
    mine: work.mine.length,
    late: [...work.cameUp, ...work.mine].filter(i => i.sla?.late).length,
    toCheck: bundle && Array.isArray(bundle.messages) ? toCheck(bundle).length : 0,
    disputes: waitingDisputes(disputes).length,
    toClaim: work.open.length,
    done: work.done.length,
  }
}

export function useAuiCounts(): AuiCounts {
  const { view } = usePlan()
  const { bundle } = useStaff()
  const { training } = useLearning()
  useEffect(() => { void loadLearning() }, [])
  return auiCounts(view, bundle, training?.progress?.disputes)
}
