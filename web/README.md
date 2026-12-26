| Folder | URL | Who | Backend |
|---|---|---|---|
| `src/public/` | `/`, `/sign-in`, `/sign-up` | anybody: marketing, sign in, sign up | `/auth/**` |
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
| `src/platform/` | `/platform/**` | our team, running every school | `/platform/**` |
| `src/school/` | `/school/**` | a school's principal, office and teachers | `/schools/current/**` |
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
