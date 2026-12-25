import { AlertCircle, CalendarCheck, Wallet, BookOpen, Megaphone, Clock, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, Button } from '../components/ui.jsx'
import { children, notices, user } from '../data/mock.js'
import { money, pct, greeting } from '../lib/format.js'

/** One card per child, each saying the three things a parent asks: attendance, fees, next exam. */
export default function Home() {
  const totalDue = children.reduce((sum, c) => sum + c.feeDue, 0)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{greeting()}, {user.name.split(' ')[0]}</h2>
          <p className="mt-1 text-sm text-gray-600">
            {totalDue > 0 ? `${money(totalDue)} in fees is due.` : 'No fees are due right now.'}
          </p>
        </div>
        {totalDue > 0 && <Button icon={Wallet}>Pay {money(totalDue)}</Button>}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {children.map((c) => <ChildCard key={c.id} child={c} />)}
      </div>

      <Card title="Notices from the school" action={<Link to="/parent/notices" className="text-sm font-medium text-orange-700 hover:underline">See all</Link>}>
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
  )
}

function ChildCard({ child: c }) {
  const feeOk = c.feeDue === 0
  return (
    <section className="rounded-2xl border border-gray-200 bg-white">
      <header className="flex items-center gap-3 px-5 pt-4 pb-3">
        <span className="grid size-10 place-items-center rounded-full bg-gray-50 text-sm font-semibold text-gray-600">
          {c.name.split(' ').map((w) => w[0]).join('')}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{c.name}</div>
          <div className="text-xs text-gray-600">{c.cls} · Roll no. {c.roll}</div>
        </div>
        <ChevronRight size={16} className="text-gray-400" />
      </header>

      <ul className="grid grid-cols-1 divide-y divide-gray-200 border-t border-gray-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Fact icon={CalendarCheck} label="Attendance this month" value={pct(c.attendanceThisMonth)}
          note={c.daysAbsent === 0 ? 'No days missed' : `${c.daysAbsent} day${c.daysAbsent > 1 ? 's' : ''} absent`}
          bad={c.attendanceThisMonth < 0.9} />
        <Fact icon={feeOk ? Wallet : AlertCircle} label="Fees" value={feeOk ? 'Paid up' : money(c.feeDue)}
          note={feeOk ? `Next ${money(c.feeNextAmount)} on ${c.feeNextDate}` : c.feeNextDate} bad={!feeOk} />
        <Fact icon={BookOpen} label="Next exam" value={c.nextExam.subject} note={`${c.nextExam.date}, ${c.nextExam.time}`} />
      </ul>
    </section>
  )
}

function Fact({ icon: Icon, label, value, note, bad }) {
  return (
    <li className="flex flex-col gap-1 px-5 py-4">
      <div className="flex items-center gap-1.5 text-xs text-gray-600"><Icon size={14} />{label}</div>
      <div className={`text-lg font-semibold ${bad ? 'text-red-700' : ''}`}>{value}</div>
      <div className={`text-xs ${bad ? 'text-red-700' : 'text-gray-600'}`}>{note}</div>
    </li>
  )
}
