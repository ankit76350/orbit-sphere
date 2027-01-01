---
name: one-request-per-endpoint
description: Postman has one request per endpoint, with every test case as a numbered commented-out body block; postman/README.md holds the full convention and is kept in step.
metadata:
  type: project
---

# Postman: one request per endpoint

**Set on 2026-08-27.** The full convention is in `postman/README.md`, section "How to write a new
request". Read it before adding a request, and update it when the convention changes.

The short version:

- **One request per endpoint, not one per test case.** Every case sits in the body as a numbered,
  commented-out block. Swap a block in to run that case.
- Each case: a two-digit number, a SHORT NAME IN CAPS, `-> EXPECTED STATUS`, `IN:`/`OUT:` where
  useful, and one line saying why. Case 01 is the active body. Successes first, then refusals.
- The field rules (required / optional / refused) go in the request's Description.
- Folder names follow `controllers/`.
- Use `{{$timestamp}}` for values that must be unique, such as a subdomain.

## Saving the collection file

When changing the collection with a script, write it with `json.dumps(c, indent=1,
ensure_ascii=False)` and no newline at the end. Anything else reformats the whole file and makes a
diff of tens of thousands of lines.

## Why

All the ways to call one endpoint are in one place, instead of spread over ten sibling requests.
