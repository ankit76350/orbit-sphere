import { Link, useSearchParams } from 'react-router-dom'
import AllSchoolSubscriptions from '../components/AllSchoolSubscriptions.jsx'
import PlanCatalogue from '../components/PlanCatalogue.jsx'
import SchoolsList from '../components/SchoolsList.jsx'
import { base } from '../nav.js'

const tabs = [
  ['catalogue', 'Plan catalogue', 'What we sell and what each plan includes'],
  ['schools', 'Schools', 'Every school on the platform, and what each is on'],
  ['subscriptions', 'All School Subscriptions', "Every school's subscription in one table"],
]

/**
 * The Plans page, in three tabs: the plan catalogue (plans #8, #1), every school (core G1),
 * where a row opens the school's subscription (plans #27), and every school's subscription in one
 * table (plans #30). The tab lives in the address (?tab=schools) so a refresh or a shared link
 * lands on the same one. Every tab reads the kept answers in its slice, so switching back and
 * forth asks nothing.
 */
export default function Plans() {
  const [params] = useSearchParams()
  const wanted = params.get('tab')
  const tab = tabs.some(([key]) => key === wanted && key !== 'catalogue') ? wanted : 'catalogue'

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Plans</h2>
        <nav className="mt-4 flex gap-6 border-b border-gray-200" aria-label="Plans sections">
          {tabs.map(([key, label, hint]) => (
            <Link
              key={key}
              to={key === 'catalogue' ? `${base}/plans` : `${base}/plans?tab=${key}`}
              title={hint}
              aria-current={tab === key ? 'page' : undefined}
              className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
                tab === key ? 'border-orange-600 text-gray-900' : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {tab === 'schools' ? <SchoolsList rowLink={(r) => `${base}/plans/schools/${r.schoolId}`} />
        : tab === 'subscriptions' ? <AllSchoolSubscriptions />
        : <PlanCatalogue />}
    </div>
  )
}
