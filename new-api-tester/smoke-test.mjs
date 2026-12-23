/**
 * Renders every route headlessly and checks the navigation is right.
 *
 *     npm test
 *
 * Not a substitute for opening the app. It catches the things that break silently: a nav item
 * pointing at an address with no screen, a module offering another module's submodules, a route
 * that throws on first paint. Bundled with rolldown, which Vite already ships here, so there is
 * no extra dependency and nothing to install.
 */
import { writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { rolldown } from 'rolldown'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { detailPath } from './src/paths.js'
import { sellability } from './src/pages/platform/plans/planFacts.js'
import { changedFields, patchBody, storedForm } from './src/pages/platform/plans/subscriptionEdit.js'
import { compact as crmCompact, readable as crmReadable, toInstant, toLocalInput } from './src/pages/school/crm/admissionDates.js'
import { startOfDayInZone } from './src/lib/dates.js'
import { endOfDay, startOfDay, toDateInput } from './src/lib/dates.js'

// The store remembers the chosen environment in the browser, and reads it while the provider
// first renders — so there has to be something to read here.
const memory = new Map()
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
}

const bundle = await rolldown({
  // Both, so the screens can be rendered inside the provider they need.
  input: 'smoke-entry.js',
  external: ['react', /^react\//, 'react-dom', /^react-dom\//, 'lucide-react',
             'react-router', 'react-router-dom'],
  // The styles are irrelevant to what renders, and nothing here can parse them.
  plugins: [{
    name: 'ignore-css',
    load: (id) => (id.endsWith('.css') ? { code: 'export default {}' } : null),
  }],
})
const { output } = await bundle.generate({ format: 'esm' })
const tmp = new URL('./.smoke-bundle.mjs', import.meta.url)
writeFileSync(tmp, output[0].code)
const { App, ApiProvider, Modal } = await import(tmp.href)
rmSync(tmp)

/**
 * Renders one address.
 *
 * Wrapped in ApiProvider because the screens call useApi(). Nothing is sent: renderToString does
 * not run effects, so this is first paint only — which is exactly the moment a broken screen
 * throws.
 */
const at = (path) => renderToString(
  React.createElement(ApiProvider, null,
    React.createElement(StaticRouter, { location: path }, React.createElement(App))))

/** Every address the navigation offers, and words that prove the right screen answered. */
const ROUTES = [
  // Schools is built, so it should show its own screen and not the placeholder.
  ['/platform-core/schools', ['Platform', 'Core', 'Schools', 'Add a school', '/platform/schools']],
  ['/platform-plans/catalogue', ['Platform', 'Plans', 'Plan catalogue', 'New draft']],
  ['/platform-plans/subscriptions', ['Subscriptions', 'No school picked']],
  // Built, and with no school chosen it says so rather than firing a call that cannot work.
  ['/school-core/profile', ['School', 'Profile', 'No school chosen']],
  ['/school-core/academic-years', ['Academic years', 'No school chosen']],
  ['/school-plans/subscription', ['Subscription', 'No school chosen']],
  // The third module on the school surface. Its plan has 36 endpoints and exactly one exists.
  ['/school-academics/classes', ['Academics', 'Classes', 'No school chosen']],
  // A class is addressed by its document id, which is what twelve other documents store.
  ['/school-academics/classes/6aa29f6d5fb6199794c87e87', ['No school chosen']],
  // A section has no id, so it is addressed by its sectionNo — the one thing eight other
  // collections store about it.
  ['/school-academics/classes/6aa29f6d5fb6199794c87e87/sections/A', ['No school chosen']],
  // Opening a row is its own address. First paint is the read, because renderToString does not
  // run effects — which is the point: the page reads the school itself rather than being handed
  // a row from a list that may already be stale.
  ['/platform-core/schools/6a95000000000000000000aa', ['Reading the school']],
  // A year is addressed by its name, which the API guarantees never changes.
  ['/school-core/academic-years/2026-2027', ['No school chosen']],
  // The fourth module, and the one the product actually starts with: a school hires before it
  // timetables. A unit is addressed by its document id — what positions store as
  // departmentDocsId.
  ['/school-people/departments', ['People', 'Department', 'No school chosen']],
  ['/school-people/departments/6aa29f6d5fb6199794c87e87', ['No school chosen']],
  // THE TIMETABLE'S TWO JOBS, each at its own address since 2026-09-17. They were a state toggle,
  // which no link could point at and no reload could come back to.
  ['/school-academics/timetable/view-timetable', ['Academics', 'Timetable', 'No school chosen']],
  ['/school-academics/timetable/create-timetable', ['Academics', 'Timetable', 'No school chosen']],
  // #8 AND #9 ARE ENTRY POINTS, so each has an address. Static segments, so none is read as a date.
  ['/school-academics/timetable/section-day', ['Academics', 'Timetable', 'No school chosen']],
  ['/school-academics/timetable/teacher-day', ['Academics', 'Timetable', 'No school chosen']],
  // The bare address redirects. renderToString does not run effects, so <Navigate> renders
  // nothing — what this proves is that the route resolves and the shell still draws.
  ['/school-academics/timetable', ['Academics', 'Timetable']],
  // AND THE DAY DETAIL STILL RESOLVES. A literal segment outranks a dynamic one in React Router,
  // so `view-timetable` can never be read as a date — and a real date is still read as one.
  ['/school-academics/timetable/2026-11-02', ['No school chosen']],
  // THE FIFTH MODULE ON THE SCHOOL SURFACE, and the least built: nine endpoints of thirty-four.
  ['/school-crm/admission-cycles', ['CRM', 'Admission cycles', 'No school chosen']],
  // #6 has its own address, so a cycle can be linked, reloaded and shared.
  ['/school-crm/admission-cycles/6ab11f64cff1b9275e224dc7', ['No school chosen']],
  // The application half — #24 lists and #17 starts.
  ['/school-crm/applications', ['CRM', 'Applications', 'No school chosen']],
  // AND #25 GIVES A FORM ITS OWN ADDRESS. A ROUTE THAT IS NOT IN THIS LIST IS NEVER RENDERED
  // by this harness, which is how a broken detail screen shipped green once before.
  ['/school-crm/applications/6ab11f64cff1b9275e224dc7', ['No school chosen']],
  // The review half — #28 is the queue and #27 records on a row of it.
  // A REVIEW IS A ROW INSIDE A ROW. It has no top-level address because there is no
  // GET /reviews/{id} — one review is read by reading the form that owns it, via #25 — and no
  // top-level QUEUE either: #28 has a catalogue entry and no screen, on purpose.
  ['/school-crm/applications/6ab11f64cff1b9275e224dc7/reviews/6ab37d56cff1b9275e224f19',
    ['No school chosen']],
  // THE OFFER CHASE LIST DOES have a screen where the review queue did not: it crosses every
  // application at once, which no single form's page can.
  ['/school-crm/offers', ['CRM', 'Offers', 'No school chosen']],
  ['/school-crm/inquiries', ['CRM', 'Inquiries', 'No school chosen']],
  ['/school-crm/inquiries/6ab11f64cff1b9275e224dc7', ['No school chosen']],
  ['/global-identity/sign-up', ['Global', 'Identity', 'Sign up', '/auth/sign-up', 'Enter the code', '/auth/verify-email', 'Who am I', '/auth/me', 'Sign in', '/auth/sign-in', 'Sign out', '/auth/sign-out', 'Set up school', '/auth/school-setup', 'Stay signed in', '/auth/refresh', 'Send a new code', '/auth/resend-code', 'Forgot password', '/auth/forgot-password', 'Reset password', '/auth/reset-password', 'Change password', '/auth/change-password']],
  ['/platform-identity/platform-users', ['Platform', 'Identity', 'Am I a platform user?', '/platform/auth/me', 'Add a platform user', '/platform/users', 'Platform users', 'Remove platform user', '/platform/users/{userAccountDocsId}', 'Reinvite', '/platform/users/{userAccountDocsId}/reinvite']],
  ['/school-identity/staff-access', ['School', 'Identity', 'Staff access', '/auth/accept-invite']],
  ['/nonsense', ['Page not found']],
]

let fail = 0

/*
 * LINT FIRST, because a route that throws is caught below but a route that throws only once a
 * SCHOOL IS CHOSEN is not — this harness renders every screen with no school, so anything behind
 * `if (!actingSubdomain) return <NoSchoolChosen/>` is never reached.
 *
 * That is exactly how `reviewRound is not defined` shipped on 2026-09-23: a warning block was
 * pasted into the wrong component, the bundle built clean, every route rendered clean, and the
 * screen threw the moment somebody opened it for real. oxlint's no-undef catches it in a second,
 * and the project has had oxlint all along — nothing was running it.
 *
 * ERRORS ONLY. The warnings are pre-existing and are not this file's business.
 */
console.log('Lint')
try {
  execFileSync('npx', ['oxlint'], { encoding: 'utf8', stdio: 'pipe' })
  console.log('  ok     oxlint reports no errors')
} catch (runFailed) {
  const output = `${runFailed.stdout ?? ''}${runFailed.stderr ?? ''}`
  const errors = output.split('\n').filter((line) => / error /.test(line))
  if (errors.length) {
    for (const line of errors) console.log(`  MISS   ${line.trim()}`)
    fail += errors.length
  } else {
    // A non-zero exit with no error lines is oxlint itself failing to run, which is worth saying
    // out loud rather than reading as a pass.
    console.log(`  MISS   oxlint could not run: ${output.trim().split('\n')[0] ?? 'no output'}`)
    fail++
  }
}

console.log('\nRoutes')
for (const [path, expected] of ROUTES) {
  let html = ''
  try {
    html = at(path)
  } catch (error) {
    console.log(`  THREW  ${path}: ${error.message}`)
    fail++
    continue
  }
  const missing = expected.filter((word) => !html.includes(word))
  if (missing.length) {
    console.log(`  MISS   ${path} — expected ${missing.join(', ')}`)
    fail++
  } else {
    console.log(`  ok     ${path}`)
  }
}

console.log('\nThe Schools screen')
const schools = at('/platform-core/schools')
const screenChecks = [
  ['it is the real screen, not the placeholder', !schools.includes('is not built yet')],
  // The point of this app over a product UI: every control says what it sends.
  ['the list says which endpoint it calls', schools.includes('/platform/schools')],
  ['and which method', schools.includes('>GET<')],
  // A tag names the control it belongs to as well as the request. Read on its own — in the
  // response panel, in the log — the method and path say what was sent but not by what.
  ['and which control sends it', schools.includes('endpoint-tag-name')],
  // The name is a chip like the method, not loose text beside it.
  ['the name is a chip, like the method',
    /<span class="endpoint-tag-name"[^>]*>The list, as filtered<\/span>/.test(schools)],
  // A read is nobody's primary action, so its chip carries no tone.
  ['a plain read is not toned', /class="endpoint-tag-name">The list/.test(schools)],
  ['the name, method and path are all in one tag',
    /endpoint-tag-name[^]*?The list, as filtered[\s\S]{0,200}?GET[\s\S]{0,200}?\/platform\/schools/.test(schools)],
  ['the paging query is in the tag', schools.includes('page=0') && schools.includes('size=20')],
  ['the status filters are offered', schools.includes('Being set up') && schools.includes('Suspended')],
  // Until an endpoint has been called there is nothing to open, so the tag must not look like
  // a button that does nothing.
  ['an uncalled endpoint tag is not a button',
    !/<button[^>]*class="endpoint-tag"/.test(schools)],
  // A row's link cannot be checked here: renderToString runs no effects, so the list has no
  // rows yet. What CAN be wrong is the address it would build, so that is what is asserted.
  ["a row's address is the list's plus the id",
    detailPath('platform', 'core', 'schools', 'abc') === '/platform-core/schools/abc'],
  // The lifecycle actions moved to the detail page; the list must not still offer them.
  ['the list no longer offers the lifecycle actions',
    !schools.includes('Take it live') && !schools.includes('Finish setting up')],
]
for (const [label, ok] of screenChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// A detail address is one segment deeper, and the side panel and body navbar both read the
// module off the FIRST segment — so opening a row must not un-highlight anything.
// A tag's colour has to match the button it belongs to, and the only way that stays true is if
// both read the SAME value. The detail page's lifecycle rows cannot be rendered here — first
// paint is the read — so this checks the thing that would break: the pair drifting apart in the
// source, one hard-coded and the other not.
// The school surface reads its tenant from a header, so it needs somebody to have said which
// school. Every screen under School has to cope with that not having happened yet.
console.log('\nThe school surface without a school')
const profile = at('/school-core/profile')
const surfaceChecks = [
  ['it says no school is chosen', profile.includes('No school chosen')],
  ['it says where to set one', profile.includes('top bar')],
  // Sending anyway would render 400 TENANT_NOT_RESOLVED, which reads as a broken screen.
  ['it does not pretend to have read a profile', !profile.includes('what this school can change')],
  ['the top bar offers the picker', profile.includes('picker-trigger')],
  ['the trigger says none is chosen yet', profile.includes('none chosen')],
  // Closed until asked for: the school list is a request, and drawing the popover on every
  // page would mean making that request on every page.
  ['the dropdown is shut until it is opened', !profile.includes('picker-pop')],
  // Every school-surface screen has to cope with it, not just the first one.
  ['the years list copes too', at('/school-core/academic-years').includes('No school chosen')],
  ["and so does one year's own address",
    at('/school-core/academic-years/2026-2027').includes('No school chosen')],
]
for (const [label, ok] of surfaceChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// WITH A SCHOOL CHOSEN, which is the path the checks above never took — they all stopped at
// "No school chosen" and returned early. That is why a crash on the school-surface detail pages
// went unnoticed: `loading && !data` was false on the very first render, because the effect that
// sets `loading` runs after it, so the page fell through its guards and read `.name` off null.
//
// Every screen renders twice before it has data — once before the effect, once after it starts —
// and the first of those is the pass that has to be safe.
console.log('\nFirst paint with a school chosen')
memory.set('orbit.tester.actingSubdomain', JSON.stringify('lapse-1788507811'))
const withSchool = [
  '/school-core/profile',
  '/school-core/academic-years',
  '/school-core/academic-years/2026-2027',
  '/school-plans/subscription',
  '/platform-core/schools',
  '/platform-core/schools/6a95000000000000000000aa',
  '/platform-plans/catalogue',
  '/platform-plans/catalogue/PREMIUM@2',
  '/platform-plans/subscriptions',
]
for (const path of withSchool) {
  try {
    const html = at(path)
    const empty = !html.includes('page-title') && !html.includes('muted')
    console.log(empty ? `  MISS   ${path} rendered nothing` : `  ok     ${path}`)
    if (empty) fail++
  } catch (error) {
    console.log(`  THREW  ${path}: ${error.message}`)
    fail++
  }
}
memory.delete('orbit.tester.actingSubdomain')

console.log('\nA tag matches its button')
const detailSource = readFileSync('src/pages/platform/core/SchoolDetail.jsx', 'utf8')
const shared = (detailSource.match(/look=\{action\.look\}/g) || []).length
// Every control an action drives, and every tag naming it, takes its colour from the action
// itself. Counting was standing in for that and broke the moment a third place wanted it — what
// matters is that no such tag hardcodes a colour, so a red action never reads as routine.
const actionTags = (detailSource.match(/<EndpointTag\s+id=\{action\.endpoint\}[\s\S]{0,200}?\/>/g)
  || [])
const pairChecks = [
  ['the action button and its tag read one value', shared >= 2],
  [`every tag for an action takes the action's colour (${actionTags.length} of them)`,
    actionTags.length > 0 && actionTags.every((tag) => tag.includes('look={action.look}'))],
  // Suspend is the destructive one; if its look were dropped the tag would look routine.
  ['the destructive action is marked danger', /look: 'danger'/.test(detailSource)],
]
for (const [label, ok] of pairChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nA row\'s own address')
const detail = at('/platform-core/schools/6a95000000000000000000aa')
const detailChecks = [
  ['the module stays active in the side panel', detail.includes('nav-item is-active')],
  ['the body navbar is still there', detail.includes('module-nav-surface')],
  ['and still says Platform', detail.includes('Platform')],
  ['there is a way back to the list',
    /<a[^>]*class="back"[^>]*href="\/platform-core\/schools"/.test(detail)
      || /href="\/platform-core\/schools"[^>]*class="back"/.test(detail)],
]
for (const [label, ok] of detailChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// Every endpoint in the generated catalogue should be reachable from some screen. A tag or a
// call naming one that no screen holds is dead weight; an endpoint no screen names is untested.
// The tenant header is a school-surface thing: no platform endpoint reads it, they all name
// their school in the URL. So "Acting as" on a platform screen was a control that changed
// nothing — and worse, one that implied the screen was scoped to it.
// Publishing is a one-way door, so the selling window it goes out with is permanent. The dialog
// has to ask for both dates rather than letting somebody publish a window nobody looked at.
console.log('\nPublishing asks for the selling window')
const planSource = readFileSync('src/pages/platform/plans/PlanDetail.jsx', 'utf8')
const publishChecks = [
  ['publish asks, retire does not',
    (planSource.match(/asksWindow: true/g) || []).length === 1],
  ['it asks for both dates',
    planSource.includes('effectiveFrom: startOfDay(from)')
      && planSource.includes('effectiveUntil: endOfDay(until)')],
  // "Stops being sold on the 31st" has to include the 31st. Midnight would cut it a day early.
  // Checked against the helper itself, not a string in this screen: the rule moved to lib/dates
  // when a second form needed it, and a check that reads the wrong file passes for the wrong
  // reason. Both of these did, until they were pointed here.
  ['the end date is the END of that day', endOfDay('2027-03-31') === '2027-03-31T23:59:59Z'],
  ['the start date is the start of it', startOfDay('2026-04-01') === '2026-04-01T00:00:00Z'],
  ['and blank stays blank rather than becoming a date',
    endOfDay('') === null && startOfDay('') === null],
  ['an instant comes back as the day it falls on',
    toDateInput('2027-03-31T23:59:59Z') === '2027-03-31' && toDateInput(null) === ''],
  // The form's blank has to mean what the API's absent means, or the two disagree.
  ['the start defaults to today, as the API does', planSource.includes('todayInput()')],
]
for (const [label, ok] of publishChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// THE BUG THIS CATCHES. Confirm used to render always and bail out after its hooks; an edit lost
// that early return and every plan page crashed on `action.title`. First paint never reaches the
// dialog, so no render check here could see it — what CAN be checked is the shape that makes the
// mistake impossible: mounted only when there is something to confirm.
console.log('\nDialogs are mounted, not guarded')
const guardChecks = [
  ['the confirm dialog is mounted conditionally',
    /\{confirming \? \(\s*<Confirm/.test(planSource)],
  ['so it never reads a null action', !planSource.includes('action?.title')],
  // Same shape, same reason, in the other screen that had this bug.
  ['the holiday editor is mounted conditionally too',
    /\{editing \? \(\s*<EditHoliday/.test(
      readFileSync('src/pages/school/core/AcademicYearDetail.jsx', 'utf8'))],
]
for (const [label, ok] of guardChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// A screen that throws should cost one screen, not the whole app. Three crashes so far took the
// shell down with them and left only a console message.
console.log('\nA screen that throws is contained')
const layoutSource = readFileSync('src/components/Layout.jsx', 'utf8')
const boundaryChecks = [
  ['the routed page sits inside a boundary', layoutSource.includes('<ScreenBoundary')],
  // Keyed on the route, or one throw leaves the panel up for every screen visited afterwards.
  ['the boundary is keyed on the route', layoutSource.includes('<ScreenBoundary key={pathname}>')],
  // The shell has to stay outside it, or a broken screen takes the navigation with it.
  ['the side panel and navbar stay outside it',
    layoutSource.indexOf('<Sidebar') < layoutSource.indexOf('<ScreenBoundary')
      && layoutSource.indexOf('<ModuleNav') < layoutSource.indexOf('<ScreenBoundary')],
  ['it reports the error rather than swallowing it',
    readFileSync('src/components/ScreenBoundary.jsx', 'utf8').includes('componentDidCatch')],
]
for (const [label, ok] of boundaryChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// `sellable` on the response is NOT whether this endpoint will sell it, and the subscription
// dialog is the one place that difference costs something. It requires publiclyAvailable, but
// creating a subscription deliberately does not check that field — so a private plan reads
// sellable:false and sells perfectly well. Verified against the backend: publiclyAvailable
// false, sellable false, subscription created.
// The profile answers "who is this school"; the subscription answers "what are they on". Both
// are what you want when you open a school, so the profile reads the subscription too — one
// extra call, in parallel, summarised rather than duplicating the subscription screen.
// A school has no trial state. It had one, and nothing in the codebase ever treated it
// differently from PROVISIONING — the same three checks accepted both, so it was a second word
// for one state. A trial belongs to the SUBSCRIPTION, where it has a plan and a period behind it.
console.log('\nA school has no trial state')
const schoolsSource = readFileSync('src/pages/platform/core/Schools.jsx', 'utf8')
const schoolDetailSource = readFileSync('src/pages/platform/core/SchoolDetail.jsx', 'utf8')
const trialChecks = [
  ['the school list has no trial filter', !schoolsSource.includes("statuses: ['TRIAL']")],
  ['nor a tone for a trial school', !schoolsSource.includes("TRIAL: 'warn'")],
  ['the school page does not offer trial actions', !schoolDetailSource.includes("case 'TRIAL'")],
  ['and PROVISIONING is the only pre-live state',
    /case 'PROVISIONING':\s*\n\s*return \['complete', 'activate'\]/.test(schoolDetailSource)],
  // The subscription's own trial is a different enum and has to survive all of this.
  ['a subscription can still be a trial',
    readFileSync('src/pages/platform/plans/Subscriptions.jsx', 'utf8').includes("s.status === 'TRIAL'")],
  ['and the school surface still shows one',
    readFileSync('src/pages/school/plans/Subscription.jsx', 'utf8').includes("TRIAL: 'warn'")],
]
for (const [label, ok] of trialChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// Creating a subscription can be the last thing a PROVISIONING school needs, so the sale takes it
// to ACTIVE. That happens on the server, and nothing else on the screen would mention it — the
// screen re-reads rather than rendering the 201, and the school is not part of the re-read. So the
// 201's nextStep is the one thing kept, and the school is fetched beside it.
// Editing a subscription sends only what moved, because the endpoint reads an absent field as
// "leave it alone" — a form that posted every box would send twelve fields to change one, and the
// history row it writes would then say twelve fields were edited. This is that rule as a table:
// what the boxes hold against what is stored, and the body it comes to.
// A form of thirteen boxes with no order to it is a form where somebody fills in the cancellation
// date of a subscription they were only trying to reprice. So it is sectioned, the boxes that
// only apply sometimes only appear then, and the dates are calendars rather than typed instants.
// The school surface is a different response type from the platform one, and the fields left out
// are the reason there are two. The screen checks the live response against its own list and
// reports a leak in red — so the list has to actually contain everything that is withheld, or the
// check passes while the leak goes unmentioned.
console.log('\nThe school is not shown what is ours')
const schoolBillSource = readFileSync('src/pages/school/plans/Subscription.jsx', 'utf8')
const withheldChecks = [
  ['the negotiated price is withheld', schoolBillSource.includes("'planListPrice'")],
  ['the gateway id is withheld', schoolBillSource.includes("'billingCustomerReference'")],
  ['both overrides are withheld',
    schoolBillSource.includes("'maxStudentsOverride'") && schoolBillSource.includes("'maxUsersOverride'")],
  ['the internal plan code is withheld', schoolBillSource.includes("'planCode'")],
  // Added with the field: #15 writes an operator's note here, and handing it to the school turns
  // an internal note into a statement to a customer.
  ["and so is the operator's note on the last edit",
    schoolBillSource.includes("'reasonForChanges'")],
  // The field it used to show is gone from the model entirely.
  ['nothing reads the removed cancellation fields',
    !schoolBillSource.includes('cancelledAt') && !schoolBillSource.includes('cancellationReason')],
]
for (const [label, ok] of withheldChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe edit form says what to fill in, and when')
const subsSourceFull = readFileSync('src/pages/platform/plans/Subscriptions.jsx', 'utf8')
// EVERY FILE THIS TEST READS, in one place. Declaring each beside the section that first wanted
// it meant every section added afterwards hit "cannot access before initialization".
// THE SUBSCRIPTION CODE, NOW IN THREE FILES. The service holds the endpoints; the helpers it
// used to carry live in utils/, and what the whole plans module shares lives in helper/ — see
// memory/backend/code-writing-rules/service. Most checks below are about the behaviour rather
// than which file it sits in, so they read the three together and go on passing across a move.
const javaEndpoints = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/services/plans/PlatformSubscriptionService.java',
  'utf8')
const javaSubUtils = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/services/plans/utils/PlatformSubscriptionServiceUtils.java',
  'utf8')
const javaPlansHelper = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/services/plans/helper/PlansHelper.java',
  'utf8')
const javaService = javaEndpoints + '\n' + javaSubUtils + '\n' + javaPlansHelper
const schoolSubUtils = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/services/plans/utils/SchoolSubscriptionServiceUtils.java',
  'utf8')
const createRequestSource = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/dto/plans/subscription/request/SubscriptionCreateRequest.java',
  'utf8')
const editBodySource = readFileSync('src/pages/platform/plans/subscriptionEdit.js', 'utf8')
const css = readFileSync('src/styles/components.css', 'utf8')
const plansReadme = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/controllers/plans/README.md', 'utf8')
// THE GATES. The controller is where they are called and ActionGate is where they are decided,
// so a check that only read one of the two would pass while the other was gutted.
const yearController = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/controllers/core/AcademicYearController.java',
  'utf8')
const actionGateSrc = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/common/access/ActionGate.java', 'utf8')
const coreReadme = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/controllers/core/README.md', 'utf8')
const statusEnum = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/models/plans/enums/SubscriptionStatus.java',
  'utf8')
const editRequestSource = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/dto/plans/subscription/request/SubscriptionUpdateRequest.java',
  'utf8')
const changeRequestSource = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/dto/plans/subscription/request/SubscriptionPlanChangeRequest.java',
  'utf8')
const renewRequestSource = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/dto/plans/subscription/request/SubscriptionRenewRequest.java',
  'utf8')
// The generated catalogue both apps read. It is documentation the user acts on, so a promise it
// makes that the API no longer keeps is a real defect.
const endpointsSource = readFileSync('src/config/endpoints.js', 'utf8')
const datesUtil = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/common/time/Dates.java', 'utf8')
// Every model, concatenated, so the date-typed getter names can be read off them rather than
// guessed at from a list somebody has to remember to update.
// Every backend source, so an import naming a package that no longer exists cannot hide.
const javaSources = (function walkJava(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    return e.isDirectory() ? walkJava(full)
      : (e.name.endsWith('.java') ? [readFileSync(full, 'utf8')] : [])
  })
})('../backend/src/main/java/com/orbitastra/backend')
const modelSources = (function readModels(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return readModels(full)
    return entry.name.endsWith('.java') ? [readFileSync(full, 'utf8')] : []
  })
})('../backend/src/main/java/com/orbitastra/backend/models').join('\n')
// Every service that puts a date in a message, so none of them can quietly go back to
// concatenating an instant.
const messageSources = [
  ['PlatformSubscriptionService', javaEndpoints],
  ['PlatformSubscriptionServiceUtils', javaSubUtils],
  ['PlansHelper', javaPlansHelper],
  ['SchoolSubscriptionService', readFileSync(
    '../backend/src/main/java/com/orbitastra/backend/services/plans/SchoolSubscriptionService.java',
    'utf8')],
  ['PlanCatalogueService', readFileSync(
    '../backend/src/main/java/com/orbitastra/backend/services/plans/PlanDefinitionService.java',
    'utf8')],
  ['AcademicYearService', readFileSync(
    '../backend/src/main/java/com/orbitastra/backend/services/core/AcademicYearService.java',
    'utf8')],
  ['AcademicYearServiceUtils', readFileSync(
    '../backend/src/main/java/com/orbitastra/backend/services/core/utils/AcademicYearServiceUtils.java',
    'utf8')],
  ['CoreValidator', readFileSync(
    '../backend/src/main/java/com/orbitastra/backend/services/core/helper/CoreHelper.java',
    'utf8')],
]
// Scoped to the edit form, because two other modals in the same file have date boxes of their own
// and a file-wide count cannot tell them apart. The slice ends at whichever function comes next,
// so adding another modal cannot silently widen it.
const editFormStart = subsSourceFull.indexOf('function EditForm(')
const editFormEnd = Math.min(...[...subsSourceFull.matchAll(/^function \w+\(/gm)]
  .map((m) => m.index)
  .filter((i) => i > editFormStart))
const editSource = subsSourceFull.slice(editFormStart, editFormEnd)
// NewSubscription is the last function in the file, so its slice runs to the end. Declared here
// rather than beside the first section that used it, because two later sections read from it too.
const newStart = subsSourceFull.indexOf('function NewSubscription(')
const newSource = subsSourceFull.slice(newStart)
const changeStart = subsSourceFull.indexOf('function ChangePlan(')
const changeEnd = Math.min(...[...subsSourceFull.matchAll(/^function \w+\(/gm)]
  .map((m) => m.index)
  .filter((i) => i > changeStart))
const changeSource = subsSourceFull.slice(changeStart, changeEnd)
const javaUpdate = javaService.slice(
  javaService.indexOf('public SubscriptionDetailResponse updateSubscription('),
  javaService.indexOf('//! Endpoint 16'))
const javaChangePlan = javaService.slice(
  javaService.indexOf('public SubscriptionDetailResponse changePlan('),
  javaService.indexOf('//! Endpoint 17'))
const javaRenew = javaService.slice(
  javaService.indexOf('public SubscriptionDetailResponse renewSubscription('),
  javaService.indexOf('//! Endpoint 27'))
const mirrorSource = subsSourceFull.slice(subsSourceFull.indexOf('function whyRenewWouldRefuse('),
  subsSourceFull.indexOf('edit the terms */'))
const renewDialogStart = subsSourceFull.indexOf('function RenewCustomPeriod(')
const renewDialogSource = subsSourceFull.slice(renewDialogStart,
  Math.min(...[...subsSourceFull.matchAll(/^function \w+\(/gm)]
    .map((m) => m.index).filter((i) => i > renewDialogStart)))

// A write is worth seeing whole: the form and the exact payload side by side before it goes, and
// the payload beside the reply after. So every modal takes the screen and prints the body it will
// send, recomputed as the fields are typed — reading it afterwards tells you what you sent, not
// what you are about to send.
console.log('\nEvery modal shows the request body it will send')
const kitSource = readFileSync('src/components/ui/Kit.jsx', 'utf8')
const responseSource = readFileSync('src/components/ResponseModal.jsx', 'utf8')
const modalFiles = sourceFiles('src/pages').map((f) => [f, readFileSync(f, 'utf8')])
const modalsWithout = []
for (const [f, src] of modalFiles) {
  for (const m of src.matchAll(/<Modal\b/g)) {
    // the props of that one element, up to the first `>` that closes the opening tag
    const props = src.slice(m.index, src.indexOf('\n    >', m.index) + 6)
    if (props.includes('preview=')) continue

    // A READ-ONLY MODAL HAS NOTHING TO PREVIEW, and requiring one would mean inventing a body
    // that is never sent. So the rule is "a modal that sends a body must show it", not "every
    // modal must have the prop" — which is what this said until #29 added a GET-only panel.
    // The enclosing top-level function is the scope checked: if it never passes a `body` to
    // call(), there is no request body to preview.
    const fnStart = src.lastIndexOf('\nfunction ', m.index)
    const nextFn = src.indexOf('\nfunction ', m.index)
    const fn = src.slice(fnStart < 0 ? 0 : fnStart, nextFn < 0 ? src.length : nextFn)
    if (/\bbody[,:]/.test(fn)) modalsWithout.push(f.replace('src/pages/', ''))
  }
}
const splitChecks = [
  [`every modal previews its body (${modalsWithout.length ? modalsWithout.join(', ') : 'all do'})`,
    modalsWithout.length === 0],
  // The pane only tracks the fields if the body is built during render. A body assembled inside
  // submit() can only be shown after it has gone, which is the thing this replaces.
  ['the bodies are built at render, not inside submit',
    !/const submit = async \(\) => \{[\s\S]{0,400}const body = \{/.test(subsSourceFull)],
  ['Modal goes full-screen when it has a preview',
    kitSource.includes("data-split={preview === undefined ? 'false' : 'true'}")
      && kitSource.includes('className="modal-split"')],
  ['and the split is two columns that scroll separately',
    css.includes(".modal[data-split='true']")
      && /\.modal-split \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/.test(css)
      && /\.modal-split > \* \{[^}]*overflow-y: auto/.test(css)],
  // An empty body is information too: a pane that vanished would read as a bug.
  ['an empty body still shows, marked empty',
    kitSource.includes('function isEmptyBody(')
      && kitSource.includes("data-empty={isEmptyBody(preview) ? 'true' : 'false'}")],
  // After the call: the request that went, beside the reply it got.
  ['the response modal is split the same way',
    responseSource.includes('previewLabel="Response body"')
      && responseSource.includes('<p className="modal-pane-label">Request body</p>')],
  ['it says so plainly when nothing was sent',
    responseSource.includes('This request sent no body.')],
  // DELETE has no body, and that pairing is exactly what the user needs to see.
  ['and it renders for every method, body or not',
    !/method === 'DELETE'/.test(responseSource)],
  ['it stacks to one column on a narrow screen',
    /@media \(max-width: 900px\)[\s\S]{0,200}\.modal-split \{ grid-template-columns: minmax\(0, 1fr\)/
      .test(css)],
]
// Rendered, not just matched. The patterns above prove the source says the right thing; these
// prove the browser is handed two panes, with the form in one and the JSON in the other.
const asModal = (props) => renderToString(
  React.createElement(Modal, { open: true, title: 'A write', onClose: () => {}, ...props },
    React.createElement('p', null, 'the form')))
const split = asModal({ preview: { reason: 'because', immediate: true } })
const plain = asModal({})
splitChecks.push(
  ['rendered: a preview really does open full-screen', split.includes('data-split="true"')],
  ['rendered: two panes, form on the left and the label on the right',
    split.includes('modal-split') && split.includes('the form')
      && split.includes('modal-pane-label')],
  ['rendered: the pane holds the body that will be sent',
    split.includes('&quot;reason&quot;: &quot;because&quot;')
      && split.includes('&quot;immediate&quot;: true')],
  // A read-only modal is still the old single-pane one. Splitting those would be noise.
  ['rendered: no preview leaves the plain modal alone',
    plain.includes('data-split="false"') && plain.includes('modal-body')
      && !plain.includes('modal-split')],
  ['rendered: an empty body shows an empty pane rather than none',
    asModal({ preview: {} }).includes('data-empty="true"')],
)
// WHICH REQUEST IS THIS? The title says what the modal is for; the heading strip says what it
// sends. In a tool for exercising an API that is the first thing worth knowing, and no modal may
// leave it out.
/** The body of every `endpoint={...}` prop in the screens, brace-matched so nesting is safe. */
const endpointProps = modalFiles.flatMap(([file, src]) => {
  const found = []
  for (const m of src.matchAll(/\bendpoint=\{/g)) {
    let depth = 0
    let i = m.index + m[0].length - 1
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}' && --depth === 0) break
    }
    found.push({ file, body: src.slice(m.index, i + 1) })
  }
  return found
})
const headed = asModal({ endpoint: React.createElement('span', null, 'POST /platform/x') })
const modalsWithoutEndpoint = []
for (const [f, src] of modalFiles) {
  for (const m of src.matchAll(/<Modal\b/g)) {
    const props = src.slice(m.index, src.indexOf('\n    >', m.index) + 6)
    if (!props.includes('endpoint=')) modalsWithoutEndpoint.push(f.replace('src/pages/', ''))
  }
}
splitChecks.push(
  [`every modal names its endpoint (${modalsWithoutEndpoint.length
    ? modalsWithoutEndpoint.join(', ') : 'all do'})`, modalsWithoutEndpoint.length === 0],
  // The tags resolve {id} themselves, so the strip reads as the URL that will be sent rather
  // than as a template. A heading that spells its own path out can disagree with the call it
  // describes, and would be believed — so every one has to come from the registry.
  //
  // This asks whether the prop CONTAINS an EndpointTag, which is the whole invariant. Its first
  // version looked for a quoted "/platform/…" instead and did not bite when a hand-typed path
  // went in: JSX text carries no quotes.
  [`every heading comes from the registry (${endpointProps.length} props)`,
    endpointProps.length >= 15
      && endpointProps.every(({ body }) => body.includes('<EndpointTag'))],
  ['rendered: the heading strip is there', headed.includes('modal-endpoint')
    && headed.includes('POST /platform/x')],
  ['the response modal heading carries the URL that was really called',
    responseSource.includes('result?.request?.url || path')
      && responseSource.includes('className="endpoint-tag-method"')],
  // It was under the request body; two copies of one URL is one too many.
  ['and no longer repeats it under the request body',
    !/className="muted"[\s\S]{0,80}request\?\.url/.test(responseSource)],
)

// FULL SCREEN, LESS A MARGIN, AND ACTUALLY SCROLLING. The row has to be pinned to the container:
// an `auto` row grows to its content, so `height: 100%` measures the grown row, nothing overflows,
// nothing scrolls, and a long response runs off the bottom taking the Submit button with it.
splitChecks.push(
  ['the card is held to the screen, so the panes scroll instead of running off it',
    /\.modal\[data-split='true'\] \{[^}]*grid-template-rows: minmax\(0, 1fr\)/.test(css)
      && /\.modal\[data-split='true'\] \.modal-card \{[^}]*max-height: 100%/.test(css)],
  ['it keeps a margin off the edges of the display',
    /\.modal\[data-split='true'\] \{[^}]*padding: 16px/.test(css)],
  ['the heading and the actions never scroll away',
    /\.modal-head \{[^}]*flex: 0 0 auto/.test(css) && /\.modal-foot \{[^}]*flex: 0 0 auto/.test(css)],
  // A 400-line response must not carry the word telling you what you are reading off the top.
  ['the response body scrolls under a label that stays put',
    /\.modal-pane-preview > \.modal-json \{[^}]*overflow-y: auto/.test(css)
      && /\.modal-pane-preview > \.modal-pane-label,\s*\n\.modal-pane-preview > \.resp-head \{[^}]*flex: 0 0 auto/
        .test(css)],
  ['rendered: the preview pane is the one that pins its label', split.includes('modal-pane-preview')],
  // Every token these rules name has to exist, or the pane silently loses its background.
  ['every colour the modal asks for is a real token', (() => {
    const defined = new Set([...readFileSync('src/styles/tokens.css', 'utf8')
      .matchAll(/^\s*(--[a-z0-9-]+):/gm)].map((m) => m[1]))
    const asked = [...css.matchAll(/\.modal[^{]*\{([^}]*)\}/g)]
      .flatMap((block) => [...block[1].matchAll(/var\((--[a-z0-9-]+)(,|\))/g)]
        .filter((v) => v[2] === ')').map((v) => v[1]))
    const unknown = [...new Set(asked)].filter((v) => !defined.has(v))
    if (unknown.length) console.log(`         undefined: ${unknown.join(', ')}`)
    return unknown.length === 0
  })()],
)

for (const [label, ok] of splitChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// THIS IS AN API TESTING TOOL, so every request has to be reachable — including the ones the API
// will refuse. A disabled button is the one thing that makes a refusal untestable, so nothing in
// src may gate a button or lock an input on state. The screens still work out and SHOW every
// condition; they just do not act on it.
console.log('\nNothing is disabled: every request stays reachable')
const uiFiles = sourceFiles('src')
const gated = uiFiles
  .filter((f) => !f.endsWith('Kit.jsx'))
  .map((f) => [f, readFileSync(f, 'utf8')])
  .filter(([, body]) => /disabled=|readOnly/.test(body))
  .map(([f]) => f.replace('src/', ''))
const kit = readFileSync('src/components/ui/Kit.jsx', 'utf8')
const reachableChecks = [
  [`no screen gates a button or input (${gated.length ? gated.join(', ') : 'none do'})`,
    gated.length === 0],
  // The Button component keeps its own in-flight guard: that stops a double-click firing the
  // same write twice, which is an accident rather than a test.
  ['the Button component keeps only its in-flight guard',
    kit.includes('disabled={disabled || busy}')],
  // The value of the refusal mirrors is the explanation, not the blocking — so they must survive.
  ['the refusal mirrors are all still there',
    ['whyEditWouldRefuse', 'whyRenewWouldRefuse', 'whyEndWouldRefuse', 'suspendOrResumeAction']
      .every((fn) => subsSourceFull.includes(`function ${fn}(`))],
  ['and each still reaches the screen',
    ['editRefusal', 'renewRefusal', 'pauseAction.refusal']
      .every((v) => subsSourceFull.includes(`{${v}`))
      && subsSourceFull.includes('whyEndWouldRefuse(s)')],
]
for (const [label, ok] of reachableChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

const formChecks = [
  ['the boxes are grouped under headings',
    (editSource.match(/className="field-split"/g) || []).length >= 4],
  // cancelledAt and cancellationReason left the model on 2026-09-07. Nothing should offer to
  // edit them, and nothing should read them back.
  ['there is no cancellation to edit any more',
    !editSource.includes('showCancellation') && !editSource.includes('cancelledAt')
      && !editSource.includes('cancellationReason')],
  // The reason is stored on the subscription now, not only logged, and the API requires it.
  ['the reason says it is stored', editSource.includes('Saved as reasonForChanges')],
  ['the reason box is marked required', /label="Reason for these changes"\s*\n\s*required/.test(editSource)],
  // Asked for only once there is something to explain — a reason demanded before any box has
  // moved reads as a nag.
  ['it is only demanded once something has changed',
    editSource.includes('const reasonMissing = !nothingChanged && !form.reason.trim()')],
  ['and the button says so rather than just refusing', editSource.includes("'Say why first'")],
  // Two dates, two calendars: the period's two ends. Counted inside the edit form only.
  ['every date is a calendar, not a typed instant',
    (editSource.match(/type="date"/g) || []).length === 2
      && !editSource.includes('An ISO instant')],
  // Declared at module level, so read from the whole file rather than the EditForm slice.
  ['each status says what choosing it means', subsSourceFull.includes('const STATUS_MEANS')],
  // The plan and the money have their own endpoints (#16, #25, #26). No boxes for them, and the
  // form says so rather than leaving it to be noticed.
  ['there is no box for the plan or the money',
    !editSource.includes("set('contractedPrice')") && !editSource.includes("set('currencyCode')")
      && !editSource.includes("set('billingCustomerReference')")
      && !editSource.includes("set('planKey')")],
  ['and the form says where they went',
    editSource.includes('The plan and the money are not editable here')],
  ['the box marks the one it is on now', editSource.includes("' — as it stands'")],
  // Both refusals are worked out from the boxes: a refused request loses the other twelve
  // boxes somebody just filled in.
  ['a backwards period is caught before it is sent', editSource.includes('periodBackwards')],
  // Zero is legal now — it is how an override is removed — so only a negative is a refusal.
  ['a negative override is caught, and zero is not',
    editSource.includes('negativeOverride') && !editSource.includes('zeroOverride')
      && editSource.includes("min=\"0\"")],
  // The send button is NEVER disabled — every request has to be reachable — so what matters is
  // that each condition is still WORKED OUT and shown, rather than silently gating the button.
  ['the four conditions are still worked out and shown',
    ['nothingChanged', 'reasonMissing', 'periodBackwards', 'negativeOverride']
      .every((guard) => editSource.includes(guard))],
]
for (const [label, ok] of formChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// Moving a CANCELLED or EXPIRED subscription onto a plan is how a school comes back. #16 used to
// refuse it, on the grounds that there was "nothing to move" — which mistook what it does: it
// retires the row it is given and opens a new one.
console.log('\nEvery status may change plan, and the new row is always ACTIVE')
const reviveChecks = [
  ['no status is refused any more',
    !javaService.includes('SUBSCRIPTION_NOT_CHANGEABLE')],
  ['a finished row is still recognised, for the note alone',
    javaChangePlan.includes('boolean revivingFinished = subscription.getStatus() == SubscriptionStatus.CANCELLED')],
  // EVERY status comes out ACTIVE, not just the revivals: a plan change is somebody buying this
  // school a plan, so the row it lands on has to be one the school can use.
  ['the new row always starts ACTIVE, whatever the old one was',
    javaChangePlan.includes('.status(SubscriptionStatus.ACTIVE)')
      && !javaChangePlan.includes('.status(subscription.getStatus())')
      && !javaChangePlan.includes('revivingFinished ? SubscriptionStatus.ACTIVE')],
  ['and it agrees with what the endpoint does to the school',
    javaChangePlan.includes('school.setStatus(SchoolStatus.ACTIVE)')],
  // autoRenew and the closed row's dates still turn on whether the old row had FINISHED — both
  // are about undoing what a cancellation did, not about what the new row is.
  // autoRenew is carried across untouched now, with no revival exception — so a revived
  // subscription inherits the false #21 set, and the note has to say so rather than claim
  // otherwise. That note was left claiming the opposite when the exception was removed.
  ['autoRenew is carried across untouched, with no exception',
    javaChangePlan.includes('.autoRenew(request.autoRenew() == null')
      && !javaChangePlan.includes('revivingFinished ? Boolean.TRUE')],
  ['and the note reports it rather than claiming it was turned back on',
    javaChangePlan.includes('autoRenew is still off')
      && !javaChangePlan.includes('autoRenew is back on')],
  // The closed row really did stop when it was cancelled.
  // A CLOSED PERIOD ONLY EVER SHRINKS, and the dates decide that — not the status. Keying on
  // the status got the middle case wrong: a scheduled cancellation is CANCELLED with an end
  // still in the future, so it really was serving until the handover and does need trimming.
  // Skipping it left two rows claiming the same days.
  ['the closed row is never stretched forward',
    javaChangePlan.includes('if (previousPeriodEnd == null || previousPeriodEnd.isAfter(periodStart)) {')
      && javaChangePlan.includes('subscription.setCurrentPeriodEnd(periodStart);')],
  ['and that decision no longer keys on the status',
    !/revivingFinished\) \{\s*\n\s*subscription\.setCurrentPeriodEnd/.test(javaChangePlan)],
  // The history row is the only place a plan change moves the status.
  ['the history row records the status move',
    javaChangePlan.includes('.previousStatus(previousSubscriptionStatus)')
      && !javaChangePlan.includes('.previousStatus(saved.getStatus())')],
  ['the note names the gap the school was on nothing for',
    javaService.includes('is time this school was on nothing')],
]
for (const [label, ok] of reviveChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #14 may only edit a TRIAL or ACTIVE subscription. The other four each have an endpoint that
// owns the way out of them, and editing a field would bypass it — the history row would say
// "edited" where the real event was "resumed" or "revived".
console.log('\nOnly a TRIAL or ACTIVE subscription may be edited')
const editGateChecks = [
  ['the service refuses the other four',
    javaUpdate.includes('previousStatus != SubscriptionStatus.TRIAL')
      && javaUpdate.includes('previousStatus != SubscriptionStatus.ACTIVE')
      && javaUpdate.includes('SUBSCRIPTION_NOT_EDITABLE')],
  // A refusal that does not say where to go instead is a dead end.
  ['and names the way out of each',
    ['case SUSPENDED ->', 'case PAST_DUE ->', 'case CANCELLED, EXPIRED ->']
      .every((arm) => javaUpdate.includes(arm))],
  ['it refuses before anything is applied',
    javaUpdate.indexOf('SUBSCRIPTION_NOT_EDITABLE')
      < javaUpdate.indexOf('applySubscriptionEdits(subscription, request)')],
  // The override still has to be able to SET those statuses, or PAST_DUE and EXPIRED become
  // unreachable while no job exists.
  ['but the status field still accepts all six',
    !javaUpdate.includes('request.status() != SubscriptionStatus')
      && editRequestSource.includes('Any of the six')],
  ['the card says why, without blocking the attempt',
    subsSourceFull.includes('function whyEditWouldRefuse(')
      && subsSourceFull.includes('{editRefusal')],
  ['and it names the same four statuses',
    ['PAST_DUE:', 'SUSPENDED:', 'CANCELLED:', 'EXPIRED:']
      .every((k) => new RegExp(`whyEditWouldRefuse[\\s\\S]{0,700}${k}`).test(subsSourceFull))],
]
for (const [label, ok] of editGateChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #18 and #22 were both dropped because moving INTO PAST_DUE and EXPIRED is the passage of time
// noticing something, not a decision — so a job will do them. The docs must not promise an
// endpoint that is never coming, and the enum is where somebody looks first.
console.log('\nPAST_DUE and EXPIRED are job territory, not endpoints')
const jobChecks = [
  ['the README marks #22 not being built',
    /<a id="t22"><\/a>\[~~#?22~~\]\(#e22\) \*\*not being built\*\*/.test(plansReadme)],
  ['and says a job will do it',
    /id="e22"[\s\S]{0,900}A job will do it/.test(plansReadme)],
  ['it names both statuses as job territory',
    /id="e22"[\s\S]{0,2500}`PAST_DUE`[\s\S]{0,400}`EXPIRED`/.test(plansReadme)],
  // The enum is where somebody looks to find out how a status is reached.
  // One javadoc each, naming the endpoint that was dropped for it — which is what tells somebody
  // reading the enum that the gap is deliberate rather than unfinished.
  ['the enum says a job sets PAST_DUE, citing #18',
    statusEnum.includes('#18 (mark-past-due)')
      && statusEnum.slice(0, statusEnum.indexOf('PAST_DUE,'))
        .includes('A JOB will move a subscription into this')],
  ['and a job sets EXPIRED, citing #22',
    statusEnum.includes('#22 (expire)')
      && (statusEnum.match(/A JOB will move a subscription into this/g) || []).length === 2],
  ['the enum still says PAST_DUE grants everything',
    statusEnum.includes('It still <b>grants</b> everything meanwhile')],
  // Nothing should still promise #22.
  ['nothing claims #22 is coming',
    !javaService.includes("#22's job") && !javaService.includes('#22 is not built')
      && !editRequestSource.includes('#22 is not built')],
  ['and the honest gap is still stated where it matters',
    javaService.includes('A job will close these')
      && javaService.includes('a date arriving rather than a decision')],
]
for (const [label, ok] of jobChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #21 ends the subscription. The point of the design is that no field was added for "cancelled
// but still running": the status says cancelled, and the period says how long the access lasts.
console.log('\nEnding a subscription')
const endChecks = [
  ['no field was added to the model for it',
    !javaService.includes('cancelAtPeriodEnd')
      && !readFileSync('../backend/src/main/java/com/orbitastra/backend/models/plans/SchoolSubscription.java',
        'utf8').includes('cancelAtPeriodEnd')],
  ['the status goes CANCELLED either way',
    /cancelSubscription[\s\S]{0,6000}subscription\.setStatus\(SubscriptionStatus\.CANCELLED\);/
      .test(javaService)],
  // Both facts, without a regex spanning the comment between them — a `//` inside a regex
  // literal ends the literal, which is how a first version of this check failed to parse.
  ['and only the immediate shape trims the period',
    javaService.includes('subscription.setCurrentPeriodEnd(Instant.now());')
      && (javaService.match(/setCurrentPeriodEnd\(Instant\.now\(\)\)/g) || []).length === 1
      && javaService.includes('if (request.isImmediate()) {')],
  // The gate is what makes "keeps working" true, and it is in a different service.
  ['a cancelled subscription still grants until its period ends',
    /status == SubscriptionStatus\.CANCELLED\) \{[\s\S]{0,400}cancelledEnd\.isAfter\(Instant\.now\(\)\)/
      .test(schoolSubUtils)],
  ['autoRenew is turned off with it',
    /cancelSubscription[\s\S]{0,6000}setAutoRenew\(Boolean\.FALSE\)/.test(javaService)],
  ['the school is not touched',
    !/cancelSubscription[\s\S]{0,6000}school\.setStatus\(/.test(javaService)],
  ['a CLOSED school can still cancel; only a deleted one cannot',
    /cancelSubscription[\s\S]{0,2000}SchoolStatus\.DELETED[\s\S]{0,200}DELETION_PENDING/
      .test(javaService)
      && !/cancelSubscription[\s\S]{0,2000}SchoolStatus\.CLOSED/.test(javaService)],
  ['escalating a scheduled cancellation is allowed',
    javaService.includes('CANCELLATION_ALREADY_SCHEDULED')
      && /if \(!request\.isImmediate\(\)\) \{[\s\S]{0,300}CANCELLATION_ALREADY_SCHEDULED/
        .test(javaService)],
  // The immediate shape trims currentPeriodEnd to now, so the date the school had actually paid
  // for survives only in the history row's reason. Asserted on the reason carrying paidUntil at
  // all, not on how it is concatenated — it used to pin `" + paidUntil`, which broke the moment
  // the date started going through the readable-date helper.
  ['the history row keeps the date the immediate shape overwrites',
    javaService.includes('The period paid ')
      && /\.reason\(\(request\.isImmediate\(\)[\s\S]{0,400}paidUntil/.test(javaService)],
  // The screen side.
  ['the card offers it on its own row',
    subsSourceFull.includes('function whyEndWouldRefuse(')
      && subsSourceFull.includes('id="cancel-subscription"')],
  ['it refuses only what is genuinely over',
    /whyEndWouldRefuse[\s\S]{0,500}s\.status === 'EXPIRED'/.test(subsSourceFull)
      && /whyEndWouldRefuse[\s\S]{0,600}s\.status === 'CANCELLED' && s\.periodEnded/
        .test(subsSourceFull)],
  ['the dialog offers both shapes',
    subsSourceFull.includes('function EndSubscription(')
      && subsSourceFull.includes('Stop the access today')],
  ['and only escalation for one already ending',
    subsSourceFull.includes("const escalatingOnly = subscription.status === 'CANCELLED'")
      && subsSourceFull.includes('{escalatingOnly ? null : (')],
  ['it says the status turning CANCELLED is not a mistake',
    subsSourceFull.includes('that is not a mistake')],
  ['and that nothing undoes it',
    subsSourceFull.includes('Nothing undoes this')],
]
for (const [label, ok] of endChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #19 and #20 are one transition each, with a required reason. A subscription is either
// suspendable or resumable and never both, so the card shows ONE button and the dialog serves
// both endpoints — two nearly identical dialogs would differ only in their heading.
console.log('\nCutting a school off, and switching it back on')
const pauseChecks = [
  ['the service moves both documents on suspend',
    /suspendSubscription[\s\S]{0,4000}setStatus\(SubscriptionStatus\.SUSPENDED\)/.test(javaService)
      && /suspendSubscription[\s\S]{0,4000}school\.setStatus\(SchoolStatus\.SUSPENDED\)/
        .test(javaService)],
  ['and both back on resume',
    /resumeSubscription[\s\S]{0,4000}setStatus\(SubscriptionStatus\.ACTIVE\)/.test(javaService)
      && /resumeSubscription[\s\S]{0,4000}school\.setStatus\(SchoolStatus\.ACTIVE\)/
        .test(javaService)],
  ['suspend takes ACTIVE and PAST_DUE only',
    /previousStatus != SubscriptionStatus\.ACTIVE\s*\n\s*&& previousStatus != SubscriptionStatus\.PAST_DUE/
      .test(javaService)],
  ['resume takes SUSPENDED only',
    javaService.includes('previousStatus != SubscriptionStatus.SUSPENDED')],
  // Refusing a trial is what lets resume go straight to ACTIVE with no lookup.
  ['a trial is refused with its own explanation',
    /case TRIAL -> "A trial has no unpaid bill behind it/.test(javaService)],
  ['neither writes a second row',
    !/suspendSubscription[\s\S]{0,4000}SchoolSubscription\.builder\(\)/.test(javaService)
      && !/resumeSubscription[\s\S]{0,4000}SchoolSubscription\.builder\(\)/.test(javaService)],
  ['resume leaves suspendedAt standing',
    !/resumeSubscription[\s\S]{0,4000}setSuspendedAt/.test(javaService)],
  ['and does not touch either period date',
    !/resumeSubscription[\s\S]{0,4000}setCurrentPeriod/.test(javaService)],
  // The screen side.
  ['the card shows one button, not two',
    subsSourceFull.includes('function suspendOrResumeAction(')
      && subsSourceFull.includes('const pauseAction = suspendOrResumeAction(s)')],
  ['it picks resume only for a SUSPENDED subscription',
    /suspendOrResumeAction[\s\S]{0,400}if \(s\.status === 'SUSPENDED'\)[\s\S]{0,200}resume-subscription/
      .test(subsSourceFull)],
  ['and explains why it cannot when neither applies',
    /Cannot cut off a trial/.test(subsSourceFull)
      && /Nothing to cut off/.test(subsSourceFull)],
  ['the dialog serves both endpoints',
    subsSourceFull.includes('function SuspendOrResume(')
      && /onSend\(action\.endpoint, reason\)/.test(subsSourceFull)],
  ['it still says a reason is required',
    subsSourceFull.includes("'Say why first'")],
  ['it warns that suspending blocks the tenant',
    subsSourceFull.includes('This stops the school working')
      && subsSourceFull.includes('SCHOOL_NOT_EDITABLE')],
  ['and that resuming does not extend the period',
    subsSourceFull.includes('The period is not extended')],
  // #14 can still write the status; it must not be presented as the same thing.
  ['#14 says writing SUSPENDED there is not #19',
    editRequestSource.includes('is <b>not</b> #19')],
]
for (const [label, ok] of pauseChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// The subscription card's actions: one row per action, each with the endpoint it calls beside it.
// They used to share a row with all three tags collected at the right, which wrapped onto a
// second line and left the reader pairing buttons to endpoints by position.
console.log('\nEach action sits on its own row with its endpoint')
const actionRows = [...subsSourceFull.matchAll(/<div className="toolbar">([\s\S]*?)<\/div>/g)]
  .map((m) => m[1])
  .filter((row) => /<EndpointTag/.test(row) && /<Button/.test(row))
const cardRows = actionRows.filter((row) => /(onEdit|onChangePlan|onRenew)/.test(row))
const rowChecks = [
  ['there are three action rows', cardRows.length === 3],
  ['each holds exactly one button',
    cardRows.every((row) => (row.match(/<Button/g) || []).length === 1)],
  ['and exactly one endpoint tag',
    cardRows.every((row) => (row.match(/<EndpointTag/g) || []).length === 1)],
  ['the pairing is right in each',
    /onEdit[\s\S]{0,500}id="edit-subscription"/.test(subsSourceFull)
      && /onChangePlan[\s\S]{0,500}id="change-plan"/.test(subsSourceFull)
      && /onRenew[\s\S]{0,700}id="renew-subscription"/.test(subsSourceFull)],
  ['the tag is pushed to the right of its own row',
    cardRows.every((row) => /toolbar-spacer[\s\S]*<EndpointTag/.test(row))],
  // Each row says what its action does, rather than one hint serving all three.
  ['each row says what its action does',
    cardRows.every((row) => /className="muted"/.test(row))],
]
for (const [label, ok] of rowChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #16 got the same three controls as #13 and #14: a cadence from the new plan, a required start,
// and an end that is only the caller's to give on CUSTOM.
console.log('\nThe plan-change form names its period too')
const changePeriodChecks = [
  ['#16 requires a start, as a validation constraint',
    /@NotNull Instant currentPeriodStart/.test(changeRequestSource)],
  ['and takes a cadence, absent meaning the new plan\'s',
    changeRequestSource.includes('BillingCycle billingCycle')
      && javaService.includes('BillingCycle billingCycle = request.billingCycle() == null')],
  // Asserted on the ARGUMENTS rather than the line-wrapping: pinning the wrap broke as soon as
  // the helper gained its zone parameter, and the wrap was never the point.
  ['the service derives the period from the cadence being moved onto',
    /calculateSubscriptionPeriodEnd\(request\.currentPeriodEnd\(\),\s*\n?\s*periodStart,\s*billingCycle,/
      .test(javaService)],
  // ONE CADENCE RULE, IN ONE PLACE. #16 used to carry its own CUSTOM check beside the call; the
  // helper now decides for #13, #14, #16 and #17 alike, so the inline one was dead code that
  // read as live. What matters is that both halves of the rule live in the helper.
  ['the helper requires an end on CUSTOM and refuses one on every other cadence',
    /if \(cycle == BillingCycle\.CUSTOM\) \{[\s\S]{0,400}BILLING_PERIOD_END_REQUIRED/
      .test(javaService)
      && /if \(requested != null\) \{\s*\n\s*throw ApiException\.badRequest\("BILLING_PERIOD_END_NOT_ALLOWED"/
        .test(javaService)],
  // A fixed cadence must never be asked for a length it does not have, and CUSTOM has none.
  ['and CUSTOM never reaches the day table',
    /case CUSTOM -> throw new IllegalStateException/.test(javaService)],
  // The row being left ends where the new one begins, in both directions.
  ['the closed row ends where the new period starts',
    javaService.includes('subscription.setCurrentPeriodEnd(periodStart)')],
  ['the modal offers the cadence, filled from the plan',
    changeSource.includes('label="Billing cycle"')
      && /const choosePlan[\s\S]{0,900}setCycle\(plan \? plan\.billingCycle : ''\)/
        .test(changeSource)],
  ['it reads the cadence from the box, not the plan',
    changeSource.includes("const soldCycle = cycle || chosen?.billingCycle || ''")
      && changeSource.includes("const needsPeriodEnd = soldCycle === 'CUSTOM'")
      && !changeSource.includes("const needsPeriodEnd = chosen?.billingCycle === 'CUSTOM'")],
  ['the end is editable on every cadence',
    changeSource.includes('value={periodEnd}') && !/readOnly|disabled=/.test(changeSource)],
  ['the start is sent in the school\'s zone, and can be changed',
    changeSource.includes('out.currentPeriodStart = startOfDayInZone(startsOn, timeZone)')
      && changeSource.includes('const startsOn = startDay || todayInZone(timeZone)')],
  ['and the cadence only when it differs from the plan',
    changeSource.includes("if (cycle && chosen && cycle !== chosen.billingCycle) out.billingCycle = cycle")],
]
for (const [label, ok] of changePeriodChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// A day begins at a different instant in every zone, and #13 now needs that instant rather than
// a date. Behaviour, not source: these are the conversions the sale form depends on.
console.log('\nA day begins when the school says it does')
const zoneCases = [
  ['Asia/Kolkata is +05:30', startOfDayInZone('2026-09-08', 'Asia/Kolkata'), '2026-09-07T18:30:00Z'],
  ['UTC is midnight', startOfDayInZone('2026-09-08', 'UTC'), '2026-09-08T00:00:00Z'],
  // The case a naive `${day}T00:00:00Z` gets refused for: 00:00Z is still the 7th in New York.
  ['America/New_York in summer is -04:00',
    startOfDayInZone('2026-09-08', 'America/New_York'), '2026-09-08T04:00:00Z'],
  ['and -05:00 in winter, so DST is handled',
    startOfDayInZone('2026-01-15', 'America/New_York'), '2026-01-15T05:00:00Z'],
  ['Australia/Sydney is +10:00', startOfDayInZone('2026-09-08', 'Australia/Sydney'),
    '2026-09-07T14:00:00Z'],
  ['Pacific/Kiritimati is +14:00, the furthest ahead',
    startOfDayInZone('2026-09-08', 'Pacific/Kiritimati'), '2026-09-07T10:00:00Z'],
  ['no zone falls back to UTC midnight',
    startOfDayInZone('2026-09-08', undefined), '2026-09-08T00:00:00Z'],
  ['and an unusable one does too, rather than throwing',
    startOfDayInZone('2026-09-08', 'Not/AZone'), '2026-09-08T00:00:00Z'],
]
for (const [label, got, want] of zoneCases) {
  const ok = got === want
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label} — ${got} != ${want}`)
  if (!ok) fail++
}

// The cadence names the dates it needs. #13 requires currentPeriodStart on every cycle, and both
// endpoints require currentPeriodEnd whenever the cadence is CUSTOM.
console.log('\nThe cadence names the dates it needs')
const requiredDateChecks = [
  ['#13 requires a start, as a validation constraint',
    /@NotNull Instant currentPeriodStart/.test(createRequestSource)],
  // Named a helper that no longer exists, so it could not fail. What actually holds the line is
  // the field being @NotNull and the service reading it straight through.
  ['and the service no longer defaults it to today',
    javaService.includes('Instant periodStart = request.currentPeriodStart();')
      && !/request\.currentPeriodStart\(\) == null\s*\n?\s*\?/.test(javaService)],
  ['#14 requires a start whenever a cadence is sent',
    /if \(request\.billingCycle\(\) != null\) \{[\s\S]{0,400}PERIOD_START_REQUIRED/
      .test(javaService)],
  ['keyed on the cycle being sent, not on it changing',
    javaService.includes('if (request.billingCycle() != null) {')
      && /Keyed on the cycle being SENT rather than on it changing/.test(javaService)],
  // The four fixed cadences derive their end, so only CUSTOM needs one.
  ['only CUSTOM also requires an end',
    (javaService.match(/BILLING_PERIOD_END_REQUIRED/g) || []).length >= 2
      && javaService.includes('request.billingCycle() == BillingCycle.CUSTOM')],
  // The sale form has to send the start now, and send the right instant for the school's zone.
  ['the sale form sends the start it is now required to',
    newSource.includes('out.currentPeriodStart = startOfDayInZone(startDay || todayInZone(timeZone), timeZone)')],
  ['it uses the school\'s zone, not UTC midnight',
    newSource.includes('todayInZone(timeZone)')
      && !newSource.includes('body.currentPeriodStart = startOfDay(')],
  ['and the page loads the school to get that zone',
    subsSourceFull.includes("call('get-school', {")
      && subsSourceFull.includes('timeZone={school?.defaultTimeZone}')],
]
// ONLY A CUSTOM CADENCE TAKES AN END DATE, and the four fixed ones refuse rather than honour
// one. Those four ARE their length: a date sent with one either agrees with the derivation, in
// which case it said nothing, or disagrees with it — and then the record contradicts itself.
// Refused rather than quietly dropped, because answering 200 with a different date than the one
// sent is ignoring the caller without telling them.
console.log('\nOnly CUSTOM takes an end date')
const notAllowedChecks = [
  ['the helper refuses one on a fixed cadence',
    /if \(requested != null\) \{\s*\n\s*throw ApiException\.badRequest\("BILLING_PERIOD_END_NOT_ALLOWED"/
      .test(javaService)],
  // The message has to name the field, the cadence and the way round it, or the refusal is a
  // dead end for whoever hits it. EVERY one of them, not just the first: there are two throws —
  // the helper's and #14's — and a window anchored on the first found the helper's text and
  // passed while #14's message had been gutted.
  [(() => {
    const thrown = [...javaService.matchAll(/BILLING_PERIOD_END_NOT_ALLOWED"/g)]
    const vague = thrown.filter((m) => !javaService.slice(m.index, m.index + 700)
      .includes('currentPeriodStart')).length
    return `each refusal names the cadence and what to send instead (${thrown.length} throws, `
      + `${vague} vague)`
  })(), (() => {
    const thrown = [...javaService.matchAll(/BILLING_PERIOD_END_NOT_ALLOWED"/g)]
    return thrown.length === 2 && thrown.every((m) => {
      const window = javaService.slice(m.index, m.index + 700)
      return window.includes('currentPeriodStart') && window.includes('CUSTOM')
    })
  })()],
  // #14 writes fields straight onto the document, so it needs its own guard before it does.
  ['#14 guards it against the cadence AFTER the edit, not the stored one',
    javaService.includes('BillingCycle cadenceAfterEdit = request.billingCycle() == null')
      && /cadenceAfterEdit != BillingCycle\.CUSTOM/.test(javaService)],
  ['and not only when a cadence was sent, so a bare end date is refused too',
    /if \(request\.currentPeriodEnd\(\) != null && cadenceAfterEdit != BillingCycle\.CUSTOM\)/
      .test(javaService)],
  // Every DTO that takes the field has to say the rule, or a caller reads the old promise.
  ['every request DTO says only CUSTOM takes one', [
    ['create', createRequestSource], ['update', editRequestSource],
    ['change-plan', changeRequestSource], ['renew', renewRequestSource],
  ].every(([, src]) => src.includes('BILLING_PERIOD_END_NOT_ALLOWED')
    || src.includes('ONLY A CUSTOM CADENCE TAKES AN END DATE'))],
  // The old promise was the opposite, so its words must be gone everywhere.
  ['and none of them still promises an override', ![
    createRequestSource, editRequestSource, changeRequestSource, renewRequestSource,
    javaService,
  ].some((src) => /always wins|optional override|overrides the derived/.test(src))],
  // The catalogue both apps read is documentation the user acts on.
  ['the endpoint catalogue lists the new refusal',
    (endpointsSource.match(/BILLING_PERIOD_END_NOT_ALLOWED/g) || []).length >= 4],
  ['and no longer says an explicit end wins',
    !/always wins|an optional override/.test(endpointsSource)],
  // The box stays typeable on every cadence — that is how the refusal gets tested — but it must
  // start empty, or an ordinary fixed-cadence sale would 400 on its own.
  ['the sale form starts the end box empty, so nothing trips by accident',
    (newSource.match(/const \[periodEnd, setPeriodEnd\] = useState\(''\)/g) || []).length === 1],
  ['and the edit form only sends it when it was actually changed',
    editBodySource.includes('form.currentPeriodEnd !== stored.currentPeriodEnd')],
]
for (const [label, ok] of notAllowedChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

for (const [label, ok] of requiredDateChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// A billing period starts today or later, on both endpoints. Nothing here can invoice a period
// that has already run, so a backdated start would sit in the record as a figure no process
// could act on.
console.log('\nA billing period cannot start in the past')
// THE HELPER CONVENTION, ENFORCED RATHER THAN REMEMBERED. Helpers in this service are flat: the
// main endpoint methods call them, and no helper calls another. A chain of helpers is what turns
// "what does this endpoint do" into a trail to follow, and each one's `Used by:` block stops being
// the whole answer.
//
// Checked because I have broken it twice: once by extracting logic that had a single caller, and
// once by pulling a day table out of calculateSubscriptionPeriodEnd into a second helper it then
// called. Both read fine in isolation; neither survives the rule.
// EVERY DTO LIVES IN request/ OR response/. One folder held both, which reads fine at five files
// and stops reading at thirteen: the thing somebody wants when they open a DTO folder is "what
// does this endpoint accept" or "what does it answer", and a flat alphabetical list interleaves
// the two. The split is packaging only — no endpoint's behaviour depends on it — so the guard is
// that the layout holds, and that no file's package line disagrees with the folder it sits in.
console.log('\nEvery DTO is filed as a request or a response')
const dtoRoot = '../backend/src/main/java/com/orbitastra/backend/dto'
const dtoFiles = (function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    return e.isDirectory() ? walk(full) : (e.name.endsWith('.java') ? [full] : [])
  })
})(dtoRoot)
// A DTO sitting directly in a module folder rather than in request/ or response/.
const unfiled = dtoFiles
  .filter((f) => !/\/(request|response)\/[^/]+\.java$/.test(f))
  .map((f) => f.replace(dtoRoot + '/', ''))
// The package line has to name the folder, or the move compiled by luck rather than correctness.
const mispackaged = dtoFiles.filter((f) => {
  const want = 'package com.orbitastra.backend.dto.'
    + f.replace(dtoRoot + '/', '').split('/').slice(0, -1).join('.') + ';'
  return !readFileSync(f, 'utf8').startsWith(want)
}).map((f) => f.replace(dtoRoot + '/', ''))
// Named *Request in response/, or *Response in request/ — filed on the wrong side.
const misfiled = dtoFiles.filter((f) => {
  const side = f.includes('/request/') ? 'request' : 'response'
  const name = f.split('/').pop().replace('.java', '')
  if (name.endsWith('Request')) return side !== 'request'
  if (name.endsWith('Response')) return side !== 'response'
  return false
}).map((f) => f.replace(dtoRoot + '/', ''))
const dtoLayoutChecks = [
  [`all ${dtoFiles.length} DTOs are in request/ or response/${unfiled.length ? ': ' + unfiled.join(', ') : ''}`,
    dtoFiles.length > 40 && unfiled.length === 0],
  [`every package line names its folder${mispackaged.length ? ': ' + mispackaged.join(', ') : ''}`,
    mispackaged.length === 0],
  [`nothing is filed on the wrong side${misfiled.length ? ': ' + misfiled.join(', ') : ''}`,
    misfiled.length === 0],
  // Both surfaces of every module, so a module that split only its requests is caught.
  [(() => {
    const mods = [...new Set(dtoFiles.map((f) => f.replace(dtoRoot + '/', '')
      .split('/').slice(0, -2).join('/')))].sort()
    return `both folders exist in every module (${mods.join(', ')})`
  })(), (() => {
    const mods = [...new Set(dtoFiles.map((f) => f.replace(dtoRoot + '/', '')
      .split('/').slice(0, -2).join('/')))]
    return mods.length >= 5 && mods.every((m) =>
      dtoFiles.some((f) => f.includes(`/${m}/request/`))
        && dtoFiles.some((f) => f.includes(`/${m}/response/`)))
  })()],
  // Nothing may still name a flat DTO package: that would compile only while a duplicate class
  // survived somewhere, and would break the moment it did not.
  [(() => {
    const stale = javaSources.filter((src) =>
      /import com\.orbitastra\.backend\.dto\.(?:core\.(?:academicyear|platform|profile)|plans\.(?:catalogue|subscription))\.[A-Z]/
        .test(src)).length
    return `no import names a flat DTO package (${stale} do)`
  })(), javaSources.every((src) =>
    !/import com\.orbitastra\.backend\.dto\.(?:core\.(?:academicyear|platform|profile)|plans\.(?:catalogue|subscription))\.[A-Z]/
      .test(src))],
]
for (const [label, ok] of dtoLayoutChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// A DATE IN A MESSAGE IS READ BY A PERSON. Fields stay ISO-8601 because a program parses them;
// messages spell the date out, because "2027-10-08T23:59:59Z" in the middle of a sentence is
// something nobody reads. One helper renders all of them.
console.log('\nDates in messages are spelled out')
// Any date-typed value concatenated straight into a string, anywhere in the services that build
// messages. This is the check that actually holds the line: a new message can be written without
// going through the helper, and nothing else would notice.
//
// IT SCANS STATEMENTS, NOT LINES, and both of those words were learnt the hard way. The first
// version looked only for GETTERS preceded by `+ "` on ONE line, and three separate mutations
// walked through the gaps:
//   - locals   `+ previousPeriodEnd`  — most of these dates are locals, not getters
//   - wrapping `+ previousPeriodEnd`  — alone on its continuation line, with no quote on it
//   - ternary  `: "sold on " + x`     — a string with no `+` in front of it
// Rebuilding it around `;`-delimited statements with the whitespace flattened found eighteen
// live sites the line version had missed, and four more after that.
const dateGetters = [...modelSources.matchAll(/private (?:Instant|LocalDate|LocalDateTime) (\w+);/g)]
  .map((m) => 'get' + m[1][0].toUpperCase() + m[1].slice(1))
const rawDates = messageSources.flatMap(([name, src]) => {
  const locals = [...src.matchAll(/\b(?:Instant|LocalDate|LocalDateTime)\s+(\w+)\s*[=,);]/g)]
    .map((m) => m[1])
  const idents = [...new Set([...locals, ...dateGetters])].sort((a, b) => b.length - a.length)
  const found = []
  let at = 0
  for (const stmt of src.split(';')) {
    const startedAt = at
    at += stmt.length + 1
    if (!stmt.includes('"')) continue
    // anything already inside Dates.readable(...) is exactly what we want to see
    const flat = stmt.replace(/Dates\.readable\([^;]*?\)/g, 'OK').replace(/\s+/g, ' ')
    for (const id of idents) {
      const e = '(?<![\\w.])(?:\\w+\\.)?' + id + '(?:\\(\\))?(?![\\w])'
      if (new RegExp('" *\\+ *' + e + ' *(?:\\+|\\)|,|$)').test(flat)
        || new RegExp(e + ' *\\+ *"').test(flat)) {
        const line = src.slice(0, startedAt).split('\n').length
        found.push(`${name}:~${line} [${id}]`)
        break
      }
    }
  }
  return found
})
const dateChecks = [
  [`no service concatenates a raw date${rawDates.length ? ': ' + rawDates.join(' | ') : ''}`,
    rawDates.length === 0],
  ['the helper exists, in common rather than in a service',
    datesUtil.includes('public final class Dates')
      && datesUtil.includes('package com.orbitastra.backend.common.time;')],
  // The format the user asked for: weekday, day, month, year, then the time.
  ['it renders "Friday 8 October 2027 10:01PM"',
    datesUtil.includes('"EEEE d MMMM yyyy h:mma"')],
  // Locale.ENGLISH is not optional: en_IN renders "10:01pm" in lower case, and a JVM started
  // elsewhere would render the month in another language. An API message is part of the contract.
  ['the locale is pinned, not taken from the JVM',
    (datesUtil.match(/Locale\.ENGLISH/g) || []).length >= 2
      && !/DateTimeFormatter\.ofPattern\("[^"]+"\)/.test(datesUtil)],
  // A LocalDate is already a day; inventing a time for it would invent information.
  ['a LocalDate keeps its own form, with no invented time',
    datesUtil.includes('"EEEE d MMMM yyyy"')
      && /public static String readable\(LocalDate date\)/.test(datesUtil)],
  ['and a null date reads as text rather than the word null',
    datesUtil.includes('NOT_SET = "(not set)"')],
  // THE ZONE DECIDES THE CALENDAR DAY: midnight in Asia/Kolkata is 18:30Z the day before, so a
  // school-owned date rendered in UTC names the wrong day.
  // The zone became a SchoolTimeZone on 2026-09-10. The behaviour is identical; the type is not,
  // and this guard was matching the old String declaration.
  ['a school-owned date is rendered in the school\'s zone',
    javaService.includes('SchoolTimeZone zone = school.getDefaultTimeZone();')
      && (javaService.match(/Dates\.readable\([^)]*, zone\)/g) || []).length >= 10],
  ['and the zone it threads through is the enum, not a String',
    !/String zone = school\.getDefaultTimeZone\(\)/.test(javaService)],
  ['the school surface passes its own school\'s zone too',
    messageSources.find(([n]) => n === 'SchoolSubscriptionService')[1]
      .includes('whyNotActive(subscription, school.getDefaultTimeZone())')],
  // A plan's selling window belongs to the platform, so UTC is the honest rendering there.
  ['a plan window uses the no-zone form, because no school owns it',
    /Dates\.readable\(plan\.getEffective(?:Until|From)\(\)\)/.test(javaService)
      && /Dates\.readable\(savedPlan\.getEffective(?:Until|From)\(\)\)/
        .test(messageSources.find(([n]) => n === 'PlanCatalogueService')[1])],
  // The fields themselves must NOT change: a program parses those.
  ['the response fields are still ISO instants',
    !/private String currentPeriodEnd/.test(javaService)],
  // Documented examples are what a reader trusts before calling anything.
  ['the documented examples show the spelled-out form',
    plansReadme.includes('## Dates in messages')
      && !/"(?:note|nextStep|reason|message)": .*20\d\d-\d\d-\d\dT/.test(plansReadme)],
]
for (const [label, ok] of dateChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nHelpers stay flat: no helper calls another')
// The helpers are PUBLIC methods on the utils and helper files now — the service has none left.
// AUDITED PER FILE, which matters: concatenating them makes the method boundaries meaningless,
// because the last method of one file looks like it contains the whole of the next. What rule 2
// forbids is one method calling another in the SAME utils file, and rule 3 the same in the helper.
const helperFiles = [
  ['PlatformSubscriptionServiceUtils', javaSubUtils],
  ['SchoolSubscriptionServiceUtils', schoolSubUtils],
  ['PlansHelper', javaPlansHelper],
]
const chained = []
let helperCount = 0
const misIndented = []
for (const [label, src] of helperFiles) {
  const decls = [...src.matchAll(/\n    public (?:static )?[^\s(]+ (\w+)\(/g)]
    .map((m) => [m[1], m.index])
  const names = new Set(decls.map(([n]) => n))
  helperCount += names.size
  decls.forEach(([name, at], i) => {
    const until = i + 1 < decls.length ? decls[i + 1][1] : src.length
    const code = src.slice(at, until).split('\n')
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line)).join('\n')
    for (const other of names) {
      if (other === name) continue
      if (new RegExp('\\b' + other + '\\s*\\(').test(code)) {
        chained.push(`${label}: ${name}() -> ${other}()`)
      }
    }
  })
  misIndented.push(...[...src.matchAll(/\n( {5,})public (?:static )?[^\s(]+ (\w+)\(/g)]
    .map((m) => `${label}: ${m[2]}`))
}
const helperNames = { size: helperCount }
const flatChecks = [
  [`${helperNames.size} helpers, none calling another${chained.length ? ': ' + chained.join(', ') : ''}`,
    helperNames.size > 0 && chained.length === 0],
  // THE INDENT IS LOAD-BEARING for the check above: startOfTodayInSchoolZone sat at eight
  // spaces, so the scan skipped it and reported a clean file while that helper was being called
  // from inside another one. Same shape as getSubscription, which hid from the endpoint-marker
  // audit for the same reason.
  [`every helper is declared at one indent${misIndented.length ? ': ' + misIndented.join(', ') : ''}`,
    misIndented.length === 0],
]
for (const [label, ok] of flatChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// The helper's own body, from its signature to the blank line after its closing brace.
const startHelperAt = javaSubUtils.indexOf('public void validatePeriodStartIsTodayOrLater(')
const startHelper = javaSubUtils.slice(startHelperAt,
  javaSubUtils.indexOf('\n    }', startHelperAt))
const startChecks = [
  ['the service refuses one on the sale, the edit and the plan change',
    javaSubUtils.includes('public void validatePeriodStartIsTodayOrLater(')
      && (javaEndpoints.match(/utils\.validatePeriodStartIsTodayOrLater\(request\.currentPeriodStart\(\), school\)/g)
        || []).length === 3],
  // WHAT it does, not WHERE the code sits. The zone resolution has been inline in this helper
  // and in a second helper it delegated to, and a check pinned to either shape goes red on a
  // correct refactor rather than on a regression. Two facts hold in both: this helper reads the
  // SCHOOL's zone, and it never falls back to Instant.now(), which is what a UTC comparison
  // would look like.
  ['it compares against the school\'s own timezone, not UTC',
    startHelper.includes('school.getDefaultTimeZone()')
      && !startHelper.includes('Instant.now()')
      // The zone-to-midnight step is Dates.startOfTodayIn now: two utils methods needed it, so
      // it went to common rather than one utils method calling the other.
      && startHelper.includes('Dates.startOfTodayIn(school.getDefaultTimeZone())')
      && datesUtil.includes('LocalDate.now(resolved).atStartOfDay(resolved).toInstant()')],
  // Asserted on the CATCH BLOCK, not on the words appearing somewhere nearby: ZoneOffset.UTC is
  // also the unset-zone branch of the ternary above it, so a looser check passed while the catch
  // had been changed to rethrow.
  // THIS GUARD USED TO ASSERT A try/catch THAT NO LONGER EXISTS, and removing it was the point.
  // `zoneOrUtc` parsed a String and caught DateTimeException because the field could hold
  // anything; SchoolTimeZone is generated from ZoneId.getAvailableZoneIds(), so a malformed zone
  // is unrepresentable and there is nothing left to catch. What still has to hold is the null
  // case, which the platform surface really does pass for dates no school owns.
  ['a missing zone still means UTC, and there is no parse to fail any more',
    /return zone == null \? ZoneOffset\.UTC : zone\.toZoneId\(\);/.test(datesUtil)
      && !/catch \(DateTimeException/.test(datesUtil)],
  ['and the enum is what makes a malformed zone impossible',
    /Generated from \{@code ZoneId\.getAvailableZoneIds\(\)\}/
      .test(readFileSync('../backend/src/main/java/com/orbitastra/backend/models/common/enums/SchoolTimeZone.java', 'utf8'))],
  ['null still means today',
    /if \(requestedStart == null\) \{\s*\n\s*return;/.test(startHelper)],
  ['it refuses only a start strictly before that',
    startHelper.includes('requestedStart.isBefore(startOfToday)')],
  // The stored start of a running subscription is in the past by definition.
  ['it never checks what is already stored',
    !/validatePeriodStartIsTodayOrLater\([^)]*subscription/.test(javaService)],
  ['the helper says which methods use it',
    /Used by:\n     \* - changePlan\(\)\n     \* - createSubscription\(\)\n     \* - updateSubscription\(\)\n     \*\/\n    public void validatePeriodStartIsTodayOrLater/
      .test(javaSubUtils)],
  // The screen side: only a CHANGED value is flagged, or every running subscription would open
  // with an error on the form.
  ['the edit form flags only a changed start',
    editSource.includes('const startChanged = form.currentPeriodStart !== stored.currentPeriodStart')
      && /const startInPast = startChanged[\s\S]{0,160}< todayInput\(\)/.test(editSource)],
  ['the picker\'s min appears only once it is changed',
    editSource.includes('min={startChanged ? todayInput() : undefined}')],
  // Not disabled — a backdated start has to be sendable so the 400 can be seen — so the guard
  // is that the condition is worked out and shown.
  ['it is flagged without blocking the send',
    editSource.includes('const startInPast = startChanged')
      && editSource.includes('{startInPast ? (')],
  ['and it says the stored one being in the past is fine',
    editSource.includes('A billing period starts today or later')
      && editSource.includes('it is only a')],
  // The sale form now HAS to send the field, so the guard is that nobody can type a wrong value
  // into it: the box is read-only and the instant is computed, not picked.
  // It IS editable now: the API takes any start from today onwards, and a locked box put that
  // whole class of request out of reach of a tool whose job is to make them.
  ['the sale form lets the start be typed',
    /label="Period starts on"[\s\S]{0,600}onChange=\{\(event\) => setStartDay/.test(newSource)],
]
for (const [label, ok] of startChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// The cycle decides how long a period runs, on the edit form as on the sale form: #14 now
// recalculates currentPeriodEnd when billingCycle or currentPeriodStart moves, so the end box is
// the caller's to fill only on a CUSTOM cadence.
console.log('\nOn the edit form the cadence decides the period too')
const editCycleChecks = [
  ['the end date is editable on every cadence',
    editSource.includes("const editIsCustomCycle = form.billingCycle === 'CUSTOM'")
      && editSource.includes('value={form.currentPeriodEnd}')],
  ['it shows the date the API will derive',
    editSource.includes('const editDerivedEnd =')
      && editSource.includes('DAYS_PER_CYCLE[form.billingCycle]')],
  // All three conditions, not just the constant's name: it has to be the cadence being CUSTOM,
  // the cadence having actually changed, and no date sent. A version stubbed to a constant
  // passed the earlier "the name exists" form of this check.
  ['moving to CUSTOM with an empty box is flagged, not blocked',
    editSource.includes('const customNeedsEnd = editIsCustomCycle && cycleChanged && !form.currentPeriodEnd')
      && editSource.includes('{customNeedsEnd ? (')],
  // The API requires currentPeriodEnd on that transition, so the diff-only body has to break its
  // own rule there — otherwise somebody happy with the date already shown gets a 400 for
  // changing nothing.
  ['and the body sends the end on that transition even unchanged',
    editBodySource.includes("const movingToCustom = form.billingCycle === 'CUSTOM'")
      && /movingToCustom \|\| form\.currentPeriodEnd !== stored\.currentPeriodEnd/
        .test(editBodySource)],
  // The bug this replaced: periodBackwards compared the STORED end against the new start, so a
  // perfectly good derived end read as "runs backwards" and disabled the button.
  ['the period is judged on the end that will be in force',
    editSource.includes("const effectiveEnd = editIsCustomCycle ? form.currentPeriodEnd : editDerivedEnd")
      && /const periodBackwards = editIsCustomCycle[\s\S]{0,200}effectiveEnd <= form\.currentPeriodStart/
        .test(editSource)],
  ['a derived end is never called backwards',
    !/periodBackwards[\s\S]{0,200}stored\.currentPeriodEnd/.test(editSource)],
  ['and says why, naming the cadence being left',
    editSource.includes('A CUSTOM cadence needs an end date with it')
      && editSource.includes('{stored.billingCycle} cadence this subscription is leaving')],
  ['a period end about to move on its own is announced',
    editSource.includes('The period end moves with this')],
  // The hint used to promise the opposite. It must not still say that.
  ['the cycle hint no longer says the dates are untouched',
    !editSource.includes('are NOT recalculated from it')],
  // The service side of the same rule.
  ['the service derives the end when the cadence or start moves',
    javaService.includes('boolean cycleMoved = changed.contains("billingCycle")')
      && javaService.includes('boolean startMoved = changed.contains("currentPeriodStart")')],
  ['an explicit end still wins',
    javaService.includes('if (request.currentPeriodEnd() == null && (cycleMoved || startMoved)')],
  ['a derived end is reported as a changed field, not applied silently',
    /setCurrentPeriodEnd\(derivedEnd\);[\s\S]{0,80}changed\.add\("currentPeriodEnd"\)/
      .test(javaService)],
  // The requirement moved: it is now keyed on the cycle SENT rather than on it having changed,
  // and lives beside the start requirement in step 4.
  ['a CUSTOM cadence is refused without an end',
    /request\.billingCycle\(\) == BillingCycle\.CUSTOM\s*\n\s*&& request\.currentPeriodEnd\(\) == null[\s\S]{0,300}BILLING_PERIOD_END_REQUIRED/
      .test(javaService)],
  // A CUSTOM subscription's end is an agreed date, not a derivation, so a moved start leaves it.
  ['but a CUSTOM subscription keeps its agreed end when only the start moves',
    javaService.includes('&& subscription.getBillingCycle() != BillingCycle.CUSTOM')],
]
for (const [label, ok] of editCycleChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #13 writes a capacity figure onto every subscription now, copying the plan's when the sale
// named none. So "a figure is set" stopped meaning "negotiated", and the form has three states to
// tell apart rather than two — a box showing the plan's own number is not a negotiated ceiling.
console.log('\nA copied limit is not a negotiated one')
const limitChecks = [
  ['the form tells the three states apart', editSource.includes('const limitHint =')],
  ['it leans on hasLimitOverrides, not on a null check',
    /const limitHint[\s\S]{0,400}subscription\.hasLimitOverrides/.test(editSource)],
  ['and says when a figure was copied rather than agreed',
    editSource.includes('copied from the plan when this was sold')],
  // The badge on the card has to mean the same thing.
  ['the card badges only a real negotiation',
    subsSourceFull.includes('{s.hasLimitOverrides ? <Badge tone="brand">negotiated</Badge>')],
]
for (const [label, ok] of limitChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// Choosing a plan on the change-plan modal fills the three negotiable boxes with that plan's
// figures, rather than showing them as placeholders nobody can read back or edit. Scoped to
// ChangePlan the same way the edit form is, so the other modals' boxes cannot answer for it.
console.log('\nChoosing a plan fills in what that plan charges')
const autofillChecks = [
  ['the select fills the boxes rather than only recording the choice',
    changeSource.includes('onChange={(event) => choosePlan(event.target.value)}')
      && !changeSource.includes('onChange={(event) => setPicked(event.target.value)}')],
  ['it fills all three negotiable figures',
    /const choosePlan[\s\S]{0,600}setPrice\(plan \? String\(plan\.listPrice\)/.test(changeSource)
      && /const choosePlan[\s\S]{0,600}setMaxStudents\(plan \? String\(plan\.maxStudents\)/
        .test(changeSource)
      && /const choosePlan[\s\S]{0,600}setMaxUsers\(plan \? String\(plan\.maxUsers\)/
        .test(changeSource)],
  ['clearing the plan empties them again',
    (changeSource.match(/plan \? String\([^)]+\) : ''/g) || []).length === 3],
  // The figures are the plan's, so they must be re-read when the plan changes. A handler that
  // only filled an empty box would leave the old plan's price sitting under a new plan's name.
  ['switching plan re-fills them', !/if \(!price\)|price === '' \?/.test(changeSource)],
  // The placeholders stay, but they are now the fallback for a box somebody emptied rather than
  // the only way to see the figure — so each box has to bind its value to the state choosePlan
  // writes, or the fill would be invisible and the placeholder would be back to being the display.
  ['each box shows the filled figure as its value',
    changeSource.includes('value={price}') && changeSource.includes('value={maxStudents}')
      && changeSource.includes('value={maxUsers}')],
  // The hints used to say "blank takes the plan's" — true then, wrong now the box is filled.
  ['the hints describe a filled box',
    !changeSource.includes("Blank takes the plan's")
      && changeSource.includes('filled from the plan')],
  // The warning for a negotiated school keyed on the boxes being blank, which they never are
  // now. It has to key on their still holding the plan's figures instead, or it never shows.
  ['the negotiated-ceiling warning still fires',
    changeSource.includes('const untouchedFromPlan')
      && changeSource.includes('untouchedFromPlan && subscription.hasLimitOverrides')
      && !changeSource.includes("subscription.hasLimitOverrides && !maxStudents.trim()")],
  ['a negotiated price is warned about too',
    changeSource.includes('untouchedFromPlan && paysNegotiatedPrice')],
  // hasDiscount is not a field on SubscriptionResponse; the two prices are.
  ['the price warning compares the two prices the API does send',
    !changeSource.includes('subscription.hasDiscount')
      && /paysNegotiatedPrice[\s\S]{0,300}subscription\.planListPrice/.test(changeSource)],
]
for (const [label, ok] of autofillChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// The sale form got the same treatment, and the two ceiling boxes it never offered at all —
// #13 has accepted maxStudentsOverride and maxUsersOverride since the sale started copying the
// plan's limits onto the subscription, but there was no way to negotiate one at the point of sale.
console.log('\nThe sale form fills in from the plan too')
const saleFillChecks = [
  ['the select fills the boxes',
    newSource.includes('onChange={(event) => choosePlan(event.target.value)}')],
  ['all three figures come from the plan',
    /const choosePlan[\s\S]{0,600}setPrice\(plan \? String\(plan\.listPrice\)/.test(newSource)
      && /const choosePlan[\s\S]{0,600}setMaxStudents\(plan \? String\(plan\.maxStudents\)/
        .test(newSource)
      && /const choosePlan[\s\S]{0,600}setMaxUsers\(plan \? String\(plan\.maxUsers\)/
        .test(newSource)],
  ['a ceiling can now be negotiated at the point of sale',
    newSource.includes('out.maxStudentsOverride = Number(maxStudents)')
      && newSource.includes('out.maxUsersOverride = Number(maxUsers)')],
  ['an emptied box still means "copy the plan\'s"',
    newSource.includes('if (maxStudents.trim())') && newSource.includes('if (maxUsers.trim())')],
  ['a fresh sale starts from a clean form',
    /setPicked\(''\)[\s\S]{0,120}setMaxStudents\(''\)[\s\S]{0,60}setMaxUsers\(''\)/
      .test(newSource)],
  // The activate endpoint was removed on 2026-09-07: a trial that starts paying is #16.
  ['the trial checkbox no longer promises an activate call',
    !newSource.includes('activating it later') && newSource.includes('there is no activate endpoint')],
]
for (const [label, ok] of saleFillChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #17 takes no request body, so it is a button rather than a modal — and the refusals it would
// give are worked out on the screen so they show on the button instead of arriving as a 409.
// That mirror can drift, so the renewable statuses are read back out of the Java.
console.log('\nRenewing is a button, and it says when it would be refused')
// Comments stripped, for the checks that ask "does this CALL x" rather than "does it mention x" —
// the method's own prose explains why it deliberately does not use loadSellablePlan, and a
// substring test cannot tell that apart from calling it.
const javaRenewCode = javaRenew.split('\n')
  .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*'))
  .join('\n')
const ALL_STATUSES = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED']
// The service's allow-list, lifted from renewSubscription's own condition.
const renewableInJava = ALL_STATUSES.filter((st) =>
  new RegExp(`renewable[\\s\\S]{0,240}SubscriptionStatus\\.${st}\\b`).test(javaRenew))
const refusedInJava = ALL_STATUSES.filter((st) => !renewableInJava.includes(st))
// The CUSTOM dialog on its own, ending at whichever function follows it, so the sale form's
// four boxes below cannot answer for "this dialog has one field".

const renewChecks = [
  ['the screen has a refusal mirror at all', mirrorSource.length > 0],
  [`the Java renews exactly ACTIVE, PAST_DUE, EXPIRED (got ${renewableInJava.join(', ')})`,
    renewableInJava.join(',') === 'ACTIVE,PAST_DUE,EXPIRED'],
  [`and the screen refuses exactly the other three (${refusedInJava.join(', ')})`,
    refusedInJava.every((st) => mirrorSource.includes(st))
      && renewableInJava.every((st) => !mirrorSource.includes(`'${st}'`))],
  // autoRenew is NOT a refusal: #17 does not check it, so neither should the screen. Guarded
  // the other way round, because a mirror that refuses more than the API does is just as wrong.
  ['it does not invent an autoRenew refusal', !mirrorSource.includes('autoRenew')],
  ['and the service does not check autoRenew either',
    !javaRenewCode.includes('AUTO_RENEW_OFF')],
  // A CUSTOM cycle is NOT a refusal any more — it is a question. The mirror must not treat it as
  // one, or the button would block a renewal the API would happily do once given a date.
  ['a CUSTOM cycle is not in the refusal mirror', !mirrorSource.includes('CUSTOM')],
  ['the service asks for the date rather than refusing',
    javaRenew.includes('BILLING_PERIOD_END_REQUIRED')
      && !javaService.includes('CUSTOM_CYCLE_NOT_RENEWABLE')],
  ['it mirrors the period-not-ended refusal',
    mirrorSource.includes('new Date(s.currentPeriodEnd) > new Date()')],
  // A renewal re-commits the school to the SAME plan, so the plan has to still be current. The
  // response reports planStatus and planRetired, which makes this one predictable on the screen.
  ['it mirrors the retired-plan refusal',
    mirrorSource.includes('s.planRetired') && mirrorSource.includes("s.planStatus === 'DRAFT'")],
  ['and points at changing the plan rather than just blocking',
    /planRetired[\s\S]{0,300}change the plan instead/.test(mirrorSource)],
  ['the service refuses a plan that is no longer current',
    javaRenew.includes('PLAN_NOT_RENEWABLE')
      && javaRenew.includes('PlanStatus.RETIRED') && javaRenew.includes('PlanStatus.DRAFT')
      && javaRenew.includes('getEffectiveUntil()') && javaRenew.includes('getEffectiveFrom()')],
  ['and does not reuse the sale-time refusal for it',
    !javaRenewCode.includes('loadSellablePlan')
      && !javaRenewCode.includes('PLAN_NOT_SELLABLE')],
  ['the refusal tells the caller to change the plan',
    /PLAN_NOT_RENEWABLE[\s\S]{0,700}change-plan/.test(javaRenew)],
  // A private plan is a negotiated quote, not an invalid state.
  ['neither refuses a private plan',
    !mirrorSource.includes('publiclyAvailable')
      && !javaRenewCode.includes('PubliclyAvailable')],
  // A dialog exists now, but only for CUSTOM: an ordinary renewal has nothing to fill in, so it
  // must still go straight out rather than opening a form with nothing in it.
  ['an ordinary renewal opens no dialog',
    /else renew\(\)/.test(subsSourceFull) && !/setRenewingCustom\(true\)\s*\n\s*renew\(/.test(subsSourceFull)],
  ['the mirror drives the label, not a disabled button',
    subsSourceFull.includes("{renewRefusal ? 'Cannot renew yet'")],
  ['the reason is shown rather than only blocking',
    subsSourceFull.includes('{renewRefusal') && subsSourceFull.includes('Cannot renew yet')],
  // The one field #17 ever asks for, and only for the one cycle that needs it.
  ['a CUSTOM cycle gets asked for the end date',
    subsSourceFull.includes('function renewNeedsEndDate')
      && /renewNeedsEndDate[\s\S]{0,120}billingCycle === 'CUSTOM'/.test(subsSourceFull)],
  ['and only a CUSTOM cycle opens the dialog',
    subsSourceFull.includes('if (renewNeedsEndDate(subscription)) setRenewingCustom(true)')
      && subsSourceFull.includes('else renew()')],
  ['the dialog asks for nothing but the date',
    (renewDialogSource.match(/<Field/g) || []).length === 1
      && (renewDialogSource.match(/<Input/g) || []).length === 1
      && renewDialogSource.includes('type="date"')],
  // No date means no body at all — buildCall omits the body and the Content-Type when it is
  // undefined, which is what the endpoint expects for the four derivable cycles.
  ['an ordinary renewal still sends no body',
    subsSourceFull.includes('body: endDate ? { currentPeriodEnd: endOfDay(endDate) } : undefined')],
  ['the picker will not offer a day before the period starts',
    subsSourceFull.includes('min={startsOn || undefined}')],
  ['and a too-early date is flagged, still sendable',
    subsSourceFull.includes('const tooEarly =') && subsSourceFull.includes('endDate <= startsOn')
      && subsSourceFull.includes('{tooEarly ? (')],
  ['the dialog says a renewal is not a renegotiation',
    subsSourceFull.includes('a renewal is not a renegotiation')],
  ['the endpoint is tagged on the screen',
    subsSourceFull.includes('id="renew-subscription"')],
  // The two things easiest to assume the wrong way round about a renewal.
  ['it says no money moves and no invoice is raised',
    subsSourceFull.includes('Renewing takes no money and raises no invoice')],
  ['it says a second row is written',
    /second row<\/strong>/.test(subsSourceFull)],
  ['and that warning is hidden when renewing is refused anyway',
    subsSourceFull.includes('{renewRefusal ? null : (')],
  // #16 has been built since this banner was written.
  ['the trial banner no longer calls #16 unbuilt',
    !subsSourceFull.includes('not built yet')],
]
for (const [label, ok] of renewChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// The sale form now sells the CYCLE too, not just the plan. #13 takes billingCycle, absent
// meaning the plan's own — so the box is filled from the plan and editable, and everything about
// the period follows the box rather than the plan.
console.log('\nThe sale form sells the cycle, and the period follows it')
const cycleChecks = [
  ['the form offers a cycle, filled from the plan',
    newSource.includes('label="Billing cycle"')
      && /const choosePlan[\s\S]{0,900}setCycle\(plan \? plan\.billingCycle : ''\)/
        .test(newSource)],
  // Two separate facts rather than one wide window between them: the component has a cycle
  // select, and it is driven by the shared BILLING_CYCLES list so a value added to the enum
  // cannot be missing from only this form.
  ['every cycle the model has is offered',
    (newSource.match(/BILLING_CYCLES\.map/g) || []).length === 1
      && newSource.includes('label="Billing cycle"')],
  ['and that list matches the model\'s enum',
    (() => {
      const inJs = (subsSourceFull.match(/const BILLING_CYCLES = \[([^\]]+)\]/) || [])[1]
      const inJava = readFileSync(
        '../backend/src/main/java/com/orbitastra/backend/models/plans/enums/BillingCycle.java',
        'utf8').match(/^\s+([A-Z_]{4,}),?$/gm)?.map((l) => l.trim().replace(',', ''))
      return Boolean(inJs) && Boolean(inJava)
        && inJava.every((v) => inJs.includes(`'${v}'`))
        && inJava.length === (inJs.match(/'/g) || []).length / 2
    })()],
  // The whole point: the period follows the cycle being SOLD, not the plan's listed one.
  ['the period follows the cycle being sold, not the plan\'s',
    newSource.includes("const soldCycle = cycle || chosen?.billingCycle || ''")
      && newSource.includes("const needsPeriodEnd = soldCycle === 'CUSTOM'")
      && newSource.includes('const cycleDays = DAYS_PER_CYCLE[soldCycle]')],
  ['the end date is editable on every cycle',
    newSource.includes('value={periodEnd}') && !/readOnly/.test(newSource)],
  ['and the derived date is named in the hint instead',
    newSource.includes('the API derives')],
  ['the start date defaults to today and can be changed',
    /label="Period starts on"[\s\S]{0,600}value=\{startDay \|\| todayInZone\(timeZone\)\}/
      .test(newSource)],
  ['changing the cycle clears a date typed against the old one',
    /setCycle\(event\.target\.value\)[\s\S]{0,300}setPeriodEnd\(''\)/.test(newSource)],
  // Sent only when it differs, so an ordinary sale does not restate what the plan already says.
  ['the cycle is sent only when it differs from the plan',
    newSource.includes("if (cycle && chosen && cycle !== chosen.billingCycle) out.billingCycle = cycle")],
  ['selling off-cadence is called out before the sale goes',
    newSource.includes('This is not the cadence the plan is listed on')],
  // The service must read the request's cycle, not the plan's, or the form is lying.
  ['the service bills on the requested cycle',
    javaService.includes('BillingCycle billingCycle = request.billingCycle() == null')
      && javaService.includes('.billingCycle(billingCycle)')],
  ['and derives the period from it, not from the plan',
    /calculateSubscriptionPeriodEnd\(request\.currentPeriodEnd\(\),\s*\n?\s*periodStart,\s*billingCycle,/
      .test(javaService)],
]
for (const [label, ok] of cycleChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// A CUSTOM cycle has no length, so the API cannot derive a period end and refuses the sale
// without one. The form has to ask, or the only way to find out is a 400 with a filled-in form.
//
// The form also says what period a sale WOULD produce, which means it mirrors the service's day
// counts — so this reads those numbers back out of the Java and fails if the two ever disagree.
console.log('\nA CUSTOM cycle is asked for its end date')
const cycleDays = Object.fromEntries([...subsSourceFull.matchAll(
  /(MONTHLY|QUARTERLY|HALF_YEARLY|YEARLY):\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]))
const javaDays = Object.fromEntries([...javaService.matchAll(
  /case (MONTHLY|QUARTERLY|HALF_YEARLY|YEARLY) -> (\d+);/g)].map((m) => [m[1], Number(m[2])]))

const customChecks = [
  // Scoped to the sale form: ChangePlan asks the same question and used to answer it with the
  // same expression, which is why a file-wide match kept passing for the wrong component.
  ['the form asks for an end date, and only for CUSTOM',
    newSource.includes("const needsPeriodEnd = soldCycle === 'CUSTOM'")
      && /\{needsPeriodEnd \? \(/.test(newSource)],
  // Matched as one clause of the button's guard rather than as the whole expression, so adding
  // another reason to refuse the sale does not read as removing this one.
  // Both still WORKED OUT and shown; neither blocks the send, so both refusals are testable.
  ['it says an end date is needed without blocking the sale',
    subsSourceFull.includes("'Set the end date first'")],
  ['and flags a ceiling of nothing the same way',
    subsSourceFull.includes('zeroCeiling') && subsSourceFull.includes('{zeroCeiling ? (')],
  ['the chosen day is sent as the end of it', subsSourceFull.includes('endOfDay(periodEnd)')],
  // Whatever is typed is sent, on any cycle: the API takes an explicit end as an override on the
  // four fixed cadences, so this tool must be able to make that request.
  ['whatever is typed is sent, on any cycle',
    (subsSourceFull.match(/if \(periodEnd\) out\.currentPeriodEnd/g) || []).length === 2
      && !subsSourceFull.includes('if (needsPeriodEnd) out.currentPeriodEnd')],
  // The mirror, checked against the source it mirrors.
  ['the form found four cycle lengths', Object.keys(cycleDays).length === 4],
  ['the service still states the same four', Object.keys(javaDays).length === 4],
  ['and they agree', JSON.stringify(cycleDays) === JSON.stringify(javaDays)],
  // CUSTOM must be absent from the mirror, or the form would derive a length it does not have.
  ['CUSTOM has no length in either', !('CUSTOM' in cycleDays) && !('CUSTOM' in javaDays)],
]
for (const [label, ok] of customChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nAn edit sends only what moved')
const STORED_SUB = {
  subscriptionNo: 'SUB/2026/09/000001', planCode: 'PREMIUM', planVersion: 1,
  status: 'ACTIVE', billingCycle: 'YEARLY',
  currentPeriodStart: '2026-04-01T00:00:00Z', currentPeriodEnd: '2027-03-31T23:59:59Z',
  // Left on the fixture on purpose: the endpoint cannot edit these, so they have to survive a
  // round through storedForm/patchBody untouched rather than merely be missing from the test.
  autoRenew: true, contractedPrice: 49999.0, currencyCode: 'INR',
  billingCustomerReference: 'cus_Qx7B2mR9', maxStudentsOverride: 2500, maxUsersOverride: 300,
  reasonForChanges: 'Renegotiated at renewal.',
}
const baseline = storedForm(STORED_SUB)
const edited = (changes) => patchBody({ ...baseline, reason: '', ...changes }, baseline)
// Key order is not part of a JSON body's meaning, so it must not be part of the comparison —
// expecting the same fields in a different order would fail for a reason nobody cares about.
const sorted = (value) => (value === null || typeof value !== 'object' || Array.isArray(value)
  ? value
  : Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])))
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))

const editCases = [
  ['nothing touched sends nothing', same(edited({}), {})],
  // The reason explains an edit; alone it is not one, and sending it alone would be a 400.
  ['a reason alone sends nothing', same(edited({ reason: 'because' }), {})],
  ['a reason rides along with a real change',
    same(edited({ autoRenew: false, reason: 'because' }), { autoRenew: false, reason: 'because' })],
  ['one field sends one field', same(edited({ autoRenew: false }), { autoRenew: false })],
  // THE TWO CASES THAT WERE BROKEN. The screen showed "that period runs backwards" for a
  // perfectly good derived end, and sent no end at all when moving to CUSTOM.
  //
  // On a fixed cadence the API derives the end, so the body must NOT carry one — sending one
  // would override a date the cadence already decides.
  ['a cadence and start change sends no end on a fixed cycle',
    same(edited({ billingCycle: 'QUARTERLY', currentPeriodStart: '2026-11-20', reason: 'r' }),
      { billingCycle: 'QUARTERLY', currentPeriodStart: '2026-11-20T00:00:00Z', reason: 'r' })],
  ['and a start change alone sends only the start',
    same(edited({ currentPeriodStart: '2026-11-20', reason: 'r' }),
      { currentPeriodStart: '2026-11-20T00:00:00Z', reason: 'r' })],
  // Moving to CUSTOM requires the end on the same request, so the unchanged box value goes with
  // it. Without this the API answers 400 BILLING_PERIOD_END_REQUIRED for changing nothing.
  ['moving to CUSTOM carries the end even unchanged',
    same(edited({ billingCycle: 'CUSTOM', reason: 'r' }),
      { billingCycle: 'CUSTOM', currentPeriodEnd: '2027-03-31T23:59:59Z', reason: 'r' })],
  ['moving to CUSTOM with a new start carries it too',
    same(edited({ billingCycle: 'CUSTOM', currentPeriodStart: '2026-11-20', reason: 'r' }),
      { billingCycle: 'CUSTOM', currentPeriodStart: '2026-11-20T00:00:00Z',
        currentPeriodEnd: '2027-03-31T23:59:59Z', reason: 'r' })],
  // Already CUSTOM: the end is an agreed date the API keeps, so an unchanged one stays absent.
  ['a start change on an existing CUSTOM sends no end',
    (() => {
      const custom = storedForm({ ...STORED_SUB, billingCycle: 'CUSTOM' })
      return same(patchBody({ ...custom, currentPeriodStart: '2026-11-20', reason: 'r' }, custom),
        { currentPeriodStart: '2026-11-20T00:00:00Z', reason: 'r' })
    })()],
  ['and a changed end on an existing CUSTOM does send it',
    (() => {
      const custom = storedForm({ ...STORED_SUB, billingCycle: 'CUSTOM' })
      return same(patchBody({ ...custom, currentPeriodEnd: '2027-06-30', reason: 'r' }, custom),
        { currentPeriodEnd: '2027-06-30T23:59:59Z', reason: 'r' })
    })()],
  // The money and the plan are #25, #26 and #16. Nothing in the form can reach them, so nothing
  // in the body can either — a box that reappeared by accident would show up here.
  ['no edit can reach the price, the currency, the reference or the plan',
    ['contractedPrice', 'currencyCode', 'billingCustomerReference', 'plan'].every((field) =>
      !Object.keys(edited({ status: 'SUSPENDED', billingCycle: 'MONTHLY', autoRenew: false,
        currentPeriodStart: '2026-05-01', currentPeriodEnd: '2027-05-01',
        maxStudentsOverride: '9', maxUsersOverride: '9' })).includes(field))],
  ['and the form has no box for any of them',
    ['contractedPrice', 'currencyCode', 'billingCustomerReference'].every((field) =>
      !baseline[field] && !Object.keys(baseline).includes(field))],
  // The period dates are @NotNull on the model: an emptied box is an unfinished one, not a
  // request to clear them, and sending "" would be a 400.
  ['emptying a period date sends nothing', same(edited({ currentPeriodEnd: '' }), {})],
  // A picked day, not an instant: the box is a calendar, and the day it gives is widened to the
  // whole of it — the start from its first second, the end to its last.
  ['a picked end day is sent as the END of that day',
    same(edited({ currentPeriodEnd: '2027-12-31' }),
         { currentPeriodEnd: '2027-12-31T23:59:59Z' })],
  ['a picked start day is sent as the start of it',
    same(edited({ currentPeriodStart: '2026-05-01' }),
         { currentPeriodStart: '2026-05-01T00:00:00Z' })],
  ['an untouched date sends nothing, whatever time it is stored at',
    same(edited({}), {}) && storedForm({ ...STORED_SUB,
      currentPeriodEnd: '2027-03-31T07:29:29.533Z' }).currentPeriodEnd === '2027-03-31'],
  // The overrides are flat, and each goes on its own — so raising one leaves the other alone.
  ['changing one override sends only that one',
    same(edited({ maxStudentsOverride: '4000' }), { maxStudentsOverride: 4000 })],
  // Emptying a box is how an override is removed, and the API spells that 0: an omitted field
  // and an explicit null are the same value to Jackson, so zero carries the removal.
  ['emptying one override sends 0 for it, and nothing for the other',
    same(edited({ maxStudentsOverride: '' }), { maxStudentsOverride: 0 })],
  ['both at once send two fields, not a block',
    same(edited({ maxStudentsOverride: '200', maxUsersOverride: '400' }),
         { maxStudentsOverride: 200, maxUsersOverride: 400 })],
  // Nothing should reconstruct the shape that was flattened away.
  ['no edit sends a limitOverrides block any more',
    !Object.keys(edited({ maxStudentsOverride: '1', maxUsersOverride: '2' })).includes('limitOverrides')],
  // The reason is stored by the API as reasonForChanges, but it is not itself a change: alone it
  // would be a 400, and on a no-op edit there is nothing to explain.
  ['a reason alone is never sent', same(edited({ reason: 'because' }), {})],
  ['no edit can send a cancellation any more',
    ['cancellation', 'cancelledAt', 'cancellationReason'].every((field) =>
      !Object.keys(edited({ status: 'CANCELLED', autoRenew: false })).includes(field))],
  ['several fields at once go together',
    same(edited({ status: 'PAST_DUE', autoRenew: false, billingCycle: 'MONTHLY' }),
         { status: 'PAST_DUE', autoRenew: false, billingCycle: 'MONTHLY' })],
  // What the button counts, and what the preview lists.
  ['the reason is not counted as a change',
    changedFields({ autoRenew: false, reason: 'because' }).length === 1],
  // Nothing here may reach the three fields the endpoint refuses to edit.
  ['no edit can reach subscriptionNo, current or schoolId',
    ['subscriptionNo', 'current', 'schoolId'].every((field) => !Object.keys(
      edited({ status: 'SUSPENDED', autoRenew: false, billingCycle: 'MONTHLY',
               maxStudentsOverride: '9', maxUsersOverride: '9',
               currentPeriodStart: '2026-05-01',
               currentPeriodEnd: '2027-05-01' })).includes(field))],
]
for (const [label, ok] of editCases) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nA sale can take the school live, and the screen says so')
const subsSource = readFileSync('src/pages/platform/plans/Subscriptions.jsx', 'utf8')
const saleChecks = [
  ['the create response is handed back, not dropped', subsSource.includes('await onCreated(result.bodyJson)')],
  ['its nextStep is kept', subsSource.includes('nextStep: created?.nextStep')],
  // Whether the sale activated the school depends on setup this screen cannot see, so the status
  // has to be the server's answer.
  ['the school status is re-read, not assumed', subsSource.includes("call('get-school'")],
  ['the note distinguishes live from still-provisioning',
    subsSource.includes("aftermath.status === 'ACTIVE'") && subsSource.includes("aftermath.status === 'PROVISIONING'")],
  // The note is about one sale; carrying it to the next school would be a lie about that school.
  ['and it is cleared when another school is picked',
    /onChange=\{\([^)]*\) => \{[\s\S]{0,200}setAftermath\(null\)/.test(subsSource)],
]
for (const [label, ok] of saleChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe profile also reads the subscription')
const profileSource = readFileSync('src/pages/school/core/Profile.jsx', 'utf8')
const bottomChecks = [
  ['it reads the subscription as well', profileSource.includes("call('get-my-subscription'")],
  // Serially would double the time to first paint for no reason: neither read needs the other.
  ['both reads go out in parallel', profileSource.includes('Promise.all')],
  ['and it is a summary, not a second copy',
    profileSource.includes("screenPath('school', 'plans', 'subscription')")
      // The feature access belong to the subscription screen; repeating them here is two screens
      // to keep in step for one answer.
      && !profileSource.includes("'get-feature-access'")],
  // A school with no subscription is a normal state, not a failed read.
  ['no subscription is an answer, not an error',
    profileSource.includes("=== 'SUBSCRIPTION_NOT_FOUND'")],
]
for (const [label, ok] of bottomChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nPrivate is not unsellable')
const sell = [
  ['on the public list: nothing to say',
    sellability({ status: 'ACTIVE', publiclyAvailable: true }).canSell === true
      && sellability({ status: 'ACTIVE', publiclyAvailable: true }).label === null],
  // The one this fixes: it used to read "not sellable today".
  ['off the list: sellable, and called a quote',
    sellability({ status: 'ACTIVE', publiclyAvailable: false }).canSell === true
      && /quote only/.test(sellability({ status: 'ACTIVE', publiclyAvailable: false }).label)],
  ['a draft: genuinely refused',
    sellability({ status: 'DRAFT', publiclyAvailable: true }).canSell === false],
  ['retired: genuinely refused',
    sellability({ status: 'RETIRED', publiclyAvailable: true }).canSell === false],
  ['before its window: refused, with the date',
    sellability({ status: 'ACTIVE', publiclyAvailable: true, effectiveFrom: '2030-01-01T00:00:00Z' })
      .label.includes('2030-01-01')],
  ['after its window: refused, with the date',
    sellability({ status: 'ACTIVE', publiclyAvailable: true, effectiveUntil: '2020-01-01T00:00:00Z' })
      .label.includes('2020-01-01')],
  // The dialog must not go back to reading the flag it cannot trust.
  ['the dialog no longer labels from `sellable`',
    !readFileSync('src/pages/platform/plans/Subscriptions.jsx', 'utf8')
      .includes("one.sellable ? '' :")],
]
for (const [label, ok] of sell) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe top bar')
const platform = at('/platform-core/schools')
const school = at('/school-core/profile')
const barChecks = [
  // Labelled "School", not "Acting as": the latter is our word for it, not one anybody reads
  // off a screen and understands.
  ['the picker is offered on the school surface', school.includes('picker-trigger')],
  ['it is labelled with a school word, not jargon',
    school.includes('>School<') && !school.includes('Acting as')],
  ['and it is absent on the platform surface', !platform.includes('picker-trigger')],
  // The platform's subscription screen keeps its own picker: there the school is an argument to
  // the call, not a mode, so removing it would break the screen.
  ['the platform subscription screen keeps its own picker',
    at('/platform-plans/subscriptions').includes('picker-trigger')],
  // The header search searched nothing. The two screens that do have one keep it next to the
  // list it filters.
  ['the header has no dead search box', !platform.includes('Search endpoints')],
  ['but the lists that filter still have theirs',
    platform.includes('Search name or subdomain')
      && at('/platform-plans/catalogue').includes('Search name or code')],
]
for (const [label, ok] of barChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

// #28 IS ON THE SCREEN, AND SO IS EVERY REFUSAL IT CAN GIVE. This is a testing tool, so a
// filter that would be rejected has to be reachable: `size` offers 101 and 0 (both refused, not
// clamped), and the sort list carries a field the API's allow-list does not.
console.log('\nThe subscription history (#28) is wired to the screen')
// From the feature's own constants, not from the function: HISTORY_SORTS and HISTORY_STATUSES
// sit above it, and a slice starting at the function misses the very lists being asserted on.
const historyStart = subsSourceFull.indexOf('const HISTORY_SORTS')
// ...to the function that follows the component. Measured from the component, not from the
// constants: the first `function` after the constants is the component itself.
const historyFn = subsSourceFull.indexOf('function SubscriptionHistory(')
const historyEnd = Math.min(...[...subsSourceFull.matchAll(/^function \w+\(/gm)]
  .map((m) => m.index).filter((i) => i > historyFn).concat([subsSourceFull.length]))
const history = subsSourceFull.slice(historyStart, historyEnd)
const { findEndpoint: lookupEndpoint } = await import('./src/config/endpoints.js')
const e28 = lookupEndpoint('list-school-subscriptions')
const historyChecks = [
  ['the endpoint is in the catalogue, as a GET with the school in the path',
    Boolean(e28) && e28.method === 'GET'
      && e28.path === '/platform/schools/{id}/subscriptions'],
  ['a screen calls it', history.includes("call('list-school-subscriptions'")],
  ['it is mounted on the subscriptions page',
    subsSourceFull.includes('<SubscriptionHistory schoolId={schoolId} />')],
  // Shown even when the school has no current subscription: a cancelled row is exactly what
  // somebody comes here to find, and #27 answering 404 says nothing about the history.
  ['and mounted outside the has-a-subscription branch',
    subsSourceFull.indexOf('<SubscriptionHistory') > subsSourceFull.indexOf('<RenewCustomPeriod')],
  ['the tag shows the URL it will really send, filters included',
    /<EndpointTag[\s\S]{0,200}id="list-school-subscriptions"[\s\S]{0,200}query=\{query\}/
      .test(history)],
  // The query is built at render, so the tag tracks the filters as they change.
  ['the query is built at render, not inside the call',
    /const query = useMemo\(\(\) => \{/.test(history)
      && history.indexOf('const query = useMemo') < history.indexOf("call('list-school-subscriptions'")],
  ['an empty filter box sends nothing rather than an empty parameter',
    history.includes('if (planCode.trim()) out.planCode = planCode.trim()')],
  // Every filter the API supports, and no filter it does not.
  [(() => {
    const supported = ['status', 'billingCycle', 'planCode', 'planVersion', 'autoRenew',
      'current', 'startDateFrom', 'startDateTo', 'endDateFrom', 'endDateTo', 'page', 'size',
      'sort']
    const absent = supported.filter((f) => !history.includes('out.' + f)
      && !new RegExp('\\{ *' + f + '[,} ]').test(history))
    return `every filter the API takes is on the screen${absent.length ? ': missing ' + absent.join(', ') : ''}`
  })(), (() => {
    const supported = ['status', 'billingCycle', 'planCode', 'planVersion', 'autoRenew',
      'current', 'startDateFrom', 'startDateTo', 'endDateFrom', 'endDateTo', 'page', 'size',
      'sort']
    return supported.every((f) => history.includes('out.' + f)
      || new RegExp('\\{ *' + f + '[,} ]').test(history))
  })()],
  // There is no `trial` field on the document, so there must be no `trial` filter either — the
  // status row carries TRIAL and that is the whole answer.
  ['there is no invented trial filter',
    !history.includes('out.trial') && history.includes("'TRIAL'")],
  ['the refusals are reachable: a size over the cap and a sort off the allow-list',
    history.includes("'101'") && history.includes("'contractedPrice,desc'")],
  ['nothing in it is disabled',
    !/disabled=|readOnly/.test(history)],
  // periodEnded is computed by the API precisely because status cannot be trusted alone.
  ['a row shows current and periodEnded, not just the status',
    history.includes('row.current') && history.includes('row.periodEnded')
      && history.includes('row.status')],
  ['a row whose plan was deleted says so rather than showing a blank',
    history.includes('row.planCode === null')],
  ['an empty page reads as "never had one", not as an error',
    history.includes('never had one')],
  ['the catalogue entry documents every refusal the endpoint gives',
    ['INVALID_PAGE', 'INVALID_PAGE_SIZE', 'INVALID_SORT_FIELD', 'INVALID_SORT_DIRECTION',
      'INVALID_DATE_RANGE', 'SCHOOL_NOT_FOUND']
      .every((code) => e28.errors.some((e) => e.code === code))],
]
for (const [label, ok] of historyChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe audit trail (#29) is wired to the screen')
// From the feature's own constants down to the function AFTER the component — measured from the
// component itself, because the first `function` below the constants is the component.
const trailStart = subsSourceFull.indexOf('const TRAIL_SORTS')
const trailFn = subsSourceFull.indexOf('function SubscriptionTrail(')
const trailEnd = Math.min(...[...subsSourceFull.matchAll(/^function \w+\(/gm)]
  .map((m) => m.index).filter((i) => i > trailFn).concat([subsSourceFull.length]))
const trail = subsSourceFull.slice(trailStart, trailEnd)
const e29 = lookupEndpoint('get-subscription-history')
const datesLib = readFileSync('src/lib/dates.js', 'utf8')
const trailChecks = [
  ['the endpoint is in the catalogue, as a GET with both path parts',
    Boolean(e29) && e29.method === 'GET'
      && e29.path === '/platform/schools/{id}/subscriptions/{subscriptionNo}/history'],
  ['a screen calls it', trail.includes("call('get-subscription-history'")],
  ['it is mounted on the subscriptions page',
    subsSourceFull.includes('<SubscriptionTrail schoolId={schoolId} />')],
  // Beside #28 and outside the has-a-subscription branch: a cancelled subscription's trail is
  // exactly what somebody comes here for, and #27 answering 404 says nothing about it.
  ['and mounted outside the has-a-subscription branch',
    subsSourceFull.indexOf('<SubscriptionTrail') > subsSourceFull.indexOf('<RenewCustomPeriod')],
  ['it names the subscription in the path, not just the school',
    /<EndpointTag[\s\S]{0,300}id="get-subscription-history"[\s\S]{0,300}subscriptionNo: subject/
      .test(trail)],
  ['the tag shows the URL it will really send, filters included',
    /<EndpointTag[\s\S]{0,300}id="get-subscription-history"[\s\S]{0,300}query=\{query\}/
      .test(trail)],
  ['the query is built at render, not inside the call',
    /const query = useMemo\(\(\) => \{/.test(trail)
      && trail.indexOf('const query = useMemo') < trail.indexOf("call('get-subscription-history'")],
  ['an empty filter box sends nothing rather than an empty parameter',
    trail.includes('if (reason.trim()) out.reason = reason.trim()')],
  // Every filter the API supports, and no filter it does not.
  [(() => {
    const supported = ['eventType', 'status', 'previousStatus', 'source', 'performedByDocsId',
      'sourceEventId', 'reason', 'effectiveFrom', 'effectiveTo', 'recordedFrom', 'recordedTo',
      'page', 'size', 'sort']
    const absent = supported.filter((f) => !trail.includes('out.' + f)
      && !new RegExp('\\{ *' + f + '[,} ]').test(trail))
    return `every filter the API takes is on the screen${absent.length ? ': missing ' + absent.join(', ') : ''}`
  })(), (() => {
    const supported = ['eventType', 'status', 'previousStatus', 'source', 'performedByDocsId',
      'sourceEventId', 'reason', 'effectiveFrom', 'effectiveTo', 'recordedFrom', 'recordedTo',
      'page', 'size', 'sort']
    return supported.every((f) => trail.includes('out.' + f)
      || new RegExp('\\{ *' + f + '[,} ]').test(trail))
  })()],
  // There is no plan-code filter on #29: a row stores TWO plan links, so the filter would have
  // to guess whether the caller means moved-off or moved-to.
  ['no plan-code filter is invented, unlike #28',
    !trail.includes('out.planCode')],
  // The two dates are different questions and both windows must be present and named apart.
  ['both date windows are on the screen, named after what they mean',
    trail.includes('out.effectiveFrom') && trail.includes('out.recordedFrom')
      && trail.includes('Took effect from') && trail.includes('Recorded from')],
  ['a row shows BOTH dates, because they are not the same date',
    trail.includes('row.effectiveAt') && trail.includes('row.recordedAt')],
  // Both ends of a transition, which no single filter can express.
  ['both ends of a transition are filterable',
    trail.includes('out.status') && trail.includes('out.previousStatus')
      && trail.includes('Moved TO this status') && trail.includes('Moved FROM this status')],
  ['every event type the enum holds is on the screen',
    ['CREATED', 'TRIAL_STARTED', 'ACTIVATED', 'PLAN_CHANGED', 'TERMS_CHANGED', 'RENEWED',
      'PAYMENT_PAST_DUE', 'SUSPENDED', 'RESUMED', 'CANCELLED', 'EXPIRED']
      .every((one) => trail.includes(`'${one}'`))],
  // A subscription number cannot go in a URL, so the two forms that work must both be offered.
  ['the path segment offers `current` and takes a pasted id',
    trail.includes("useState('current')") && /subscriptionId from the list above/.test(trail)],
  ['the two 404s are reachable from the screen',
    trail.includes("'SUB-nonsense'") && trail.includes("'6aa10000000000000000beef'")],
  ['the refusals are reachable: a size over the cap and a sort off the allow-list',
    trail.includes("'101'") && trail.includes("'reason,desc'")],
  ['nothing in it is disabled', !/disabled=|readOnly/.test(trail)],
  // The honest state of two filters that will always come back empty.
  ['the two filters that match nothing today say so rather than being hidden',
    trail.includes('out.performedByDocsId') && trail.includes('out.sourceEventId')
      && /nothing populates performedByDocsId yet/.test(trail)],
  ['a row says who is not recorded rather than showing a blank',
    /not recorded/.test(trail) && trail.includes('row.performedByDocsId')],
  ['a row whose plan was deleted says so rather than showing a blank',
    trail.includes('row.previousPlanCode === null')],
  ['a row with no reason says so rather than showing empty quotes',
    trail.includes('no reason was given')],
  ['an empty page reads as "nothing has happened", not as an error',
    trail.includes('Nothing has happened to this subscription yet')],
  ['the catalogue entry documents every refusal the endpoint gives',
    ['INVALID_PAGE', 'INVALID_PAGE_SIZE', 'INVALID_SORT_FIELD', 'INVALID_SORT_DIRECTION',
      'INVALID_DATE_RANGE', 'SCHOOL_NOT_FOUND', 'SUBSCRIPTION_NOT_FOUND']
      .every((code) => e29.errors.some((e) => e.code === code))],
  ['the catalogue offers every query parameter the API takes',
    ['page', 'size', 'sort', 'eventType', 'status', 'previousStatus', 'source',
      'performedByDocsId', 'sourceEventId', 'reason', 'effectiveFrom', 'effectiveTo',
      'recordedFrom', 'recordedTo']
      .every((key) => e29.queryParams.some((q) => q.key === key))],
  ['and names both path parameters',
    ['id', 'subscriptionNo'].every((n) => e29.pathParams.some((p) => p.name === n))],
]
for (const [label, ok] of trailChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe platform-wide list (#30) is wired to the screen')
// Its own file, so the whole source is the slice — no boundary hunting needed.
const allSubs = readFileSync('src/pages/platform/plans/AllSubscriptions.jsx', 'utf8')
const screensSource = readFileSync('src/screens.js', 'utf8')
const moduleNavSource = readFileSync('src/components/ModuleNav.jsx', 'utf8')
const e30 = lookupEndpoint('list-all-subscriptions')
const allChecks = [
  ['the endpoint is in the catalogue, as a GET with no school in the path',
    Boolean(e30) && e30.method === 'GET' && e30.path === '/platform/subscriptions'
      && e30.pathParams.length === 0],
  ['a screen calls it', allSubs.includes("call('list-all-subscriptions'")],
  // A screen of its own: Subscriptions.jsx is school-scoped and opens with a School picker, and
  // #30 has no school at all.
  ['it is a screen of its own, not a card on the school-scoped page',
    screensSource.includes('screen: AllSubscriptions')
      && screensSource.includes("id: 'all-subscriptions'")
      && !subsSourceFull.includes('list-all-subscriptions')],
  ['and it is reachable from the navigation',
    /label: 'All subscriptions'/.test(screensSource)],
  ['it takes no school, so it asks for none',
    !/SchoolPicker/.test(allSubs) && !/schoolId:/.test(allSubs)],
  ['the tag shows the URL it will really send, filters included',
    /<EndpointTag[\s\S]{0,200}id="list-all-subscriptions"[\s\S]{0,200}query=\{query\}/
      .test(allSubs)],
  ['the query is built at render, not inside the call',
    /const query = useMemo\(\(\) => \{/.test(allSubs)
      && allSubs.indexOf('const query = useMemo') < allSubs.indexOf("call('list-all-subscriptions'")],
  ['an empty filter box sends nothing rather than an empty parameter',
    allSubs.includes('if (planCode.trim()) out.planCode = planCode.trim()')],
  [(() => {
    const supported = ['status', 'billingCycle', 'planCode', 'planVersion', 'autoRenew',
      'current', 'startDateFrom', 'startDateTo', 'endDateFrom', 'endDateTo', 'page', 'size',
      'sort']
    const absent = supported.filter((f) => !allSubs.includes('out.' + f)
      && !new RegExp('\\{ *' + f + '[,} ]').test(allSubs))
    return `every filter the API takes is on the screen${absent.length ? ': missing ' + absent.join(', ') : ''}`
  })(), (() => {
    const supported = ['status', 'billingCycle', 'planCode', 'planVersion', 'autoRenew',
      'current', 'startDateFrom', 'startDateTo', 'endDateFrom', 'endDateTo', 'page', 'size',
      'sort']
    return supported.every((f) => allSubs.includes('out.' + f)
      || new RegExp('\\{ *' + f + '[,} ]').test(allSubs))
  })()],
  // There is no schoolId filter on #30: naming one school IS #28.
  ['no schoolId filter is invented — that is #28',
    !allSubs.includes('out.schoolId')],
  ['there is no invented trial filter',
    !allSubs.includes('out.trial') && allSubs.includes("'TRIAL'")],
  // Rows are periods, not schools, and the screen must not quietly narrow.
  ['current=true is offered as a filter, not applied by default',
    allSubs.includes("out.current = current") && allSubs.includes("useState('')")
      && !/const \[current, setCurrent\] = useState\('true'\)/.test(allSubs)],
  ['the screen says rows are periods rather than schools',
    /billing periods, not schools/.test(allSubs)],
  // The refusal that separates #30 from #28.
  ['the sort list carries subscriptionNo, which this endpoint refuses and #28 allows',
    allSubs.includes("'subscriptionNo,asc'")],
  ['and the catalogue says why it is refused, and what the tiebreaker is instead',
    /generated \*\*per school\*\*/.test(e30.docs)
      && /neither unique nor a meaningful order/.test(e30.docs)
      && /tiebreaker is the \*\*row id\*\*/.test(e30.docs)],
  ['the refusals are reachable: a size over the cap and a sort off the allow-list',
    allSubs.includes("'101'") && allSubs.includes("'schoolName,asc'")],
  ['nothing in it is disabled', !/disabled=|readOnly/.test(allSubs)],
  // Every row must name its school, which is the whole difference from #28's row.
  ['a row names the school: name, subdomain and id',
    allSubs.includes('row.schoolName') && allSubs.includes('row.subdomain')
      && allSubs.includes('row.schoolId')],
  ['a row shows the SCHOOL\'s status as well as the subscription\'s',
    allSubs.includes('row.schoolStatus') && allSubs.includes('row.status')],
  ['a row shows current and periodEnded, not just the status',
    allSubs.includes('row.current') && allSubs.includes('row.periodEnded')],
  ['a row whose school was deleted says so rather than showing a blank',
    /the school document has gone/.test(allSubs)],
  ['a row whose plan was deleted says so too',
    allSubs.includes('row.planCode === null')],
  ['dates go through the readable helper, not raw',
    allSubs.includes('readableDateTime(row.currentPeriodStart)')
      && !/\{row\.currentPeriodEnd\}/.test(allSubs)],
  ['an empty page reads as "nobody has one", not as an error',
    /No school on the platform has one yet/.test(allSubs)],
  // Corrupt date values: the screen must name the cause rather than blame itself. The ten rows
  // that prompted this were repaired on 2026-09-09, so the panel is dormant — but the failure
  // mode is silent and one bad mongosh insert brings it back, so the diagnostic stays guarded.
  ['a 500 from the corrupt rows is explained, not shown as INTERNAL_ERROR',
    allSubs.includes('problem?.status === 500') && /not the endpoint/.test(allSubs)
      && /\$type: 'object'/.test(allSubs)],
  ['and there is a one-click way past it',
    allSubs.includes('Step around them')
      && /CORRUPT_ROW_WORKAROUND = '2099-01-01'/.test(allSubs)],
  ['the catalogue entry documents every refusal the endpoint gives',
    ['INVALID_PAGE', 'INVALID_PAGE_SIZE', 'INVALID_SORT_FIELD', 'INVALID_SORT_DIRECTION',
      'INVALID_DATE_RANGE'].every((code) => e30.errors.some((e) => e.code === code))],
  // No school is looked up, so there is nothing to 404 on.
  ['and documents that there is no 404',
    !e30.errors.some((e) => e.status === 404)],
  ['the catalogue offers every query parameter the API takes',
    ['page', 'size', 'sort', 'status', 'billingCycle', 'planCode', 'planVersion', 'autoRenew',
      'current', 'startDateFrom', 'startDateTo', 'endDateFrom', 'endDateTo']
      .every((key) => e30.queryParams.some((q) => q.key === key))],
]
for (const [label, ok] of allChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe platform controller was rebased without moving a URL')
const controller = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/controllers/plans/PlatformSubscriptionController.java',
  'utf8')
// #30 has no school in its URL, so the class cannot be pinned to one — Spring appends a method's
// path to the class's. The school segment moved onto each of the other ten methods, and every
// URL has to be exactly what it was.
const classPath = (controller.match(/@RequestMapping\("([^"]*)"\)/) || [, ''])[1]
const mapped = [...controller.matchAll(/@(Get|Post|Patch|Put|Delete)Mapping\("([^"]*)"\)/g)]
  .map((m) => `${m[1].toUpperCase()} ${classPath}${m[2]}`)
const expected = [
  'POST /platform/schools/{schoolId}/subscriptions',
  'PATCH /platform/schools/{schoolId}/subscriptions/{subscriptionNo}',
  'POST /platform/schools/{schoolId}/subscriptions/{subscriptionNo}/change-plan',
  'POST /platform/schools/{schoolId}/subscriptions/{subscriptionNo}/renew',
  'POST /platform/schools/{schoolId}/subscriptions/{subscriptionNo}/suspend',
  'POST /platform/schools/{schoolId}/subscriptions/{subscriptionNo}/resume',
  'POST /platform/schools/{schoolId}/subscriptions/{subscriptionNo}/cancel',
  'GET /platform/schools/{schoolId}/subscription',
  'GET /platform/schools/{schoolId}/subscriptions',
  'GET /platform/schools/{schoolId}/subscriptions/{subscriptionNo}/history',
  'GET /platform/subscriptions',
]
const rebaseChecks = [
  ['the class is mapped at /platform, not at one school', classPath === '/platform'],
  ['every method carries its own path', mapped.length === 11],
  [(() => {
    const missing = expected.filter((one) => !mapped.includes(one))
    return `all eleven URLs are exactly what they were${missing.length ? ': lost ' + missing.join(' | ') : ''}`
  })(), expected.every((one) => mapped.includes(one))],
  [(() => {
    const extra = mapped.filter((one) => !expected.includes(one))
    return `and no URL was invented${extra.length ? ': ' + extra.join(' | ') : ''}`
  })(), mapped.every((one) => expected.includes(one))],
  ['the rebase says why it was needed',
    /cannot host #30/.test(controller)],
  // The one endpoint here with no tenant. The repository keeps it a separate method rather than a
  // nullable school id, so the boundary cannot be forgotten by accident.
  ['#30 uses a separate repository method, not a nullable school id',
    readFileSync('../backend/src/main/java/com/orbitastra/backend/services/plans/PlatformSubscriptionService.java', 'utf8')
      .includes('schoolSubscription.searchAcrossSchools(request, planIds')],
  ['and the tiebreaker is the row id, because subscriptionNo is per-school',
    /PLATFORM_SUBSCRIPTION_ORDER = Sort\.by\(\s*Sort\.Order\.asc\("currentPeriodEnd"\),\s*Sort\.Order\.asc\("id"\)\)/
      .test(readFileSync('../backend/src/main/java/com/orbitastra/backend/services/plans/PlatformSubscriptionService.java', 'utf8'))],
]
for (const [label, ok] of rebaseChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nDates on screen are readable, per the project rule')
const dateRuleChecks = [
  ['there is one helper for it, in lib/dates.js',
    /export function readableDateTime\(/.test(datesLib)],
  // "Friday 8 October 2027 11:59 PM" — weekday, day, month, year, 12-hour clock, AM/PM.
  ['it renders a weekday, a full month and a 12-hour clock',
    /weekday: 'long'/.test(datesLib) && /month: 'long'/.test(datesLib)
      && /hour12: true/.test(datesLib)],
  // Scoped to readableDateTime's OWN body: startOfDayInZone also builds an Intl formatter, and
  // a whole-file check passed happily while this function was switched to the browser's locale.
  ['the locale is pinned, not taken from the browser',
    (() => {
      const from = datesLib.indexOf('export function readableDateTime(')
      const to = datesLib.indexOf('\nexport function', from + 1)
      const body = datesLib.slice(from, to === -1 ? undefined : to)
      return /Intl\.DateTimeFormat\('en-GB'/.test(body)
        && !/DateTimeFormat\(undefined/.test(body)
        && !/toLocaleString|toLocaleDateString|toLocaleTimeString/.test(body)
    })()],
  ['AM and PM are upper case, with a space before them',
    /dayPeriod \|\| ''\)\.toUpperCase\(\)/.test(datesLib)
      && /\$\{at_\.minute\} \$\{/.test(datesLib)],
  ['a null date reads as a dash rather than the word null',
    /if \(!instant\) return '—'/.test(datesLib)],
  ['the trail renders its dates through it, not raw',
    trail.includes('readableDateTime(row.effectiveAt)')
      && trail.includes('readableDateTime(row.recordedAt)')
      && !/\{row\.effectiveAt\}/.test(trail)],
  // Both tables sit on one screen, so they must not disagree about the format.
  ['#28 renders its period dates through it too',
    history.includes('readableDateTime(row.currentPeriodStart)')],
  // The raw instant is still available on purpose: this is an API testing tool, and next to a
  // date picker the exact value on the wire is the thing somebody needs.
  ['the exact stored instant is still available for "stored as" hints',
    /export function readableInstant\(/.test(datesLib)
      && /API testing tool/.test(datesLib)],
]
for (const [label, ok] of dateRuleChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe year detail header shows the stored running flag')
const yearHeaderSource = readFileSync('src/pages/school/core/AcademicYearDetail.jsx', 'utf8')
const header = yearHeaderSource.slice(yearHeaderSource.indexOf('<h1 className="page-title mono">'),
  yearHeaderSource.indexOf('<span className="toolbar-spacer" />'))
const headerChecks = [
  ['the header badges include the running flag', header.includes('year.isThisYearRunning')],
  // Beside `current`, which is derived from the dates, because the two can disagree.
  ['and it sits between `current` and `results`',
    header.indexOf('year.current ?') < header.indexOf('year.isThisYearRunning')
      && header.indexOf('year.isThisYearRunning') < header.indexOf('year.resultsLocked')],
  ['true, false and null each read differently',
    /'running'/.test(header) && /'not running'/.test(header) && /'running not set'/.test(header)],
  ['null is told apart from false, not folded into it',
    /year\.isThisYearRunning === false \?/.test(header)],
  ['the hover says which way a disagreement runs',
    /Marked as running, but today is outside its dates/.test(header)
      && /the school is not using it/.test(header)],
  ['and says so when the record simply does not know',
    /predates the field/.test(header)],
  // The same three states as the list table, so one screen never contradicts the other.
  ['the list table and the header agree on the three labels',
    ['running', 'not running'].every((word) =>
      header.includes(`'${word}'`)
        && readFileSync('src/pages/school/core/AcademicYears.jsx', 'utf8').includes(`'${word}'`))],
]
for (const [label, ok] of headerChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nEnding the academic year is wired to the screen')
const yearDetail = readFileSync('src/pages/school/core/AcademicYearDetail.jsx', 'utf8')
const eEnd = lookupEndpoint('end-academic-year')
// From the card's own COMMENT block to the function after it. Starting at the function itself
// would leave the javadoc above it outside the slice, and that comment is where the card records
// why it is not one of the gates — which is exactly what the check below reads.
const endFn = yearDetail.indexOf('function EndTheYear(')
const endStart = yearDetail.lastIndexOf('/**', endFn)
const endStop = Math.min(...[...yearDetail.matchAll(/^function \w+\(/gm)]
  .map((m) => m.index).filter((i) => i > endFn).concat([yearDetail.length]))
const endCard = yearDetail.slice(endStart, endStop)
const yearEndChecks = [
  ['the endpoint is in the catalogue, as a POST on the named year',
    Boolean(eEnd) && eEnd.method === 'POST'
      && eEnd.path === '/schools/current/academic-years/{name}/end'],
  ['it is a school-surface endpoint and sends the tenant header',
    eEnd.schoolSurface === true
      && eEnd.headers.some((h) => h.key === 'X-School-Subdomain' && h.enabled)],
  ['a screen calls it', endCard.includes("'end-academic-year'")],
  ['it is mounted on the year detail page',
    yearDetail.includes('<EndTheYear year={year} name={name} busy={busy} onRun={run} />')],
  // A gate is a switch and this is not: there is no un-end, so it must not sit in the Gates card
  // pretending to be reversible.
  ['it is its own card, not one of the two-way gates',
    endCard.includes('function EndTheYear') && !/openEndpoint: 'end-academic-year'/.test(yearDetail)
      && /not one of the gates/i.test(endCard)],
  ['the tag names the year in the path',
    /<EndpointTag[\s\S]{0,200}id="end-academic-year"[\s\S]{0,200}pathParams=\{\{ name \}\}/
      .test(endCard)],
  // It says what will happen before it happens, rather than being a button you press to find out.
  ['it shows how many days would be cut before you press it',
    endCard.includes('daysCut') && /day\(s\) earlier than planned/.test(endCard)],
  ['it names the refusal the year is currently heading for',
    endCard.includes("'ACADEMIC_YEAR_ALREADY_ENDED'")
      && endCard.includes("'ACADEMIC_YEAR_NOT_STARTED'")],
  ['and explains the already-ended one as an EXTENSION, which is the real trap',
    /move that date FORWARD/.test(endCard)],
  ['it says the holiday refusal does not delete anything',
    /HOLIDAYS_OUTSIDE_NEW_RANGE/.test(endCard) && /not deleted/.test(endCard)],
  ['it says a short year is allowed here and refused by the date editor',
    /implausible range/.test(endCard)],
  ['it says enrollment and result locking are untouched',
    /Enrollment and result locking\s*\n?\s*are left alone/.test(endCard.replace(/\s+/g, ' '))
      || /left alone/.test(endCard)],
  ['nothing in it is disabled', !/disabled=|readOnly/.test(endCard)],
  // The flag is the endpoint's main effect. Until it was returned, nothing could observe it.
  ['the screen shows isThisYearRunning', endCard.includes('year.isThisYearRunning')],
  ['and says null means not running, for years predating the field',
    /predates the field/.test(endCard)],
  ['and tells the reader to read it beside `current`, not instead of it',
    /beside `current`/.test(endCard)],
  ['the catalogue documents every refusal the endpoint gives',
    ['TENANT_NOT_RESOLVED', 'ACADEMIC_YEAR_NOT_FOUND', 'ACADEMIC_YEAR_NOT_STARTED',
      'ACADEMIC_YEAR_ALREADY_ENDED', 'HOLIDAYS_OUTSIDE_NEW_RANGE']
      .every((code) => eEnd.errors.some((e) => e.code === code))],
  ['and carries the worked cases, including the already-ended trap',
    eEnd.examples.length >= 9
      && eEnd.examples.some((x) => /ALREADY FINISHED/.test(x.name))],
  ['the response fields the screen reads are the ones the catalogue lists',
    ['endDate', 'durationDays', 'isThisYearRunning', 'nextStep']
      .every((f) => eEnd.responseFields.includes(f))],
]
for (const [label, ok] of yearEndChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe response exposes what the write changes')
const yearResponse = readFileSync(
  '../backend/src/main/java/com/orbitastra/backend/dto/core/academicyear/response/AcademicYearResponse.java',
  'utf8')
const exposeChecks = [
  // A field the API writes but never returns cannot be checked from here, which is what this
  // whole app is for. It was added for that reason and the DTO says so.
  ['AcademicYearResponse returns isThisYearRunning',
    /Boolean isThisYearRunning,/.test(yearResponse)
      && /year\.getIsThisYearRunning\(\)/.test(yearResponse)],
  ['and records why it had to be added',
    /had no way to be checked/.test(yearResponse)],
  ['`current` is still derived, not stored — the two answer different questions',
    /derived here, never stored/.test(yearResponse)
      && /A finished year can still read true here/.test(yearResponse)],
  // The default changed to true, so several years can read true at once. The docs must say that
  // rather than claiming the flag narrows anything today.
  ['the field table says the default is true, not false',
    /`isThisYearRunning` \| Boolean, required \| \*\*`true`\*\* at create/
      .test(readFileSync('../backend/src/main/java/com/orbitastra/backend/controllers/core/README.md', 'utf8'))],
  ['and warns that several years can read true at once',
    /several\s+years can read true at once/.test(
      readFileSync('../backend/src/main/java/com/orbitastra/backend/controllers/core/README.md', 'utf8')
        .replace(/\s+/g, ' '))],
]
for (const [label, ok] of exposeChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nEvery capped dropdown can search past its cap')
const planOptions = readFileSync('src/pages/platform/plans/planOptions.js', 'utf8')
const planRow = readFileSync('src/pages/platform/plans/PlanSearchRow.jsx', 'utf8')
const yearPickerSource = readFileSync('src/components/AcademicYearPicker.jsx', 'utf8')
const everyDropdownChecks = [
  // The two subscription modals asked the same question with the same copied call. One shared
  // hook means the cap gets fixed in one place, not two.
  ['the plan list and its search are shared, not copied into both modals',
    /export function usePlanOptions/.test(planOptions)
      && (subsSourceFull.match(/usePlanOptions\(open\)/g) || []).length === 2],
  ['and neither modal still has its own list-plans call',
    !/call\('list-plans'/.test(subsSourceFull)],
  ['the shared loader is still capped at 100',
    /status: 'ACTIVE', page: 0, size: 100 \}/.test(planOptions)],
  ['and there is a second call that sends ?search=',
    /size: 100, search: needle/.test(planOptions)],
  ['both modals render the search row',
    (subsSourceFull.match(/<PlanSearchRow picker=\{picker\} \/>/g) || []).length === 2],
  ['the row has a button and Enter runs it',
    /Search all plans/.test(planRow)
      && /event\.key === 'Enter'[\s\S]{0,80}runSearch\(\)/.test(planRow)],
  // A native select cannot hold a search box, so typing does nothing until the button is
  // pressed. Saying so beats leaving somebody typing into a box that looks broken.
  ['it says typing filters nothing, because a native select cannot hold a search',
    /Typing filters nothing here/.test(planRow) && /cannot hold a search/i.test(planRow)],
  ['editing the box drops the previous answer',
    /if \(found\) setFound\(null\)/.test(planOptions)],
  ['a server answer replaces the loaded page rather than being re-filtered',
    /found \?\? loaded/.test(planOptions)],
  ['you can get back to the loaded page',
    /Back to the first hundred/.test(planRow)],
  ['the note says which list it is describing',
    /found across every published plan/.test(planRow)
      && /Showing the first \$\{loadedCount\} published plans/.test(planRow)],
  ['nothing in the row is disabled', !/disabled=|readOnly/.test(planRow)],
  // The year picker is the one dropdown that needs none of this, and the reason is worth
  // pinning: list-academic-years returns every year for the school, with no page and no cap.
  ['the year picker sends no page or size, because that endpoint returns them all',
    /call\('list-academic-years', \{ label: 'Years to choose from' \}\)/.test(yearPickerSource)
      && !/size: \d+/.test(yearPickerSource)],
  ['and the backend really does return every year, uncapped',
    /findBySchoolIdOrderByStartDateDesc\(school\.getId\(\)\)/.test(
      readFileSync('../backend/src/main/java/com/orbitastra/backend/services/core/AcademicYearService.java', 'utf8'))],
]
for (const [label, ok] of everyDropdownChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe school picker can search past the hundred it loads')
const schoolPicker = readFileSync('src/components/SchoolPicker.jsx', 'utf8')
const pickerCss = readFileSync('src/styles/components.css', 'utf8')
const searchChecks = [
  // The list endpoint caps a page at 100. On a platform with 3091 schools that is 3% of them,
  // so a name outside the page looks exactly like a name that does not exist.
  ['the loaded page is still capped at 100',
    /size: 100, sort: 'name,asc' \},/.test(schoolPicker)],
  ['there is a second call that sends ?search=',
    /search: needle/.test(schoolPicker)
      && /call\('list-schools'[\s\S]{0,200}search: needle/.test(schoolPicker)],
  ['and a button that runs it',
    /onClick=\{runSearch\}/.test(schoolPicker) && /Search all schools/.test(schoolPicker)],
  ['Enter runs the server search too',
    /event\.key === 'Enter'[\s\S]{0,160}runSearch\(\)/.test(schoolPicker)],
  // A server answer is already filtered by name AND subdomain; filtering it again locally would
  // drop rows the API deliberately matched.
  ['a server answer is not re-filtered locally',
    /if \(found\) return found/.test(schoolPicker)],
  // Results that no longer match the box are worse than none.
  ['editing the box drops the previous answer',
    /const retype = \(next\) => \{[\s\S]{0,140}if \(found\) setFound\(null\)/.test(schoolPicker)],
  ['and the input goes through it', /onChange=\{\(event\) => retype\(event\.target\.value\)\}/
    .test(schoolPicker)],
  ['you can get back to the loaded list',
    /Back to the loaded list/.test(schoolPicker)],
  // The two empty states mean different things and must not share wording.
  ['a local miss says the list only holds the first hundred',
    /only holds the first hundred/.test(schoolPicker.replace(/\s+/g, ' '))],
  ['a server miss says it checked every school',
    /That is the API&rsquo;s answer\s+for every school/.test(schoolPicker.replace(/\s+/g, ' '))
      || /answer for every school/.test(schoolPicker.replace(/\s+/g, ' '))],
  ['the footer says which list it is counting',
    /found across every school/.test(schoolPicker)
      && /of \$\{schools\.length\} loaded/.test(schoolPicker)],
  ['and warns when the loaded page is full',
    /search to reach the rest/.test(schoolPicker)],
  // The typed-subdomain escape hatch survived Enter being repurposed.
  ['the typed-subdomain escape hatch is still reachable, as a click',
    /use &ldquo;\{query\.trim\(\)\}&rdquo; as the subdomain anyway/.test(schoolPicker)],
  ['the trigger can name a school that came from a search, not just the loaded page',
    /\[\.\.\.\(found \?\? \[\]\), \.\.\.\(schools \?\? \[\]\)\]/.test(schoolPicker)],
  ['nothing in the picker is disabled', !/disabled=|readOnly/.test(schoolPicker)],
  ['the search row has a style of its own',
    /\.picker-search-actions \{/.test(pickerCss)],
]
for (const [label, ok] of searchChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe year list labels the stored running flag')
const yearsList = readFileSync('src/pages/school/core/AcademicYears.jsx', 'utf8')
const listHead = yearsList.slice(yearsList.indexOf('<thead>'), yearsList.indexOf('</thead>'))
const listBody = yearsList.slice(yearsList.indexOf('<tbody>'), yearsList.indexOf('</tbody>'))
// Strip JSX comments before counting cells: a <td> mentioned inside one is not a column.
const listBodyCode = listBody.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
const listChecks = [
  ['the table has a Running column', /<th>Running<\/th>/.test(listHead)],
  // Next to `current`, because the whole point is that the two can disagree.
  ['and it sits beside the Year column, where the `current` badge is',
    listHead.indexOf('<th>Year</th>') < listHead.indexOf('<th>Running</th>')
      && listHead.indexOf('<th>Running</th>') < listHead.indexOf('<th>Runs</th>')],
  [(() => {
    const th = (listHead.match(/<th[ />]/g) || []).length
    const td = (listBodyCode.match(/<td[ >]/g) || []).length
    return `every header cell has a body cell (${th} vs ${td})`
  })(), (listHead.match(/<th[ />]/g) || []).length
    === (listBodyCode.match(/<td[ >]/g) || []).length],
  ['the cell reads the stored flag', listBodyCode.includes('year.isThisYearRunning')],
  ['true, false and null each read differently',
    /'running'/.test(listBodyCode) && /'not running'/.test(listBodyCode)
      && /'not set'/.test(listBodyCode)],
  // Null is not false. Every year written before the field existed reads null, and calling that
  // "not running" would state something the record does not say.
  ['null is told apart from false, not folded into it',
    /year\.isThisYearRunning === false \? /.test(listBodyCode)],
  // The disagreement is the state somebody opens this table to check.
  ['a row where the flag and the dates disagree says so',
    /year\.isThisYearRunning !== year\.current/.test(listBodyCode)
      && /≠ dates/.test(listBodyCode)],
  ['and the hover explains which way round it is',
    /Marked as running, but today is outside its dates/.test(listBodyCode)
      && /the school is not using it/.test(listBodyCode)],
  ['a null flag is not reported as a disagreement',
    /year\.isThisYearRunning != null/.test(listBodyCode)],
  ['`current` is still shown, and still derived',
    /year\.current \? <Badge tone="brand">current<\/Badge>/.test(listBodyCode)],
]
for (const [label, ok] of listChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nThe academic-year picker is a mode beside the school')
const yearPicker = readFileSync('src/components/AcademicYearPicker.jsx', 'utf8')
const topbar = readFileSync('src/components/Topbar.jsx', 'utf8')
const provider = readFileSync('src/api/ApiProvider.jsx', 'utf8')
const storeSource = readFileSync('src/lib/store.js', 'utf8')
const staffPicker = readFileSync('src/components/StaffPicker.jsx', 'utf8')
const signInButton = readFileSync('src/components/SignIn.jsx', 'utf8')
const pickerChecks = [
  ['it is in the top bar, next to the school',
    topbar.includes('<AcademicYearPicker />')
      && topbar.indexOf('<ActingAs />') < topbar.indexOf('<AcademicYearPicker />')],
  // No platform endpoint reads the tenant header and none names a year, so up there it would be
  // a control that changes nothing.
  ['and only on the school surface',
    /onSchoolSurface \? <AcademicYearPicker \/> : null/.test(topbar)],
  ['it reads the years from the school-surface list endpoint',
    yearPicker.includes("call('list-academic-years'")],
  // The list is one request most screens never use, and on a platform screen it would 400.
  ['the list loads when the popover first opens, not on mount',
    /onClick=\{\(\) => \{ setOpen\(!open\); if \(!open\) load\(false\) \}\}/.test(yearPicker)],
  ['the chosen year lives in the provider, not in a screen',
    /const \[actingAcademicYear, setActingAcademicYear\]/.test(provider)
      && /state = useMemo\([^;]*actingAcademicYear/.test(provider.replace(/\s+/g, ' '))],
  ['and is remembered between reloads',
    /loadActingAcademicYear\(\)/.test(storeSource)
      && /saveActingAcademicYear\(name\)/.test(storeSource)],
  // THE ONE THAT MATTERS. A year is identified by NAME, and a name is unique only within a
  // school — "2026-2027" is a different document per tenant. Keeping it across a school switch
  // would point every year-scoped call at a year the new school may not have.
  ['choosing a school CLEARS the year',
    /chooseSchool = useCallback[\s\S]{0,900}setActingAcademicYear\(null\)[\s\S]{0,120}saveActingAcademicYear\(null\)/
      .test(provider)],
  // Flatten the comment markers as well as the whitespace: a wrapped `//` line leaves a `//`
  // in the middle of the sentence, which is what made the first version of this check miss.
  ['and the code says why a name cannot survive a school change',
    /a name is unique only within a school/
      .test(provider.replace(/^\s*\/\/ ?/gm, '').replace(/\s+/g, ' '))],
  // Loaded years belong to the school that was current when they were read.
  ['a stale list is not shown after a school switch',
    /cache\.subdomain === actingSubdomain \? cache\.years : null/.test(yearPicker)],
  ['and that staleness is derived, not reset in an effect',
    !/useEffect\(\(\) => \{ setYears/.test(yearPicker)
      && /worked out during render rather than reset in an effect/
        .test(yearPicker.replace(/^\s*\/\/ ?/gm, '').replace(/\s+/g, ' '))],
  ['with no school it explains itself rather than disappearing',
    /Choose a school first/.test(yearPicker)],
  ['a school with no years says so',
    /has no academic years yet/.test(yearPicker)],
  ['nothing in it is disabled', !/disabled=|readOnly/.test(yearPicker)],
  // `current` is derived from the dates and isThisYearRunning is stored; they can disagree, and
  // a picker that showed only one would hide that.
  ['a row shows both `today` and `running`, because the two can disagree',
    yearPicker.includes('year.current') && yearPicker.includes('year.isThisYearRunning')],
  ['it shows each year\'s dates, not just its name',
    yearPicker.includes('year.startDate') && yearPicker.includes('year.endDate')],
  ['it can be cleared', /onClick=\{\(\) => pick\(null\)\}/.test(yearPicker)],
]
// The staff picker, and the cookie the three pickers feed.
pickerChecks.push(
  ['the top bar offers a staff picker beside the school and the year',
    topbar.includes('<StaffPicker />') && topbar.includes('onSchoolSurface ? <StaffPicker />')],
  ['it reads the school\'s staff, lazily like the other two',
    staffPicker.includes("call('list-staff'")
      && /onClick=\{\(\) => \{ setOpen\(!open\); if \(!open\) load\(false\) \}\}/.test(staffPicker)],
  ['and caches per school, so another tenant\'s people never look pickable',
    staffPicker.includes("cache.subdomain === actingSubdomain")],
  ['the chosen staff member lives in the provider',
    /const \[actingStaffDocsId, setActingStaffDocsId\]/.test(provider)
      && /state = useMemo\([^;]*actingStaffDocsId/.test(provider.replace(/\s+/g, ' '))],
  ['and is remembered between reloads',
    /loadActingStaffDocsId\(\)/.test(storeSource) && /saveActingStaffDocsId\(/.test(storeSource)],
  // A STAFF ID IS A DOCUMENT ID, so carrying it across a school switch would silently name
  // another tenant's person — worse than the year, which at least 404s.
  ['choosing a school clears the staff member, as it clears the year',
    /chooseSchool[\s\S]{0,1400}setActingStaffDocsId\(null\)/.test(provider)],
  ['the school\'s document id is captured when it is picked',
    /chooseSchool = useCallback\(\(subdomain, school\)/.test(provider)
      && provider.includes('school?.schoolId')],
  // THE COOKIE IS WRITTEN ON A PRESS, NOT ON A PICK — changed 2026-09-18, because following the
  // pickers put three calls in the log for one decision.
  ['the top bar has a Sign in button, after the three pickers',
    topbar.includes('<SignIn />') && topbar.indexOf('<SignIn />') > topbar.indexOf('<StaffPicker />')],
  ['it is labelled Sign in', signInButton.includes(">{sending ? 'Signing in…' : 'Sign in'}<")],
  ['the provider exposes signIn and sends all three values',
    provider.includes("call('store-local-user'")
      && /signIn = useCallback/.test(provider)
      && ['schoolId:', 'academicYear:', 'staffDocsId:'].every((f) => provider.includes(f))],
  ['nothing fires it but the button',
    !/useEffect\([^)]*store-local-user/.test(provider.replace(/\s+/g, ' '))
      && signInButton.includes('await signIn()')],
  ['it goes through call(), so it appears in the log like every other request',
    provider.includes("call('store-local-user'") && !signInButton.includes('fetch(')],
  // A TICK THAT MEANS "the cookie matches these pickers", not "you pressed this once".
  ['the signed-in tick is derived from the pickers, never timed',
    signInButton.includes('signedInFor === current')
      && !/setTimeout/.test(signInButton)],
  ['and it is cleared when the call fails, so the button offers to try again',
    signInButton.includes('answer?.ok ? current : null')],
  ['the signed-in state is visible without colour alone',
    signInButton.includes('<Check size={13}') && signInButton.includes('<LogIn size={13}')],
  ['and that state has a style of its own', css.includes('.picker-trigger.is-on')],
  ['nothing in the staff picker is disabled', !/disabled/.test(staffPicker)],
  ['nothing on the Sign in button is disabled', !/disabled/.test(signInButton)],
  ['the http client accepts cookies on same-origin requests',
    readFileSync('src/lib/httpClient.js', 'utf8').includes("credentials: 'same-origin'")],
  ['and does not omit them, which would discard the id token silently',
    !readFileSync('src/lib/httpClient.js', 'utf8').includes("credentials: 'omit'")],
)

for (const [label, ok] of pickerChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nEndpoint coverage')
const catalogue = readFileSync('src/config/endpoints.js', 'utf8')
const allIds = [...catalogue.matchAll(/\bid:\s*"([a-z][a-z0-9-]+)",\s*\n\s*name:/g)].map((m) => m[1])
/** Every .js and .jsx under src, except the generated catalogue itself. */
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    if (!/\.jsx?$/.test(entry.name) || path.includes('config/endpoints')) return []
    return [path]
  })
}

// An id is counted as reached if it appears as a quoted string anywhere — which covers a literal
// `call('x')`, an `id="x"` on a tag, and the lookup tables that hold `endpoint: 'x'` and are
// called with a variable. Under-counting those was how a first version of this check reported
// eleven false misses.
const sources = sourceFiles('src').map((f) => readFileSync(f, 'utf8')).join('\n')
const unreached = allIds.filter(
  (id) => !sources.includes(`'${id}'`) && !sources.includes(`"${id}"`),
)
console.log(unreached.length === 0
  ? `  ok     all ${allIds.length} endpoints are reachable from a screen`
  : `  MISS   ${unreached.length} unreachable: ${unreached.join(', ')}`)
if (unreached.length) fail++

console.log('\nThe gates on the academic-year writes')
// Each write is checked by the text of its own method body rather than by counting calls across
// the file: a count of 33 stays 33 if one endpoint loses its gate and another gains it twice.
const gateWrites = [
  ['updateDates', 'PATCH  /{name}/dates'],
  ['replaceCalendar', 'PUT    /{name}/holidays'],
  ['addHoliday', 'POST   /{name}/holidays'],
  ['updateHoliday', 'PATCH  /{name}/holidays/{date}'],
  ['removeHoliday', 'DELETE /{name}/holidays/{date}'],
  ['removeHolidaysByType', 'DELETE /{name}/holidays?type='],
  ['generateWeeklyOff', 'POST   /{name}/holidays/generate-weekly-off'],
  ['enableEnrollment', 'POST   /{name}/enrollment/enable'],
  ['disableEnrollment', 'POST   /{name}/enrollment/disable'],
  ['lockResults', 'POST   /{name}/results/lock'],
  ['unlockResults', 'POST   /{name}/results/unlock'],
]
// The reads must stay ungated: looking at a calendar is not an action on it, and a school that
// has stopped paying still has to be able to read its own records.
const yearReads = ['list', 'current', 'getOne', 'getHolidays', 'getDay', 'workingDays']

// Comments are stripped before anything is checked. `includes('gate.requireActiveSchool')`
// matches a COMMENTED-OUT call exactly as happily as a live one, so without this every check
// below passes on a gate somebody disabled with two slashes. Found by mutation: prefixing
// `// X ` to one gate call left the whole suite green.
const bodyOf = (name) => {
  const at = yearController.indexOf(` ${name}(`)
  if (at < 0) return ''
  const open = yearController.indexOf('{', at)
  return yearController.slice(open, yearController.indexOf('\n    }', open))
    .split('\n').map((line) => line.replace(/\/\/.*$/, '')).join('\n')
}

const gateChecks = []
for (const [method, route] of gateWrites) {
  const body = bodyOf(method)
  gateChecks.push(
    [`${route} runs gate 1`, body.includes('gate.requireActiveSchool(school)')],
    [`${route} runs gate 2`, body.includes('gate.requireUsableSubscription(school)')],
    [`${route} runs gate 4`, body.includes('gate.requireYearMarkedAsRunning(school, name)')],
    // Gate 3 adds "today is inside the year's dates" to gate 4. It would refuse the ordinary
    // use of every one of these: next year's holiday calendar is built in February, admissions
    // open months ahead, and marks are published after the last school day. See the README.
    [`${route} does NOT run gate 3`, !body.includes('requireRunningAcademicYear')],
    // School, then subscription, then year. A closed school's billing state is nobody's
    // business, so the cheaper and more fundamental refusal has to come first.
    [`${route} asks the school before the subscription`,
      body.indexOf('requireActiveSchool') < body.indexOf('requireUsableSubscription')],
    [`${route} asks the subscription before the year`,
      body.indexOf('requireUsableSubscription') < body.indexOf('requireYearMarkedAsRunning')],
  )
}
for (const read of yearReads) {
  gateChecks.push([`GET ${read} stays ungated`, !bodyOf(read).includes('gate.require')])
}
gateChecks.push(
  // #18 has no year to check yet, so it runs 1 and 2 and stops there.
  ['POST /academic-years runs gates 1 and 2',
    bodyOf('create').includes('gate.requireActiveSchool(school)')
    && bodyOf('create').includes('gate.requireUsableSubscription(school)')],
  ['and not gate 4, because no year exists yet',
    !bodyOf('create').includes('requireYearMarkedAsRunning')],
  // The overload the controller needs: it has the name from the URL and does not load documents.
  ['ActionGate can gate a year by name',
    actionGateSrc.includes('requireYearMarkedAsRunning(School school, String name)')],
  ['and it scopes the lookup to the school, not the name alone',
    actionGateSrc.includes('findBySchoolIdAndName(school.getId()')],
  ['an unknown year is a 404, not a not-running 409',
    actionGateSrc.includes("ApiException.notFound(\"ACADEMIC_YEAR_NOT_FOUND\"")],
  // Gate 3 delegates to gate 4 so the flag rule has one home. If that ever stops being true,
  // "does NOT run gate 3" above would no longer mean the flag is unchecked.
  ['gate 3 still delegates its flag check to gate 4',
    actionGateSrc.includes('requireYearMarkedAsRunning(year);')],
  ['a null flag is a refusal, so the gate fails closed',
    actionGateSrc.includes('!Boolean.TRUE.equals(year.getIsThisYearRunning())')],
  // The README is the only place that records WHY gate 3 is absent. Without it the next reader
  // sees eleven endpoints missing a gate that exists.
  ['the README says which gates run where', coreReadme.includes('Every write runs gates 1, 2 and 4')],
  ['and why gate 3 is on none of them', coreReadme.includes('Gate 4 and not gate 3')],
  ['and warns to lock results before ending the year',
    coreReadme.includes('Lock results before ending the year')],
  ['and records the two-codes-for-one-condition overlap',
    coreReadme.includes('SCHOOL_NOT_EDITABLE') && coreReadme.includes('SCHOOL_NOT_ACTIVE')],
  // Fixed 2026-09-10. The README claimed this was still broken until then.
  ['the README no longer says the server clock decides "today"',
    !coreReadme.includes('### The server clock decides what "today" is')],
)
for (const [label, ok] of gateChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nAcademics — classes (#12)')
const classesScreen = readFileSync('src/pages/school/academics/Classes.jsx', 'utf8')
// The class's own page, as of the row-opens-a-page flow. #29, #17 and #30 moved here from
// modals on the list, so the guards that named Classes.jsx for them now name this.
const classDetailScreen = readFileSync('src/pages/school/academics/ClassDetail.jsx', 'utf8')
// A section's own page. #30 and the subject view moved here from a modal on the class page,
// because a section has subjects of its own to show.
const sectionScreen = readFileSync('src/pages/school/academics/SectionDetail.jsx', 'utf8')
const classCatalogue = catalogue.slice(catalogue.indexOf('GROUP_ACADEMICS_CLASSES'))
// BOUNDED AT THE NEXT GROUP, not at the end of the file. Two of the checks below are negative —
// "no classCode", "no academicYear in the body" — and a `!test` over everything that happens to
// follow fails the day an unrelated group mentions either word. That is not hypothetical: it
// happened on 2026-09-18 when the local-user group was added with an academicYear example.
const classEntry = classCatalogue.slice(0, classCatalogue.indexOf('const GROUP_ACADEMICS_GRADING'))
const classChecks = [
  // A class is addressed by its document id. Twelve other documents store classDocsId and not
  // one stores a code, so a code anywhere here would be reintroducing the field that was removed.
  ['no classCode survives in the catalogue entry', !/classCode["':]/.test(classEntry)],
  ['nor on the screen', !/classCode["':]/.test(classesScreen)],
  ['the response carries the id', classEntry.includes('"schoolClassId"')],
  ['and the screen shows it, since there is no code to show instead',
    classesScreen.includes('row.schoolClassId')],
  ['the id is captured for later calls', classEntry.includes('variable: "schoolClassId"')],

  // The year is a path parameter. Putting it in the body would be two places to say one thing.
  ['the year is a path parameter', classEntry.includes('name: "year"')],
  ['and the screen sends it as one', classesScreen.includes('pathParams: { year: sendYear }')],
  ['the body does not carry a year', !/"academicYear":/.test(classEntry)],

  // The class is created empty. Both fields are absent from the request on purpose.
  ['the catalogue says sections and subjects are not accepted',
    classEntry.includes('SECTIONS AND SUBJECTS ARE NOT ACCEPTED HERE')],
  ['and proves it with a case that sends them anyway',
    classEntry.includes('SECTIONS AND SUBJECTS ARE IGNORED')],
  ['the screen says the list returns counts, not the embedded rows',
    classesScreen.includes('The list returns COUNTS, never the')],

  // The refusals a tester needs to be able to reach.
  ['CLASS_NAME_TAKEN is documented', classEntry.includes('CLASS_NAME_TAKEN')],
  ['and the per-year scoping it implies', classEntry.includes('THE SAME NAME IN ANOTHER YEAR')],
  ["another school's programme is a documented case",
    classEntry.includes("ANOTHER SCHOOL'S AFFILIATION PROGRAMME")],
  ['all three gates are listed', ['SCHOOL_NOT_ACTIVE', 'SUBSCRIPTION_NOT_USABLE',
    'ACADEMIC_YEAR_NOT_RUNNING'].every((code) => classEntry.includes(code))],
  ['the index bug is recorded, since it would have hit the second class ever created',
    classEntry.includes('one class per')],

  // #28 is built, so the table is a real read now - and the screen must no longer claim
  // otherwise. It said "not a read of the server" while #28 was a plan.
  ['the table is a real read, and no longer claims to be session-only',
    !classesScreen.includes('not a read of the')],
  ['it loads from #28', classesScreen.includes("call('list-school-classes'")],
  ['it still names #29 as what would give one class in full', classesScreen.includes('#29')],

  // The year box starts from the top bar but must stay typeable - clearing it is how the 404
  // is tested, and a locked field would make that refusal unreachable.
  ['the year box can be typed over',
    /onChange=\{\(event\) => setYearOverride\(event\.target\.value\)\}/.test(classesScreen)],
  ['and falls back to the top bar', classesScreen.includes('yearOverride ?? year ?? ')],
]

// #13 — the edit. Everything here exists because a class is addressed by id.
const editEntry = classCatalogue.slice(classCatalogue.indexOf('update-school-class'),
  classCatalogue.indexOf('list-school-classes'))
classChecks.push(
  ['#13 is a PATCH on the id', /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}"/.test(editEntry)],
  ['it takes both the year and the id as path parameters',
    editEntry.includes('name: "year"') && editEntry.includes('name: "id"')],
  ['no field is required — every one is optional', editEntry.includes('requiredFields: [],')],
  ['an empty body is documented as a refusal, not a no-op',
    editEntry.includes('NOTHING_TO_UPDATE')],
  ['a blank name is documented as refused rather than a clear',
    editEntry.includes('CLASS_NAME_REQUIRED')],
  ['the clearing rule is written down — only the programme can be cleared',
    editEntry.includes('clears it') && editEntry.includes('CLASS_NAME_REQUIRED')],
  ['a real id under the wrong year is a documented case',
    editEntry.includes('A REAL ID UNDER THE WRONG YEAR')],
  ['and resending your own name is too', editEntry.includes('RESEND THE SAME NAME')],

  // The form must send only what changed, or "detach the programme" and "leave it alone" become
  // the same request.
  ['the edit form sends only what changed', classesScreen.includes('const changed = ()')],
  // After an edit the screen RE-READS rather than patching its local row. With #28 built the
  // server is the cheaper source of truth, and a local patch would drift from the filters.
  ['an edit re-reads the list rather than patching the row locally',
    classesScreen.includes('onSaved={() => { setEditing(null); load() }}')],
  ['and a create does the same', classesScreen.includes('onCreated={() => { setCreating(false); load() }}')],
  ['it remounts per class rather than copying the row in an effect',
    classesScreen.includes('key={row.schoolClassId}')],
  ['an unchanged form still submits, so the 400 stays reachable',
    classesScreen.includes('sends {} on purpose')],
  // Both halves of the URL stay typeable: two of #13's refusals are only reachable that way.
  ['the year it aims at can be retyped', classesScreen.includes("aim('year')")],
  ['and so can the class id', classesScreen.includes("aim('id')")],
  ['and both are what the request uses',
    classesScreen.includes('pathParams: { year: target.year, id: target.id }')],
)


// #28 — the list. Production shape: filters, paging, sorting, and the traps each one carries.
// The three entries sit in the order they were added: create, update, list. So the list entry
// runs from its own id to the end of the group, not to another id that precedes it.
const listEntry = classCatalogue.slice(
  classCatalogue.indexOf('list-school-classes'),
  classCatalogue.indexOf('export const API_CATALOG'))
classChecks.push(
  ['#28 is a GET on the year', /method: "GET"/.test(listEntry)],
  ['it takes no body', listEntry.includes('bodyAllowed: false')],
  ['it declares all five filters',
    ['active', 'search', 'affiliationProgrammeDocsId', 'hasSections', 'hasSubjects']
      .every((f) => listEntry.includes(`key: "${f}"`))],
  ['and the three paging parameters',
    ['page', 'size', 'sort'].every((f) => listEntry.includes(`key: "${f}"`))],
  ['the envelope is documented, not Spring\'s Page',
    ['content', 'totalElements', 'totalPages', 'hasNext', 'hasPrevious']
      .every((f) => listEntry.includes(`"${f}"`))],
  ['size is refused rather than clamped', listEntry.includes('INVALID_PAGE_SIZE')
    && listEntry.includes('never clamp')],
  ['the sort allow-list is named in the refusal case', listEntry.includes('INVALID_SORT_FIELD')],
  ['an unknown year is documented as a 404, not an empty page',
    listEntry.includes('AN UNKNOWN YEAR') && listEntry.includes('ACADEMIC_YEAR_NOT_FOUND')],
  ['the setup checklist is a worked case', listEntry.includes('THE SETUP CHECKLIST')],
  ['the regex-quoting case is there', listEntry.includes('A SEARCH WITH REGEX CHARACTERS')],
  ['and the read-vs-write asymmetry is a case too',
    listEntry.includes('A SUSPENDED SCHOOL CAN STILL READ')],
  // Four places in this repo said "sorts last". Mongo puts a missing field FIRST.
  ['nothing in src still has an ordering field at all',
    !/displayOrder["':]/.test(sources)],

  // The screen
  ['the screen offers a server-side search with its own button',
    classesScreen.includes('const runSearch = ()') && classesScreen.includes('icon={Search}')],
  ['searching resets to page 0, since it is a new question',
    classesScreen.includes('setPage(0); setSearch(typed)')],
  ['the filters build the query at render, so the tag shows what will be sent',
    classesScreen.includes('const query = useMemo(')],
  ['an empty filter box sends no parameter at all',
    classesScreen.includes('if (active) out.active = active')],
  ['the page-size list carries values the API refuses',
    classesScreen.includes("'101'") && classesScreen.includes("'0'")],
  ['the sort list carries a field off the allow-list',
    classesScreen.includes("'sections',")],
  ['the pager is always usable — nothing is disabled',
    classesScreen.includes('setPage((p) => p - 1)') && classesScreen.includes('setPage((p) => p + 1)')],
  // displayOrder was REMOVED on 2026-09-11, so nothing may offer it, sort by it or refuse on
  // it. It had been guarded three different ways in one day - optional, then required and
  // unique, now gone - so these check the absence rather than any of those.
  ['no screen field offers an order', !classesScreen.includes('Sort order')],
  ['the table has no order column', !classesScreen.includes('<th>Order</th>')],
  ['no sort option names it', !/'displayOrder/.test(classesScreen)],
  ['the list says alphabetical is all there is',
    classesScreen.includes('Grade 10 comes before Grade 2')],
  ['no catalogue entry refuses on it',
    !classEntry.includes('DISPLAY_ORDER') && !editEntry.includes('DISPLAY_ORDER')
    && !listEntry.includes('DISPLAY_ORDER')],
  ['#28 says what ordering by name costs', listEntry.includes('a downgrade worth knowing')],
)


// #17 — the section add. The endpoint another module was blocked on.
const sectionEntry = classCatalogue.slice(classCatalogue.indexOf('add-class-section'),
  classCatalogue.indexOf('export const API_CATALOG'))
classChecks.push(
  ['#17 posts to the class\'s sections',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}\/sections"/.test(sectionEntry)],
  ['sectionNo is the only required field',
    sectionEntry.includes('requiredFields: ["sectionNo"]')],
  ['the response is the class\'s whole list, not the one row',
    sectionEntry.includes('"sectionCount"') && sectionEntry.includes('"activeCount"')
    && sectionEntry.includes('"sections"')],
  ['it says sectionNo can never change', sectionEntry.includes('can never change')],
  ['and why — eight collections store it as a string',
    sectionEntry.includes('Eight collections store it')],
  ['a duplicate is documented', sectionEntry.includes('SECTION_ALREADY_EXISTS')],
  ['and so is the lower-case one, which is the same section',
    sectionEntry.includes('THE SAME NUMBER IN LOWER CASE')],
  ['it says the service check is the only guard',
    sectionEntry.includes('only guard there is')],
  ['a colour is a documented section name', sectionEntry.includes('A SECTION NAMED BY COLOUR')],
  ['capacity 0 is a documented refusal', sectionEntry.includes('A CAPACITY OF ZERO')],
  ['and capacity is called a plan, not a limit', sectionEntry.includes('a plan, not a limit')],
  ["another school's teacher is a documented 404",
    sectionEntry.includes("ANOTHER SCHOOL'S TEACHER") && sectionEntry.includes('STAFF_NOT_FOUND')],
  ['the student module is named as what it unblocks',
    sectionEntry.includes('StudentAcademicRecord')],

  // The screen
  ['the class page has an Add section button',
    classDetailScreen.includes('Add a section')],
  ['the add form sends the section body',
    classDetailScreen.includes("call('add-class-section'")],
  ['it stays open after an add, so a class can get A, B, C and D',
    classDetailScreen.includes('A, B, C and D in one sitting')],
  ['and clears only the number, not the capacity or teacher',
    classDetailScreen.includes("setForm((old) => ({ ...old, sectionNo: '' }))")],
  ['the page re-reads after an add, so the tables move',
    classDetailScreen.includes('onAdded={() => load()}')],
)


// #29 and #30 — the two reads. Both read the same document; the difference is the response.
const detailEntry = classCatalogue.slice(classCatalogue.indexOf('get-school-class'),
  classCatalogue.indexOf('list-class-sections'))
const secListEntry = classCatalogue.slice(classCatalogue.indexOf('list-class-sections'),
  classCatalogue.indexOf('add-class-subject'))
classChecks.push(
  ['#29 gets one class by id',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}"/.test(detailEntry)],
  ['#30 gets its sections',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}\/sections"/.test(secListEntry)],
  ['both take no body', detailEntry.includes('bodyAllowed: false')
    && secListEntry.includes('bodyAllowed: false')],
  ['#29 returns FOUR counts',
    ['"sectionCount"', '"activeSectionCount"', '"subjectCount"', '"activeSubjectCount"']
      .every((f) => detailEntry.includes(f))],
  // Trimmed 2026-09-11: the rows moved to the endpoints that own them. Asserted absent, so a
  // re-added array here fails rather than quietly putting the same rows in three responses.
  ['and NO row arrays — #30 and #37 own the sections, #31 the subjects',
    !detailEntry.includes('"sections"') && !detailEntry.includes('"subjects"')],
  ['it says why the counts stayed when the rows went',
    detailEntry.includes('The counts are here; the rows are not')
      && detailEntry.includes('Why the counts stayed')],
  ['and names affiliationProgrammeDocsId as the field only it returns',
    detailEntry.includes('the one field here no other')],
  ['#30 returns no subjects at all — the whole point beside #29',
    !secListEntry.includes('"subjects"')],
  ['#29 says why one read is possible', detailEntry.includes('One document, one query, no joins')],
  ['and that nothing is resolved to a name', detailEntry.includes('Nothing is resolved')],
  ['#30 declares the active filter', secListEntry.includes('key: "active"')],
  ['and says absent is not the same as false',
    secListEntry.includes('Absent is not the same')],
  ['the un-filtered counts are documented as deliberate',
    secListEntry.includes('not the filtered view')],
  ['and there is a worked case that proves it',
    secListEntry.includes('THE COUNTS DO NOT FOLLOW THE FILTER')],
  ['#29 has a case for a class with nothing in it',
    detailEntry.includes('A CLASS WITH NOTHING IN IT')],
  ['and one proving its sections match #30', detailEntry.includes('THE SECTIONS MATCH #30')],
  ['both document the wrong-year 404',
    detailEntry.includes('CLASS_NOT_FOUND') && secListEntry.includes('CLASS_NOT_FOUND')],

  // The screen
  // THE FLOW: a class row opens its own page, and a section on that page opens a modal.
  ['a class row opens its own page, not a modal',
    classesScreen.includes("navigate(detailPath('school', 'academics', 'classes'")],
  ['the row is marked as clickable, so the cursor says so',
    classesScreen.includes('data-opens') && css.includes('tr[data-opens] { cursor: pointer; }')],
  ['there is no View button left on the row', !/icon={Eye}/.test(classesScreen)],
  ['and no Sections button either', !/icon={Users}[^]]*Sections/.test(classesScreen)],
  ['Edit stops the click, or opening the editor would navigate away',
    classesScreen.includes('event.stopPropagation(); setEditing(row)')],
  ['the class page reads #29', classDetailScreen.includes("call('get-school-class'")],
  ['each table is drawn by the endpoint that owns it',
    classDetailScreen.includes("call('list-class-sections'")
      && classDetailScreen.includes("call('list-class-subjects'")],
  ['and #29 is still read, for the two facts only it has',
    classDetailScreen.includes("call('get-school-class'")
      && classDetailScreen.includes('affiliationProgrammeDocsId')],
  ['the counts come from the endpoint that drew the table, never from #29',
    classDetailScreen.includes('sectionList?.sectionCount')
      && classDetailScreen.includes('subjectList?.subjectCount')
      && !classDetailScreen.includes('data?.sectionCount')],
  ['the three reads go in parallel, since none depends on another',
    classDetailScreen.includes('await Promise.all([')],
  ['every table says which endpoint drew it',
    (classDetailScreen.match(/<EndpointTag/g) || []).length >= 3],
  ['and the tag shows the real URL, not a typed-out one',
    classDetailScreen.includes('pathParams={{ year: actingAcademicYear, id }}')],
  // A SECTION OPENS ITS OWN PAGE, not a modal — three levels of address, and no deeper.
  ['a section row opens its own address',
    classDetailScreen.includes("childPath('school', 'academics', 'classes', id,")],
  ['and the class page no longer holds a section modal',
    !classDetailScreen.includes('SectionModal')],
  ['the section page is what calls #30', sectionScreen.includes("call('list-class-sections'")],
  ['it offers #30\'s active filter', sectionScreen.includes("#30's ?active=")],
  ['and says the counts describe the whole class',
    sectionScreen.includes('describe the whole class however the rows are filtered')],
  ['it reads #31 for the subjects, not #29',
    sectionScreen.includes("call('list-class-subjects'")
      && !sectionScreen.includes("call('get-school-class'")],
  ['asking it for THIS section', sectionScreen.includes('query: { sectionNo }')],
  ['and re-reads when the section in the address changes',
    /}, \[call, environment\.id, actingSubdomain, actingAcademicYear, id, sectionNo, active\]\)/
      .test(sectionScreen)],
  // A class-wide row applies to every section, so the union is the whole point — and #22's
  // ban on the mixture is what stops it listing one subject twice.
  ['the union is the server\'s job now — nothing is filtered here',
    sectionScreen.includes('const mine = taught?.subjects ?? []')
      && !sectionScreen.includes('one.sectionNo === sectionNo || !one.sectionNo')],
  ['and the page says so rather than leaving it to be rediscovered',
    sectionScreen.includes('Nothing is filtered in the browser')],
  // #31 refuses an unknown section. That must not render as "nothing is taught here".
  ['a refused section is shown as the refusal, not as an empty list',
    // The RENDER has to be gated on it — the identifier merely existing proves nothing.
    sectionScreen.includes('{taughtProblem ? (') && sectionScreen.includes('SECTION_NOT_FOUND')],
  ['it uses #31\'s className, because #31 does not return `name`',
    sectionScreen.includes('taught?.className') && !/klass\b/.test(sectionScreen)],
  ['and marks which is which on the row', sectionScreen.includes('the whole class')],
  ['it says a section is addressed by sectionNo because it has no id',
    sectionScreen.includes('ADDRESSED BY sectionNo, NOT AN ID')],
  ['and links back to the class', sectionScreen.includes('The class')],
  ['the route builder supports the third level',
    screensSource.includes('A THIRD LEVEL') && screensSource.includes('child.segment')],
  ['and stops there on purpose', screensSource.includes('The nesting stops here on purpose')],
  ['the page explains that switching the year makes it 404',
    classDetailScreen.includes('the same id under another year is a 404')],
  ['and links back to the list', classDetailScreen.includes('All classes')],
)


// #22 — assigning a subject. THE ENDPOINT THAT SETTLED THE RULE the module plan left open:
// class-wide OR per-section, never both. Everything below guards that rule staying stated.
const subjectEntry = classCatalogue.slice(classCatalogue.indexOf('add-class-subject'),
  classCatalogue.indexOf('update-class-subject'))
const addSubjectScreen = readFileSync('src/pages/school/academics/AddSubject.jsx', 'utf8')
classChecks.push(
  ['#22 posts to the class\'s subjects',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}\/subjects"/
      .test(subjectEntry)],
  ['it takes a body and answers 201',
    subjectEntry.includes('bodyAllowed: true') && subjectEntry.includes('successStatus: 201')],
  ['three fields are required and sectionNo is not one of them',
    subjectEntry.includes('requiredFields: ["subjectCode", "name", "subjectType"]')],
  ['the response is the whole subject list, not the one row',
    ['"schoolClassId"', '"subjectCount"', '"activeCount"', '"subjects"', '"changeSummary"']
      .every((f) => subjectEntry.includes(f))],

  // The rule, stated in the docs and reachable as a test case in BOTH directions — one
  // direction alone would pass with a check that only looked one way.
  ['the class-wide-or-per-section rule is documented',
    subjectEntry.includes('Class-wide OR per-section, never both')],
  ['it says why: a section studies its own rows and the class\'s',
    subjectEntry.includes('its own rows plus the class')],
  ['per-section-over-class-wide is a case', subjectEntry.includes('PER-SECTION WHEN IT IS ALREADY CLASS-WIDE')],
  ['and class-wide-over-per-section is the other', subjectEntry.includes('CLASS-WIDE WHEN IT IS ALREADY PER-SECTION')],
  ['both name the same refusal', (subjectEntry.match(/SUBJECT_ASSIGNMENT_CONFLICT/g) || []).length >= 3],

  ['the key is documented as the pair, not the code',
    subjectEntry.includes('The key is the pair, not the code')],
  ['and the same code for two sections is a 201 case',
    subjectEntry.includes('THE SAME SUBJECT FOR ANOTHER SECTION')],
  ['the code normalisation is documented with its example',
    subjectEntry.includes('MATHS_2')],
  ['and a code that normalises to nothing is a documented refusal',
    subjectEntry.includes('SUBJECT_CODE_INVALID')],
  ['sectionNo is matched case-insensitively but stored as the class spells it',
    subjectEntry.includes('stored the way the class spells')],
  ['every tenant-scoped refusal is listed',
    ['STAFF_NOT_FOUND', 'GRADING_SCHEME_NOT_FOUND', 'SECTION_NOT_FOUND', 'DUPLICATE_TEACHER']
      .every((c) => subjectEntry.includes(c))],
  ['all three gates are listed', ['SCHOOL_NOT_ACTIVE', 'SUBSCRIPTION_NOT_USABLE',
    'ACADEMIC_YEAR_NOT_RUNNING'].every((c) => subjectEntry.includes(c))],

  // The screen
  ['the class page offers Add a subject', classDetailScreen.includes('Add a subject')],
  ['the section page offers it too', sectionScreen.includes('Add a subject')],
  ['one modal serves both pages',
    classDetailScreen.includes("import AddSubject from './AddSubject.jsx'")
      && sectionScreen.includes("import AddSubject from './AddSubject.jsx'")],
  ['the form sends #22', addSubjectScreen.includes("call('add-class-subject'")],
  ['the section page fixes the section, so the subject is that section\'s',
    sectionScreen.includes('fixedSection={sectionNo}')],
  ['and the class page fixes nothing, so either is reachable',
    !classDetailScreen.includes('fixedSection=')],
  ['a fixed section hides the box rather than pre-filling an editable one',
    addSubjectScreen.includes('{fixedSection ? null : (')],
  // THE TESTER RULE: every refusal must be reachable, so the section is typed, not chosen.
  ['the section is a text box, so a section the class lacks can still be sent',
    addSubjectScreen.includes('NOT A DROPDOWN OF REAL SECTIONS')],
  ['teacher ids are sent as typed, so DUPLICATE_TEACHER is reachable',
    addSubjectScreen.includes('duplicates included')
      && !addSubjectScreen.includes('new Set(')],
  ['nothing in the form is disabled', !/disabled/.test(addSubjectScreen)],
  ['Select gets the value and Input gets the event, which is what [object Object] was',
    addSubjectScreen.includes('onChange={setValue(')
      && addSubjectScreen.includes('onChange={set(')],
  ['an empty optional box sends nothing rather than an empty string',
    addSubjectScreen.includes("!== ''")],
  ['it stays open after an add, so a class gets its subjects in one sitting',
    addSubjectScreen.includes('in one sitting')],
  ['and both pages re-read after one',
    classDetailScreen.includes('onAdded={() => load()}')
      && sectionScreen.includes('onAdded={() => load()}')],
  ['neither page still claims #22 is unbuilt',
    !classDetailScreen.includes('is not built') && !sectionScreen.includes('#22 assigns a subject and is not built')],
)


// #24 — editing one assignment. THE PAIR IS THE ADDRESS, and the guards below exist because a
// lookup by subjectCode alone passes every other test on a class that has the code only once.
const subjectEditEntry = classCatalogue.slice(classCatalogue.indexOf('update-class-subject'),
  classCatalogue.indexOf('list-class-subjects'))
const editSubjectScreen = readFileSync('src/pages/school/academics/EditSubject.jsx', 'utf8')
classChecks.push(
  ['#24 patches one subject of a class',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}\/subjects\/{subjectCode}"/
      .test(subjectEditEntry) && subjectEditEntry.includes('method: "PATCH"')],
  ['it answers 200, not 201', subjectEditEntry.includes('successStatus: 200')],
  ['nothing in the body is required', subjectEditEntry.includes('requiredFields: []')],
  ['the section half is a QUERY parameter, not a path segment',
    subjectEditEntry.includes('key: "sectionNo"')
      && !/path: "[^"]*{sectionNo}"/.test(subjectEditEntry)],
  ['and blank is documented as the same as absent',
    subjectEditEntry.includes('absent or blank is the class-wide one')],
  ['it returns the whole subject list, like #22',
    ['"subjectCount"', '"subjects"', '"changeSummary"'].every((f) => subjectEditEntry.includes(f))],

  // The four fields it will NOT touch, each with the endpoint that does.
  ['the key is documented as unchangeable',
    subjectEditEntry.includes('together they are the key')],
  ['a move is named as #26 then #22', subjectEditEntry.includes('#26 then #22')],
  ['teachers are handed to #25', subjectEditEntry.includes('that is #25')],
  ['the active flag is handed to #26 and #27', subjectEditEntry.includes('#26 and #27')],
  ['sending them is documented as ignored rather than refused',
    subjectEditEntry.includes('ignored, not refused')],
  ['and there is a case that proves it', subjectEditEntry.includes('THE FIELDS THIS ENDPOINT WILL NOT CHANGE')],

  ['the 404 is documented as saying which way round the subject is',
    subjectEditEntry.includes('which way round the subject actually is')],
  ['both directions of that 404 are cases',
    subjectEditEntry.includes('ASKING FOR A SECTION WHEN IT IS CLASS-WIDE')
      && subjectEditEntry.includes('ASKING CLASS-WIDE WHEN IT IS PER-SECTION')],
  ['the path code is documented as normalised, with the create URL as the reason',
    subjectEditEntry.includes('maths-2') && subjectEditEntry.includes('MATHS_2')],
  ['what "" clears and what it refuses is documented',
    subjectEditEntry.includes('SUBJECT_NAME_REQUIRED') && subjectEditEntry.includes('NOTHING_TO_UPDATE')],
  ['clearing the scheme is documented as NOT "no grading"',
    subjectEditEntry.includes('not "no grading"') || subjectEditEntry.includes("not \"no grading\"")],
  ['every refusal is listed',
    ['SUBJECT_NOT_FOUND', 'GRADING_SCHEME_NOT_FOUND', 'CLASS_NOT_FOUND', 'ACADEMIC_YEAR_NOT_FOUND']
      .every((c) => subjectEditEntry.includes(c))],
  ['all three gates are listed', ['SCHOOL_NOT_ACTIVE', 'SUBSCRIPTION_NOT_USABLE',
    'ACADEMIC_YEAR_NOT_RUNNING'].every((c) => subjectEditEntry.includes(c))],

  // The screen
  ['both subject tables offer an edit',
    classDetailScreen.includes('setEditingSubject(one)')
      && sectionScreen.includes('setEditingSubject(one)')],
  ['one modal serves both',
    classDetailScreen.includes("import EditSubject from './EditSubject.jsx'")
      && sectionScreen.includes("import EditSubject from './EditSubject.jsx'")],
  ['the form sends #24', editSubjectScreen.includes("call('update-class-subject'")],
  ['the WHOLE row is handed over, because the pair is the address',
    classDetailScreen.includes('subject={editingSubject}')
      && sectionScreen.includes('subject={editingSubject}')],
  ['the query carries the row\'s own section, absent for a class-wide row',
    editSubjectScreen.includes('subject?.sectionNo ? { sectionNo: subject.sectionNo } : {}')],
  ['neither half of the key has a box',
    !/Field[^]{0,200}label="Subject code"[^]{0,200}<Input/.test(editSubjectScreen)
      && !/label="Section"[^]{0,120}<Input/.test(editSubjectScreen)],
  ['the code and section are shown read-only instead of hidden',
    editSubjectScreen.includes('Subject code') && editSubjectScreen.includes('Applies to')],
  ['teachers and status are shown with the endpoint that changes them',
    editSubjectScreen.includes('#25 changes these')
      && editSubjectScreen.includes('#26 and #27 change this')],
  // THE TESTER RULE: an untouched form must still be able to send {} and reach the 400.
  ['it sends only what changed, so an untouched form reaches NOTHING_TO_UPDATE',
    editSubjectScreen.includes('value !== initial[field]')],
  ['and that is stated where someone would otherwise "fix" it',
    editSubjectScreen.includes('SENDS ONLY WHAT CHANGED')],
  ['nothing in the form is disabled', !/disabled/.test(editSubjectScreen)],
  ['Select gets the value and Input gets the event',
    editSubjectScreen.includes('onChange={setValue(')
      && editSubjectScreen.includes('onChange={set(')],
  ['the section page says a class-wide edit is class-wide',
    sectionScreen.includes('edited from here is edited class-wide')],
  ['both pages re-read after a save',
    classDetailScreen.includes('onSaved={() => load()}')
      && sectionScreen.includes('onSaved={() => load()}')],
)


// #31 — the subject list. ?sectionNo= NAMES AN AUDIENCE, NOT A ROW, and every guard below exists
// because a strict match passes any test written on a class whose subjects are all per-section.
const subjectListEntry = classCatalogue.slice(classCatalogue.indexOf('list-class-subjects'),
  classCatalogue.indexOf('get-class-section'))
classChecks.push(
  ['#31 reads the class subjects',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}\/subjects"/
      .test(subjectListEntry) && subjectListEntry.includes('method: "GET"')],
  ['it takes no body', subjectListEntry.includes('bodyAllowed: false')],
  ['sectionNo is a query parameter, off by default',
    subjectListEntry.includes('key: "sectionNo"') && subjectListEntry.includes('enabled: false')],
  ['it answers 200 with the shared subject shape, minus changeSummary',
    subjectListEntry.includes('successStatus: 200')
      && ['"subjectCount"', '"activeCount"', '"subjects"'].every((f) => subjectListEntry.includes(f))
      && !subjectListEntry.includes('"changeSummary"')],

  // THE RULE. A strict match is the plausible wrong implementation, so it is named as wrong.
  ['the parameter is documented as an audience, not a row',
    subjectListEntry.includes('names an audience, not a row')],
  ['the union is spelled out — its own rows AND the class-wide ones',
    subjectListEntry.includes('own rows *and* the class-wide ones')],
  ['a strict match is named as the wrong answer, with a number',
    subjectListEntry.includes('2 of the 4')],
  ['a class-wide row stays identifiable, so strict is still one line away',
    subjectListEntry.includes('no \\`sectionNo\\` field at all')],
  ['the divergence from #24 is documented here too',
    subjectListEntry.includes('differs from #24')],
  ['the section with nothing of its own is a case',
    subjectListEntry.includes('A SECTION WITH NOTHING OF ITS OWN')],
  ['and the unknown section is refused, with the reason',
    subjectListEntry.includes('SECTION_NOT_FOUND')
      && subjectListEntry.includes('indistinguishable')],
  ['the counts are documented as describing the class, not the slice',
    subjectListEntry.includes('THE COUNTS DO NOT FOLLOW THE FILTER')],
  ['no gate on a read, and a case proving it',
    subjectListEntry.includes('A SUSPENDED SCHOOL')],
  ['it says it reads the same document as #29, rather than hiding it',
    subjectListEntry.includes('same document as #29')],
)


// #37 — one section. THE ONLY READ IN THIS GROUP THAT IS NOT A LIST, and the guards below exist
// because "return the first section" passes any test written against a class with one section.
//! ONE ENTRY, NOT THE REST OF THE FILE. It used to run to the end of the catalogue, so any later
//! entry with a "sections" field — attendance #8, added 2026-10-15 — broke the not-a-list check.
const sectionOneStart = classCatalogue.indexOf('get-class-section')
const sectionOneEnd = classCatalogue.indexOf('\n    {\n      id: "', sectionOneStart)
const sectionOneEntry = classCatalogue.slice(sectionOneStart,
  sectionOneEnd < 0 ? classCatalogue.indexOf('export const API_CATALOG') : sectionOneEnd)
classChecks.push(
  ['#37 reads one section by its number',
    /path: "\/schools\/current\/academic-years\/{year}\/classes\/{id}\/sections\/{sectionNo}"/
      .test(sectionOneEntry) && sectionOneEntry.includes('method: "GET"')],
  ['it takes no body and answers 200',
    sectionOneEntry.includes('bodyAllowed: false') && sectionOneEntry.includes('successStatus: 200')],
  ['sectionNo is a PATH parameter, not a query one',
    sectionOneEntry.includes('name: "sectionNo"') && sectionOneEntry.includes('queryParams: []')],
  ['the response is one section, not a list',
    sectionOneEntry.includes('"section"') && !sectionOneEntry.includes('"sections"')],
  ['it carries the class, because a section has no identity alone',
    ['"schoolClassId"', '"className"', '"academicYear"'].every((f) => sectionOneEntry.includes(f))],
  ['the counts are documented as the class\'s, not the section\'s',
    sectionOneEntry.includes("THE COUNTS ARE THE CLASS'S")],
  ['the three jobs of the word sectionNo are spelled out',
    sectionOneEntry.includes('three different jobs')],
  ['the subjects are deliberately absent, and #31 is named as the owner',
    sectionOneEntry.includes('NO SUBJECTS IN THE RESPONSE')
      && sectionOneEntry.includes('#31 with')],
  ['a different section is a case, so "first section wins" cannot pass',
    sectionOneEntry.includes('A DIFFERENT SECTION')],
  ['case-insensitive matching is a case', sectionOneEntry.includes('THE NUMBER IN LOWER CASE')],
  ['the unknown section and the tenant refusals are listed',
    ['SECTION_NOT_FOUND', 'CLASS_NOT_FOUND', 'ACADEMIC_YEAR_NOT_FOUND', 'TENANT_NOT_RESOLVED']
      .every((c) => sectionOneEntry.includes(c))],

  // The screen
  ['the section page reads #37 for the section itself',
    sectionScreen.includes("call('get-class-section'")],
  ['and no longer finds it by hand in #30\'s list',
    sectionScreen.includes('const section = detail?.section ?? null')
      && !sectionScreen.includes('.find((one) => one.sectionNo === sectionNo)')],
  ['#37 gates the page, since nothing else means anything without it',
    sectionScreen.includes('if (one.ok) { setDetail(one.bodyJson); setProblem(null) }')],
  ['#30 is kept only to answer whether the FILTERED list includes it',
    sectionScreen.includes('inFilteredList')],
  ['and that distinction is explained where it shows',
    sectionScreen.includes('That is the filter working, not the section missing')],
  ['all three reads still go in parallel', sectionScreen.includes('await Promise.all([')],
)

for (const [label, ok] of classChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nEvery onChange unwraps the event')
// THE TRAP IS THAT THE TWO KIT COMPONENTS DISAGREE, and both are correct:
//
//   Input / TextArea  pass everything through to a plain <input>, so onChange gets the EVENT
//   Select            already does onChange(e.target.value), so its handler gets the VALUE
//
// So `onChange={setSort}` on a Select is right and `onChange={setYear}` on an Input is a bug
// that stores the whole React event object in state and posts it as the field. That is what
// happened on the Classes screen, and nothing caught it: the static checks read source text and
// the screen replays build their own request bodies, so neither renders a form and types in it.
//
// Which is why this check has to know the tag, not just the handler - an earlier version flagged
// five correct Select call sites.
const RAW_EVENT_TAGS = /^(Input|TextArea|input|textarea)$/
const eventChecks = []
for (const file of sourceFiles('src')) {
  if (file.endsWith('Kit.jsx') || file.endsWith('Select.jsx')) continue
  const body = readFileSync(file, 'utf8')
  const where = file.replace('src/', '')

  // A curried field setter must read .target.value off its own argument.
  for (const m of body.matchAll(/const \w+ = \(\w+\) => \((\w+)\) =>([^\n]*)/g)) {
    const [, arg, rest] = m
    if (/setForm|setState|set[A-Z]/.test(rest) && !rest.includes(`${arg}.target`)) {
      eventChecks.push([`${where}: a field setter ignores the event`, false])
    }
  }

  // A no-op handler is readOnly by another name, and it slips past both the disabled check
  // above and the unwrapping check below. Caught once on the Classes edit form.
  for (const m of body.matchAll(/onChange=\{\(\) => \{\}\}/g)) {
    eventChecks.push([`${where}: onChange={() => {}} is readOnly by another name`, false])
  }

  // onChange={setSomething} is only wrong on a tag that passes the raw event through.
  for (const m of body.matchAll(/onChange=\{(set[A-Z]\w*)\}/g)) {
    const before = body.slice(0, m.index)
    const tag = [...before.matchAll(/<([A-Za-z][\w.]*)/g)].pop()?.[1] ?? ''
    if (RAW_EVENT_TAGS.test(tag)) {
      eventChecks.push([`${where}: <${tag} onChange={${m[1]}}> stores the event, not the value`,
        false])
    }
  }
}
if (eventChecks.length === 0) {
  eventChecks.push(['no Input or TextArea hands a raw event to a state setter', true])
}
for (const [label, ok] of eventChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nNavigation')
// ----------------------------------------------------------------- people / organization
//
// #9, #12 and #13. THE THREE THINGS WORTH GUARDING are the ones a plausible wrong implementation
// would get wrong quietly: a tree that pages, an orphan that vanishes, and a code that is derived
// from a name it does not move with.
console.log('\nPeople / Department')
if (!catalogue.includes('GROUP_PEOPLE_DEPARTMENT')) {
  console.log('  THREW  the catalogue has no GROUP_PEOPLE_DEPARTMENT — was it renamed? '
    + 'Every check below would slice an empty string and report nonsense.')
  fail++
}
const peopleCatalogue = catalogue.slice(catalogue.indexOf('GROUP_PEOPLE_DEPARTMENT'))
// The group's order is create-department, create-position, list-departments — the order they were
// built in, not the order they are numbered. Slicing on the numbered order gave three empty
// strings and six checks that passed on nothing.
const orgDeptEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('create-department'),
  peopleCatalogue.indexOf('create-position'))
const orgPosEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('create-position'),
  peopleCatalogue.indexOf('update-position'))
const orgSeatEditEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('update-position'),
  peopleCatalogue.indexOf('list-departments'))
// BOTH ENDS, ALWAYS. update-department was inserted between these two on 2026-09-15, and a slice
// that still ran list-departments -> get-department would have swallowed it whole — every #12
// check would then have passed on #10's text as well as its own.
const orgListEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('list-departments'),
  peopleCatalogue.indexOf('update-department'))
const orgEditEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('update-department'),
  peopleCatalogue.indexOf('get-department'))
// BOTH ENDS, AGAIN. list-positions and get-position were appended after get-department on
// 2026-09-16; a slice still running get-department -> API_CATALOG would swallow both, and every
// #52 check would pass on #15's and #53's text as well as its own.
const orgDetailEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('get-department'),
  peopleCatalogue.indexOf('list-positions'))
const orgSeatListEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('list-positions'),
  peopleCatalogue.indexOf('get-position'))
const orgSeatDetailEntry = peopleCatalogue.slice(peopleCatalogue.indexOf('get-position'),
  peopleCatalogue.indexOf('export const API_CATALOG'))
const orgDetailScreen = readFileSync('src/pages/school/people/DepartmentDetail.jsx', 'utf8')
const orgSeatScreen = readFileSync('src/pages/school/people/PositionDetail.jsx', 'utf8')
const orgSeatListScreen = readFileSync('src/pages/school/people/Positions.jsx', 'utf8')
const timetableScreen = readFileSync('src/pages/school/academics/Timetable.jsx', 'utf8')
const timetableViewScreen = readFileSync('src/pages/school/academics/TimetableView.jsx', 'utf8')
const timetableDayScreen = readFileSync('src/pages/school/academics/TimetableDay.jsx', 'utf8')
const timetableReplaceScreen = readFileSync('src/pages/school/academics/TimetableReplace.jsx', 'utf8')
const timetableCopyScreen = readFileSync('src/pages/school/academics/TimetableCopy.jsx', 'utf8')
const sectionDayScreen = readFileSync('src/pages/school/academics/SectionDay.jsx', 'utf8')
const teacherDayScreen = readFileSync('src/pages/school/academics/TeacherDay.jsx', 'utf8')
const entryFormsScreen = readFileSync('src/pages/school/academics/TimetableEntryForms.jsx', 'utf8')
// The file holds both dialogs. #3 legitimately takes a section and a slot type; #4 must not,
// so the "not editable" guard reads only the patch half.
const patchFormScreen = entryFormsScreen.slice(entryFormsScreen.indexOf('export function PatchEntryModal'))

const screensFile = readFileSync('src/screens.js', 'utf8')
// THE BADGE COUNTS WHAT IS BUILT, and it was maintained by hand until it drifted: the staff
// submodule still said 3 on 2026-09-16, five endpoints after that stopped being true. So it is
// checked against the catalogue the tester actually drives. endpoints.js is plain JS with no JSX,
// so it imports directly; screens.js cannot, because it pulls in every page.
//
// PARSED BY BLOCK, NOT BY A PAIRING REGEX. `endpoints:` sits BEFORE `group:` in some submodules
// and after it in others, so a group->endpoints regex pairs half of them with the wrong number —
// it read "Plans / Subscriptions" as 1 when the file says 10.
//
// SUMMED PER GROUP, because two submodules can share one. People / Department is departments
// plus positions, and neither alone equals the catalogue group.
const { API_CATALOG: LIVE_CATALOG } = await import('./src/config/endpoints.js')
const SURFACE_COUNTS = (() => {
  const blocks = []
  let cur = null
  for (const line of screensFile.split('\n')) {
    if (line === '          {') { if (cur) blocks.push(cur.join('\n')); cur = [] }
    else if (cur) cur.push(line)
  }
  if (cur) blocks.push(cur.join('\n'))
  const summed = {}
  for (const text of blocks) {
    const g = text.match(/group: '([^']+)'/)
    const e = text.match(/endpoints: (\d+)/)
    if (g && e) summed[g[1]] = (summed[g[1]] || 0) + Number(e[1])
  }
  return Object.entries(summed).map(([group, declared]) => {
    const found = LIVE_CATALOG.find((one) => one.module === group)
    return [group, declared, found ? found.endpoints.length : -1]
  })
})()

// A PATH PARAMETER IS DECLARED WITH `name`, NOT `key`, and the difference is silent.
// buildCall reads `param.name`; an entry written with `key` leaves the placeholder unsubstituted
// and the request goes out as `/inquiries/%7BinquiryId%7D`, which the server answers with a
// perfectly sensible 404 about an id of "{inquiryId}". Nothing failed loudly — the screen showed
// a documented refusal — so it looked like a working page. Found by hand on 2026-09-24, one entry
// in, which is one too many for something this quiet.
const PATH_PARAM_SHAPE = LIVE_CATALOG.flatMap((group) =>
  group.endpoints.flatMap((one) =>
    (one.pathParams || []).map((param) => [one.id, param])))

// Every `{placeholder}` in a path needs an entry to fill it. The same failure from the other
// side: a path that grew a segment nobody declared.
const PATH_PARAM_COVER = LIVE_CATALOG.flatMap((group) =>
  group.endpoints.map((one) => {
    const wanted = [...one.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1])
    const declared = (one.pathParams || []).map((param) => param.name)
    return [one.id, wanted.filter((w) => !declared.includes(w))]
  }))

// PRE-EXISTING DRIFT, recorded rather than asserted. These four were already wrong before the
// position reads were built, in modules that work did not touch, and quietly "fixing" a badge in
// somebody else's module is a claim about what is built there that this session has not checked.
// Listed so they are visible rather than hidden behind a passing suite.
const KNOWN_STALE_BADGES = [
  'Plans / Subscriptions',
  'Plans / All subscriptions',
  'Core / Academic Year',
  'Academics / Classes',
]
const staffCatalogue = catalogue.slice(catalogue.indexOf('GROUP_PEOPLE_STAFF'))
const staffEntry = staffCatalogue.slice(staffCatalogue.indexOf('create-staff'),
  staffCatalogue.indexOf('list-staff'))
const staffListEntry = staffCatalogue.slice(staffCatalogue.indexOf('list-staff'),
  staffCatalogue.indexOf('update-staff'))
const staffEditEntry = staffCatalogue.slice(staffCatalogue.indexOf('update-staff'),
  staffCatalogue.indexOf('get-staff'))
const staffGetEntry = staffCatalogue.slice(staffCatalogue.indexOf('get-staff'),
  staffCatalogue.indexOf('update-employment'))
const employEditEntry = staffCatalogue.slice(staffCatalogue.indexOf('update-employment'),
  staffCatalogue.indexOf('employment-status'))
const statusEntry = staffCatalogue.slice(staffCatalogue.indexOf('employment-status'),
  staffCatalogue.indexOf('employment-history'))
const historyEntry = staffCatalogue.slice(staffCatalogue.indexOf('employment-history'),
  staffCatalogue.indexOf('employ-staff'))
const employEntry = staffCatalogue.slice(staffCatalogue.indexOf('employ-staff'),
  staffCatalogue.indexOf('export const API_CATALOG'))
const staffDetailScreen = readFileSync('src/pages/school/people/StaffDetail.jsx', 'utf8')
const staffScreen = readFileSync('src/pages/school/people/StaffList.jsx', 'utf8')
const orgDeptScreen = readFileSync('src/pages/school/people/Departments.jsx', 'utf8')
const orgAddDept = readFileSync('src/pages/school/people/AddDepartment.jsx', 'utf8')
const peopleChecks = [
  // #9
  ['#9 posts to the school surface, with no year in the path',
    /path: "\/schools\/current\/departments"/.test(orgDeptEntry)
      && !orgDeptEntry.includes('{year}')],
  ['the code is documented as given, never derived',
    orgDeptEntry.includes('given, never derived')],
  ['and as upper-cased, so ADMIN and admin collide',
    orgDeptEntry.includes('upper-cased')],
  ['two units may share a name — only the code is unique',
    orgDeptEntry.includes('only the code is unique')],
  ['the head is validated to exist but NOT to be employed',
    orgDeptEntry.includes('NOT to be employed')],
  ['gate 4 is documented as not running, with the reason',
    orgDeptEntry.includes('Two gates, not three')
      && orgDeptEntry.includes('outlives any year')],

  // #12 — the tree
  ['#12 reads the departments',
    /path: "\/schools\/current\/departments"/.test(orgListEntry)
      && orgListEntry.includes('method: "GET"')],
  ['it documents TWO response shapes', orgListEntry.includes('two response shapes')],
  ['the tree refusing to be paged is documented, with the reason',
    orgListEntry.includes('TREE_CANNOT_BE_PAGED')
      && orgListEntry.includes('cuts children off their parents')],
  ['and it is a listed refusal, not just prose',
    /code: "TREE_CANNOT_BE_PAGED"/.test(orgListEntry)],
  ['the orphan case is documented as LIFTED, not dropped',
    orgListEntry.includes('lifted to the top') && orgListEntry.includes('not dropped')],
  ['and it is a test case, because it is the interesting one',
    orgListEntry.includes('THE ORPHAN CASE')],
  ['the visited set is justified by #10, not by habit',
    orgListEntry.includes('visited set') && orgListEntry.includes('#10 will')],
  ['the tiebreaker is justified by names not being unique',
    orgListEntry.includes('Two units may share a name')],
  ['search covers the code as well as the name',
    orgListEntry.includes('name** or') || orgListEntry.includes('name \*\*or\*\*')
      || orgListEntry.includes('(name **or** code)')],

  // #13
  ['#13 posts to the positions surface',
    /path: "\/schools\/current\/positions"/.test(orgPosEntry)],
  ['it says a position has no code', orgPosEntry.includes('A position has no code')],
  ['and why the index went with the field',
    orgPosEntry.includes('exactly **one** row per school')],
  ['the title carries uniqueness, scoped to the department',
    orgPosEntry.includes('POSITION_TITLE_TAKEN')
      && orgPosEntry.includes('different** department is fine')],
  ['a retired position keeping its title is documented',
    orgPosEntry.includes('A retired position keeps its title')],
  ['the department must be ACTIVE, not merely present',
    orgPosEntry.includes('DEPARTMENT_NOT_ACTIVE')],
  ['the reporting line crossing departments is deliberate',
    orgPosEntry.includes('crosses departments on purpose')],
  ['approvedHeadcount following the model over the plan is stated',
    orgPosEntry.includes('follows the model, not the plan')],

  // The screen
  ['the page reads #12 for the list', orgDeptScreen.includes("call('list-departments'")],
  ['it creates through #9, and no longer through #13',
    orgAddDept.includes("call('create-department'") && !orgDeptScreen.includes("call('create-position'")],
  ['the list asks for a TOP-LEVEL unit, with no parent box to fill',
    orgDeptScreen.includes('parent={null}')],
  ['and it LISTS only the top level, because a sub-unit belongs to its parent page',
    orgDeptScreen.includes("useState('true')")],
  ['the filter is still a select, so every depth is one click away',
    orgDeptScreen.includes('options={TRISTATE}')
      && orgDeptScreen.includes("setTopLevelOnly('')")],
  ['an empty search says which filter emptied it, rather than looking broken',
    orgDeptScreen.includes('Sub-departments are excluded while Top level only is on')
      && orgDeptScreen.includes('Search every depth')],
  ['and the tree warns that the same filter amputates it',
    orgDeptScreen.includes('strips the children out of the read a tree is built from')],
  ['the parent box is drawn only when a unit asked, not hidden behind a disabled attribute',
    orgAddDept.includes('{parent ? (') && !/disabled/.test(orgAddDept)],
  ['the list holds no session-only table of seats it wrote',
    !orgDeptScreen.includes('Positions created here')],
  ['and no seat button anywhere on it — a seat belongs to one unit, so it is added on that page',
    !orgDeptScreen.includes('Add a seat') && !orgDeptScreen.includes('Add a position')],
  ['the tree renders nested, not flattened', orgDeptScreen.includes('function TreeNode')],
  ['a lifted node is marked on screen, not shown as an ordinary root',
    orgDeptScreen.includes('lifted to top')],
  // THE TESTER RULE: a documented refusal must stay reachable from the screen.
  ['paging parameters can still be sent in tree mode, so the 400 is reachable',
    orgDeptScreen.includes('include paging parameters')],
  ['and the page explains that refusal rather than hiding it',
    orgDeptScreen.includes('TREE_CANNOT_BE_PAGED')],
  ['the department id stays editable when adding a seat, so its refusals are reachable',
    orgDetailScreen.includes('change it to reach DEPARTMENT_NOT_ACTIVE or NOT_FOUND')],

  // #14 — the seat edit. The endpoint that can write a reporting cycle, so the one that walks.
  ['#14 is a PATCH on the id',
    /method: "PATCH"/.test(orgSeatEditEntry) && /path: "\/schools\/current\/positions\/{id}"/.test(orgSeatEditEntry)],
  ['a position cannot move department, and the reason is recorded',
    orgSeatEditEntry.includes('a position cannot move department')
      && orgSeatEditEntry.includes('rewrite where every past holder worked')],
  ['the cycle walk is here rather than on #13, and it says why',
    orgSeatEditEntry.includes('POSITION_CYCLE')
      && orgSeatEditEntry.includes('a brand-new position has nothing reporting to it')],
  ['the walk goes up the WHOLE chain, not one level',
    orgSeatEditEntry.includes('A LOOP UP THE CHAIN')],
  ['and carries a visited set, so a cycle already stored cannot hang it',
    orgSeatEditEntry.includes('visited set')],
  ['the title is unique per department, retired positions included',
    orgSeatEditEntry.includes('POSITION_TITLE_TAKEN')
      && orgSeatEditEntry.includes('retired positions included')],
  ['its own title in another case is a correction, not a collision',
    orgSeatEditEntry.includes('correction, not a collision')],
  ['turning teaching off warns rather than refusing',
    orgSeatEditEntry.includes('A warning rides on a')],
  ['the two checks that are NOT implemented are named, with why and who owes them',
    orgSeatEditEntry.includes('POSITION_STILL_FILLED')
      && orgSeatEditEntry.includes('HEADCOUNT_BELOW_FILLED')
      && orgSeatEditEntry.includes('could only ever be zero')],
  ['and the department is deliberately NOT checked here, unlike #13',
    orgSeatEditEntry.includes('DEPARTMENT_NOT_ACTIVE') && orgSeatEditEntry.includes('would strand it')],

  // The seat edit modal on the screen.
  ['a seat is edited from its row',
    orgDetailScreen.includes("call('update-position'") && orgDetailScreen.includes('function EditPosition')],
  ['the row IS the document, so nothing is read first',
    orgDetailScreen.includes('setPositionTarget(one)')],
  ['it sends only what changed',
    orgDetailScreen.includes('if (current.title !== initial.title)')],
  ['the department is shown as TEXT, not a box that is greyed out',
    orgDetailScreen.includes('Department, which #14 never accepts')],
  ['a warning renders apart from the refusal, so it never reads as a failure',
    orgDetailScreen.includes('saved, with a warning')],

  // #10 — the edit. Lives on the unit's page, and refuses two fields on purpose.
  ['#10 is a PATCH on the id',
    /method: "PATCH"/.test(orgEditEntry) && /path: "\/schools\/current\/departments\/{id}"/.test(orgEditEntry)],
  ['absent means leave alone, and an empty body is refused rather than a quiet 200',
    orgEditEntry.includes('NOTHING_TO_UPDATE') && orgEditEntry.includes('no-op')],
  ['a body of ONLY uneditable fields counts as empty too',
    orgEditEntry.includes('ONLY UNEDITABLE FIELDS')],
  ['the code is never editable, and the reason is recorded',
    orgEditEntry.includes('Nothing joins on it, which is exactly what makes editing it')],
  ['the parent is never editable either — a unit cannot be moved',
    orgEditEntry.includes('a unit cannot be moved')],
  ['and the consequence is stated: nothing can write a cycle any more',
    orgEditEntry.includes('can write a cycle')],
  ['the name is replaced, never removed',
    orgEditEntry.includes('DEPARTMENT_NAME_REQUIRED')],
  ['"" clears the description and the head',
    orgEditEntry.includes('clears it \u2014 the unit has no named head')
      || orgEditEntry.includes('clears it — the unit has no named head')],
  ['retiring carries #11\'s refusal, naming how many seats',
    orgEditEntry.includes('DEPARTMENT_NOT_EMPTY') && orgEditEntry.includes('naming how many')],
  ['sub-departments do NOT block a retire, because #12 lifts them',
    orgEditEntry.includes('Sub-departments do not block it')
      || orgEditEntry.includes('do NOT block it')],
  ['restoring has no check at all',
    orgEditEntry.includes('Restoring has no check')],
  ['a refused head leaves the whole write unlanded',
    orgEditEntry.includes('changes neither')],

  // The edit modal on the screen.
  ['the unit page is where a unit is edited',
    orgDetailScreen.includes("call('update-department'") && orgDetailScreen.includes('function EditDepartment')],
  ['it sends only what changed, so an untouched field never appears in the body',
    orgDetailScreen.includes('if (current.name !== initial.name)')],
  ['which makes the empty-body 400 reachable by saving without typing',
    orgDetailScreen.includes('the body is `{}` and the API answers 400 NOTHING_TO_UPDATE')],
  ['the code and parent are shown as TEXT, not as boxes that are greyed out',
    orgDetailScreen.includes('Code, which #10 never accepts')
      && orgDetailScreen.includes('Parent, which #10 never accepts')],
  ['and the edit re-reads #52 rather than patching the page in place',
    orgDetailScreen.includes('onSaved={load}')],
  ['a sub-department row opens that unit on this same page',
    orgDetailScreen.includes("navigate(detailPath('school', 'people', 'departments'")
      && orgDetailScreen.includes('data-opens')],
  ['and the parent links back up, because the rows only go down',
    orgDetailScreen.includes("<Link to={detailPath('school', 'people', 'departments',")],
  ['a modal does not survive the route param changing under it',
    orgDetailScreen.includes('setEditTarget(null); setPositionTarget(null); setPositionOpen(false); setSubOpen(false) }, [id])')],
  ['every sub-department row carries its own edit',
    orgDetailScreen.includes('openEditor(one.departmentDocsId)')],
  ['and editing a row stops the click, or it would navigate away first',
    orgDetailScreen.includes('event.stopPropagation()\n                          openEditor(one.departmentDocsId)')],
  ['which reads that row\'s full document first, because a row is only a summary',
    orgDetailScreen.includes("call('get-department'") && orgDetailScreen.includes('setEditTarget(result.ok')],
  ['and nothing about it is gated on a loading state',
    !/busy=\{[^}]*\}\s*onClick=\{\(\) => openEditor/.test(orgDetailScreen)],

  // #52 — the detail PAGE. A row opens an address, not a modal.
  ['#52 reads one unit in full',
    /path: "\/schools\/current\/departments\/{id}"/.test(orgDetailEntry)],
  ['it is documented as not being in the original plan',
    orgDetailEntry.includes('Not in the original plan')],
  ['the head resolving to a name AND NOTHING ELSE is documented',
    orgDetailEntry.includes('name and nothing else')
      && orgDetailEntry.includes('no authorization')],
  ['a dangling parent or head being omitted rather than a 404 is documented',
    orgDetailEntry.includes('omitted, not a 404')],
  ['and both directions are test cases',
    orgDetailEntry.includes('A DELETED HEAD') && orgDetailEntry.includes('A DELETED PARENT')],
  ['direct sub-departments only, with #12 named as the subtree',
    orgDetailEntry.includes('Direct sub-departments only')],
  ['the response names sub-departments, never children',
    orgDetailEntry.includes('subDepartments') && orgDetailEntry.includes('subDepartmentCount')
      && !/\bchildCount\b/.test(orgDetailEntry)],
  ['and the unit above is parentDepartment, never parent',
    orgDetailEntry.includes('parentDepartment')],
  ['the #15 boundary is stated, including who wins',
    orgDetailEntry.includes('#15 wins and this trims')],

  // The screen — a page, not a modal.
  ['a department row opens its own page, not a modal',
    orgDeptScreen.includes("navigate(detailPath('school', 'people', 'departments'")],
  ['the row is marked as clickable, so the cursor says so',
    orgDeptScreen.includes('data-opens')],
  ['and the list no longer holds a detail modal',
    !orgDeptScreen.includes('function DepartmentDetail')],
  ['a seat is created from the unit\'s own page, where #13\'s departmentDocsId is',
    orgDetailScreen.includes("call('create-position'") && orgDetailScreen.includes('function AddPosition')],
  ['and the new seat appears by re-reading #52, not by being remembered',
    orgDetailScreen.includes('onAdded={load}')],
  ['a sub-department is added from its parent\'s page, where #9\'s parent id is',
    orgDetailScreen.includes('<AddDepartment') && orgDetailScreen.includes('parent={data ?? { departmentDocsId: id }}')],
  ['the parent id is pre-filled but stays editable, so a 404 and a top-level unit are both reachable',
    orgAddDept.includes("parent?.departmentDocsId ?? ''")
      && orgAddDept.includes('blank makes it top level')],
  ['the detail page reads #52', orgDetailScreen.includes("call('get-department'")],
  ['it is the only screen that shows a resolved name',
    orgDetailScreen.includes('headStaff.fullName')],
  ['and it says which, when there is none',
    orgDetailScreen.includes('none named, or the record was deleted')],
  ['it links back to the list', orgDetailScreen.includes('All departments')],
  ['and says the filled count is deliberately absent',
    orgDetailScreen.includes('The filled count is not here')],
  ['the page reads subDepartments, not children',
    orgDetailScreen.includes('data?.subDepartments') && !orgDetailScreen.includes('data?.children')],
  ['and parentDepartment, not parent',
    orgDetailScreen.includes('data?.parentDepartment') && !/data\?\.parent\b/.test(orgDetailScreen)],
  ['the tree node recurses on subDepartments',
    orgDeptScreen.includes('node.subDepartments.map') && !orgDeptScreen.includes('node.children')],
  ['nothing on the detail page is disabled', !/disabled/.test(orgDetailScreen)],
  ['nothing in the department modal is disabled', !/disabled/.test(orgAddDept)],
  ['nothing on this screen is disabled', !/disabled/.test(orgDeptScreen)],
]
for (const [label, ok] of peopleChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

const html = at('/platform-plans/subscriptions')
const checks = [
  // The surface is the biggest question in this API, so both are always on offer.
  ['both surfaces are in the side panel', html.includes('>Platform<') && html.includes('>School<')],
  ['the current module is marked active', html.includes('nav-item is-active')],
  // The body navbar must show this module's submodules and only this module's.
  ["the navbar offers this module's submodules",
    html.includes('Plan catalogue') && html.includes('Subscriptions')],
  ["and not another module's", !html.includes('Academic years')],
  // Platform › Plans and School › Plans are different endpoints. The line saying which is the
  // only thing telling the two screens apart.
  ['every submodule links to the plan it was built from',
    (() => {
      const ids = [...screensSource.matchAll(/id: '([a-z-]+)',\n\s+readme: '([^']+)'/g)]
      return ids.length >= 11 && ids.every(([, , path]) => existsSync(`../${path}`))
    })()],
  ['the link is built from ONE base, so a merge is one line to change',
    screensSource.includes('REPO_README_BASE')
      && (screensSource.match(/https:\/\/github\.com/g) || []).length === 1],
  ['and it is rendered once, in the navbar every screen passes through',
    moduleNavSource.includes('readmeUrl(active)') && moduleNavSource.includes('target="_blank"')],
  ['it names the SUBMODULE\'s plan, not the module\'s — academics files two',
    moduleNavSource.includes('module.submodules.find(')],
  // #1 — the person. The other half of the module's phase 1.
  ['#1 is a POST to the staff surface',
    /method: "POST"/.test(staffEntry) && /path: "\/schools\/current\/staff"/.test(staffEntry)],
  ['it is documented as the write five other modules wait for',
    staffEntry.includes('five other modules are waiting for')],
  ['employeeNo is generated and never accepted',
    staffEntry.includes('generated, never accepted') && staffEntry.includes('ignored, not refused')],
  ['the number is atomic AND per school, with both reasons given',
    staffEntry.includes('Atomic') && staffEntry.includes('per school')],
  ['both overrules of the plan on required fields are recorded, with dates',
    staffEntry.includes('because the model requires them')
      && staffEntry.includes('because the school asked for them')
      && staffEntry.includes('2026-09-15') && staffEntry.includes('approvedHeadcount')],
  ['and the consequence for ?hasEmail=false is spelled out, not left to be discovered',
    staffEntry.includes('can no longer match') && staffEntry.includes('written before this rule')],
  ['a phone of only punctuation is refused rather than stored as nothing',
    staffEntry.includes('STAFF_PHONE_REQUIRED')],
  ['a person is not an employee, and the page says where the job lives',
    staffEntry.includes('creates a person, not an employee') && staffEntry.includes('#16')],
  ['no country code is invented, and it says why that is safer',
    staffEntry.includes('No country code is invented')
      && staffEntry.includes('looks right and cannot be called')],
  ['a phone and an email each identify one person, and the overrule is dated',
    staffEntry.includes('STAFF_PHONE_TAKEN') && staffEntry.includes('STAFF_EMAIL_TAKEN')
      && staffEntry.includes('overruled on 2026-09-15')],
  ['both are checked AFTER normalising, or the check is a lie',
    staffEntry.includes('Checked AFTER normalising')],
  ['both indexes are PARTIAL, and the reason is measured rather than asserted',
    staffEntry.includes('partialFilterExpression')
      && staffEntry.includes('74 schools already hold more than one person')],
  ['the service check is named as the enforcement, not the index',
    staffEntry.includes('service check is the enforcement')],
  ['the number is shaped {PREFIX}/{YYYY}/{MM}/{000001}',
    staffEntry.includes('EMP/{YYYY}/{MM}/') && staffEntry.includes('EMP/2026/09/000001')],
  ['and it says a template change does not restyle a school already numbering',
    staffEntry.includes('does not restyle a school already numbering')],
  ['the screen marks both contact fields required',
    /label="Phone number"\s+required/.test(staffScreen)
      && /label="Email address"\s+required/.test(staffScreen)],
  ['and still explains why the indexes stay partial, for the pre-rule rows',
    staffScreen.includes('partial') && staffScreen.includes('765 rows')],
  ['an empty address is stored as no address',
    staffEntry.includes('An empty address is no address')],
  ['the create captures the staffDocsId five modules need',
    staffEntry.includes('variable: "staffDocsId"')],

  // #7 — the list.
  ['#7 is a GET on the staff surface',
    /method: "GET"/.test(staffListEntry) && /path: "\/schools\/current\/staff"/.test(staffListEntry)],
  ['the thin row is documented as the security decision, not an omission',
    staffListEntry.includes('row is deliberately thin')
      && staffListEntry.includes('no authorization yet')],
  ['the sort allowlist is part of that, and it says why',
    staffListEntry.includes('leaks their values through the ordering')],
  ['the four employment filters are named as absent, with what writes them',
    staffListEntry.includes('?employed=') && staffListEntry.includes('EmploymentRecord')
      && staffListEntry.includes('#16')],
  ['and why accepting them would be worse than leaving them out',
    staffListEntry.includes('silently matches nothing')],
  ['the join that arrives with #16 is already settled, and recorded here',
    staffListEntry.includes('page on') && staffListEntry.includes('pages that shrink after filtering')],
  ['search covers the employee number as well as the name',
    staffListEntry.includes('fullName') && staffListEntry.includes('employeeNo')
      && staffListEntry.includes('regex-quoted')],
  ['hasEmail=false is documented as the question a school actually asks',
    staffListEntry.includes('missing contact details') && staffListEntry.includes('exists')],
  ['sorted by name and tiebroken, because two people share a name',
    staffListEntry.includes('tiebroken by employeeNo')
      || staffListEntry.includes('Tiebroken by employeeNo')],
  ['no gate runs on it', staffListEntry.includes('### No gates')],

  // #2 — the edit, which absorbed three endpoints.
  ['#2 is a PATCH on the id',
    /method: "PATCH"/.test(staffEditEntry)
      && /path: "\/schools\/current\/staff\/{id}"/.test(staffEditEntry)],
  ['it records absorbing #3, #4 and #5, with the date',
    staffEditEntry.includes('absorbs #3, #4 and #5') && staffEditEntry.includes('2026-09-15')],
  ['and keeps their reasoning rather than dropping it',
    staffEditEntry.includes('REPLACED WHOLE, never merged')
      && staffEditEntry.includes('worse than no contact')],
  ['{} clears an address, "" clears the photo',
    staffEditEntry.includes('an empty object is no address')],
  ['the enums are named as correctable-not-clearable, with the reason and the fix',
    staffEditEntry.includes('corrected but not removed') && staffEditEntry.includes('JsonNullable')],
  ['employeeNo is never editable, and it says why that matters more here',
    staffEditEntry.includes('printed on things')],
  ['their own phone is not a collision',
    staffEditEntry.includes('already belongs to them')],

  // The edit modal.
  ['the person page edits through #2',
    staffDetailScreen.includes("call('update-staff'") && staffDetailScreen.includes('function EditStaff')],
  ['the address is sent WHOLE, which is the one place "only what changed" does not apply',
    staffDetailScreen.includes('out.currentAddress = strip(current.current)')],
  ['and the form says so, because the rule is surprising',
    staffDetailScreen.includes('An address is replaced, not merged')],
  ['there is no employee-number box on the edit form either',
    !staffDetailScreen.includes("set('employeeNo')")],

  // #8 — one person in full.
  ['#8 is a GET on the id',
    /method: "GET"/.test(staffGetEntry) && /path: "\/schools\/current\/staff\/{id}"/.test(staffGetEntry)],
  ['it is documented as the fullest thing the product returns about a person',
    staffGetEntry.includes('fullest thing this product returns about a human being')],
  ['and #7 hiding that data is named as the REASON this can show it',
    staffGetEntry.includes("#7's row carries none of it")],
  ['the missing authorization is stated where the data is, not only in a README',
    staffGetEntry.includes('authorization the open item that matters most')],
  ['the employment block is absent rather than null or empty, and says why',
    staffGetEntry.includes('the key is **absent**')
      // the sentence wraps in the docs string, so match a fragment that cannot straddle it
      && staffGetEntry.includes('cases a client has to handle')],
  ['and a person without one is named as a REAL state, not scaffolding',
    staffGetEntry.includes('not scaffolding') && staffGetEntry.includes('#1 leaves them in')],
  ['the lookup is school-scoped, and the leak it prevents is spelled out',
    staffGetEntry.includes('a date of birth, a home address and an emergency contact')],

  // #18 — correcting a record, which is not the same thing as moving somebody.
  ['#18 is a PATCH on the RECORD, not the person',
    /method: "PATCH"/.test(employEditEntry)
      && /path: "\/schools\/current\/employment\/{id}"/.test(employEditEntry)],
  ['it is documented as a correction rather than an event',
    employEditEntry.includes('A correction, not an event')],
  ['current is never editable, and the WORSE failure is named',
    employEditEntry.includes('or none do') && employEditEntry.includes('reads as unemployed')],
  ['positionDocsId is never editable, because a transfer is a new record',
    employEditEntry.includes('rewrite where they worked last year')],
  ['a current record cannot be ended or terminated here',
    employEditEntry.includes('EMPLOYMENT_CURRENT_CANNOT_END')
      && employEditEntry.includes('EMPLOYMENT_STATUS_TERMINAL')],
  ['and the neighbour check is named as something no index does',
    employEditEntry.includes('no index covers it')
      && employEditEntry.includes('EMPLOYMENT_OVERLAPS_PREVIOUS')],
  ['a gap is allowed and an overlap is not, with the reason',
    employEditEntry.includes('gap is allowed')],
  ['employmentType is marked as added beyond the plan, with why',
    employEditEntry.includes('not in the plan')],

  // The correct-record modal.
  ['the employment card corrects through #18',
    staffDetailScreen.includes("call('update-employment'")
      && staffDetailScreen.includes('function EditEmployment')],
  ['correcting and promoting are different buttons, because they are different events',
    staffDetailScreen.includes("setRecordOpen(true)") && staffDetailScreen.includes('setHireOpen(true)')],
  ['the position and current are shown as TEXT, not boxes',
    staffDetailScreen.includes('Position, which #18 never accepts')
      && staffDetailScreen.includes('Current, which #18 never accepts')],
  ['and the refusals on a current record stay reachable rather than hidden',
    staffDetailScreen.includes('try it') && staffDetailScreen.includes('is REFUSED on a current record')],

  // 18b — the status change, which is an event and wants a reason.
  ['18b is a POST on the record\'s status',
    /method: "POST"/.test(statusEntry)
      && /path: "\/schools\/current\/employment\/{id}\/status"/.test(statusEntry)],
  ['it says why a status change is not a field on #18',
    statusEntry.includes('not a correction') && statusEntry.includes('cannot demand one')],
  ['five of seven require a reason, and the ENUM is named as deciding',
    statusEntry.includes('requiresReason()')
      && statusEntry.includes('brings its own answer')],
  ['a reason is kept where it is not required',
    statusEntry.includes('kept where it is not required')],
  ['OFFERED being removed is recorded, with what replaces it',
    statusEntry.includes('OFFERED') && statusEntry.includes('future')],
  ['and what that owes #7 is stated rather than left to be discovered',
    statusEntry.includes('What that owes')],
  ['a terminal status closes the record in the same write',
    statusEntry.includes('ends the employment, in the same write')],
  ['and that is named as absorbing #17',
    statusEntry.includes('absorbed #17')],
  ['the two 409s are explained rather than listed',
    statusEntry.includes('EMPLOYMENT_STATUS_UNCHANGED')
      && statusEntry.includes('EMPLOYMENT_NOT_CURRENT')
      && statusEntry.includes('look like fussiness')],

  // The status modal.
  ['the employment card changes status through 18b',
    staffDetailScreen.includes("call('employment-status'")
      && staffDetailScreen.includes('function ChangeStatus')],
  // Each action sits on the row it changes. All three were in the card header first, and seven
  // controls in one row wrapped into a wall the status button could not be found in.
  ['the status button sits on the STATUS row, not in the card header',
    /<td className="muted">Status<\/td>[\s\S]{0,400}?setStatusOpen\(true\)/.test(staffDetailScreen)],
  ['and the correction button beside the record id',
    /<td className="muted">Record id<\/td>[\s\S]{0,400}?setRecordOpen\(true\)/.test(staffDetailScreen)],
  ['the status list mirrors the enum — OFFERED gone, RETIRED present',
    !staffDetailScreen.includes("'OFFERED'") && staffDetailScreen.includes("'RETIRED'")],
  ['the form marks the reason required but never blocks Save',
    staffDetailScreen.includes('required={needsReason}')
      && staffDetailScreen.includes('save without one to see the refusal')],
  ['and it warns BEFORE a terminal status, because a closed record cannot change again',
    staffDetailScreen.includes('ends the employment')
      && staffDetailScreen.includes('refuses every further status change')],
  ['the card shows WHY the record is at its status',
    staffDetailScreen.includes('data.employment.statusReason')],

  // #19 — the history.
  ['#19 is a GET on the person',
    /method: "GET"/.test(historyEntry)
      && /path: "\/schools\/current\/staff\/{id}\/employment"/.test(historyEntry)],
  ['an unknown person is a 404 rather than an empty list, and that is named as the point',
    historyEntry.includes('not an empty list')
      && historyEntry.includes('indistinguishable')],
  ['newest first, with the reason given',
    historyEntry.includes('Newest first') && historyEntry.includes('rare one')],
  ['it is an envelope rather than a bare array, and says why',
    historyEntry.includes('cannot grow a field without breaking every caller')],
  ['not paged, with the same argument the term list lost',
    historyEntry.includes('Not paged') && historyEntry.includes('term list')],
  ['an empty history is a real answer and carries a note',
    historyEntry.includes('empty history is a real answer')],

  // The history card.
  ['the page reads #19 separately from #8',
    staffDetailScreen.includes("call('employment-history'")
      && staffDetailScreen.includes('loadHistory')],
  ['and says why it is not folded into #8',
    staffDetailScreen.includes('a career\'s worth of rows')],
  ['every write on the page refreshes the history too',
    (staffDetailScreen.match(/load\(\); loadHistory\(\)/g) || []).length >= 3],
  ['an open end is shown as the current record rather than left blank',
    staffDetailScreen.includes("<Badge tone=\"good\">current</Badge>")],
  ['and the card states that an empty history differs from an unknown person',
    staffDetailScreen.includes('different answers')],

  // #16 — the write the product was waiting on.
  ['#16 is a POST on the person',
    /method: "POST"/.test(employEntry)
      && /path: "\/schools\/current\/staff\/{id}\/employment"/.test(employEntry)],
  ['it is one endpoint because it is one event, and says what three would cost',
    employEntry.includes('one event') && employEntry.includes('leave two records current')],
  ['both halves come back, and absent "closed" marks a first hire',
    employEntry.includes('both halves') && employEntry.includes('tells a hire from a promotion')],
  ['the transaction is real, and the plan being out of date is recorded',
    employEntry.includes('@Transactional') && employEntry.includes('out of date')],
  ['the index is named as what forces close-before-insert',
    employEntry.includes('school_staff_current_employment_uniq')],
  ['the end date is computed, never sent',
    employEntry.includes('computed, never sent')],
  ['POSITION_FULL warns rather than refusing, and says why',
    employEntry.includes('warning and not a refusal')
      && employEntry.includes('already happened')],
  ['TERMINATED is refused, and OFFERED is named as the case that matters',
    employEntry.includes('EMPLOYMENT_STATUS_TERMINAL') && employEntry.includes('OFFERED')],
  ['overlap with non-current records is allowed, per open item 1',
    employEntry.includes('Overlap with non-current records is NOT checked')],
  ['the filled headcount is counted and never stored',
    employEntry.includes('counted, never stored')],

  // The employ modal.
  ['the detail page employs through #16',
    staffDetailScreen.includes("call('employ-staff'") && staffDetailScreen.includes('function EmployStaff')],
  ['one form, not three — the button renames itself instead',
    staffDetailScreen.includes("'Promote or transfer' : 'Employ'")],
  // SCOPED TO EmployStaff. #18's modal deliberately HAS an effectiveUntil box so its refusal on a
  // current record stays reachable — a whole-file scan started matching that instead.
  ['there is no end-date box on the HIRE form, and the page says why',
    !staffDetailScreen
      .slice(staffDetailScreen.indexOf('function EmployStaff'),
        staffDetailScreen.indexOf('function EditEmployment'))
      .includes("set('effectiveUntil')")
      && staffDetailScreen.includes('no end-date box')],
  ['TERMINATED is still offered, so its refusal stays reachable',
    staffDetailScreen.includes("'TERMINATED'")],
  ['the closed record is shown, because it is what a caller could not know',
    staffDetailScreen.includes('previous record closed')],
  ['and a warning renders apart from the refusal',
    staffDetailScreen.includes('saved, with a warning')],
  ['the employment card shows a real record once there is one',
    staffDetailScreen.includes('data.employment.effectiveFrom')],

  // The detail screen.
  ['a staff row opens its own page',
    staffScreen.includes("navigate(detailPath('school', 'people', 'staff'")
      && staffScreen.includes('data-opens')],
  ['the detail page reads #8', staffDetailScreen.includes("call('get-staff'")],
  ['the PERSON comes first and the employment last — who they are, then what they do',
    staffDetailScreen.indexOf('title="The person"') < staffDetailScreen.indexOf('title="Employment"')],
  ['the header reads the record rather than asserting nobody is employed',
    staffDetailScreen.includes('data.employment.status.toLowerCase()')],
  ['it shows the API\'s own words for why employment is empty',
    staffDetailScreen.includes('data?.employmentNote')],
  // The card stopped being a permanent stub when #16 landed. It now says the EMPTY state is real
  // — entered but not hired — rather than that the endpoint does not exist.
  ['and says an unemployed person is a real state, not a broken row',
    staffDetailScreen.includes('Entered, but not employed')
      && staffDetailScreen.includes('#17 returns them to')],
  ['the page carries the authorization warning where the data is',
    staffDetailScreen.includes('nothing checks who is asking')],
  ['nothing on the detail page is disabled', !/disabled/.test(staffDetailScreen)],

  // The screen.
  ['the staff screen creates through #1',
    staffScreen.includes("call('create-staff'")],
  ['and lists through #7, so the table is the school\'s answer',
    staffScreen.includes("call('list-staff'") && staffScreen.includes('onAdded={load}')],
  // buildCall reads options.query. `queryParams` is silently ignored, so the filters built a URL
  // with nothing on it and the Search button looked broken while every request still succeeded.
  ['every screen passes filters as `query`, the name buildCall actually reads',
    !/call\([^)]*queryParams:/s.test(staffScreen)
      && !/call\([^)]*queryParams:/s.test(orgDeptScreen)],
  ['and EndpointTag is given `query` too, or the tag shows a bare path',
    !/EndpointTag[^/]*queryParams=/.test(staffScreen)
      && !/EndpointTag[^/]*queryParams=/.test(orgDeptScreen)],
  ['employeeNo leads the row, because it is what a school writes down',
    staffScreen.includes('<th>Employee no</th>')],
  ['the table no longer claims to be session-only',
    !staffScreen.includes('This table is session-only')],
  ['it shows no date of birth, and says that is deliberate',
    !staffScreen.includes('<th>Born</th>')
      && staffScreen.includes('security decision on #7')],
  ['and says which filters are missing and what writes them',
    staffScreen.includes('no department, position')],
  ['and says why there is no status column',
    staffScreen.includes('There is no status column')],
  ['there is no employee-number box, and the page says why',
    !staffScreen.includes("set('employeeNo')")
      && staffScreen.includes('no employee-number box')],
  ['nothing on the staff screen is disabled', !/disabled/.test(staffScreen)],

  // #15 — the filled count.
  ['#15 is a GET on the school surface, with no year in the path',
    /method: "GET"/.test(orgSeatListEntry)
      && /path: "\/schools\/current\/positions"/.test(orgSeatListEntry)
      && !orgSeatListEntry.includes('{year}')],
  ['the filled count is documented as computed and never stored',
    orgSeatListEntry.includes('never stored') && orgSeatListEntry.includes('drifts')],
  ['one grouped count for the page, with the N+1 named',
    orgSeatListEntry.includes('N+1')],
  ['vacancies is floored and overFilled is how you tell',
    orgSeatListEntry.includes('negative') && orgSeatListEntry.includes('overFilled')],
  ['and it says why over-filling is reachable at all',
    orgSeatListEntry.includes('#16') && orgSeatListEntry.includes('budget conversation')],
  ['?vacant= admits it costs a read of the whole matching set',
    orgSeatListEntry.includes('short pages')
      && orgSeatListEntry.includes('except')],
  ['?vacant=false is documented as "not vacant" rather than "full"',
    orgSeatListEntry.includes('not vacant')],
  ['filledHeadcount is named as unsortable, with the reason',
    orgSeatListEntry.includes('cannot be sorted on')],
  ['the allowlist is documented as a security control',
    orgSeatListEntry.includes('unindexed')],
  ['the short-page bug has a case of its own',
    orgSeatListEntry.includes('A VACANT PAGE IS FULL, NOT SHORT')],
  ['so does a seat with no teachingPosition key',
    orgSeatListEntry.includes('ne(true)') && orgSeatListEntry.includes('BOTH')],
  ['and the unbalanced bracket',
    orgSeatListEntry.includes('PatternSyntaxException')],

  // #53 — who is in it.
  ['#53 is a GET on one seat',
    /method: "GET"/.test(orgSeatDetailEntry)
      && /path: "\/schools\/current\/positions\/{id}"/.test(orgSeatDetailEntry)],
  ['the count is the list size, and it says why that matters',
    orgSeatDetailEntry.includes('holders.length')
      && orgSeatDetailEntry.includes('nobody can reproduce')],
  ['current holders only, with the history pointed at #19',
    orgSeatDetailEntry.includes('not a history') && orgSeatDetailEntry.includes('#19')],
  ['a broken reference is marked rather than dropped, with the reason',
    orgSeatDetailEntry.includes('MARKED, never dropped')
      && orgSeatDetailEntry.includes('disagree')],
  ['both ids are on a holder row, for the two different edits',
    orgSeatDetailEntry.includes('employmentDocsId addresses')],
  ['nothing sensitive comes back, and it says so',
    orgSeatDetailEntry.includes('no dateOfBirth')],
  ['a retired seat with holders is documented as reachable',
    orgSeatDetailEntry.includes('POSITION_STILL_FILLED')],
  ['and a cross-tenant staff id has a case of its own',
    orgSeatDetailEntry.includes("ANOTHER SCHOOL'S PERSON")],

  // The seat page and the column that leads to it.
  ['a seat has its own address, hung off its unit',
    screensFile.includes("segment: 'positions'")
      && screensFile.includes('PositionDetail')],
  ['and the declaration says why it is not a top-level address',
    screensFile.includes('cannot exist\n              // outside a department')
      || screensFile.includes('outside a department')],
  ['the department page reads #15 as a second call',
    orgDetailScreen.includes("call('list-positions'") && orgDetailScreen.includes('loadFilled')],
  ['and says why the count is not on #52',
    orgDetailScreen.includes('stale the moment')],
  ['a position row opens the seat',
    orgDetailScreen.includes("'positions', one.positionDocsId")],
  ['while its Edit button does not navigate',
    orgDetailScreen.includes('stopPropagation(); setPositionTarget')],
  ['a write on a position refreshes the counts too',
    (orgDetailScreen.match(/load\(\); loadFilled\(\)/g) || []).length >= 3],
  ['an unread count shows a dash, which a zero must not look like',
    orgDetailScreen.includes('different\n                        from a zero')
      || orgDetailScreen.includes('which is different')],
  ['the seat page reads #53',
    orgSeatScreen.includes("call('get-position'")],
  ['it names the person behind each posting and links to them',
    orgSeatScreen.includes("detailPath('school', 'people', 'staff', one.staffDocsId)")],
  ['it shows a posting whose person is missing rather than hiding it',
    orgSeatScreen.includes('a posting with no person')],
  ['an empty seat shows the API\'s own words',
    orgSeatScreen.includes('holdersNote')],
  ['over-filling and a retired-but-filled seat are both called out',
    orgSeatScreen.includes('overFilled') && orgSeatScreen.includes('POSITION_STILL_FILLED')],
  ['and the missing authorization is stated where the data is',
    orgSeatScreen.includes('Nothing checks who is asking')],
  ['nothing on the seat page is disabled', !/disabled/.test(orgSeatScreen)],

  // #15 HAS A SCREEN OF ITS OWN, because its filters had nowhere to be run from.
  ['positions are a submodule, so #15 can actually be run',
    screensFile.includes("id: 'positions'") && screensFile.includes('screen: Positions')],
  ['and it is a read screen — a seat is still created on its department',
    orgSeatListScreen.includes('no "Add" button here')
      || orgSeatListScreen.includes('NO "ADD" BUTTON HERE, ON PURPOSE')],
  ['every filter #15 has is reachable from it',
    ['departmentDocsId', 'vacant', 'active', 'teaching', 'search', 'sort', 'size']
      .every((f) => orgSeatListScreen.includes(f))],
  ['including the sort that is meant to be refused',
    orgSeatListScreen.includes("'filledHeadcount'")
      && orgSeatListScreen.includes('INVALID_SORT_FIELD')],
  ['a row opens the seat at its ONE address, under its department',
    orgSeatListScreen.includes("childPath('school', 'people', 'departments',")],
  ['the page says what ?vacant= costs',
    orgSeatListScreen.includes('short pages')],
  ['nothing on the positions screen is disabled', !/disabled/.test(orgSeatListScreen)],

  // THE BADGE COUNTS WHAT IS BUILT. It said 3 for staff long after #19 landed, so it is now
  // checked against the catalogue rather than maintained by hand.
  ['both People badges match the catalogue groups they name',
    SURFACE_COUNTS
      .filter(([group]) => group.startsWith('People / '))
      .every(([, declared, actual]) => declared === actual)],
  ['and no badge outside the four known-stale ones has drifted',
    SURFACE_COUNTS
      .filter(([group, declared, actual]) => declared !== actual
        && !KNOWN_STALE_BADGES.includes(group))
      .length === 0],

  ['every path parameter is declared with `name`, which is the field buildCall reads',
    PATH_PARAM_SHAPE.every(([, param]) => typeof param.name === 'string' && param.name)],
  ['and none is declared with `key`, which silently substitutes nothing',
    PATH_PARAM_SHAPE.every(([, param]) => !('key' in param))],
  ['every {placeholder} in a path has an entry to fill it',
    PATH_PARAM_COVER.every(([, missing]) => missing.length === 0)],

  // The timetable builder — a grid of class-section columns over period rows.
  ['the timetable is built as a grid of class-section columns',
    timetableScreen.includes('tt-class-head') && timetableScreen.includes('colSpan')],
  ['the columns come from the school\'s own structure, not typed by hand',
    timetableScreen.includes("call('list-school-classes'")
      && timetableScreen.includes("call('list-class-sections'")],
  ['the subject list is that class\'s, with the section rule applied',
    timetableScreen.includes("call('list-class-subjects'")
      && timetableScreen.includes('!sub.sectionNo')],
  ['a subject the section does not study is LABELLED, never hidden',
    timetableScreen.includes('not in ${sec.sectionNo}')],
  ['the year comes from the header picker, not from the dates',
    timetableScreen.includes('pathParams: { year: actingAcademicYear')],
  ['a break is one band across every column',
    timetableScreen.includes('colSpan={columns.length}')],
  ['an empty lesson cell is a free period, not an entry',
    timetableScreen.includes('if (!cell.subjectCode) continue')],
  ['a teacher clash is marked rather than blocked',
    timetableScreen.includes('clashingCells')
      && timetableScreen.includes('also teaching elsewhere')],
  ['and the raw rows stay, for what the grid cannot express',
    timetableScreen.includes("setMode('raw')") && timetableScreen.includes("setMode('grid')")],

  // THREE WAYS TO SAY ONE REQUEST. Custom exists for the day the grid cannot draw: a section
  // running a double period while another runs two singles across the same hours.
  ['all three modes exist and are switched from one place',
    ["setMode('raw')", "setMode('grid')", "setMode('custom')"]
      .every((m) => timetableScreen.includes(m))],
  ['and only one renders at a time',
    ["{mode === 'grid' ? (", "{mode === 'custom' ? (", "{mode === 'raw' ? ("]
      .every((m) => timetableScreen.includes(m))],
  ['a custom slot carries its OWN times, not a row\'s',
    timetableScreen.includes("setSlot(key, index, 'startTime')")
      && timetableScreen.includes("setSlot(key, index, 'endTime')")],
  ['and its own type, subject, teacher, label and room',
    ["'slotType'", "'subjectCode'", "'teacherDocsId'", "'slotLabel'", "'roomDocsId'"]
      .every((f) => timetableScreen.includes(`setSlot(key, index, ${f})`))],
  ['a custom slot is a period only once it has a code and both times',
    timetableScreen.includes("cell.periodCode.trim() === '' || !cell.startTime || !cell.endTime")],
  // EACH SECTION KEEPS ITS OWN LIST. A shared row would force every section to have something
  // at that position, which is the thing this mode exists to stop.
  ['custom slots are keyed by SECTION, not by row',
    timetableScreen.includes('const [customSlots, setCustomSlots]')
      && !timetableScreen.includes('customRows')],
  ['a slot is added at the foot of the section it belongs to',
    timetableScreen.includes('addSlot(key)')
      && timetableScreen.includes('Add a slot to {col.sectionNo}')],
  ['and removed one at a time from the slot itself',
    timetableScreen.includes('removeSlot(key, index)')],
  ['there is no "add a row" in custom mode',
    !timetableScreen.includes('Add a row')],
  ['a section with fewer slots simply renders nothing there',
    timetableScreen.includes('if (!cell) {')],
  ['the custom clash check compares real time windows, not row positions',
    timetableScreen.includes('overlaps(mine.from, mine.to, other.from, other.to)')],
  ['and that overlap is end-exclusive, like the server\'s',
    timetableScreen.includes('aFrom < bTo && bFrom < aTo')],
  ['nothing on the timetable screen is disabled', !/disabled/.test(timetableScreen)],

  // #10 — the year's days, as counts, on its own half of the screen.
  ['the day list reads #10 with the year from the header',
    timetableViewScreen.includes("call('list-timetables'")
      && timetableViewScreen.includes('pathParams: { year: actingAcademicYear }')],
  ['a row shows counts and never periods',
    ['entryCount', 'lessonCount', 'classCount', 'sectionCount', 'teacherCount']
      .every((f) => timetableViewScreen.includes(`row.${f}`))
      && !timetableViewScreen.includes('row.entries')],
  ['from and to are independent, and either may be left empty',
    timetableViewScreen.includes("f, from: e.target.value")
      && timetableViewScreen.includes("f, to: e.target.value")],
  ['and the page says why a row is not the whole day',
    timetableViewScreen.includes('never periods')],
  ['the view half loads staff for its teacher filter and nothing else',
    timetableViewScreen.includes("call('list-staff'")
      && !timetableViewScreen.includes("call('list-school-classes'")],
  ['nothing on the view half is disabled', !/disabled/.test(timetableViewScreen)],

  // Two buttons inside the one screen, not two entries under Academics.
  ['the timetable screen switches between creating and viewing',
    timetableScreen.includes('navigate(CREATE)')
      && timetableScreen.includes('navigate(VIEW)')
      && timetableScreen.includes('>Create timetable<')
      && timetableScreen.includes('>View timetable<')],
  ['exactly one half is showing at a time',
    timetableScreen.includes('hidden={!onCreate}')
      && timetableScreen.includes('hidden={!onView}')],
  ['which half is showing comes from the address, not from state',
    timetableScreen.includes('pathname.startsWith(CREATE)')
      && timetableScreen.includes('pathname.startsWith(VIEW)')
      && !timetableScreen.includes("useState('create')")],
  ['the bare timetable address redirects to the view, and replaces rather than pushes',
    timetableScreen.includes('<Navigate to={VIEW} replace />')],
  ['both named screens are declared where the routes are built',
    screensFile.includes("segment: 'create-timetable'")
      && screensFile.includes("segment: 'view-timetable'")
      && screensFile.includes("fallback: 'view-timetable'")],
  ['and the router is given one route per tab',
    screensFile.includes('submodule.tabs?.items')
      && screensFile.includes('...tabs')],
  ['the day screen goes back to the view, not to the address that redirects to it',
    timetableDayScreen.includes("tabPath('school', 'academics', 'timetable', 'view-timetable')")],
  ['both halves stay mounted, so a half-built grid survives a look at the list',
    timetableScreen.includes('<TimetableBuilder />')
      && timetableScreen.includes('<TimetableView />')],
  ['and a hidden element really is hidden, whatever display its class sets',
    css.includes('[hidden] { display: none !important; }')],
  ['the builder no longer carries the day list',
    !timetableScreen.includes("call('list-timetables'")],
  ['timetable stays one entry under Academics',
    (screensFile.match(/id: 'timetable/g) || []).length === 1],

  // #7 — one day in full, opened from a row of the list.
  ['a row of the day list opens that day',
    timetableViewScreen.includes('data-opens')
      && timetableViewScreen.includes("detailPath('school', 'academics', 'timetable', row.date)")],
  ['and it opens by the DATE, not by the document id',
    !timetableViewScreen.includes("'timetable', row.dailyTimetableDocsId")],
  ['the day screen is registered as the timetable detail',
    screensFile.includes("detail: { param: 'date', screen: TimetableDay }")],
  ['the day screen reads #7 with both the year and the date',
    timetableDayScreen.includes("call('get-timetable'")
      && timetableDayScreen.includes('pathParams: { year: actingAcademicYear ?? \'\', date:')],
  ['a period shows the names the server resolved',
    ['className', 'subjectName', 'teacherName']
      .every((f) => timetableDayScreen.includes(`entry.${f}`))],
  ['and keeps the ids beside them',
    ['classDocsId', 'subjectCode', 'teacherDocsId', 'timetableEntryId']
      .every((f) => timetableDayScreen.includes(`entry.${f}`))],
  ['a room is shown as an id, because #7 never resolves one',
    timetableDayScreen.includes('entry.roomDocsId')
      && !timetableDayScreen.includes('entry.roomName')
      && !timetableDayScreen.includes('entry.roomName')],
  ['stored order is the default and grouping is opt-in',
    timetableDayScreen.includes('useState(false)')
      && timetableDayScreen.includes('Group by section')
      && timetableDayScreen.includes('Stored order')],
  ['the page never sorts the periods itself',
    !/entries\s*\.\s*sort|\[\.\.\.entries\]\.sort|sorted\(/.test(timetableDayScreen)],
  ['a group pairs the class WITH the section',
    timetableDayScreen.includes('JSON.stringify([entry.classDocsId, entry.sectionNo])')],
  ['all three refusals are explained, and none of them predicted',
    ['NOT_A_WORKING_DAY', 'TIMETABLE_NOT_FOUND', 'DATE_OUTSIDE_ACADEMIC_YEAR']
      .every((c) => timetableDayScreen.includes(c))],
  ['the day screen repeats the five counts, for a reader who arrived by link',
    ['entryCount', 'lessonCount', 'classCount', 'sectionCount', 'teacherCount']
      .every((f) => timetableDayScreen.includes(`day.${f}`))],
  ['nothing on the day screen is disabled', !/disabled/.test(timetableDayScreen)],

  // #2 — the full-document replace, behind a button on the day screen.
  ['the day screen can open the replace editor',
    timetableDayScreen.includes('<TimetableReplace')
      && timetableDayScreen.includes('setReplacing')],
  ['and it is closed until somebody opens it',
    timetableDayScreen.includes('useState(false)')
      && timetableDayScreen.includes('replacing && day')],
  ['the editor calls #2 with the year and the date',
    timetableReplaceScreen.includes("call('replace-timetable'")
      && timetableReplaceScreen.includes('date: date ?? \'\'')],
  ['a read carries the version the write requires',
    timetableDayScreen.includes('day.version')
      && timetableReplaceScreen.includes('day.version')],
  ['the version is editable, so a stale one can be sent on purpose',
    timetableReplaceScreen.includes('setVersion(e.target.value)')],
  ['an entry id is editable too, so a borrowed one can be sent on purpose',
    timetableReplaceScreen.includes("setRow(index, 'timetableEntryId')")],
  ['a blank entry id is left out of the body rather than sent empty',
    timetableReplaceScreen.includes('if (row.timetableEntryId.trim()) entry.timetableEntryId')],
  ['the editor says what the draft would destroy BEFORE the write',
    timetableReplaceScreen.includes('wouldRemove')
      && timetableReplaceScreen.includes('would be removed')],
  ['and renders the removed ids the server named, not a count',
    timetableReplaceScreen.includes('answered.removedEntryIds')],
  ['the editor resets by remount, never by copying props in an effect',
    timetableReplaceScreen.includes('key={`${day.dailyTimetableDocsId}:${day.version}`}')
      || timetableDayScreen.includes('key={`${day.dailyTimetableDocsId}:${day.version}`}')],
  ['nothing in the replace editor is disabled', !/disabled/.test(timetableReplaceScreen)],

  // #6 — build one day from another, from the day that is the source.
  ['the day screen can open the copier',
    timetableDayScreen.includes('<TimetableCopy')
      && timetableDayScreen.includes('setCopying')],
  ['and it is closed until somebody opens it',
    timetableDayScreen.includes('open={copying}')
      && timetableDayScreen.includes('setCopying(true)')
      && timetableDayScreen.includes('setCopying(false)')],
  // A DIALOG, not a card below the day — fields on one side, the body they build on the other.
  ['the copier is a modal showing the request body it is building',
    timetableCopyScreen.includes('<Modal')
      && timetableCopyScreen.includes('preview={body}')],
  ['and that body is derived, so the pane is the request rather than a rendering of it',
    timetableCopyScreen.includes('const body = { sourceDate: date }')
      && !timetableCopyScreen.includes('const body = () =>')],
  ['the copier calls #6 with the TARGET in the path and the source in the body',
    timetableCopyScreen.includes("call('copy-timetable'")
      && timetableCopyScreen.includes('date: target')
      && timetableCopyScreen.includes('sourceDate: date')],
  ['its class and section lists are built from the day on screen',
    timetableCopyScreen.includes('entry.classDocsId')
      && timetableCopyScreen.includes('entry.sectionNo')
      && !timetableCopyScreen.includes("call('list-school-classes'")],
  ['a filter is left out of the body when it is not set, never sent empty',
    timetableCopyScreen.includes('if (classDocsId) body.classDocsId')
      && timetableCopyScreen.includes('if (sectionNo) body.sectionNo')],
  ['merge is off unless asked for, like the API assumes',
    timetableCopyScreen.includes('useState(false)')
      && timetableCopyScreen.includes('if (merge) body.merge = true')],
  ['it says how many periods the filter would carry, before the button',
    timetableCopyScreen.includes('wouldCopy')
      && timetableCopyScreen.includes('NOTHING_TO_COPY')],
  ['and it tells 201 built from 200 merged',
    timetableCopyScreen.includes('result.status === 201')
      && timetableCopyScreen.includes('answered.merged')],
  ['nothing in the copier is disabled', !/disabled/.test(timetableCopyScreen)],

  // #8 and #9 — one section's day and one teacher's day, each at its own address.
  ['the timetable screen offers all four jobs',
    ['navigate(CREATE)', 'navigate(VIEW)', 'navigate(SECTION)', 'navigate(TEACHER)']
      .every((one) => timetableScreen.includes(one))
      && timetableScreen.includes('>Section day<')
      && timetableScreen.includes('>Teacher day<')],
  ['and all four are declared where the routes are built',
    ["segment: 'section-day'", "segment: 'teacher-day'"]
      .every((one) => screensFile.includes(one))],
  ['the builder and the list stay mounted; the two lookups do not',
    timetableScreen.includes('hidden={!onCreate}')
      && timetableScreen.includes('hidden={!onView}')
      && timetableScreen.includes('{onSection ? <div className="stack"><SectionDay /></div> : null}')
      && timetableScreen.includes('{onTeacher ? <div className="stack"><TeacherDay /></div> : null}')],
  ['#8 reads with the year, the date, the class and the section',
    sectionDayScreen.includes("call('get-section-day'")
      && ['year:', 'date,', 'classDocsId,', 'sectionNo,']
        .every((one) => sectionDayScreen.includes(one))],
  ['#8 says an empty section is a 200 and a wrong one is a 409',
    sectionDayScreen.includes('SECTION_NOT_IN_CLASS')
      && sectionDayScreen.includes('Nothing scheduled for this section')],
  ['#8 offers a retired section rather than hiding it',
    sectionDayScreen.includes('(retired)')
      && sectionDayScreen.includes('retired section still answers')],
  ['#8 does not re-sort what the server already ordered',
    !/entries\s*\.\s*sort|\[\.\.\.rows\]\.sort|rows\.sort/.test(sectionDayScreen)],
  ['#9 reads with the year, the date and the staff member',
    teacherDayScreen.includes("call('get-teacher-day'")
      && teacherDayScreen.includes('date, teacherDocsId')],
  ['#9 says a free day is a 200 and an unknown id is a 404',
    teacherDayScreen.includes('TEACHER_NOT_FOUND')
      && teacherDayScreen.includes('Nothing on that day')],
  // IT HAD A PICKER AND NO BOX until 2026-10-01, so the 404 named just above could not be
  // produced from the screen at all — a picker only ever offers THIS school's staff.
  ['#9 has an id box beside its picker, so that 404 is reachable',
    teacherDayScreen.includes('<Input value={teacherDocsId}')],
  ['and it defaults to whoever the top bar is acting as',
    teacherDayScreen.includes("useState(actingStaffDocsId ?? '')")
      && teacherDayScreen.includes('— acting staff')],
  ['#9 shows the ends of the day and says they are not "free"',
    teacherDayScreen.includes('day.firstStartTime')
      && teacherDayScreen.includes('day.lastEndTime')
      && teacherDayScreen.includes('#12')],
  ['#9 does not re-sort what the server already ordered',
    !/entries\s*\.\s*sort|\[\.\.\.rows\]\.sort|rows\.sort/.test(teacherDayScreen)],
  ['nothing on either lookup is disabled',
    !/disabled/.test(sectionDayScreen) && !/disabled/.test(teacherDayScreen)],

  // #3, #4 and #5 — the single-entry writes, on the rows of the day they act on.
  ['the day screen can add, correct and remove one period',
    timetableDayScreen.includes('<AddEntryModal')
      && timetableDayScreen.includes('<PatchEntryModal')
      && timetableDayScreen.includes("call('remove-timetable-entry'")],
  ['and the two dialogs show the request body they build',
    entryFormsScreen.includes('preview={body}')
      && (entryFormsScreen.match(/<Modal/g) || []).length === 2],
  ['#3 leaves an empty optional field out of the body rather than sending ""',
    entryFormsScreen.includes('if (form.subjectCode.trim()) body.subjectCode')
      && entryFormsScreen.includes('if (form.teacherDocsId.trim()) body.teacherDocsId')],
  ['#4 sends only what moved, so NOTHING_TO_UPDATE is reachable',
    entryFormsScreen.includes("form[field] !== (entry?.[field] ?? '')")
      && entryFormsScreen.includes('NOTHING_TO_UPDATE')],
  ['#4 gives every clearable field its own clear control, because "" and unchanged look alike',
    entryFormsScreen.includes('const [clearing, setClearing]')
      && entryFormsScreen.includes("body[field] = ''")],
  ['#4 shows what it will not change instead of hiding it',
    patchFormScreen.includes('Not editable:')
      && !patchFormScreen.includes("set('classDocsId')")
      && !patchFormScreen.includes("set('sectionNo')")
      && !patchFormScreen.includes("set('slotType')")],
  ['#4 says a no-op patch is a 200, not a 404',
    entryFormsScreen.includes('matched')
      && entryFormsScreen.includes('value it already has is a 200')],
  ['the patch dialog is keyed on the period, so opening another row starts from that row',
    timetableDayScreen.includes('key={patching?.timetableEntryId}')],
  ['#5 needs no dialog and its answer is rendered',
    timetableDayScreen.includes('setRemoval(')
      && timetableDayScreen.includes('204 · no content')],
  ['and the page says a second removal is a 404, not another 204',
    timetableDayScreen.includes('would be a 404')],
  ['both tables carry the same row actions, from one function',
    (timetableDayScreen.match(/\{actions\(entry\)\}/g) || []).length === 2
      && timetableDayScreen.includes('const actions = (entry) =>')],
  ['nothing in the entry dialogs is disabled', !/disabled/.test(entryFormsScreen)],
  ['no source file carries a NUL byte, which would make it binary to every text tool',
    ![timetableDayScreen, timetableViewScreen, timetableScreen, timetableReplaceScreen,
      timetableCopyScreen, sectionDayScreen, teacherDayScreen, entryFormsScreen, screensFile]
      .some((f) => f.includes('\u0000'))],

  ['the navbar names the surface it acts as', html.includes('module-nav-surface')],
]
for (const [label, ok] of checks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — the date pickers')
//! FIXED TO ONE ZONE. Without this the expected instants depend on the machine running the test,
//! which is how a suite passes locally and fails in CI for a reason nobody can see.
const CRM_IST = Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Calcutta'
  || Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Kolkata'
const crmDateChecks = [
  ['a cleared box sends nothing rather than an empty instant',
    toInstant('') === '' && toLocalInput('') === ''],
  ['nonsense converts to nothing instead of throwing',
    toInstant('nope') === '' && toLocalInput('nope') === '' && crmReadable('nope') === ''],
  ['an instant survives a round trip through the picker',
    toInstant(toLocalInput('2027-01-31T18:29:59Z')) === '2027-01-31T18:29:59Z'],
  ['milliseconds are dropped, so the body carries seconds',
    !toInstant('2027-01-31T23:59:59').includes('.')],
  ['the reading is not the instant — that is the point of showing both',
    toLocalInput('2027-01-31T18:29:59Z') !== '2027-01-31T18:29:59Z' || !CRM_IST],
  ['the compact form keeps the seconds — an end of day is 11:59:59, not 11:59',
    crmCompact('2027-01-31T18:29:59Z').includes('59:59')],
  ['and drops the zone, which the table says once instead',
    !crmCompact('2027-01-31T18:29:59Z').includes('GMT')],
  ['compact survives nonsense the same way the others do',
    crmCompact('') === '' && crmCompact('nope') === ''],
  ['and in IST, 11:59:59 pm really is 18:29:59Z',
    !CRM_IST || toInstant('2027-01-31T23:59:59') === '2027-01-31T18:29:59Z'],
]
for (const [label, ok] of crmDateChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — applications (#17)')
const crmApply = readFileSync('src/pages/school/crm/Applications.jsx', 'utf8')
const applyChecks = [
  ['the screen calls #17', crmApply.includes("call('create-admission-application'")],
  ['and the module is registered', screensFile.includes("id: 'applications',")],

  // THE MODULE'S GATE 4. A picker that offered only OPEN cycles would hide the one refusal that
  // matters most here.
  ['every cycle is offered, not only the OPEN ones',
    crmApply.includes('will be refused') && crmApply.includes('one.status')],
  ['and a non-open choice is called out before it is sent',
    crmApply.includes('CYCLE_NOT_OPEN')],

  // Two refusals live on the class field, and a picker would make both unreachable.
  ['the class is a plain box, so both class refusals stay reachable',
    crmApply.includes('CLASS_NOT_IN_CYCLE_YEAR') && crmApply.includes('CLASS_NOT_IN_CAPACITY')
      && !crmApply.includes("options={[...classes")],
  ['guardians can be removed to nothing, because an empty list is a documented 400',
    crmApply.includes('old.slice(0, -1)')],
  ['the inquiry is optional and says #8 cannot create one yet',
    crmApply.includes('#8 is not built')],
  // THERE IS NO JSON TO BE UNPARSEABLE ANY MORE — the box became rows on 2026-10-01, so the map
  // is built rather than typed. What is left to protect is that NO rows send no field at all,
  // instead of an empty map.
  ['no answer rows means the field is left out, not sent as {}',
    crmApply.includes('...(answers ? { formAnswers: answers } : {})')
      && crmApply.includes('answerPairs.length')],
  // #24 ARRIVED, so the table is the server's answer rather than a log of this session.
  ['the table is #24\'s answer, not a log of what this page started',
    crmApply.includes("call('list-admission-applications'")
      && !crmApply.includes('Started in this session')],
  ['every filter #24 takes is offered',
    ['admissionCycleDocsId', 'appliedClassDocsId', 'status', 'assignedAdmissionOfficerDocsId',
      'fromInquiry', 'search'].every((f) => crmApply.includes(f))],
  ['the sort box offers dateOfBirth, which the allowlist REFUSES',
    crmApply.includes("'dateOfBirth', 'guardians'")],
  ['and the screen says why a child\'s birthday is not orderable',
    crmApply.includes('not data to order by')],
  ['starting one reloads the list rather than pushing a row into it',
    crmApply.includes('onStarted={() => { setPage(0); load() }}')],
  ['a row opens #25 at its own address',
    crmApply.includes("detailPath('school', 'crm', 'applications'")],

  // THE CLASS FIELD IS A PICKER *AND* A BOX. The picker is the convenience; the box is what
  // keeps both of this field's refusals reachable, and neither can be dropped.
  ['the picker offers the CYCLE\'S seat table, not the year\'s whole class list',
    crmApply.includes("call('get-admission-cycle'")
      && !crmApply.includes("call('list-school-classes'")],
  ['one read, because #6 already resolves each className',
    crmApply.includes('already carry the resolved className')],
  ['it re-reads when the cycle changes, because every round has its own table',
    crmApply.includes('[open, form.admissionCycleDocsId]')],
  ['an empty seat table says which endpoint fills it',
    crmApply.includes('#4 is what sets them')],
  ['the typed box survives, so BOTH refusals stay reachable',
    crmApply.includes('the class id, typed')
      && crmApply.includes('CLASS_NOT_IN_CAPACITY')
      && crmApply.includes('CLASS_NOT_IN_CYCLE_YEAR')],
  ['an id outside the seat table warns before sending, without blocking it',
    crmApply.includes('not in this cycle&rsquo;s seat table')],
  // CHOOSING A CYCLE SNAPSHOTS ITS QUESTIONS into the answers box — one key per question, keyed
  // by the question's id, empty for the answer. That is the shape #17 stores, so the box starts
  // as the round's own form rather than as an example from the docs.
  // ROWS, NOT A JSON BOX — 2026-10-01. The map that goes on the wire is folded from the rows, so
  // nobody has to type JSON to answer a question.
  ['choosing a cycle fills one row per question, with the answer blank',
    crmApply.includes('setQuestions(asked)')
      && crmApply.includes("setAnswerRows(asked.map((q) => ({ question: q.question, answer: '' })))")],
  ['there is no JSON box left to type into',
    !crmApply.includes('Form answers (JSON)') && !crmApply.includes('JSON.parse(form.formAnswers)')],
  // BOTH HALVES EDITABLE: the answer because that is the point, the question because sending one
  // the round does not ask is a thing a tester must be able to do.
  ['both the question and the answer are editable, and rows can be added or removed',
    crmApply.includes('{ ...one, question: e.target.value }')
      && crmApply.includes('{ ...one, answer: e.target.value }')
      && crmApply.includes('Add a question and answer')
      && crmApply.includes('old.filter((_, i) => i !== at)')],
  ['the body is folded from the rows, keyed by the question',
    crmApply.includes('Object.fromEntries(answerPairs.map((row) => [row.question.trim(), row.answer]))')],
  // A BLANK ANSWER IS KEPT and a blank QUESTION is not — an empty key matches no question.
  ['a row with no question is left out, and a blank answer is kept',
    crmApply.includes("answerRows.filter((row) => row.question.trim() !== '')")
      && !/answer\.trim\(\) !== ''/.test(crmApply)],
  ['two rows with one question are flagged rather than silently collapsed',
    crmApply.includes('duplicateQuestions') && crmApply.includes('only the LAST of them survives')],
  ['each row says whether the round insists on that answer',
    crmApply.includes("asked.required ? 'required' : 'optional'")
      && crmApply.includes('not asked by this round')],
  ['switching cycles REPLACES the skeleton, because the other round\'s ids answer nothing here',
    crmApply.includes("the OTHER round's")],
  ['a round that asks nothing clears the box and says so',
    crmApply.includes('This round asks nothing beyond the fixed fields')],

  ['and the header note matches what the field actually does now',
    crmApply.includes('THE CLASS IS A PICKER AND A BOX')],
  ['nothing on the screen is disabled', !/disabled/.test(crmApply)],
]
for (const [label, ok] of applyChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — one application (#25)')
const crmApplyDetail = readFileSync('src/pages/school/crm/ApplicationDetail.jsx', 'utf8')
const applyDetailChecks = [
  ['the screen calls #25', crmApplyDetail.includes("call('get-admission-application'")],
  ['the endpoint is in the catalogue', endpointsSource.includes('"get-admission-application"')],
  ['and the submodule has a detail address',
    screensFile.includes('screen: ApplicationDetail,')],

  // WHAT A #24 ROW CANNOT CARRY is the only reason this page exists, so each of those has to
  // actually be on it. A detail screen that showed the same six columns as the list would be a
  // second address for the same information.
  ...['guardians', 'formAnswers', 'evidenceDocumentDocsIds', 'reviews', 'offers']
    .map((field) => [`it shows ${field}, which a list row leaves off`,
      crmApplyDetail.includes(field)]),

  // #19 AND #18 SIT ON THE FORM CARD, moved off the page toolbar 2026-09-30. They act on the
  // declaration this card shows; the toolbar keeps the ones that act on the ADMISSION.
  // #18 SITS ON THE FORM CARD — it corrects the declaration this card shows. #19 was put here
  // too on 2026-09-30 and moved back to the toolbar afterwards; submitting is the whole form
  // leaving DRAFT rather than an edit to what is on the card, so the toolbar is a fair place
  // for it and this guard does not insist otherwise.
  ['correct it sits in the form card head, beside the endpoint tag',
    /action=\{\s*<>\s*<EndpointTag id="get-admission-application"[\s\S]{0,300}?Correct it/
      .test(crmApplyDetail)],
  ['and the toolbar kept the ones that belong to no single card',
    ['They pulled out', 'All applications', 'Refresh']
      .every((label) => crmApplyDetail.includes(`>${label}<`))],
  // #20 SITS ON THE TRANSITION TABLE, moved off the toolbar 2026-09-30 — seven of its rows are
  // #20's, so the button and the thing it does are in one place.
  ['decide it sits in the head of the card holding the transition table',
    /title="Where it can go from here"[\s\S]{0,1200}?action=\{[\s\S]{0,300}?Decide it/
      .test(crmApplyDetail)],

  // COUNTED IN THE TOOLBAR ONLY. "Correct it" is also the confirm button inside #18's and #29b's
  // modals, so counting it across the file says 3 and means nothing — the question is whether
  // the PAGE TOOLBAR still carries a second copy of the two that moved.
  ['the toolbar carries no second copy of the two that moved onto cards',
    !/Correct it|Decide it/.test(crmApplyDetail.slice(
      crmApplyDetail.indexOf('<span className="toolbar-spacer" />'),
      crmApplyDetail.indexOf('<Card')))],

  // GUARDIANS AND ANSWERS SIT INSIDE THE FORM CARD, moved there 2026-09-30. They are what the
  // family declared, the same as the class and the date of birth, and three cards asked the
  // reader to hold one form across three of them.
  ['guardians and form answers are sections of the form, not cards of their own',
    !/title=\{`Guardians/.test(crmApplyDetail) && !/title=\{`Form answers/.test(crmApplyDetail)],
  ['and each still carries its own heading and count',
    crmApplyDetail.includes('<h3 className="card-title">Guardians — {guardians.length}</h3>')
      && crmApplyDetail.includes('<h3 className="card-title">Form answers — {answers.length}</h3>')],
  ['the reviews and offers cards are NOT swept in with them — those are not the declaration',
    /title=\{`Reviews/.test(crmApplyDetail) && /title=\{`Offers/.test(crmApplyDetail)],

  // THE EMPTY ARRAYS ARE THE POINT. "No reviews yet" and "no endpoint that could make a review"
  // look identical on screen, and only one of them is something the person can act on.
  ['an empty reviews list names what would fill it, and what #26 stops short of',
    crmApplyDetail.includes("#26 puts it on somebody's desk")
      && crmApplyDetail.includes('the score and the recommendation are #27')],
  ['an empty offers list does too',
    crmApplyDetail.includes('#29 issues an offer')],
  ['and it names the approval that has to come first',
    crmApplyDetail.includes('#20 is what approves one')],

  // EVERY STAFF FIELD IS A PICKER, A BOX AND A DEFAULT — 2026-10-01. The picker can only offer
  // THIS school's staff, so the box beside it is the only route to 404 STAFF_NOT_FOUND; the
  // default is the top bar's acting staff, which is the nearest thing to "who is asking".
  ['the reviewer and the issuer both default to the acting staff',
    (crmApplyDetail.match(/useState\(actingStaffDocsId \?\? ''\)/g) ?? []).length === 2],
  ['and both offer an off-list acting staff rather than reading as nobody',
    (crmApplyDetail.match(/— acting staff/g) ?? []).length === 2],
  ['each keeps its editable id box, which is what gets sent',
    crmApplyDetail.includes('<Input value={reviewerDocsId}')
      && crmApplyDetail.includes('<Input value={issuedByDocsId}')],

  // #29 STOPPED BEING ONE-OFFER-PER-ADMISSION ON 2026-09-30, and the screen said the opposite in
  // four places. Each of these caught a sentence that would have told the tester a refusal was
  // coming when the call now succeeds — the worst kind of stale copy, because it reads as a rule.
  ['the offers card no longer claims one letter per admission',
    !/one offer letter per admission/i.test(crmApplyDetail)],
  ['it says one LIVE letter instead, which is the rule that replaced it',
    /ONE LIVE LETTER AT A TIME/.test(crmApplyDetail)],
  ['the re-offer button does not promise a refusal it will not get',
    !crmApplyDetail.includes('Offer again — refused')
      && crmApplyDetail.includes("'Offer again'")],
  ['the pre-send note spells out what each status does instead of one blanket answer',
    ['SUPERSEDED', 'revisionNo', 'OFFER_ALREADY_ISSUED']
      .every((word) => crmApplyDetail.includes(word))],
  ['and it names the two that still block, not just the ones that do not',
    /DRAFT<\/span> or <span className="mono">ACCEPTED/.test(crmApplyDetail)],

  // THE PICKER IS THE YEAR NOW, NOT THE SEAT TABLE. A picker built from capacities would hide
  // classes #29 accepts, which is a tester that cannot reach a passing case.
  ['the offered-class picker reads the cycle YEAR rather than only its capacities',
    crmApplyDetail.includes("call('list-school-classes'")],
  ['and the option list is built from those classes, not from the seat rows',
    crmApplyDetail.includes('...classes.map(')],
  ['a class with no seats is MARKED rather than withheld, so it stays testable',
    crmApplyDetail.includes('no seats in this round')],
  ['and the seat table is still read, because which ones were planned is worth seeing',
    crmApplyDetail.includes('capacities ?? []')],
  ['the class hint no longer calls a seatless class a refusal',
    !/no seats for is 409 CLASS_NOT_IN_CAPACITY/.test(crmApplyDetail)],
  ['and it names the line that IS left — the academic year',
    crmApplyDetail.includes('A class of ANOTHER year is still 404 CLASS_NOT_FOUND')],
  ['#29b says the same thing, since it asks through the same helper',
    crmApplyDetail.includes('the same ONE question #29 does')],

  // EVERY PICKER ON #29 NEEDS ITS BOX. A Select can only offer what a read returned, so the
  // refusals that need an id the picker CANNOT hold — another school's staff, another year's
  // class — are unreachable without a free-text box bound to the same value.
  ['the offered class has a picker AND an editable box',
    crmApplyDetail.includes('label="Class id"')
      && crmApplyDetail.includes('<Input value={offeredClassDocsId}')],
  ['the issuer does too, so another school\'s staff id can be pasted',
    crmApplyDetail.includes('label="Staff id"')
      && crmApplyDetail.includes('<Input value={issuedByDocsId}')],
  ['and the box names the refusal only it can reach',
    crmApplyDetail.includes('is 404 STAFF_NOT_FOUND')],

  ['a form whose ROUND IS GONE is called out, not left as three blanks',
    crmApplyDetail.includes('This form&rsquo;s round is gone')],
  ['and the page explains why the class name goes with it',
    crmApplyDetail.includes('classes\n                  are stored per academic year')
      || crmApplyDetail.includes('stored per academic year')],

  ['the reviewer is NAMED now that #26 can fill the field',
    crmApplyDetail.includes('NAMED since #26 arrived')],

  // A FORM ANSWER IS WHATEVER WAS SENT — a number, a boolean, a nested object. Rendering the
  // raw value is how React throws on an object child.
  ['a form answer that is not a string is stringified rather than rendered raw',
    crmApplyDetail.includes('JSON.stringify(answer)')],

  ['it says the evidence list is empty rather than absent, which is a real difference',
    crmApplyDetail.includes('An empty LIST, note')],

  // #19 LIVES HERE, because what it freezes is what this page shows.
  ['the screen calls #19', crmApplyDetail.includes("call('submit-admission-application'")],
  ['the endpoint is in the catalogue',
    endpointsSource.includes('"submit-admission-application"')],
  ['submitting reloads the form, so a refusal can be seen to have changed nothing',
    crmApplyDetail.includes('A refusal changes nothing on the server')],
  ['a DRAFT is told the window is asked NOW, not when the draft started',
    crmApplyDetail.includes('at the moment you press it')],
  ['and a form past DRAFT is told #19 will refuse it — without the button being taken away',
    crmApplyDetail.includes('The button\n                  still sends')
      || crmApplyDetail.includes('still sends, because that refusal is worth being able to see')],
  ['the refusal note names all three codes somebody will actually hit',
    ['INVALID_APPLICATION_TRANSITION', 'CYCLE_NOT_OPEN', 'APPLICATIONS_CLOSED']
      .every((code) => crmApplyDetail.includes(code))],

  // THE STATUS GRAPH. It is a hand-drawn string, so the thing that rots is agreement with the
  // MOVES table beside it — a status added to one and not the other.
  ['the graph is drawn, and DOWN the page so every status owns a line',
    crmApplyDetail.includes('UNDER_REVIEW <────')
      && crmApplyDetail.includes('├──> WAITLISTED ──┐')],
  // WHY IT IS VERTICAL AT ALL. The horizontal drawing put DRAFT and SUBMITTED on the same line
  // as ENROLLED, so the end-of-line marker said the wrong thing about the two statuses that are
  // the only ones any form actually has today.
  ['and the file says why it differs from the README\'s horizontal one',
    crmApplyDetail.includes('got\n * marked after ENROLLED')
      || crmApplyDetail.includes('marked after ENROLLED')],
  ['the back edge from ADDITIONAL_INFORMATION_REQUIRED closes on UNDER_REVIEW',
    crmApplyDetail.includes('ADDITIONAL_INFORMATION_REQUIRED┘')],
  ['every status in the enum is somewhere in the picture',
    ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED', 'WAITLISTED',
      'APPROVED', 'REJECTED', 'WITHDRAWN', 'OFFERED', 'OFFER_ACCEPTED', 'ENROLLED']
      .every((one) => crmApplyDetail.includes(one))],
  ['where the form sits is marked ON the picture',
    crmApplyDetail.includes('◀── this form') && crmApplyDetail.includes('markCurrent(')],
  ['and marking it appends to a line rather than editing one, so the arrows survive',
    crmApplyDetail.includes('never inserted into one')],
  ['the moves table says WHICH endpoint owns each arrow',
    ['#19', '#20', '#21', '#26', '#29', '#30', '#33']
      .every((one) => crmApplyDetail.includes(one))],
  // ELEVEN SINCE #21 LANDED — phase 4 added three (APPROVED and WAITLISTED both reach OFFERED,
  // then OFFER_ACCEPTED) and #21 added the withdrawal. The count is pinned rather than derived so
  // that flipping a flag without building the endpoint is a failure rather than a quiet claim.
  ['exactly eleven moves are marked built, because exactly eleven are',
    (crmApplyDetail.match(/, true\],/g) ?? []).length === 11],
  ['and the page says where the module now runs out of road',
    crmApplyDetail.includes('runs out of road')
      && crmApplyDetail.includes('OFFER_ACCEPTED</span> is built')],
  ['it says no endpoint sets a status by being told to',
    crmApplyDetail.includes('No endpoint sets a status by being told to')],
  ['the current row has a style to be highlighted by',
    readFileSync('src/styles/components.css', 'utf8').includes('tr[data-now]')],

  // #26 LIVES HERE, beside the reviews it creates.
  ['the screen calls #26', crmApplyDetail.includes("call('assign-admission-reviewer'")],
  ['the endpoint is in the catalogue',
    endpointsSource.includes('"assign-admission-reviewer"')],
  // #26's REVIEWER IS A PICKER *AND* A BOX, the same split the class field makes.
  ['the reviewer picker reads this school\'s staff',
    crmApplyDetail.includes("call('list-staff'")],
  ['sorted by a field the allowlist actually accepts',
    crmApplyDetail.includes("sort: 'fullName'")],
  ['and it shows the name, while sending the id',
    crmApplyDetail.includes('one.staffDocsId') && crmApplyDetail.includes('one.fullName')],
  ['the typed box survives, so ANOTHER SCHOOL\'S real staff id stays reachable',
    crmApplyDetail.includes('the staff id, typed')
      && crmApplyDetail.includes("ANOTHER SCHOOL'S REAL staff id")],

  // TYPED INPUTS, without the browser taking over the server's validation.
  ['the round is a number box',
    crmApplyDetail.includes('<Input type="number"')],
  ['with NO min or max, so 0 and 2026 stay sendable',
    !/type="number"[^>]*\bmin=/.test(crmApplyDetail)
      && !/type="number"[^>]*\bmax=/.test(crmApplyDetail)],
  ['and the file says why it is unbounded',
    crmApplyDetail.includes('NUMBER BOX WITH NO min OR max')],
  ['the due date is a datetime picker, because the field is an Instant',
    crmApplyDetail.includes('type="datetime-local"')],
  ['it converts the reading to an instant rather than sending the reading',
    crmApplyDetail.includes('toInstant(local)')],
  ['and shows the instant it will actually send',
    crmApplyDetail.includes('Sends <span className="mono">{dueAt}</span>')],
  ['the role box is plain too, because the server takes a free string',
    crmApplyDetail.includes('A free string, not an enum')],
  ['there is no round box, because the round is counted rather than sent',
    !/label="Round"/.test(crmApplyDetail)
      && !crmApplyDetail.includes('reviewRound: Number(')],
  ['the screen says which round this will be, worked out the way the server does',
    crmApplyDetail.includes('This will be round {nextRound}')
      && crmApplyDetail.includes('reviewsOn.length + 1')],
  ['and it reads that off #25\'s reviews rather than asking for them again',
    crmApplyDetail.includes('application.reviews ?? []')],
  ['a live review on the form warns before sending, without blocking it',
    crmApplyDetail.includes('REVIEW_STILL_OPEN')
      && crmApplyDetail.includes("one.status === 'IN_PROGRESS'")],
  ['a DRAFT is warned about without the button being taken away',
    crmApplyDetail.includes('APPLICATION_NOT_REVIEWABLE')
      && crmApplyDetail.includes('send this anyway and read the refusal')],
  ['and the moves table now marks #26 built',
    crmApplyDetail.includes("'#26 — a reviewer is assigned', true")],

  // THE REVIEWER IS NAMED NOW. #25 resolved it the day #26 could fill it.
  ['a review shows the reviewer\'s NAME, not just an id',
    crmApplyDetail.includes('one.reviewerName')],
  ['and a review row opens that review at its own address',
    crmApplyDetail.includes("childPath('school', 'crm', 'applications'")],
  ['and a reviewer who has left is said so rather than blanked',
    crmApplyDetail.includes('not staff any more')],

  // #20 — THE DECISION.
  ['the screen calls #20', crmApplyDetail.includes("call('decide-admission-application'")],
  ['the endpoint is in the catalogue',
    endpointsSource.includes('"decide-admission-application"')],
  // THE REQUEST NAMES A STATUS NOW, as #3 does — so the picker offers the whole enum, including
  // the three statuses only #29, #30 and #33 can reach. The transition table is what refuses
  // those, and offering them is the only way to see it do so.
  ['the picker offers every status, not a parallel decision vocabulary',
    ['APPROVED', 'REJECTED', 'WAITLISTED', 'ADDITIONAL_INFORMATION_REQUIRED', 'UNDER_REVIEW',
      'OFFERED', 'OFFER_ACCEPTED', 'ENROLLED', 'WITHDRAWN']
      .every((one) => crmApplyDetail.includes(one))],
  ['and the old APPROVE/REJECT/WAITLIST vocabulary is gone',
    !/'(APPROVE|REJECT|WAITLIST|RESUME_REVIEW)'/.test(crmApplyDetail)],
  ['the body sends a status, not a decision',
    crmApplyDetail.includes('status: decision')],
  ['the hint says which are legal without the picker enforcing it',
    crmApplyDetail.includes('is offered anyway')],
  // THE NOTE IS REQUIRED ON EVERY DECISION since 2026-10-01, approvals included — but the BOX is
  // still not required, because a missing one is a documented 400 somebody has to be able to send.
  ['the note is NOT made required in the browser, so the 400 stays reachable',
    crmApplyDetail.includes('Send it empty anyway to read that')
      && crmApplyDetail.includes('nothing here is switched off')],
  ['and the screen says it is required on EVERY decision, not just the refusals',
    crmApplyDetail.includes('REQUIRED ON EVERY DECISION')
      && !crmApplyDetail.includes('NEEDS_A_NOTE')],
  ['the version is pre-filled from what was read, and left editable',
    crmApplyDetail.includes('is what this page last read')],
  ['going back under review explains itself where it will be refused',
    crmApplyDetail.includes('legal from exactly one\n              status')
      || crmApplyDetail.includes('legal from exactly one')],
  ['and the screen says which statuses belong to other endpoints',
    crmApplyDetail.includes("#29's, #30's and #33's consequences")],
  ['a status that can move nowhere says why rather than showing an empty list',
    crmApplyDetail.includes('can be moved nowhere by this endpoint')],

  // THE GRAPH MOVED ON. SUBMITTED can now be decided outright, and #20 owns the back edge.
  ['the graph says a form can be decided with no review at all',
    crmApplyDetail.includes('decides it outright, with no review at all')],
  ['and labels the back edge with the status it asks for',
    crmApplyDetail.includes('ask for UNDER_REVIEW when')],

  ['nothing on the screen is disabled', !/disabled/.test(crmApplyDetail)],
]
for (const [label, ok] of applyDetailChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — is this family known (#15)')
const crmLeads = readFileSync('src/pages/school/crm/Inquiries.jsx', 'utf8')
const knownChecks = [
  ['the screen calls #15', crmLeads.includes("call('find-known-family'")],
  ['the endpoint is in the catalogue', endpointsSource.includes('"find-known-family"')],
  // IT SITS BESIDE "Capture a lead", NOT INSIDE IT. #8 does not refuse duplicates because
  // deciding two children on one number are one enquiry is a judgement; the check is a separate
  // thing the desk does first and reads itself.
  ['the check is its own control beside Capture, not folded into it',
    crmLeads.includes('Do we know them?') && crmLeads.includes('function KnownFamily')],
  ['it says why #8 does not refuse duplicates itself',
    crmLeads.includes('is a judgement')],
  // THE DIGIT RULE IS THE ONE THING NOBODY WOULD GUESS, so the box says it before you press.
  ['the phone box works out what will actually be matched on',
    crmLeads.includes("phone.replace(/[^0-9]/g, '')")],
  ['and says so for a short query and a long one',
    crmLeads.includes('it must match the whole ') && crmLeads.includes('Compared on the last 10')],
  ['an empty result is an ANSWER, not an error state',
    crmLeads.includes('That is an answer, not a failure')],
  ['it says both together is an OR', crmLeads.includes('matches EITHER, not both')],
  ['nothing on the screen is disabled', !/disabled/.test(crmLeads)],
]
for (const [label, ok] of knownChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — one lead (#14, #9, #10, #12)')
const crmLeadDetail = readFileSync('src/pages/school/crm/InquiryDetail.jsx', 'utf8')
const convertScreen = readFileSync('src/pages/school/crm/StartApplicationFromLead.jsx', 'utf8')
const leadDetailChecks = [
  ['it reads one lead with #14', crmLeadDetail.includes("call('get-inquiry'")],
  ['it corrects one with #9', crmLeadDetail.includes("call('update-inquiry'")],
  ['and it logs a call with #10', crmLeadDetail.includes("call('log-inquiry-follow-up'")],

  // #9's MODAL SHOWS THE WHOLE LEAD, not only what it can edit — 2026-10-01. A correction is made
  // against what is already there, so closing the modal to go and look was the wrong shape.
  ['the correct modal seeds every editable field from the lead',
    ['prospectiveStudentName', 'academicYear', 'dateOfBirth', 'gender',
     'interestedClassDocsId', 'source', 'sourceDetails', 'notes']
      .every((f) => crmLeadDetail.includes('stored.' + f + ' ??'))],
  ['and shows the parts it cannot change rather than hiding them',
    ['Chase by', 'Captured'].every((w) => crmLeadDetail.includes(w))],
  // THE GUARDIANS WERE ONLY VISIBLE UNDER "REPLACE", which is the one option that rewrites them —
  // a reader had to arm the thing they were trying to avoid.
  ['the current guardians are visible while the switch says leave them alone',
    crmLeadDetail.includes("guardiansMode === ''") && crmLeadDetail.includes('no guardians')],
  // THE FOOTER NAMED #12 AND #11, both of which are gone.
  ['the footer no longer says a removed endpoint owns the status',
    !crmLeadDetail.includes('#12&rsquo;s')
      && crmLeadDetail.includes('<b>#10&rsquo;s</b>')],

  // WHO LOGGED IT IS A PICKER AND A BOX — 2026-10-01. A Select can only offer THIS school's
  // staff, so the box beside it is the only way to reach 404 STAFF_NOT_FOUND, and clearing it is
  // how a call is logged against nobody. The same shape #29's issuer uses.
  ['the counsellor is picked from this school\'s staff',
    crmLeadDetail.includes("call('list-staff'")
      && crmLeadDetail.includes('value: one.staffDocsId')],
  ['and the id stays an editable box, which is what gets sent',
    crmLeadDetail.includes('label="Counsellor id"')
      && crmLeadDetail.includes('<Input value={counselorDocsId}')],
  ['the box names the refusal only it can reach',
    crmLeadDetail.includes('is 404 STAFF_NOT_FOUND')],
  // DEFAULTED TO THE TOP BAR'S STAFF — 2026-10-01. That picker is the nearest thing this project
  // has to "who is asking", so starting the field empty asked for what was already chosen.
  ['it defaults to whoever the top bar is acting as',
    crmLeadDetail.includes("useState(actingStaffDocsId ?? '')")
      && crmLeadDetail.includes('const { actingStaffDocsId } = useApiState()')],
  ['an acting staff off the first page still shows as chosen, not as "nobody named"',
    crmLeadDetail.includes('— acting staff')],
  ['and it is still clearable, so a call can be logged against nobody',
    /\{ value: '', label: staff\.length/.test(crmLeadDetail)],
  ['and the staff read is named where it is made',
    crmLeadDetail.includes('<EndpointTag id="list-staff"')],

  // THE GUARDIANS SIT INSIDE THE LEAD CARD, merged 2026-10-01 — the same as an application's.
  // Who the school should ring is the point of a lead, so it belongs with the name and the date.
  ['guardians are a section of the lead, not a card of their own',
    !/title=\{`Guardians/.test(crmLeadDetail)
      && crmLeadDetail.includes('<h3 className="card-title">Guardians — {guardians.length}</h3>')],
  ['and the merge kept the table, the empty state and the worklist note',
    crmLeadDetail.includes('guardians.map(')
      && crmLeadDetail.includes('Nobody left their details')
      && crmLeadDetail.includes('The worklist shows one of these numbers')],
  ['the timeline is NOT swept in with them — that is what happened TO the lead, not who it is',
    /title=\{`The timeline/.test(crmLeadDetail)],

  // A LEAD BECOMES AN APPLICATION AT ITS OWN ADDRESS — 2026-10-01. It asks for a round and then
  // builds a whole form out of the answer, so a modal would lose both on a refresh.
  ['the lead has a way to start an application from it',
    crmLeadDetail.includes("actionPath('school', 'crm', 'inquiries', id, 'start-application')")],
  // ITS OWN SECTION, LAST ON THE PAGE — it is the last thing that happens to a lead, and the only
  // action here that leaves it.
  ['converting is its own card rather than a button in the lead card head',
    crmLeadDetail.includes('title="Start an application"')
      && !/title="The lead"[\s\S]{0,700}?Start an application/.test(crmLeadDetail)],
  ['and it is the last card, after what happens next',
    crmLeadDetail.indexOf('title="Start an application"')
      > crmLeadDetail.indexOf('title="What happens next"')],
  // NOT GATED ON THE STATUS: a lead already converted answers APPLICATION_ALREADY_EXISTS for the
  // same round and is allowed in a different one, and which you get is worth reading.
  ['it says what an already-converted lead will get, rather than hiding the button',
    crmLeadDetail.includes('APPLICATION_ALREADY_EXISTS')],
  ['and that address is declared on the submodule, not invented in the page',
    screensFile.includes("segment: 'start-application'")
      && screensFile.includes('StartApplicationFromLead')],

  // THE CONVERSION PAGE. Its whole job is what is carried over, so that is what is guarded: the
  // lead's own fields, the ROUND's seats and questions, and the inquiry link that makes it a
  // conversion rather than a second record of the same child.
  ['the conversion carries the child\'s details off the lead',
    ['prospectiveStudentName', 'lead.dateOfBirth', 'lead.gender']
      .every((f) => convertScreen.includes(f))],
  ['the guardians come across whole, including primaryContact',
    convertScreen.includes('lead.guardians ?? []') && convertScreen.includes('primaryContact')],
  ['the class comes from the ROUND\'s seat table, not from the lead',
    convertScreen.includes('round?.capacities ?? []')
      && convertScreen.includes('what the family asked about')],
  ['the answers come from the ROUND\'s questions',
    convertScreen.includes('cycle?.questions ?? []')],
  ['the inquiry is LINKED, which is what makes it a conversion',
    convertScreen.includes('inquiryDocsId: lead?.inquiryId')],
  // NOTHING IS GATED. Every cycle is offered with its status, because CYCLE_NOT_OPEN is the most
  // important refusal on the page, and a half-filled guardian is sent rather than blocked.
  ['every cycle is offered, so CYCLE_NOT_OPEN stays reachable',
    convertScreen.includes('one.status}`') && !/disabled/.test(convertScreen)],
  ['and it says which refusal is coming rather than preventing it',
    convertScreen.includes('Send it anyway to read the refusal')
      && convertScreen.includes('willRefuse')],

  // #9 EDITS WHAT THE LEAD CARD SHOWS, so the button lives in that card's head rather than the
  // page toolbar — the same shape as #2 on a cycle and #18 on an application.
  ['correct it sits in the lead card head, not the page toolbar',
    /title="The lead"[\s\S]{0,900}?action=\{[\s\S]{0,500}?Correct it/.test(crmLeadDetail)],
  ['its endpoint tag moved with it, so the call is still named where it is made',
    /action=\{[\s\S]{0,500}?id="update-inquiry"/.test(crmLeadDetail)],
  // COUNTED IN THE TOOLBAR ONLY — "Correct it" is also the modal's confirm button, so counting it
  // across the file says 2 and means nothing.
  ['and the toolbar carries no second copy',
    !/Correct it/.test(crmLeadDetail.slice(
      crmLeadDetail.indexOf('<span className="toolbar-spacer" />'),
      crmLeadDetail.indexOf('<Card')))],

  // THE STATUS GRAPH. A hand-drawn string, so the thing that rots is agreement with the MOVES
  // table beside it — a status added to one and not the other. The same guard the application's
  // graph carries, for the same reason.
  // MATCHED ON THE CHAIN ITSELF, not on box-drawing that a redraw removes. The first version
  // keyed on two corner glyphs, and straightening the chain — once the skip edges moved to lines
  // under the picture — took both away while the graph was more correct than before.
  ['the lead graph is drawn, and DOWN the page so every status owns a line',
    ['NEW\n', 'CONTACTED\n', 'COUNSELLING\n', 'VISIT_SCHEDULED\n', 'VISITED\n']
      .every((one) => crmLeadDetail.includes(one))
      && crmLeadDetail.includes('  v\n')],
  ['every status in the enum is somewhere in the picture',
    ['NEW', 'CONTACTED', 'COUNSELLING', 'VISIT_SCHEDULED', 'VISITED', 'APPLICATION_STARTED',
      'APPLICATION_SUBMITTED', 'LOST', 'CLOSED']
      .every((one) => crmLeadDetail.includes(one))],
  // EVERY STATUS HAS TO LAND ON ITS OWN LINE, or the end-of-line marker says the wrong thing.
  // Checked rather than trusted: VISITED is a near-substring of VISIT_SCHEDULED, and the day
  // somebody renames one this is what notices.
  ['and each one is the FIRST match on a line of its own',
    (() => {
      const graph = crmLeadDetail.split('const STATUS_GRAPH = `')[1]?.split('`')[0] ?? ''
      const lines = graph.split('\n')
      const seen = new Set()
      return ['NEW', 'CONTACTED', 'COUNSELLING', 'VISIT_SCHEDULED', 'VISITED',
        'APPLICATION_STARTED', 'APPLICATION_SUBMITTED', 'LOST', 'CLOSED'].every((one) => {
        const at = lines.findIndex((line) => line.includes(one))
        if (at < 0 || seen.has(at)) return false
        seen.add(at)
        return true
      })
    })()],
  ['where the lead sits is marked ON the picture',
    crmLeadDetail.includes('◀── this lead') && crmLeadDetail.includes('markCurrent(')],
  ['and marking it appends to a line rather than editing one, so the arrows survive',
    crmLeadDetail.includes('never inserted into one')],
  ['the LOST edge is a note rather than eight arrows crossing the picture',
    /any non-terminal +──> LOST/.test(crmLeadDetail)],
  ['and so is the one #17 makes, from every status before a form exists',
    /any status before a form exists +──> APPLICATION_STARTED/.test(crmLeadDetail)],

  // THE MOVES TABLE. Its fifth column is the one this table has and the application's does not:
  // two destinations are ON the transition table and still refused by #10 — the application's own
  // two. LOST joined #10 on 2026-10-01 when the separate lostReason field went.
  ['the moves table says WHICH endpoint owns each arrow',
    ['#10', '#12', '#17', '#19'].every((one) => crmLeadDetail.includes(one))],
  ['it has a "who may" column, because two legal moves are refused by #10',
    crmLeadDetail.includes('<th>Who may</th>')
      && crmLeadDetail.includes("'#17 only'") && crmLeadDetail.includes("'#19 only'")],
  ['and the page says why they are on the table at all rather than missing from it',
    crmLeadDetail.includes('they are legal')],
  // ALL EIGHT AGAIN SINCE 2026-10-01. LOST was unreachable for a day, between #12 going and the
  // lostReason field going — the rule that refused it existed only to protect that field. Pinned
  // rather than derived, so a flag flipped without an endpoint behind it fails here.
  ['all eight moves are reachable again, LOST included',
    (crmLeadDetail.match(/, true\],/g) ?? []).length === 8
      && (crmLeadDetail.match(/, false\],/g) ?? []).length === 0
      && crmLeadDetail.includes("'#10 — the note on the call is the reason'")],
  ['it names the code #10 answers for the two the application half owns',
    crmLeadDetail.includes('INQUIRY_STATUS_NOT_BY_HAND')],
  ['and the code for a move that is simply not on the table',
    crmLeadDetail.includes('INQUIRY_TRANSITION_NOT_ALLOWED')],
  ['it says sending the status it already has is a no-move, not a refusal',
    crmLeadDetail.includes('no-move, not a')],
  // MATCHED ON A FRAGMENT THAT DOES NOT WRAP. The first attempt looked for a sentence that JSX
  // had broken across two lines, and the check failed while the page said exactly the right
  // thing — a guard that reads the source has to match the source's line breaks, not the prose.
  ['it says every row is reachable, and that the call note is the reason a loss needs',
    crmLeadDetail.includes('Every row on this table is reachable')
      && crmLeadDetail.includes('the note on the call that loses it is that reason')],
  // THE FIELD IS GONE FROM THE MODEL, so the screen must not read it back.
  ['and the screen no longer reads a lostReason off the lead',
    !crmLeadDetail.includes('lead.lostReason')],
  ['the current row has a style to be highlighted by',
    readFileSync('src/styles/components.css', 'utf8').includes('tr[data-now]')],

  // THE TABLE ON THE SCREEN AGAINST THE TABLE IN THE SERVICE, derived from both and compared.
  //
  // WORTH THE PARSING. Every other check here asks whether a string is present; this one asks
  // whether the screen is TELLING THE TRUTH, and it found two places where it was not: the
  // service let CONTACTED reach APPLICATION_STARTED while the table drew that edge from
  // COUNSELLING and VISITED only, and APPLICATION_SUBMITTED was the one non-terminal status
  // that could not reach LOST. Both had been written by hand, twice, and read right both times.
  ['the move table on the screen matches LEAD_MOVES in the service, status for status',
    (() => {
      // IT READ InquiryService.java UNTIL 2026-09-24, and this check is what noticed the table
      // had moved: every helper left the service that day, and LEAD_MOVES went with the method
      // that reads it. A guard pointed at the wrong file fails loudly, which is the right way
      // round for one whose whole job is noticing that two files disagree.
      const svc = readFileSync(
        '../backend/src/main/java/com/orbitastra/backend/services/crm/utils/'
        + 'InquiryServiceUtils.java', 'utf8')
      const block = (svc.split('LEAD_MOVES = Map.of(')[1] ?? '').split(');')[0]
        .replace(/\/\/!.*/g, '')
      const service = {}
      for (const [, from, rest] of block.matchAll(
        /InquiryStatus\.(\w+),\s*EnumSet\.(?:of|noneOf)\(([^)]*)\)/g)) {
        service[from] = [...new Set([...rest.matchAll(/InquiryStatus\.(\w+)/g)]
          .map((m) => m[1]).filter((one) => one !== 'class'))].sort()
      }
      if (Object.keys(service).length !== 9) return false

      const moves = [...(crmLeadDetail.split('const MOVES = [')[1] ?? '').split('\n]')[0]
        .matchAll(/\['([^']+)', '([A-Z_]+)',/g)].map((m) => [m[1], m[2]])
      const ENDS = ['LOST', 'CLOSED']
      const BEFORE = ['NEW', 'CONTACTED', 'COUNSELLING', 'VISIT_SCHEDULED', 'VISITED']
      const from = (label, status) => label === 'any non-terminal' ? !ENDS.includes(status)
        : label === 'any status before a form exists' ? BEFORE.includes(status)
          : label.split(' · ').includes(status)

      return Object.keys(service).every((status) => {
        const screen = [...new Set(moves.filter(([f]) => from(f, status)).map(([, to]) => to))]
          .sort()
        return screen.join() === service[status].join()
      })
    })()],

  // #10's MODAL. The chase-date box is the one thing on this page that does something a reader
  // would not guess, so the page has to say it before the button is pressed.
  ['the chase-date box says that leaving it empty CLEARS the date',
    crmLeadDetail.includes('This will clear the chase date')],
  ['and the status select offers the ones that will be refused, with the refusal named',
    crmLeadDetail.includes('Send it anyway to read the refusal')],

  // #12's MODAL GUARDS LIVED HERE until 2026-10-01. The endpoint was removed as unnecessary, so
  // the modal, its MOVES-driven verdict and its three status refusals went with it. Deleted rather
  // than inverted: there is nothing left on the screen to assert about.

  ['nothing on the screen is disabled', !/disabled/.test(crmLeadDetail)],
]
for (const [label, ok] of leadDetailChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — one review (#27)')
const crmReviewDetail = readFileSync('src/pages/school/crm/ReviewDetail.jsx', 'utf8')
const reviewDetailChecks = [
  // IT READS THE APPLICATION, not the review. That is the whole design constraint, and the
  // screen has to say so or the next reader will go looking for an endpoint that is not there.
  ['it reads the form via #25, because one review has no endpoint of its own',
    crmReviewDetail.includes("call('get-admission-application'")
      && crmReviewDetail.includes('no `GET /reviews/{id}`')],
  ['it finds the review in the form\'s reviews array',
    crmReviewDetail.includes('one.admissionReviewId === reviewId')],
  ['a review id that is not on this form says so, rather than showing an empty page',
    crmReviewDetail.includes('That review is not on this form')],
  ['and a reload works, because the page reads from the URL rather than navigation state',
    crmReviewDetail.includes('useParams()') && !crmReviewDetail.includes('useLocation')],

  ['it calls #27', crmReviewDetail.includes("call('record-admission-review'")],

  // #27b — OPENING A PENDING REVIEW STARTS IT, because that is what opening it means.
  ['it calls #27b', crmReviewDetail.includes("call('start-admission-review'")],
  ['the endpoint is in the catalogue', endpointsSource.includes('"start-admission-review"')],
  ['the automatic start fires only on a PENDING review',
    crmReviewDetail.includes("review.status !== 'PENDING'")],
  ['and only ONCE per review, guarded by its id rather than a boolean',
    crmReviewDetail.includes('autoStarted.current === review.admissionReviewId')],
  ['the answer is patched into the page rather than re-read',
    crmReviewDetail.includes('const applyStarted =')
      && crmReviewDetail.includes('...one, ...fresh')],
  ['the button stays, so every refusal #27b has is still reachable',
    crmReviewDetail.includes('startIt(false)')
      && crmReviewDetail.includes('the automatic start only runs')],
  ['the hook sits above the early return, so it runs on every render',
    crmReviewDetail.indexOf('autoStarted.current = review.admissionReviewId')
      < crmReviewDetail.indexOf('if (!actingSubdomain) return <NoSchoolChosen')],
  // RECORDING IS A MODAL, like every other write on this surface — which means it carries the
  // body preview, and a refusal keeps it open with the message rather than closing over it.
  ['recording is a modal with the WHAT WILL BE SENT preview',
    crmReviewDetail.includes('previewLabel="WHAT WILL BE SENT"')],
  ['a success closes and reloads; a refusal keeps the modal open',
    crmReviewDetail.includes('if (result.ok) { onRecorded(); onClose() } else { setRefused(')],
  ['the version box is filled in from the review, not left blank',
    crmReviewDetail.includes("useState(String(review.version ?? ''))")],
  ['and it stays editable, so a stale one is still sendable',
    crmReviewDetail.includes('onChange={(e) => setVersion(e.target.value)}')],
  ['the modal is mounted on demand, so every open re-seeds it',
    crmReviewDetail.includes('{recording ? (')],

  // THE CRITERIA ARE PAIRS, NOT JSON. A reviewer types what the part was called and what it
  // scored; the body is assembled. Typing braces by hand is one slip from a 400 that says
  // nothing about admissions.
  ['criterion scores are typed as name/score pairs, not as JSON',
    crmReviewDetail.includes('BLANK_PAIR')
      && !crmReviewDetail.includes('JSON.parse(criteria)')],
  ['the pairs can be added to and removed from',
    crmReviewDetail.includes('Add a part') && crmReviewDetail.includes('Remove the last')],
  ['all THREE states the API has are offered, not inferred from an empty box',
    crmReviewDetail.includes('leave them alone — the field is not sent')
      && crmReviewDetail.includes('clear them all — sends {}')
      && crmReviewDetail.includes('replace them with the pairs below')],
  ['a duplicate part name is called out, because a map keeps one value per key',
    crmReviewDetail.includes('Two parts share a name')],
  ['the two parts the model\'s own example names are pre-filled',
    crmReviewDetail.includes("{ name: 'INTERVIEW', score: '' }")
      && crmReviewDetail.includes("{ name: 'ENTRANCE_TEST', score: '' }")],
  ['pre-filled as NAMES ONLY, so the opening state sends {} rather than an empty string',
    crmReviewDetail.includes('const filled = named.filter((one) => one.score.trim())')],
  ['and a named part with no result says it is being left out',
    crmReviewDetail.includes('is not a result')],
  ['the result box is TEXT, because the field is a String on the server',
    /label="Result"[\s\S]{0,400}<Input value=\{one\.score\}/.test(crmReviewDetail)
      && !/label="Result"[\s\S]{0,400}type="number"/.test(crmReviewDetail)],
  // A NUMBER BOX WOULD MAKE MOST OF WHAT A SCHOOL CAN WRITE UNREACHABLE — B+, Pass, 42/50.
  ['and nothing coerces the value on the way out, so "42.50" keeps its trailing zero',
    crmReviewDetail.includes('filled.map((one) => [one.name.trim(), one.score.trim()])')
      && !crmReviewDetail.includes('Number.isNaN(Number(mark))')],
  ['and the file says why a refusal does not reload',
    crmReviewDetail.includes('A REFUSAL CHANGES NOTHING')],
  ['it shows the criteria and the notes, which a queue row leaves off',
    crmReviewDetail.includes('Criterion scores') && crmReviewDetail.includes('review.notes')],
  ['the cancellation reason is seeded from the review it is cancelling',
    crmReviewDetail.includes("useState(review.notes ?? '')")],
  ['and clearing that box still sends NO notes, so both refusals stay reachable',
    crmReviewDetail.includes('...(notes ? { notes } : {}),')],
  ['a finished review is warned about rather than blocked',
    crmReviewDetail.includes('REVIEW_ALREADY_COMPLETED')
      && crmReviewDetail.includes('Send something to read the refusal')],
  ['completing says the recommendation is required, and does not enforce it',
    crmReviewDetail.includes('RECOMMENDATION_REQUIRED')
      && !/label="Recommends"\s+required/.test(crmReviewDetail)],
  ['cancelling says the note is required, the same way',
    crmReviewDetail.includes('CANCELLATION_NOTE_REQUIRED')],
  ['nothing on the screen is disabled', !/disabled/.test(crmReviewDetail)],
]
for (const [label, ok] of reviewDetailChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}

console.log('\nCRM — admission cycles (#1)')
const crmScreen = readFileSync('src/pages/school/crm/AdmissionCycles.jsx', 'utf8')
// THE PICKER IS ITS OWN FILE from 2026-09-28: #3's reopen takes an instant too, and a
// second copy would be a second place to get the seconds-vs-minutes decision wrong.
const crmDateField = readFileSync('src/pages/school/crm/DateField.jsx', 'utf8')
const crmDetail = readFileSync('src/pages/school/crm/AdmissionCycleDetail.jsx', 'utf8')
const crmChecks = [
  // REACHABLE ON THE SCREEN AGAINST CYCLE_MOVES IN THE SERVICE, derived from both and compared.
  //
  // THE SAME GUARD THE LEAD TABLE HAS, and for the same reason: this map is written by hand in
  // two files, and on 2026-09-28 both had to gain CLOSED -> OPEN when reopening was added. One of
  // them being missed would leave the screen quietly refusing to offer a move the API allows —
  // which on a tester is worse than a wrong answer, because nothing would ever ask for it.
  ['REACHABLE on the screen matches CYCLE_MOVES in the service, status for status',
    (() => {
      const svc = readFileSync(
        '../backend/src/main/java/com/orbitastra/backend/services/crm/'
        + 'AdmissionCycleService.java', 'utf8')
      const block = svc.replace(/\/\/!.*/g, '')
      const service = {}
      for (const [, from, rest] of block.matchAll(
        /CYCLE_MOVES\.put\(AdmissionCycleStatus\.(\w+),\s*EnumSet\.(?:of|noneOf)\(([^)]*)\)/g)) {
        service[from] = [...new Set([...rest.matchAll(/AdmissionCycleStatus\.(\w+)/g)]
          .map((m) => m[1]).filter((one) => one !== 'class'))].sort()
      }
      if (Object.keys(service).length !== 6) return false

      const screenBlock = (crmDetail.split('const REACHABLE = {')[1] ?? '').split('\n}')[0]
      const screen = {}
      for (const [, from, rest] of screenBlock.matchAll(/(\w+):\s*\[([^\]]*)\]/g)) {
        screen[from] = [...rest.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]).sort()
      }
      return Object.keys(service).every(
        (status) => (screen[status] ?? ['MISSING']).join() === service[status].join())
    })()],
  // THE FORM QUESTIONS ON #6, added 2026-09-30. #5 leaves them off the list row, so this screen
  // is the only place they are read back — a detail page that showed the same columns as the
  // list would be a second address for the same information.
  ['the round card shows the form questions', crmDetail.includes('Form questions —')],
  ['each row still shows the id, which is what Correct it edits by',
    crmDetail.includes('what Correct it edits it by') && crmDetail.includes('{one.id}')],
  ['and the card says the ANSWER is keyed by the question itself',
    crmDetail.includes('stored under the question')
      && crmDetail.includes('Rewording does lose the answers already')],
  ['an empty list says the round asks nothing extra rather than looking broken',
    crmDetail.includes('This round asks nothing beyond the fixed fields')],
  ['and the card no longer claims everything but notes is on a list row',
    !crmDetail.includes('Everything here except notes is also on a list row')],
  // THERE IS AN EDIT BUTTON NOW. This guard demanded the opposite until 2026-09-30, when #2
  // learned to replace the question list — the screen was still telling the reader a rule that
  // had stopped being true the same day, and the guard was holding it there.
  ['the questions card points at the button that edits them',
    crmDetail.includes('<b>Correct it</b> can')
      && !crmDetail.includes('no endpoint to edit these')],
  // THE THREE ONE-PRESS MOVES are #3 with a different status — no second endpoint, and no modal,
  // because none of them takes a field. OPEN is deliberately NOT one of them: it may carry an
  // applicationCloseAt, so it keeps the modal where that date can be seen before it goes.
  ['every move is one press',
    [['SCHEDULED', 'Schedule it'], ['OPEN', 'Open it'], ['CLOSED', 'Close it'],
     ['COMPLETED', 'Complete it'], ['CANCELLED', 'Cancel it']]
      .every(([status, label]) => crmDetail.includes(status) && crmDetail.includes(label))],
  // ONLY A MOVE INTO OPEN CARRIES THE DATE, because only that move accepts one.
  ['only Open it carries the close date',
    (crmDetail.slice(crmDetail.indexOf('const QUICK_MOVES'),
      crmDetail.indexOf('const STATUS_TONE')).match(/, true\]/g) || []).length === 1
      && /\['OPEN', 'Open it', \w+, true\]/.test(crmDetail)],
  ['and it sends the round\'s own date rather than inventing one',
    crmDetail.includes('{ applicationCloseAt: cycle.applicationCloseAt }')],
  // A ONE-PRESS REOPEN IS IMPOSSIBLE — closing stamps the close date with that moment, so
  // resending it is always out of order. Measured. The screen has to say so before it is pressed.
  ['the screen says Open it cannot reopen, and why',
    crmDetail.includes('Open it cannot reopen this round')
      && crmDetail.includes('CYCLE_DATES_OUT_OF_ORDER')],
  ['they share one helper rather than three copies of the same call',
    (crmDetail.match(/const quickMove = async/g) || []).length === 1
      && /quickMove = async[\s\S]{0,400}?call\('move-admission-cycle-status'/.test(crmDetail)],
  ['each sends the status and the version, and the date only where it is allowed',
    crmDetail.includes('version: cycle?.version ?? null')
      && crmDetail.includes('...(withCloseDate && cycle?.applicationCloseAt')],
  // NEVER GATED. Completing a DRAFT round is 409 INVALID_CYCLE_TRANSITION and that has to stay
  // pressable, or the refusal worth reading is the one the screen hides.
  ['none of them is hidden or disabled on the status',
    !/cycle\.status === '[A-Z_]+'[^\n]*(Close|Complete|Cancel) it/.test(crmDetail)],
  ['and their refusal is rendered, since they have no modal to show one in',
    crmDetail.includes('{quickRefused.code}') && crmDetail.includes('{quickRefused.message}')],
  ['the pressed button is the one that shows it is working',
    crmDetail.includes('busy={quickMoving === status}')],

  // #2 EDITS WHAT THIS CARD SHOWS, so the button lives in the card head rather than the toolbar.
  ['correct it sits in the round card head, not the page toolbar',
    /title="The round"[\s\S]{0,900}?action=\{[\s\S]{0,400}?Correct it/.test(crmDetail)],
  ['and the toolbar kept only what belongs to no single card',
    !/Correct it/.test(crmDetail.slice(
      crmDetail.indexOf('<span className="toolbar-spacer" />'),
      crmDetail.indexOf('<Card')))],

  // #2 EDITS THE QUESTIONS, added 2026-09-30. The list is REPLACED, so the modal has to seed from
  // what is stored — an editor that started empty would silently delete every question the moment
  // somebody corrected the name.
  ['the correct modal seeds its question rows from the stored cycle',
    crmDetail.includes('setQuestions((cycle.questions ?? []).map(')],
  ['and carries each id, which is what makes a reword an edit rather than a replacement',
    crmDetail.includes("id: one.id ?? ''")],
  ['the id is an editable box, so both id refusals stay reachable from the screen',
    crmDetail.includes('CYCLE_QUESTION_NOT_FOUND')
      && crmDetail.includes('DUPLICATE_CYCLE_QUESTION_ID')
      && crmDetail.includes('no id — this row will be added as a new question')],
  ['an emptied id is left OUT of the body rather than sent as ""',
    crmDetail.includes("...(one.id.trim() === '' ? {} : { id: one.id.trim() })")],
  ['the list is sent only when it differs from what is stored',
    crmDetail.includes('JSON.stringify(storedQuestions) !== JSON.stringify(questions)')],
  ['a blank row is still sent, so 400 VALIDATION_FAILED stays reachable',
    !/questions\s*\.filter\([^)]*question/.test(crmDetail)],
  ['the catalogue documents the replace-with-ids rule',
    endpointsSource.includes('The form questions, added 2026-09-30')
      && endpointsSource.includes('CYCLE_QUESTION_NOT_FOUND')],

  ['the reopen date is the shared picker, not a plain text box',
    /<DateField[\s>]/.test(crmDetail)
    && /label="[^"]*[Aa]pplications close"/.test(crmDetail)
    && crmDetail.includes("import DateField from './DateField.jsx'")],
  // PRE-FILLED ON EVERY MOVE — asked for twice, changed 2026-09-30. It was seeded only for a
  // reopen, which kept the other moves working and left the date invisible.
  //
  // THE COST IS REAL AND MUST STAY SAID: the box is what gets sent and only a reopen accepts the
  // field, so every other move now answers CYCLE_CLOSE_DATE_NOT_ALLOWED until the box is cleared.
  // The screen has to say so, or the refusal looks like a bug rather than the chosen trade.
  ['the close date box is filled from the round on every move',
    crmDetail.includes("setCloseAt(cycle.applicationCloseAt ?? '')")],
  // THE BOX IS WHAT GETS SENT, on every move — settled 2026-09-30 after a "filled but not sent"
  // version was tried and dropped. That version kept ordinary moves working but split what you
  // see from what you send, which is the one thing this tester must not do.
  ['whatever is in the close date box is what gets sent',
    crmDetail.includes("...(closeAt.trim() === '' ? {} : { applicationCloseAt: closeAt.trim() })")],
  ['and nothing decides for you whether to include it',
    !crmDetail.includes('sendAnyway')],
  // ANY MOVE INTO OPEN TAKES THE DATE — widened 2026-09-30. The modal must not still say the
  // reopen is the only one, or it sends the tester to #2 for something this endpoint now does.
  ['the modal says an opening move takes the date, not only a reopen',
    crmDetail.includes('any move into OPEN takes it')
      && crmDetail.includes('Only a move INTO OPEN accepts this field')],
  ['and the catalogue agrees',
    endpointsSource.includes('Any move into \\`OPEN\\` may carry one — widened 2026-09-30')],

  ['the screen says to clear it on a move that refuses the field',
    crmDetail.includes('CLEAR THE BOX for this move')
      && crmDetail.includes('clear it</b>')],
  ['the modal previews what will actually be sent, so box and wire cannot drift unseen',
    /previewLabel="WHAT WILL BE SENT"/.test(crmDetail)],
  // AND THE CURRENT DATE IS VISIBLE ON EVERY MOVE, as text. Seeing what the round closes on is
  // useful whichever move is being made; SENDING it is allowed on one, so it is a sentence for
  // every move and a value in the box for the reopen only.
  ['the modal shows what the round currently closes on',
    crmDetail.includes('This round currently closes')],
  ['readable, with the stored instant beside it rather than instead of it',
    crmDetail.includes('readable(cycle.applicationCloseAt)')
      && crmDetail.includes('{cycle.applicationCloseAt}</span>')],
  ['and it names the refusal a filled box will get on those moves',
    crmDetail.includes('filled with it</b>')
      && crmDetail.includes('CYCLE_CLOSE_DATE_NOT_ALLOWED')],
  ['a round with no close date stored says so rather than showing a blank',
    crmDetail.includes('on no date at all')],

  ['an EMPTY box sends nothing, which is how both of its refusals are reached',
    crmDetail.includes("closeAt.trim() === '' ? {}")],

  ['it is offered on EVERY move, so both of its refusals stay reachable',
    !/\{[^}]*status === 'CLOSED'[^}]*\?\s*\(\s*<DateField/.test(crmDetail)],

  ['and the screen draws the reopen edge it now offers',
    crmDetail.includes('reopen') && crmDetail.includes("CLOSED: ['OPEN'")],

  ['the screen calls #1', crmScreen.includes("call('create-admission-cycle'")],
  ['the endpoint is in the catalogue', endpointsSource.includes('"create-admission-cycle"')],
  ['and the module is registered under the school surface',
    screensFile.includes("id: 'crm',") && screensFile.includes("id: 'admission-cycles',")],

  // THE MODULE'S WHOLE POINT. Somebody who has used the academics screens will expect a
  // non-running year to be refused here too, so the screen has to say that it is not.
  ['the screen says the year need NOT be the running one',
    crmScreen.includes('does not have to be the running one')],
  ['and names the endpoint that DOES refuse it, so the difference is testable',
    crmScreen.includes('ACADEMIC_YEAR_NOT_RUNNING') && crmScreen.includes('Create Class')],

  // The year is a field here, not a path segment — the opposite of every academics screen.
  ['the year is a text box, so a year the school lacks is still reachable',
    crmScreen.includes("set('academicYear')")],

  ['an empty optional box is left out of the body rather than sent as ""',
    crmScreen.includes("if (form[field].trim() !== '') out[field] = form[field].trim()")],
  ['both dates are offered',
    ['applicationOpenAt', 'applicationCloseAt']
      .every((f) => crmScreen.includes(f + ': v }))'))],

  // THE FORM QUESTIONS, added to #1 on 2026-09-30. The editor is the only way to reach the new
  // refusals from the screen, and a blank row has to survive all the way into the body or
  // 400 VALIDATION_FAILED is unreachable here.
  ['the create form offers a question editor', crmScreen.includes('Form questions —')],
  ['a row can be added and removed', crmScreen.includes('Add a question')
    && crmScreen.includes('old.filter((_, i) => i !== at)')],
  ['required is a real checkbox, not assumed', crmScreen.includes('required: e.target.checked')],
  ['no rows means the field is LEFT OUT, not sent as an empty list',
    crmScreen.includes('if (questions.length) out.questions = questions')],
  ['a blank row is still sent, so 400 VALIDATION_FAILED stays reachable',
    !/questions\.filter\(|\.trim\(\) !== ''\s*\)\s*\.map\(.*question/.test(crmScreen)],
  // THE SERVER MAKES THE ID. A box for it would say the opposite of what #1 does.
  ['and the editor offers no id box, because the server makes it',
    !/placeholder="6[a-f0-9]{7}/.test(crmScreen.slice(crmScreen.indexOf('Form questions —')))],
  ['the catalogue documents the questions field',
    endpointsSource.includes('The form questions, added 2026-09-30')],
  ['and every response that carries them lists it',
    (endpointsSource.match(/"capacityCount", "questions"/g) || []).length === 2
      && endpointsSource.includes('"totalSeats", "questions"')],
  ['and the two removed ones are NOT — a box for a field the API dropped would send it',
    !['inquiryOpenAt', 'enrollmentDeadlineAt']
      .some((f) => crmScreen.includes(f + ': v }))'))],
  // THE ON-SCREEN NOTE EXPLAINING FOUR-BECAME-TWO WAS REMOVED 2026-09-30, deliberately. The
  // guard went with it rather than being weakened: the explanation is still in this endpoint's
  // docs panel in endpoints.js, which is one click away, and the guard just above is the one
  // that actually matters — no BOX for a field the API dropped.

  // THEY ARE PICKERS, not boxes to type an ISO instant into. That was the whole request.
  ['both dates are date-and-time pickers',
    crmDateField.includes('type="datetime-local"')],
  ['with seconds, because an end of day is 23:59:59 and the default rounds to the minute',
    crmDateField.includes('step="1"')],
  ['the instant it will actually send is shown, not hidden behind the picker',
    crmDateField.includes('sends {value}')],
  // RAW ENTRY IS NO LONGER OFFERED BY ANY SCREEN — both toggles were removed on 2026-09-30, the
  // create screen's first and the status screen's after it. The guards that required one went
  // with them rather than being weakened into something that passes on nothing.
  //
  // WHAT THAT COSTS, recorded rather than dropped: a picker cannot express a malformed instant,
  // so 400 VALIDATION_FAILED on a date is no longer reachable from any CRM screen. It is still
  // reachable from the catalogue's own body box and from Postman.
  //
  // DateField still TAKES a `raw` prop and still renders a text box for it; nothing passes one
  // now, so that branch is unreachable until a caller opts back in.
  ['the picker still has a raw branch to switch back on',
    crmDateField.includes('raw ? (')],
  ['but no screen passes it, which is why the toggles are gone',
    !/\braw=\{/.test(crmScreen) && !/\braw=\{/.test(crmDetail)],
  ['the create screen uses the shared picker rather than its own copy',
    crmScreen.includes("import DateField from './DateField.jsx'")
    && !crmScreen.includes('function DateField')],
  ['and the page says only the ones sent are compared',
    crmScreen.includes('only the ones you send are')],

  ['status and capacities are not offered, because the endpoint does not take them',
    !crmScreen.includes("set('status')") && !crmScreen.includes("set('capacities')")],
  // #5 ARRIVED, so the session log is gone — the table is the server's answer now.
  ['the table is #5\'s answer, not a log of what this page created',
    crmScreen.includes("call('list-admission-cycles'")
      && !crmScreen.includes('Created in this session')],
  ['creating reloads the list rather than pushing a row into it',
    crmScreen.includes('onAdded={() => { setPage(0); load() }}')],
  ['every filter #5 takes is offered',
    ['academicYear', 'status', 'search', 'openOn'].every((f) => crmScreen.includes(f))],
  ['the sort box deliberately offers two fields the allowlist REFUSES',
    crmScreen.includes("'schoolId', 'notes'")],
  ['paging never greys out, so an empty page and a 400 both stay reachable',
    crmScreen.includes('Previous and Next are never greyed out')],
  ['an empty result says it is not a 404',
    crmScreen.includes('never a 404')],

  // THE TABLE HAD CLASSES THAT DO NOT EXIST — `table` and `table-wrap` are in no stylesheet, so
  // nothing was applied and the rows rendered unstyled. These are the real ones.
  ['the table uses the real classes, not invented ones',
    crmScreen.includes('className="table-scroll"')
      && crmScreen.includes('className="data-table"')
      && !crmScreen.includes('className="table-wrap"')],
  ['the seat count is right-aligned like every other number column',
    crmScreen.includes('<th className="num">Seats</th>')
      && crmScreen.includes('<td className="num">{cycle.capacityCount}</td>')],
  ['the status is a badge, and only the ones worth noticing are coloured',
    crmScreen.includes('STATUS_TONE[cycle.status]')
      && !crmScreen.includes("DRAFT: '")],
  ['a date cell shows the reading and keeps the instant on its title',
    crmScreen.includes('title={cycle.applicationOpenAt')
      && crmScreen.includes('compact(cycle.applicationOpenAt)')],
  ['the zone is stated once rather than repeated on every row',
    crmScreen.includes('zoneLabel()') && !crmScreen.includes('readable(cycle.')],
  ['an unset date reads as "not set" rather than as a blank cell',
    crmScreen.includes('not set')],

  // CREATING IS A MODAL, like every other screen here. It was an always-open form, which read as
  // "this page is a form" rather than "this page is about admission cycles".
  // #6 — one cycle in full. The reason a row is worth opening.
  ['a row opens the cycle at its own address',
    crmScreen.includes('data-opens')
      && crmScreen.includes("detailPath('school', 'crm', 'admission-cycles'")],
  ['the detail screen calls #6',
    crmDetail.includes("call('get-admission-cycle'")
      && crmDetail.includes("pathParams: { admissionCycleId:")],
  ['and it is registered as the submodule detail',
    screensFile.includes("detail: { param: 'id', screen: AdmissionCycleDetail }")],
  ['it shows the two things a list row cannot carry',
    crmDetail.includes('cycle.notes') && crmDetail.includes('cycle?.capacities')],
  ['a seat row with no class name is MARKED, not tidied away',
    crmDetail.includes('no such class') && crmDetail.includes("tone=\"bad\"")],
  // THE DISPLAYED totals are the server's. The seat EDITOR totalling the rows it is about to
  // send is a different thing — that is a preview of a request, not a second count of an answer.
  ['the displayed totals come from the server, not recounted from the rows',
    crmDetail.includes('cycle.totalSeats') && crmDetail.includes('cycle.capacityCount')
      && !/reduce\([^)]*cycle\.capacities/.test(crmDetail)],
  ['an empty seat table says WHY it is empty, since #4 is not built',
    crmDetail.includes('is not built') && crmDetail.includes('capacities')],
  ['the 404 explains that an id belongs to one school',
    crmDetail.includes('answers 404 here')],
  ['nothing on the detail screen is disabled', !/disabled/.test(crmDetail)],

  // #3 — the status move. The endpoint that unlocked the module.
  ['the detail screen calls #3',
    crmDetail.includes("call('move-admission-cycle-status'")],
  ['EVERY status is offered, including the ones the graph refuses',
    crmDetail.includes('ALL_STATUSES') && crmDetail.includes('the graph refuses this')],
  ['so INVALID_CYCLE_TRANSITION stays reachable rather than being designed out',
    crmDetail.includes('documented answer worth being able to see')],
  ['the graph is drawn, because the refusal is about shape',
    crmDetail.includes('DRAFT ──> SCHEDULED ──> OPEN')],
  ['the legal moves are stated per status rather than guessed',
    crmDetail.includes('REACHABLE') && crmDetail.includes("DRAFT: ['SCHEDULED', 'OPEN', 'CANCELLED']")],
  ['opening with no seats is called out BEFORE it is sent',
    crmDetail.includes('CYCLE_HAS_NO_SEATS') && crmDetail.includes('noSeats')],
  ['and it says that refusal is not the graph',
    crmDetail.includes('That is not the graph')],
  ['a terminal status says every option will be refused',
    crmDetail.includes('is terminal. Every option here will be refused')],

  // #4 — setting the seat table. A PUT that replaces, which is the thing the screen must not
  // let somebody misunderstand.
  ['the detail screen calls #4',
    crmDetail.includes("call('set-admission-cycle-capacities'")],
  ['the editor starts from what is STORED, not empty',
    crmDetail.includes('(cycle.capacities ?? []).map(')],
  ['and the modal says plainly that it replaces',
    crmDetail.includes('replaces the whole table')],
  ['the class is a picker of the CYCLE\'S year, not a box to paste an id into',
    crmDetail.includes("call('list-school-classes'")
      && crmDetail.includes('year: cycle.academicYear')],
  ['but a class from another year is still reachable, so the 409 can be tested',
    crmDetail.includes('a class not in this year')],
  ['rows can be added and removed, because the table is what gets sent',
    crmDetail.includes('addRow') && crmDetail.includes('removeRow')],
  ['the empty-seats state offers to set them rather than only explaining',
    crmDetail.includes('Set the seats')],
  ['the version is typeable here too, and says why it matters more',
    crmDetail.includes('this write REPLACES')],

  // #2 — correcting a cycle. The endpoint where "absent", "cleared" and "unchanged" are three
  // different things that look identical in a form.
  ['the detail screen calls #2', crmDetail.includes("call('update-admission-cycle'")],
  ['correcting is a modal on the page that shows what is being corrected',
    crmDetail.includes('<Modal') && crmDetail.includes('setEditing(true)')],
  ['ONLY WHAT MOVED IS SENT — the body is a diff against what is stored',
    crmDetail.includes('!== (cycle.name') && crmDetail.includes("form[field] !== stored")],
  // THE FOUR DATES BECAME REQUIRED on 2026-09-22, so only notes is clearable now. The mechanism
  // stays because an Instant still cannot be cleared with "" if a future field wants to be.
  // THE `clear` LIST WENT ON 2026-09-25. These three checks looked for the checkbox that put a
  // field in it, the phrase "moved but not cleared", and the checkbox label — all of which went
  // with it. What replaced them is the project's one convention: emptying the box clears.
  // EVERY VERSION IS TYPED, NEVER A TICK. A checkbox can only ever send the version the page has
  // just read, and that one always succeeds — so 409 CONCURRENT_MODIFICATION was unreachable from
  // three of this screen's modals until 2026-09-25. An API tester whose optimistic-lock refusal
  // cannot be reached is not testing the lock.
  ['every version on this screen is a typed box, not a checkbox',
    (crmDetail.match(/value=\{version\}/g) ?? []).length === 3
      && !/withVersion/.test(crmDetail)],
  ['and an empty box means the field is not sent, so last-write-wins stays reachable',
    crmDetail.includes("version.trim() === '' ? {} :")
      && crmDetail.includes("version.trim() !== ''")],

  ['emptying the notes box is what clears them, and there is no clear list',
    crmDetail.includes('Empty the box to clear them')
      && !crmDetail.includes('toggleClear')
      && !/out\.clear\s*=/.test(crmDetail)],
  ['and the screen says a date can be moved but never emptied',
    crmDetail.includes('MOVED but never emptied')],
  ['it says why the dates cannot be emptied at all',
    crmDetail.includes('Only the notes can be emptied')],
  ['the body sends "" as a real value rather than dropping it',
    crmDetail.includes("out.notes = form.notes ?? ''")],
  // VERSION BECAME REQUIRED ON EVERY WRITE — 2026-09-30. The box is seeded from what the page
  // read, or the first save would be 400 VALIDATION_FAILED; it stays typed and clearable so BOTH
  // refusals are reachable — an older number for the 409, an empty box for the 400.
  ['the version box is seeded from what the page read, not left empty',
    !/const \[version, setVersion\] = useState\(''\)/.test(crmDetail)],
  ['and it still says how to reach both refusals',
    crmDetail.includes('CONCURRENT_MODIFICATION happen on purpose')
      && crmDetail.includes('400 VALIDATION_FAILED')],
  ['no screen still calls the version optional or last-write-wins',
    ![crmDetail, crmScreen].some((f) => /last write wins|OPTIONAL — leave it empty/.test(f))],
  ['the live body is shown, because absent and cleared look the same on screen',
    crmDetail.includes('previewLabel="WHAT WILL BE SENT"')],
  ['the modal says the dates are checked MERGED, not as sent',
    crmDetail.includes('as they will end up')],
  ['and names the three fields it will not accept',
    ['academicYear', 'status', 'capacities'].every((f) => crmDetail.includes(f))],

  ['creating is behind a button, not an always-open form',
    crmScreen.includes('<Modal') && crmScreen.includes('setOpen(true)')],
  ['the modal shows the request body it builds', crmScreen.includes('preview={body}')],
  ['and it stays open after a success, because rounds are set up in one sitting',
    !/onAdded|setOpen\(false\)\s*$/m.test(crmScreen.split('const submit')[1].split('}')[0] || '')],
  ['the refusal is rendered, not swallowed', crmScreen.includes('refused.code')],
  ['nothing on the screen is disabled', !/disabled/.test(crmScreen)],
]
for (const [label, ok] of crmChecks) {
  console.log(ok ? `  ok     ${label}` : `  MISS   ${label}`)
  if (!ok) fail++
}


// ── Every call has a visible endpoint ───────────────────────────────────────
//
// WHY THIS IS A CHECK AND NOT A CONVENTION. This app exists to exercise the API, so a control
// that makes a call nobody can name is the one thing it must not have — and the places it went
// missing were never the screens. They were the top-bar pickers and the reads that quietly fill a
// dropdown, which nobody thinks of as "a button" until they are looking for what fired a request.
//
// THE RULE NEEDS NO ALLOWLIST, which is what makes it worth having: every endpoint id a .jsx file
// passes to call() must also appear in an <EndpointTag id="..."> in that same file. src/api is
// skipped whole — it is the transport, it has no UI, and the one call defined there (the sign-in
// button's) is named in that button's own tooltip, because the top bar has no width for a tag.
console.log('\nEvery call has a visible endpoint')

const jsxFiles = []
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`
    if (entry.isDirectory()) walk(full)
    else if (entry.name.endsWith('.jsx')) jsxFiles.push(full)
  }
}
walk('src')

for (const file of jsxFiles) {
  if (file.startsWith('src/api/')) continue
  const source = readFileSync(file, 'utf8')
  const called = new Set([...source.matchAll(/call\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]))
  const tagged = new Set([...source.matchAll(/EndpointTag\s+id="([a-z0-9-]+)"/g)].map((m) => m[1]))
  const missing = [...called].filter((id) => !tagged.has(id))
  const label = `${file.replace('src/', '')} names every endpoint it calls`
  if (missing.length === 0) console.log(`  ok     ${label}`)
  else { console.log(`  MISS   ${label} (${missing.join(', ')})`); fail++ }
}

console.log('\nEvery version-accepting endpoint offers a typed box')
{
  const pageFiles = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = dir + '/' + entry.name
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.jsx')) pageFiles.push(full)
    }
  }
  walk('src/pages')

  // A modal that BUILDS a version into its body must also offer a box to type it into.
  // Anything else means the value is decided for the caller, and the 409 cannot be reached.
  const gaps = []
  for (const file of pageFiles) {
    const source = readFileSync(file, 'utf8')
    for (const fn of source.split(/\nfunction /).slice(1)) {
      const name = fn.slice(0, fn.indexOf('('))
      if (!/call\('[a-z0-9-]+'/.test(fn)) continue
      const sends = /version:|out\.version|\{ version/.test(fn)
      const box = /value=\{version\}|value=\{form\.version\}/.test(fn)
      if (sends && !box) gaps.push(file.replace('src/pages/', '') + ' :: ' + name)
    }
  }
  const checks = [
    ['no screen sends a version it does not let you type', gaps.length === 0],
  ]
  for (const [label, ok] of checks) {
    console.log(ok ? `  ok     ${label}` : `  MISS   ${label}  ${gaps.join(', ')}`)
    if (!ok) fail++
  }
}

console.log(fail ? `\n${fail} problem(s)` : '\nEvery route resolves and the navigation is correct')
process.exit(fail ? 1 : 0)
