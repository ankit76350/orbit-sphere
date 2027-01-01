---
name: nothing-leaves-this-machine
description: Nothing from this project is shared outside the machine it is on. No artifacts, no links, no uploads, no publishing, no pasting code or data into an outside service. Every output stays on disk, in the repo or the agent's scratchpad.
metadata:
  type: project
---

# Nothing leaves this machine

**Project-wide convention (set 2026-12-26, written here 2027-01-01).** Nothing from this project
is sent anywhere outside the computer it is on. That covers code, README text, database names,
screenshots, logs, error messages, test data and the words in this folder.

## The rule

- **No artifacts, no published pages, no share links.** An agent that can publish a page or make a
  link does not, even when the page would only be private to start with.
- **No uploads.** Not to a file store, a chat tool, a docs tool, a mail tool or a paste site.
- **No pasting code or data into an outside service** to get help with it, format it, diagram it or
  check it. The same goes for an AI tool other than the agent already working in the repo.
- **Every output stays on disk**: in the repo, or in the agent's own scratchpad folder on this
  machine. A review, a diff, a report or a diagram is a file here, never a link.
- **Web searches are fine** for public documentation, as long as nothing of the project goes into
  the search. A product name in a query is fine; a line of our code or a school's name is not.
- Secrets, keys, real phone numbers and personal details never go anywhere at all, not even into
  this folder.

## Why

This is a school system that will hold children's and families' details, and the project itself is
not public. The owner asked on 2026-12-26 that nothing be shared, for security. One upload of a
README or a log can give away the shape of the system, the database and the people in it, and it
cannot be taken back.

## What it means when writing code

- When a task says "share", "publish", "send" or "make a link", make the file on disk and say where
  it is instead.
- An agent that is offered a tool to publish, upload, post or mail turns it down for this project.
- Ask before anything that would put project content on another computer, and expect the answer
  to be no.
- Related: [Commits are made by a person](commits-are-made-by-a-person.md), [Rules and decisions are written in memory/](where-rules-and-decisions-are-written.md).
