---
name: commits-are-made-by-a-person
description: An agent never runs git commit. It stages the files and hands over a commit message, one plain sentence, first person, lowercase, in the style of git log, with no Co-Authored-By, Signed-off-by or any other trailer. The person commits.
metadata:
  type: project
---

# Commits are made by a person, with a plain one-sentence message

**Project-wide convention (set 2026-12-26, no trailers since 2026-12-28, written here 2027-01-01).**
An agent never runs `git commit`. When a piece of work is done and built, it stages the files with
`git add`, says what is staged, and hands over a commit message. The person reads the change and
commits.

## The message

- **One sentence**, first person, lowercase, no full stop needed, in the style of the existing log:
  `i have put the invite staff api in the web, a school admin invites a staff member with their roles`.
- It says **what changed and why** in plain words, and names the endpoint numbers in brackets when
  an API was put on a screen: `(identity #12 #13 #15, people/staff #7)`.
- **No trailer of any kind.** No `Co-Authored-By`, no `Signed-off-by`, no `Generated with`, no
  tool name. The message is the sentence only. An agent's own default attribution line is
  overridden by this rule.
- Stage only the files of this change. Build first: the backend compiles, `web/` builds, and
  `new-api-tester/` builds if it was touched.

## Why

The person owns the history and wants to read every change before it is committed. The log is
written in one voice so it reads as one story, and a trailer line on every commit would add noise
to every line of `git log` for no reader.

## What it means when writing code

- Finish, build, `git add` the files, then print the message in a code block. Stop there.
- Never `git commit`, `git commit --amend`, `git push` or `git rebase` unless the person asks for
  that exact step.
- Related: [Rules and decisions are written in memory/](where-rules-and-decisions-are-written.md).
