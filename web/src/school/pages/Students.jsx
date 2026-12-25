import { Search, UserPlus, Download, Filter } from 'lucide-react'
import { Button, Chip, Table } from '../components/ui.jsx'
import { students } from '../data/mock.js'
import { pct } from '../lib/format.js'

const feeTone = { Paid: 'good', Due: 'warn', Overdue: 'bad' }

/** The student list: search, a couple of filters, and the table. */
export default function Students() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-400 sm:max-w-[360px]">
          <Search size={16} />
          <input className="w-full bg-transparent text-gray-900 outline-none placeholder:text-gray-400" placeholder="Search by name, roll number or phone" />
        </label>
        <select className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900">
          <option>All classes</option>
          <option>Class 7</option>
          <option>Class 8</option>
          <option>Class 9</option>
          <option>Class 10</option>
        </select>
        <Button variant="secondary" icon={Filter}>More filters</Button>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" icon={Download}>Download list</Button>
          <Button icon={UserPlus}>Add student</Button>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between px-5 pt-4 pb-2 text-sm text-gray-600">
          <span>Showing {students.length} of 1,248 students</span>
        </div>
        <Table
          keyField="id"
          rows={students}
          columns={[
            { key: 'name', label: 'Student', render: (r) => (
              <div className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-full bg-gray-50 text-xs font-semibold text-gray-600">
                  {r.name.split(' ').map((w) => w[0]).join('')}
                </span>
                <div>
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-gray-400">{r.id}</div>
                </div>
              </div>
            ) },
            { key: 'cls', label: 'Class' },
            { key: 'roll', label: 'Roll no.', align: 'right' },
            { key: 'guardian', label: 'Parent' },
            { key: 'phone', label: 'Phone', render: (r) => <span className="tabular-nums">{r.phone}</span> },
            { key: 'attendance', label: 'Attendance', align: 'right', render: (r) => (
              <span className={r.attendance < 0.85 ? 'font-medium text-red-700' : ''}>{pct(r.attendance)}</span>
            ) },
            { key: 'fees', label: 'Fees', render: (r) => <Chip tone={feeTone[r.fees]}>{r.fees}</Chip> },
          ]}
        />
        <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
          <span>Page 1 of 156</span>
          <div className="flex gap-2">
            <Button variant="secondary">Previous</Button>
            <Button variant="secondary">Next</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
