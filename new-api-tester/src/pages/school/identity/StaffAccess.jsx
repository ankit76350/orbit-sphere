import { Card } from '../../../components/ui/Kit.jsx'

/**
 * School / Identity: who can use this school. Nothing here is built yet; it is the place for identity
 * #12 to #17, the next ones to build.
 */
const PLANNED = [
  ['#12', 'POST /schools/current/staff/{staffId}/user-account', 'Invite a staff member and choose their roles. A code goes to their email.'],
  ['#13', 'POST /auth/accept-invite', 'The staff person accepts the invite with the code.'],
  ['#14', 'POST /schools/current/memberships/{membershipId}/password-code', 'A reset code for somebody with no email, shown once to the admin.'],
  ['#15', 'GET /schools/current/memberships', 'Who can use this school, with their roles and status.'],
  ['#16', 'POST /schools/current/memberships/{membershipId}/suspend · resume · end', 'Stop, restart or finish somebody\'s use of this school.'],
  ['#17', 'POST /auth/switch-school', 'Open another of my schools.'],
]

export default function StaffAccess() {
  return (
    <div className="page stack">
      <div className="page-head">
        <h1 className="page-title">Staff access</h1>
        <p className="muted">Who can use this school. Not built yet: these are the next identity APIs.</p>
      </div>

      <Card title="Planned" description="Nothing here calls the backend yet.">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Endpoint</th>
                <th>What it is for</th>
              </tr>
            </thead>
            <tbody>
              {PLANNED.map(([number, endpoint, purpose]) => (
                <tr key={number}>
                  <td>{number}</td>
                  <td className="mono">{endpoint}</td>
                  <td>{purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
