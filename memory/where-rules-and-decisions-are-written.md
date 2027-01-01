---
name: where-rules-and-decisions-are-written
description: Every rule and decision about this project is written in the repo's memory/ folder and listed in memory/MEMORY.md, never in an agent's private memory, so every colleague and their agents read the same thing.
metadata:
  type: project
---

# Rules and decisions are written in `memory/`, in the repo

**Decided on 2026-12-30.**

Whenever we agree how something should be done (a coding rule, a screen rule, a product or business
decision), it is written down in this `memory/` folder in the repo. Not in a chat, and not in an
agent's own private memory such as `~/.claude/projects/.../memory/`.

## Why

More than one person works on this project, and each of them may use their own AI agent. A private
memory is only on one computer and only one agent sees it. The `memory/` folder is in git, so every
colleague and every colleague's agent reads the same rules and builds the project the same way.

## How to write one

1. **One file per rule or decision**, named in plain words, such as
   `plans-give-every-feature-with-limits.md`.
2. **Put it in the right folder:**
   - `memory/backend/`: how backend code is written (`code-writing-rules/`, `api/`), and how to work
     on it day to day (`working/`);
   - `memory/frontend/`: how the web app looks and behaves;
   - `memory/api-tester/`: rules for `new-api-tester`;
   - `memory/postman/`: rules for the Postman collection;
   - `memory/product/`: business and product decisions, such as what a plan includes;
   - `memory/` itself: rules about the whole project, like this one.
3. **Start the file with** a short frontmatter (`name`, `description`, `metadata.type`), then the rule,
   then **Why** and **what it means when writing code**. Write the date it was decided.
4. **Add one line to `memory/MEMORY.md`** in the same change, linking the file with a short summary.
5. **Use simple words.** A new colleague should understand it without asking.
6. **When a rule changes, edit its file**, don't add a second one that disagrees. If it no longer
   applies, delete the file and its line in `MEMORY.md`.
7. **If it is a must-know rule, add a one-line short version to `CLAUDE.md`** at the root that points
   to the file. When `CLAUDE.md` and a file here disagree, the file here wins.

## What does not go here

- Notes about one person's way of chatting with their own agent. Those can stay private.
- Things the code or git history already says plainly.
- Secrets, passwords, real phone numbers or personal details. Never.
