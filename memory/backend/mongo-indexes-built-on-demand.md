---
name: mongo-indexes-built-on-demand
description: Mongo auto-index-creation must stay OFF (it made every start take 6+ minutes); build the indexes on demand with app.mongo.sync-indexes=true.
metadata:
  type: project
---

# MongoDB indexes are built on demand, not on every start

**Decided on 2026-09-03.** `spring.data.mongodb.auto-index-creation` stays **`false`**.

The models carry about 700 index definitions across about 150 collections. Spring makes them one at a
time, each a round trip to the Atlas cluster, so turning it on made every start **and every reload**
take over 6 minutes. With it off, a start takes about 2 seconds.

## How to build the indexes

`backend/.../config/MongoIndexSyncRunner.java` builds them from the same `@Indexed` and
`@CompoundIndex` lines when `app.mongo.sync-indexes=true`:

1. Set `app.mongo.sync-indexes=true`.
2. Start the app once. It builds all of them in about 12 seconds.
3. Set it back to `false`.

Do this after adding or changing an index, or when pointing at a new, empty database.

## Why this page exists

These settings live in `application*.properties`, which **git ignores** (they hold the database
password). So nothing in the repo shows this decision except this page and the runner's comment.

## What it means

Never turn auto-index-creation back on to fix a missing index. Run the sync once instead.
