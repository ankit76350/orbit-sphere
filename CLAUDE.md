# Orbit Sphere: rules for anyone (and any agent) working in this repo

Read this before changing anything. The longer rules live in [`memory/`](memory/), indexed in
[`memory/MEMORY.md`](memory/MEMORY.md); this page is the short list. When a rule here and a
file there disagree, the file in `memory/` wins and this page needs fixing.

## What is here

- `backend/` Spring Boot 4.1, Java 17, Maven, MongoDB. Port 3456. Compile with `./mvnw -q -o compile -DskipTests`.
- `web/` the real web app: React 19, Vite, Tailwind 4, Redux Toolkit. Port 1500. `npm run build` must pass.
- `new-api-tester/` a React app for exercising every endpoint by hand. Port 1400.
- `postman/` the same endpoints as a collection. `frontend/` is an old prototype; leave it.
- Every backend module has a numbered-endpoint README at `backend/src/main/java/com/orbitastra/backend/controllers/<module>/README.md`. It is the contract: read it before touching an endpoint or a screen that calls one.

## Working rules

- **Nothing leaves this machine.** No artifacts, no links, no uploads, no publishing, no pasting code into outside services. Keep every output on disk in the repo or the scratchpad. Full rule: `memory/nothing-leaves-this-machine.md`.
- **Never run `git commit`.** Stage the files and hand over a commit message. The message is one plain sentence, first person, lowercase, in the style of `git log`. No `Co-Authored-By`, no `Signed-off-by`, no trailer of any kind. Full rule: `memory/commits-are-made-by-a-person.md`.
- **Build before handing over.** Backend compiles, `web/` builds, `new-api-tester/` builds if touched.
- **Simple words everywhere.** Comments, logs, README prose, labels and hints are written for a non-technical reader. Follow `memory/backend/code-writing-rules/`.
- **Every rule and decision goes in `memory/`, in the repo.** Never in an agent's own private memory (such as `~/.claude/...`), so every colleague and every colleague's agent reads the same thing. One file per rule, added to `memory/MEMORY.md` in the same change. Full rule: `memory/where-rules-and-decisions-are-written.md`.

## Backend

Follow every file under `memory/backend/`: comment and log style, `DocsId` suffix for stored ids,
`// TODO: read/insert/update` markers before database calls, DTO and repository folder layout,
enums for closed sets, `version` required on writes, readable dates in messages. **A record's code
(`headCode`, `structureCode`) is never edited**: the same value sent back is ignored, a different one is
`400 …_CODE_FIXED`, and no edit box has a code field. Full rule: `memory/backend/code-writing-rules/model/a-code-is-never-edited.md`.

## Web app (`web/`)

- **Four areas, four folders, nothing shared.** `src/public`, `src/platform`, `src/school`, `src/parent` each have their own `nav.js`, `routes.jsx`, `pages/`, `components/`, `layout/`, `lib/`, `redux/`. No `shared/` folder. An area never imports from another area; reuse inside one area is fine.
- **Tailwind utilities only.** No custom CSS, no CSS modules, no inline style objects.
- **Redux Toolkit per area.** Each area has `redux/store.js` and one `redux/<thing>/<thing>Slice.js` per thing. Thunks call the area's `lib/api.js`; errors carry `status`, `code`, `message`, `fieldErrors`.
- **No unnecessary API calls. This is billed.** A slice keeps an answer for 5 minutes keyed by the exact query or id, skips a call already in flight (thunk `condition`), debounces search 400 ms, and asks again only on Refresh or Try again. After an action, patch the kept list with the answer instead of asking for the list again. Full rule: `memory/frontend/no-unnecessary-api-calls.md`.
- **URLs.** Platform is `/platform/**`. School is `/school`, `/school/setup`, `/school/{schoolId}/**`; one helper in `src/school/nav.js` builds every school link. Tabs on a page are `?tab=` search params.
- **Minimal, professional UI.** Orange only on the one main action and on focus; everything else grey. Plain labels a non-technical person understands. Dates shown as `Friday 8 October 2027 11:59 PM`, never raw ISO (`memory/frontend/readable-dates-on-screen.md`).
- **Modals are landscape.** A form box is `max-w-4xl` with its fields in one row of three; a one-field confirm is `max-w-2xl`; a yes-or-no is `max-w-lg` or smaller. Never a narrow tall box with stacked fields. Full rule: `memory/frontend/web-modal-shape.md`.
- **A disabled action is greyed out with a tooltip saying why**, via `title=`. No visible explanatory note next to it.
- **No back links.** No "← All schools" style link at the top of a detail page. The sidebar and the browser's back button are the way back. The top row of a detail page holds only its actions, right-aligned. Full rule: `memory/frontend/no-back-links-in-web.md`.
- **One section per collection.** When an endpoint returns data from more than one collection (the README's "reads:" list), the screen shows one section per collection, parent first, each titled in plain words. A table keeps one row per record and groups its columns in the same order. Applies to `web/` and `new-api-tester/`. Full rule: `memory/frontend/one-section-per-collection.md`.
- **The signed-in person.** The platform area keeps `userAgent` and `ipAddress` on sessions. The platform needs the access key from `web/.env` (`VITE_PLATFORM_ACCESS_KEY`) and then platform sign-in.

## API tester (`new-api-tester/`)

- **Nothing is ever disabled**; show the condition as a hint. Full rule: `memory/api-tester/never-disable-a-control.md`.
- **A write opens a split box** from a button: the input boxes on the left at 70%, the JSON they make on the right at 30% as you type, the answer in its place once sent. Full rule: `memory/api-tester/writes-open-a-split-box.md`.

## When an API is put on a screen

Do all of this in the same change, not later (full rule: `memory/when-an-api-is-put-on-a-screen.md`):

1. In the module README, mark the endpoint `**built** · **in web**` in its table row, `— built · in web` on its section heading, and update the legend's count sentence.
2. In `backend/.../controllers/README.md`, add the number to the "marked **in web**" line.
3. In `web/README.md`, add or extend the row in the screens table that names the screen and the endpoint numbers it uses.

## Reviewing a pull

When reviewing someone else's commits, check against this page: builds pass, no cross-area
imports, no custom CSS, modals landscape, no extra API calls, READMEs marked, commit messages
without trailers.
