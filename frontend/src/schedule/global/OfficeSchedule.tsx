import { useEffect, useMemo } from 'react'
import { emptyPlan } from '../../api/scheduleApi'
import { useStaff } from '../../feedback/staffStore'
import { planApi } from '../../plan/planApi'
import { changePlan, loadPlan, usePlan } from '../../plan/projectPlanStore'
import { useRoster } from '../../staff/rosterStore'
import { useQueues } from '../../support/supportStores'
import { ROLE_HUES } from '../../theme/zoneLooks'
import { OFFICE_ID, officePlan, planItemOf, type OfficeNames } from './officePlan'
import ScheduleTile from './ScheduleTile'
import type { ExtraPlans, ItemAction } from './useEverySchedule'

const pad = (n: number) => String(n).padStart(2, '0')
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const SAYS = 'The plan is changed on its Plan and Board pages; here it is shown, with Claim and Done on a card that is yours to change.'

// The Office's Project Plan on the global Schedule (roadmap GS12): its Timeline page. A lane per assignee, procedures as phases, the cards with
// who has them and their status, and everyone's helper shifts; Claim and Done on an opened card, as the plan's own pages allow.
export default function OfficeSchedule() {
  const { view, status } = usePlan()
  useEffect(() => { if (status === 'idle') void loadPlan() }, [status])
  const { bundle } = useStaff()
  const roster = useRoster().view
  const queues = useQueues().view
  const names = useMemo<OfficeNames>(() => {
    const person = (id: string) => roster?.people.find(p => p.id === id)?.name ?? bundle?.admins.find(a => a.id === id)?.name ?? id
    return {
      person,
      assignee: a => (a.kind === 'team' ? roster?.teams.find(t => t.id === a.id)?.name ?? a.id : a.kind === 'department' ? roster?.departments.find(d => d.id === a.id)?.name ?? a.id : person(a.id)),
    }
  }, [roster, bundle])
  const today = localToday()
  const plan = useMemo(() => (view ? officePlan(view, names, queues?.weeks ?? [], today) : emptyPlan()), [view, names, queues, today])
  const extra = useMemo<ExtraPlans>(() => ({
    refs: [{ id: OFFICE_ID, title: 'Project Plan', hue: ROLE_HUES.admin }],
    plans: { [OFFICE_ID]: plan },
    setPlan: () => SAYS,
    makeIn: () => false,
    onlyRoles: true,
    actions: (projectId, item) => {
      if (projectId !== OFFICE_ID) return undefined
      if (item.id.startsWith('shift:')) return []
      const p = planItemOf(view, item.id)
      if (!p) return undefined
      const out: ItemAction[] = []
      if (p.can.claim) out.push({ label: 'Claim', main: true, run: () => void changePlan(a => planApi.claim(a, p.id)) })
      if (p.can.status && p.status !== 'done') out.push({ label: 'Done', main: !p.can.claim, run: () => void changePlan(a => planApi.edit(a, p.id, { status: 'done' })) })
      if (p.can.status && p.status === 'done') out.push({ label: 'Not done', run: () => void changePlan(a => planApi.edit(a, p.id, { status: 'inProgress' })) })
      return out
    },
  }), [plan, view])
  if (!view) return <p className="fbMuted">{status === 'error' ? 'The plan could not be read.' : 'Loading\u2026'}</p>
  return (
    <div className="sgRoles">
      <ScheduleTile projects={[]} extra={extra} label="Project Plan" />
    </div>
  )
}
