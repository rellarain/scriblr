import { useAccount } from '../../../account/accountStore'
import { SCHEDULE_V2 } from '../../../features'
import RoleSchedule from '../../../schedule/RoleSchedule'
import RoleScheduleTile from '../../../schedule/global/RoleScheduleTile'
import { ROLES, type RoleKey } from '../../../schedule/roleCalendar'

// UUI Dashboard › Schedule (U5): every role the account holds on one calendar, each editable here (writing as its planners have it, helper time
// within the Office's allotment, and the user's own reading, learning and admin blocks). Before the account is read, every role.
export function rolesOf(roles: string[] | null): RoleKey[] {
  if (!roles) return ROLES
  return ROLES.filter(r => r === 'learning' || (r === 'writing' && roles.includes('writer')) || (r === 'reading' && roles.includes('reader')) || roles.includes(r))
}

export default function UserSchedule() {
  const { account } = useAccount()
  const roles = rolesOf(account?.roles ?? null)
  return SCHEDULE_V2 ? <RoleScheduleTile roles={roles} /> : <RoleSchedule roles={roles} label="Your schedule, every role" />
}
