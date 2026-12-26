import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Orbit } from 'lucide-react'
import { Field, Section, inputClass, submitClass } from '../components/form.jsx'
import SignOutDialog from '../components/SignOutDialog.jsx'
import { selectMe, selectSetup, setUpSchool, signOut } from '../redux/auth/authSlice.js'

/**
 * The first screen an owner sees when /auth/me says needsSchoolSetup. It collects what
 * POST /auth/school-setup (identity #8) asks for: the school, and the two things sign-up did not
 * ask about them (date of birth, gender), plus a phone when sign-up got none. A 200 replaces `me`
 * with needsSchoolSetup false, and the route guard moves them to the dashboard.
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
  phoneCountryCode: '+91',
  phoneNumber: '',
}

const SCHOOL_FIELDS = ['schoolName', 'subdomain', 'countryCode', 'defaultLocale', 'defaultTimeZone', 'addressLine', 'city', 'stateOrProvince', 'postalCode']

/** Picks the named keys, leaving out the ones the person left empty. */
function pick(form, keys) {
  return Object.fromEntries(keys.filter((k) => form[k] !== '').map((k) => [k, form[k]]))
}

/** The web address is the school name in lowercase with dashes: "Green Valley School" -> green-valley-school. */
function suggestSubdomain(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63)
}

export default function SchoolSetup() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const { busy, error, fieldErrors } = useSelector(selectSetup)
  const [form, setForm] = useState(EMPTY)
  const needsPhone = !me.phoneNumber
  const [subdomainEdited, setSubdomainEdited] = useState(false)
  const [askingOut, setAskingOut] = useState(false)

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const setName = (e) => {
    const schoolName = e.target.value
    setForm({ ...form, schoolName, subdomain: subdomainEdited ? form.subdomain : suggestSubdomain(schoolName) })
  }
  const setSubdomain = (e) => { setSubdomainEdited(true); setForm({ ...form, subdomain: e.target.value }) }

  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')
  const ready = form.schoolName && form.subdomain && form.dateOfBirth && form.gender && (!needsPhone || form.phoneNumber)

  function submit(e) {
    e.preventDefault()
    const you = pick(form, ['dateOfBirth', 'gender'])
    if (needsPhone) Object.assign(you, pick(form, ['phoneCountryCode', 'phoneNumber']))
    dispatch(setUpSchool({ school: pick(form, SCHOOL_FIELDS), you }))
  }

  return (
    <div className="mx-auto flex max-w-[560px] flex-col px-6 py-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-orange-600 text-white"><Orbit size={20} /></div>
          <div className="text-sm text-gray-600">Signed in as <span className="font-medium text-gray-900">{me.fullName}</span></div>
        </div>
        <button onClick={() => setAskingOut(true)} className="text-sm font-medium text-gray-600 hover:text-gray-900">Sign out</button>
      </div>
      {askingOut && <SignOutDialog onCancel={() => setAskingOut(false)} onConfirm={() => { setAskingOut(false); dispatch(signOut()) }} />}

      <h1 className="mt-8 text-2xl font-semibold tracking-tight">Set up your school</h1>
      <p className="mt-1 text-sm text-gray-600">One form, and your school is ready to use. You can change all of this later in Settings.</p>

      <form className="mt-6 flex flex-col gap-8 rounded-2xl border border-gray-200 bg-white p-6" onSubmit={submit} noValidate>
        <Section title="The school">
          <Field label="School name" error={fieldErrors.schoolName}>
            <input className={`${inputClass} ${invalid('schoolName')}`} value={form.schoolName} onChange={setName} placeholder="Green Valley School" autoFocus />
          </Field>
          <Field label="Web address" error={fieldErrors.subdomain} hint={form.subdomain ? `Your school will open at ${form.subdomain}.orbitsphere.in` : 'Lowercase letters, numbers and dashes'}>
            <input className={`${inputClass} ${invalid('subdomain')}`} value={form.subdomain} onChange={setSubdomain} placeholder="green-valley" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Address line" error={fieldErrors.addressLine}>
              <input className={`${inputClass} ${invalid('addressLine')}`} value={form.addressLine} onChange={set('addressLine')} placeholder="12 Mill Road" />
            </Field>
            <Field label="City" error={fieldErrors.city}>
              <input className={`${inputClass} ${invalid('city')}`} value={form.city} onChange={set('city')} placeholder="Pune" />
            </Field>
            <Field label="State" error={fieldErrors.stateOrProvince}>
              <input className={`${inputClass} ${invalid('stateOrProvince')}`} value={form.stateOrProvince} onChange={set('stateOrProvince')} placeholder="Maharashtra" />
            </Field>
            <Field label="PIN code" error={fieldErrors.postalCode}>
              <input className={`${inputClass} ${invalid('postalCode')}`} value={form.postalCode} onChange={set('postalCode')} placeholder="411001" inputMode="numeric" />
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
            <Field label="Date of birth" error={fieldErrors.dateOfBirth}>
              <input className={`${inputClass} ${invalid('dateOfBirth')}`} type="date" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={set('dateOfBirth')} />
            </Field>
            <Field label="Gender" error={fieldErrors.gender}>
              <select className={`${inputClass} ${invalid('gender')}`} value={form.gender} onChange={set('gender')}>
                <option value="">Choose one</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </Field>
          </div>
          {needsPhone && (
            <Field label="Phone" hint="Sign-up did not get one. Your staff record needs it." error={fieldErrors.phoneNumber || fieldErrors.phoneCountryCode}>
              <div className="flex gap-2">
                <input className={`${inputClass} w-20 shrink-0 ${invalid('phoneCountryCode')}`} value={form.phoneCountryCode} onChange={set('phoneCountryCode')} placeholder="+91" />
                <input className={`${inputClass} min-w-0 flex-1 ${invalid('phoneNumber')}`} value={form.phoneNumber} onChange={set('phoneNumber')} placeholder="98765 43210" inputMode="tel" />
              </div>
            </Field>
          )}
        </Section>

        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

        <button className={submitClass} type="submit" disabled={busy || !ready}>{busy ? 'Creating your school…' : 'Create school'}</button>
      </form>
    </div>
  )
}
