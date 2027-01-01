---
name: no-unnecessary-api-calls
description: Every API call from web/ is billed, so a Redux slice keeps each answer for 5 minutes keyed by the exact query or id, skips a call already in flight, debounces search 400 ms, asks again only on Refresh or Try again, and patches the kept list after an action instead of asking for the list again.
metadata:
  type: project
---

# No unnecessary API calls from `web/`

**Project-wide convention (set 2026-12-26, written here 2027-01-01).** Every request the web app
sends costs money on the AWS account, so the app asks the backend only when it has to. The rules
below are how every Redux slice in `web/` is written.

## The rule

| Situation | What the slice does |
|---|---|
| A page or list is opened | Asks once, and keeps the answer in `kept[key]` with the time it came, where `key` is the exact query string (filters, page, size, sort) or the exact id |
| The same page, filter or id is opened again within 5 minutes | Asks nothing; shows the kept answer. The thunk's `condition` returns false when `isFresh(kept[key])` |
| The same call is already in flight | Asks nothing; `condition` returns false when the loading key equals this key |
| A search box is typed in | Waits 400 ms after the last key before asking, and never asks the same search twice within 5 minutes (kept keyed by what was typed) |
| Refresh or Try again is clicked | Forces the call (`force: true` gets past the freshness check) |
| An action is done (invite, suspend, edit, retire) | Patches the row in every kept page with the answer. The list is asked again only when the answer cannot tell the row (then the kept pages are dropped and the page asks once) |
| Somebody who may not ask (not a school admin) opens the page | The page shows a note and asks nothing |

Keep at most 12 kept answers per slice (`KEEP_AT_MOST`), dropping the oldest, so memory does not
grow for ever.

## Why

The backend is billed per request and per read. A list asked again on every tab change, every
keystroke or every window focus multiplies that bill for nothing the person can see. Keeping the
answer for 5 minutes and patching it after actions gives the same screen at a fraction of the calls.

## What it means when writing code

- A new slice copies the shape of an existing one, such as
  `web/src/school/redux/access/accessSlice.js`: `FRESH_FOR`, `KEEP_AT_MOST`, `isFresh`, `trim`, a
  `listQuery` that builds the exact key, and a `condition` on every load thunk.
- A search box keeps a 400 ms timer (`SEARCH_WAIT`) and dispatches once it runs out.
- An action thunk's `fulfilled` case patches `kept`; it does not dispatch the load thunk again.
- Only a Refresh or Try again button may pass `force`.
- Never fetch in a `useEffect` without going through the slice; never poll.
- Related: [Modals in web are landscape](web-modal-shape.md).
