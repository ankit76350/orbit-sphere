import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Orbit } from 'lucide-react'
import { Field, Section, inputClass, submitClass } from '../components/form.jsx'
import { selectMe, signOut } from '../auth/authSlice.js'

/**
 * The first screen an owner sees when /auth/me says needsSchoolSetup. It collects what
 * POST /auth/school-setup (identity #8) asks for: the school, and the two things sign-up did not
 * ask about them (date of birth, gender). Not wired to the API yet: Create school does nothing.
 */
const EMPTY = {
  schoolName: '',
  subdomain: '',
  countryCode: 'IN',
  defaultLocale: 'en-IN',
  defaultTimeZone: 'Asia/Kolkata',
  addressLine: '',
  city: '',
  stateOrProvince: '',
  postalCode: '',
  dateOfBirth: '',
  gender: '',
}

/** The web address is the school name in lowercase with dashes: "Green Valley School" -> green-valley-school. */
function suggestSubdomain(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63)
}

export default function SchoolSetup() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const [form, setForm] = useState(EMPTY)
  const [subdomainEdited, setSubdomainEdited] = useState(false)

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const setName = (e) => {
    const schoolName = e.target.value
    setForm({ ...form, schoolName, subdomain: subdomainEdited ? form.subdomain : suggestSubdomain(schoolName) })
  }
  const setSubdomain = (e) => { setSubdomainEdited(true); setForm({ ...form, subdomain: e.target.value }) }

  const ready = form.schoolName && form.subdomain && form.dateOfBirth && form.gender

  return (
    <div className="mx-auto flex max-w-[560px] flex-col px-6 py-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-orange-600 text-white"><Orbit size={20} /></div>
          <div className="text-sm text-gray-600">Signed in as <span className="font-medium text-gray-900">{me.fullName}</span></div>
        </div>
        <button onClick={() => dispatch(signOut())} className="text-sm font-medium text-gray-600 hover:text-gray-900">Sign out</button>
      </div>

      <h1 className="mt-8 text-2xl font-semibold tracking-tight">Set up your school</h1>
      <p className="mt-1 text-sm text-gray-600">One form, and your school is ready to use. You can change all of this later in Settings.</p>

      <form className="mt-6 flex flex-col gap-8 rounded-2xl border border-gray-200 bg-white p-6" onSubmit={(e) => e.preventDefault()} noValidate>
        <Section title="The school">
          <Field label="School name">
            <input className={inputClass} value={form.schoolName} onChange={setName} placeholder="Green Valley School" autoFocus />
          </Field>
          <Field label="Web address" hint={form.subdomain ? `Your school will open at ${form.subdomain}.orbitsphere.in` : 'Lowercase letters, numbers and dashes'}>
            <input className={inputClass} value={form.subdomain} onChange={setSubdomain} placeholder="green-valley" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Address line">
              <input className={inputClass} value={form.addressLine} onChange={set('addressLine')} placeholder="12 Mill Road" />
            </Field>
            <Field label="City">
              <input className={inputClass} value={form.city} onChange={set('city')} placeholder="Pune" />
            </Field>
            <Field label="State">
              <input className={inputClass} value={form.stateOrProvince} onChange={set('stateOrProvince')} placeholder="Maharashtra" />
            </Field>
            <Field label="PIN code">
              <input className={inputClass} value={form.postalCode} onChange={set('postalCode')} placeholder="411001" inputMode="numeric" />
            </Field>
          </div>
        </Section>

        <Section title="Where the school is" sub="These set the date, time and number formats the whole school sees.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Country">
              <select className={inputClass} value={form.countryCode} onChange={set('countryCode')}>
                <option value="IN">India</option>
              </select>
            </Field>
            <Field label="Language">
              <select className={inputClass} value={form.defaultLocale} onChange={set('defaultLocale')}>
                <option value="en-IN">English (India)</option>
                <option value="hi-IN">Hindi</option>
              </select>
            </Field>
            <Field label="Time zone">
              <select className={inputClass} value={form.defaultTimeZone} onChange={set('defaultTimeZone')}>
                <option value="Asia/Kolkata">India (IST)</option>
              </select>
            </Field>
          </div>
        </Section>

        <Section title="About you" sub="Sign-up did not ask these. Your staff record needs them.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date of birth">
              <input className={inputClass} type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
            </Field>
            <Field label="Gender">
              <select className={inputClass} value={form.gender} onChange={set('gender')}>
                <option value="">Choose one</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </Field>
          </div>
        </Section>

        <button className={submitClass} type="submit" disabled={!ready}>Create school</button>
      </form>
    </div>
  )
}
