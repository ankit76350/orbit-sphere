import { Users, UserRound, CalendarCheck, Wallet, UserPlus, ClipboardCheck, IndianRupee, Megaphone, AlertTriangle, Clock, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import StatTile from '../components/StatTile.jsx'
import AttendanceChart from '../components/AttendanceChart.jsx'
import FeeCollection from '../components/FeeCollection.jsx'
import { Card, Button, Chip, Table } from '../components/ui.jsx'
import { summary, attendanceWeek, classesNeedingAttention, enquiries, today, notices, user } from '../data/mock.js'
import { num, money, pct, longDate, greeting } from '../lib/format.js'
import { useSchoolPath } from '../lib/paths.js'

const stageTone = { New: 'neutral', 'Visit booked': 'neutral', 'Form sent': 'neutral', Admitted: 'good' }

export default function Dashboard() {
  const to = useSchoolPath()
  return (
    <div className="flex flex-col gap-6">
      {/* Greeting + the four things people do most */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{greeting()}, {user.name.split(' ')[0]}</h2>
          <p className="mt-1 text-sm text-gray-600">{longDate()} · {num(summary.presentToday)} students in school today</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={ClipboardCheck}>Mark attendance</Button>
          <Button variant="secondary" icon={IndianRupee}>Collect fee</Button>
          <Button variant="secondary" icon={Megaphone}>Send notice</Button>
          <Button icon={UserPlus}>Add student</Button>
        </div>
      </div>

      {/* The numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Students" value={num(summary.students)} note={`${summary.studentsNewThisMonth} joined this month`} icon={Users} />
        <StatTile label="Present today" value={pct(summary.presentToday / summary.students)} note={`${num(summary.presentToday)} of ${num(summary.students)} students`} icon={CalendarCheck} />
        <StatTile label="Fees collected this month" value={money(summary.feesCollected)} note={`${money(summary.feesOverdue)} overdue`} tone="bad" icon={Wallet} />
        <StatTile label="Staff" value={num(summary.staff)} note={`${summary.staffOnLeaveToday} on leave today`} icon={UserRound} />
      </div>

      {/* Attendance + fees */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Attendance this week" className="xl:col-span-2" action={<Link to={to('attendance')} className="text-sm font-medium text-orange-700 hover:underline">See all</Link>}>
          <AttendanceChart data={attendanceWeek} total={summary.students} />
        </Card>
        <Card title="Fees this month" action={<Link to={to('fees')} className="text-sm font-medium text-orange-700 hover:underline">See all</Link>}>
          <FeeCollection collected={summary.feesCollected} expected={summary.feesExpected} overdue={summary.feesOverdue} />
        </Card>
      </div>

      {/* Needs attention + today */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Needs your attention">
          <ul className="flex flex-col px-5 pb-4">
            {classesNeedingAttention.map((c) => (
              <li key={c.cls + c.issue} className="flex items-center gap-3 border-t border-gray-200 py-3 first:border-t-0">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${c.kind === 'bad' ? 'bg-red-50 text-red-700' : 'bg-gray-50 text-gray-600'}`}>
                  <AlertTriangle size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{c.cls}</div>
                  <div className="truncate text-xs text-gray-600">{c.issue}</div>
                </div>
                <ChevronRight size={16} className="text-gray-400" />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Today">
          <ul className="flex flex-col px-5 pb-4">
            {today.map((t) => (
              <li key={t.time + t.what} className="flex items-start gap-3 border-t border-gray-200 py-3 first:border-t-0">
                <span className="tabular-nums mt-0.5 w-12 shrink-0 text-xs font-medium text-gray-600">{t.time}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium">{t.what}</div>
                  <div className="text-xs text-gray-600">{t.where}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Recent notices" action={<Link to={to('notices')} className="text-sm font-medium text-orange-700 hover:underline">See all</Link>}>
          <ul className="flex flex-col px-5 pb-4">
            {notices.map((n) => (
              <li key={n.title} className="flex items-start gap-3 border-t border-gray-200 py-3 first:border-t-0">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gray-50 text-gray-600"><Megaphone size={16} /></span>
                <div className="min-w-0">
                  <div className="text-sm font-medium">{n.title}</div>
                  <div className="flex items-center gap-1 text-xs text-gray-600"><Clock size={12} />{n.when}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Admissions */}
      <Card title="New admission enquiries" action={<Link to={to('admissions')} className="text-sm font-medium text-orange-700 hover:underline">See all</Link>}>
        <Table
          keyField="id"
          rows={enquiries}
          columns={[
            { key: 'name', label: 'Child', render: (r) => <span className="font-medium">{r.name}</span> },
            { key: 'cls', label: 'Applying for' },
            { key: 'guardian', label: 'Parent' },
            { key: 'phone', label: 'Phone', render: (r) => <span className="tabular-nums">{r.phone}</span> },
            { key: 'stage', label: 'Stage', render: (r) => <Chip tone={stageTone[r.stage]}>{r.stage}</Chip> },
            { key: 'date', label: 'Received', align: 'right' },
          ]}
        />
      </Card>
    </div>
  )
}

