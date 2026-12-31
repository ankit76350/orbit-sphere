# Orbit Sphere web

The real web app for the school ERP. React 19, Vite, Tailwind 4. Runs on port 1500 and
proxies `/api/*` to the backend on 3456 with the `/api` prefix removed, so `/api/auth/sign-in` reaches `/auth/sign-in`. Page paths and API paths never collide.

```
npm install
npm run dev      # http://localhost:1500
npm run build
```

## Four areas, four folders

| Folder | URL | Who | Backend |
|---|---|---|---|
| `src/public/` | `/`, `/sign-in`, `/sign-up`, `/verify-email`, `/forgot-password`, `/accept-invite` | anybody: marketing, sign in, sign up | `/auth/**` |
| `src/platform/` | `/platform/**` | our team, running every school | `/platform/**` |
| `src/school/` | `/school`, `/school/setup`, `/school/{schoolId}/**` | a school's principal, office and teachers | `/auth/me`, `/schools/current/**` |
| `src/parent/` | `/parent/**` | a parent, seeing only their own children | to be built |

Each area has the same shape, so you always know where to look:

```
src/<area>/
  nav.js          the sidebar menu: path, label, icon, one-line hint
  routes.jsx      the shell for this area and the route for every menu item
  pages/          one file per screen
  components/     UI pieces used by this area only
  layout/         this area's sidebar and top bar
  lib/            helpers used by this area only
  data/mock.js    sample data until the screen is wired to the API
```

Anything in `nav.js` that has no page yet shows a "coming next" card, so the menu is always
the full list of what the area will have.

## State

Redux Toolkit. Each area keeps everything Redux in its own `redux/` folder: the store (`src/<area>/redux/store.js`) and one subfolder per slice, for
example `platform/redux/auth/authSlice.js` for who is signed in to the platform. Screens read with
`useSelector` and act with `dispatch`; the slices own every call to the API.

## What talks to the backend — 2026-12-27

Every screen started on `data/mock.js`. These are wired to the real API now; the backend READMEs mark
each endpoint **in web** in their tables.

| Screen | Endpoints |
|---|---|
| Public: sign up, enter the code, send a new code, sign in, forgot and reset password | identity #1, #2, #3, #4, #9, #10 |
| Public: accept a school's invite with the code and a password, and be signed in to that school; linked from the sign-in page | identity #13 |
| Public: the top bar shows "Go to your school" and sign out when already signed in; sign-in and sign-up send a signed-in person to their school | identity #5, #6 |
| Every area: the sign-in is renewed quietly about every 14 minutes, and a call is retried once after a stale cookie | identity #7 |
| School: set up your school, the school profile, change password and sign out at the bottom of the profile | identity #8, core G4, identity #11, #6 |
| School: the Who can sign in page, everybody with a login here or invited to one, the newest first, with their roles, status and login beside them, filtered by status, role and kind of person; a school administrator invites a staff member from it, picking one from the staff list and ticking their roles, and the box says where the code went | identity #15, #12, people/staff #7 |
| Platform: the access key, then platform sign-in | identity #23, #18 |
| Platform: the Platform users page, our own team, the oldest first, with who added each; a new one is added with a name, email and first password that is emailed with a code; an unverified one can have the invite sent again with a new password, and anyone but the last active one can be removed from the platform | identity #20, #19, #22, #21 |
| Platform: schools (also the Schools tab of the Plans page), and one school's record with the history the school never sees | core G1, G2 |
| Platform: plans, one plan in full, a new draft, editing, setting the features of and publishing a draft, retiring a plan, and putting it on or off the public list | plans #8, #10, #1, #2, #3, #4, #6, #7 |
| Platform: the Schools tab of the Plans page opens a school's subscriptions, in three tabs. Current: what it is on now in full; its terms can be edited there, the school moved onto another plan, an ended period renewed, and the subscription suspended, resumed and cancelled. All subscriptions: every one it has ever had, in a table. History: every change the school's subscriptions have been through, in one trail, or one subscription's | plans #27, #14, #16, #17, #19, #20, #21, #28, #29 |
| Platform: the All School Subscriptions tab of the Plans page, every school's subscription in one table with the school's own status beside it; opens on one row per school and can show every period, filtered by status, plan, billing cycle and renewal; a school's name opens its subscription page | plans #30 |

**One section per collection.** When a GET answers with data from two or more collections, the
screen shows one section per collection, never one blended card: the thing that was clicked on
top, then the row that belongs to it, then what that row points at. A school's subscription
(plans #27) is School, then Subscription, then Plan. Each section is titled in plain words, not
by the collection's name. The backend README lists the collections an endpoint reads.

**No call is made twice for the same question.** The list and detail slices keep every answer for
five minutes, keyed by the exact query. Opening a page again, turning back a page, putting a filter
back, or opening a school or plan already opened shows the kept answer and sends nothing, and a
request already in flight is never sent a second time (React StrictMode mounts every page twice in
development). Only a new question, the Refresh button, or Try again after an error costs a call.
Keep it that way: the backend will run on metered hosting.

**Signing in.** `/sign-in` lands on `/school`, which asks who am I and sends the person to
`/school/{schoolId}`, or to `/school/setup` when they have no school yet. `/platform` asks for the
access key (`VITE_PLATFORM_ACCESS_KEY` in `web/.env`, read at runtime) and then for a platform
sign-in. Sign-in is the only way in: the backend's development door `POST /local-user`, which minted a
cookie for any school without a password, was deleted on 2026-12-27.

## Nothing is shared between areas

Each area owns its own `layout/`, `components/` and `lib/`, so a change inside one area can
never break another. There is no custom CSS: styling is Tailwind utility classes only. `src/index.css` holds the one
line that loads Tailwind and nothing else. The palette is Tailwind's own: orange for the accent,
gray for everything neutral, red, amber and green for status.


## Rules of the look

- One accent colour (orange). It marks the primary action on a screen, the active menu item,
  links and the data in a chart. Nothing decorative is coloured.
- Red only when something is wrong. Green only on a word like Paid.
- Every status is a word, never a colour alone.
- Labels are plain language: "Present today", "Needs your attention", not jargon.
