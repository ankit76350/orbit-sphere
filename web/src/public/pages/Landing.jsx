import { Link } from 'react-router-dom'
import { Users, CalendarCheck, Wallet, BookOpen, UserPlus, Smartphone, Check, ArrowRight } from 'lucide-react'

const features = [
  { icon: Users, title: 'Students and staff', text: 'Every student, guardian and teacher in one place, with the history that follows them year to year.' },
  { icon: CalendarCheck, title: 'Attendance', text: 'Teachers mark it in a minute. Parents hear about an absence the same morning.' },
  { icon: Wallet, title: 'Fees', text: 'Fee structures, instalments, receipts and reminders. Always know who still owes.' },
  { icon: BookOpen, title: 'Exams and report cards', text: 'Schedules, marks entry, grading schemes and printable report cards.' },
  { icon: UserPlus, title: 'Admissions', text: 'From the first enquiry to the admission form, nothing falls through the cracks.' },
  { icon: Smartphone, title: 'Parents on their phone', text: 'Attendance, fees, results and notices, without calling the office.' },
]

const plans = [
  { name: 'Starter', price: '₹4,999', per: 'per month', note: 'Up to 500 students', items: ['Students and staff', 'Attendance', 'Fees', 'Notices'] },
  { name: 'Growth', price: '₹9,999', per: 'per month', note: 'Up to 2,000 students', items: ['Everything in Starter', 'Exams and report cards', 'Admissions', 'Parent app'], featured: true },
  { name: 'Enterprise', price: 'Talk to us', per: '', note: 'Many branches, custom needs', items: ['Everything in Growth', 'Multiple branches', 'Dedicated support', 'Custom reports'] },
]

/** The public front page. Plain, factual, one call to action. */
export default function Landing() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto max-w-[1120px] px-6 pt-20 pb-16 text-center">
        <p className="text-sm font-medium text-orange-700">For schools in India</p>
        <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Run your whole school from one place
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-gray-600">
          Students, attendance, fees, exams and admissions, in software your office staff can use on day one.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/sign-up" className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-medium text-white hover:bg-orange-700">
            Start free <ArrowRight size={16} />
          </Link>
          <a href="#contact" className="inline-flex items-center rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-900 hover:bg-gray-50">
            Book a demo
          </a>
        </div>
        <p className="mt-4 text-xs text-gray-400">No card needed. Set up in an afternoon.</p>

        {/* Product preview placeholder */}
        <div className="mx-auto mt-14 max-w-4xl rounded-2xl border border-gray-200 bg-gray-50 p-2">
          <div className="grid h-[320px] place-items-center rounded-xl border border-dashed border-gray-300 bg-white text-sm text-gray-400">
            Screenshot of the school home page goes here
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-gray-200 bg-gray-50">
        <div className="mx-auto max-w-[1120px] px-6 py-16">
          <h2 className="text-center text-2xl font-semibold tracking-tight">Everything the office does, covered</h2>
          <p className="mx-auto mt-2 max-w-lg text-center text-gray-600">Built around how a school actually works, not around a feature list.</p>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-gray-200 bg-white p-5">
                <span className="grid size-9 place-items-center rounded-lg bg-gray-50 text-gray-600"><f.icon size={18} /></span>
                <h3 className="mt-3 text-[15px] font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-gray-600">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-gray-200">
        <div className="mx-auto max-w-[1120px] px-6 py-16">
          <h2 className="text-center text-2xl font-semibold tracking-tight">Simple pricing</h2>
          <p className="mx-auto mt-2 max-w-lg text-center text-gray-600">Pay by the month. Change plan or leave whenever you like.</p>
          <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {plans.map((p) => (
              <div key={p.name} className={`rounded-2xl border border-gray-200 bg-white p-6 ${p.featured ? 'border-orange-600 ring-1 ring-orange-600' : ''}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold">{p.name}</h3>
                  {p.featured && <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">Most schools</span>}
                </div>
                <div className="mt-3 text-3xl font-semibold tracking-tight">{p.price}</div>
                <div className="text-xs text-gray-400">{p.per || '\u00a0'}</div>
                <div className="mt-3 text-sm text-gray-600">{p.note}</div>
                <ul className="mt-4 flex flex-col gap-2 text-sm">
                  {p.items.map((i) => <li key={i} className="flex items-center gap-2"><Check size={15} className="text-green-700" />{i}</li>)}
                </ul>
                <Link to="/sign-up" className={`mt-6 block rounded-xl px-4 py-2.5 text-center text-sm font-medium ${p.featured ? 'bg-orange-600 text-white hover:bg-orange-700' : 'border border-gray-200 hover:bg-gray-50'}`}>
                  {p.name === 'Enterprise' ? 'Contact us' : 'Start free'}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
