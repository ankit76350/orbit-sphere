---
name: readme-links-to-other-packages
description: When a README mentions a model or enum from another package, it links to that file with a clickable relative path; inside code blocks, add a linked table below instead.
metadata:
  type: project
---

# READMEs link to models in other packages

**Set on 2026-08-19.** When a README mentions a model (or enum) that lives in **another package**, the
mention is a clickable link to the file, with a path relative to the README:

```markdown
[FeeInvoice](../finance/billing/FeeInvoice.java)
```

Models in the README's own package do not need links.

## Why

People read these READMEs to understand how the packages join up. A bare name gives no way to go and
look at it.

## What it means when writing

- Links do **not** work inside a code block. If a name sits in a diagram, put the plain path under it,
  and add a table just below the diagram listing every outside model, where it lives, and why it is
  used.
- Do it for enums too, such as `AppModule` and `FeeCategory`.
- Check every link opens before finishing. A broken link is worse than none.
