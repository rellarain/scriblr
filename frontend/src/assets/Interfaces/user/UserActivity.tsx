import { useAccount } from '../../../account/accountStore'
import ActivityLog from '../../../activityLog/ActivityLog'
import { rolesOf } from './UserSchedule'

// UUI Dashboard › Activity Log (U6): every role the account holds (before the account is read, every role).
export default function UserActivity() {
  const { account } = useAccount()
  return <ActivityLog roles={rolesOf(account?.roles ?? null)} />
}
