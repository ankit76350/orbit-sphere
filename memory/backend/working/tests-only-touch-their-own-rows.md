---
name: tests-only-touch-their-own-rows
description: The dev database is shared with people adding real data while you test; count first, test on a scratch database or only change rows your test made.
metadata:
  type: project
---

# A test only touches the rows it made

**The dev database (`edusphere_dev`) is shared.** The owner and colleagues add real data through the
API tester while someone else is testing. A raw `findOne` picks their row as easily as yours.

Two real accidents:
- **2026-10-22:** a test changed "the first exam candidate", which was the owner's own, added minutes
  earlier.
- **2026-11-27:** a report-card test replaced the owner's real draft card. That endpoint upserts by
  *student + term*, and that student already had a card from another section.

## What to do

1. **Best: test on a scratch copy.** Run a second copy of the app on another port (such as 3457) with
   `--spring.mongodb.database=edusphere_scratch_<something>`, and drop that database afterwards.
2. Count the real collections before and after, and check they match.
3. If you must test on the shared database: create your own rows through the API, keep their ids, and
   change or delete only those ids. Never clean up by "everything for this exam".
4. Before a write that replaces by a natural key, check that key (not just the place you are writing
   to), and copy the rows it could touch into a scratch file first.
5. Never stop somebody else's running server. Start your own on a spare port and stop only that one.
