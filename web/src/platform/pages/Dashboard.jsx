import { School, Users, CreditCard, ShieldCheck, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import StatTile from '../components/StatTile.jsx'
import { Card, Button, Chip, Table } from '../components/ui.jsx'
import { summary, schools } from '../data/mock.js'
import { num } from '../lib/format.js'

const statusTone = { Active: 'good', 'Setting up': 'neutral', Suspended: 'bad' }

export default function Dashboard() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Platform overview</h2>
          <p className="mt-1 text-sm text-gray-600">{summary.schoolsActive} of {summary.schools} schools are live.</p>
        </div>
        <Button icon={Plus}>Add school</Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Schools" value={num(summary.schools)} note={`${summary.schoolsProvisioning} still setting up`} icon={School} />
        <StatTile label="Students across schools" value={num(summary.studentsAcrossSchools)} note="All active schools" icon={Users} />
        <StatTile label="Subscriptions ending soon" value={num(summary.subscriptionsExpiringSoon)} note="Within the next 30 days" tone="bad" icon={CreditCard} />
        <StatTile label="Platform users" value={num(summary.platformUsers)} note="Our team" icon={ShieldCheck} />
      </div>

      <Card title="Schools" action={<Link to="/platform/schools" className="text-sm font-medium text-orange-700 hover:underline">See all</Link>}>
        <Table
          keyField="id"
          rows={schools}
          columns={[
            { key: 'name', label: 'School', render: (r) => (
              <div>
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-gray-400">{r.city}</div>
              </div>
            ) },
            { key: 'plan', label: 'Plan' },
            { key: 'students', label: 'Students', align: 'right', render: (r) => num(r.students) },
            { key: 'status', label: 'Status', render: (r) => <Chip tone={statusTone[r.status]}>{r.status}</Chip> },
            { key: 'renews', label: 'Renews on', align: 'right' },
          ]}
        />
      </Card>
    </div>
  )
}
