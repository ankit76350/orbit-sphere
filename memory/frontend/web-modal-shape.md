# Modals in `web/` are landscape, with the fields in one row

**Project-wide convention (set 2026-12-27, written down 2026-12-28):** every box that opens over
a page in `web/` is wide and short, not narrow and tall. Fields sit side by side in one row of
three; they never stack one under the other.

## The rule

| Kind of box | Width | Inside |
|---|---|---|
| A form: name, email, password; a plan's terms; a new period | `max-w-4xl` | `grid gap-4 md:grid-cols-3`, one `Field` per cell, one short hint under each |
| A confirm with one field, such as a reason | `max-w-2xl` | the one `Field`, full width |
| A plain yes or no: sign out, retire a plan | `max-w-lg` or `max-w-sm` | the sentence and two buttons |

A form with more than three fields keeps the three-column grid and wraps to a second row, in the
order a person would fill them in. A form with exactly three fields fills one row. Never use
`max-w-md` or narrower for a form.

```jsx
// right: three password fields in one row
<div className="grid gap-4 md:grid-cols-3">
  <Field label="Current password" hint="The one you sign in with now."> … </Field>
  <Field label="New password" hint="At least 8 characters."> … </Field>
  <Field label="New password again" hint="The same one, typed again."> … </Field>
</div>

// wrong: the same three fields stacked in a max-w-md box
```

## The frame every box shares

- backdrop `fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6`,
  closing on a click outside, on Escape and on the X button, unless the box is forced open
- the panel `w-full max-w-… rounded-2xl border border-gray-200 bg-white p-6 shadow-xl` with
  `role="dialog"`, `aria-modal`, and `aria-labelledby` on the title
- a header row: a `size-10` icon tile (`bg-orange-50 text-orange-600` for a form, grey for a
  confirm), the title, one sentence under it saying what the box does, the X on the right
- the error from the backend as one red line above the buttons; a field's own error under its
  box in place of the hint
- buttons right-aligned at the bottom, normal size: a grey outlined Cancel, then the orange
  `submitClass` action, disabled until the form is ready
- after a successful action the same box shows what happened (what the backend answered) and a
  Done button; it does not just vanish

Build from [`web/src/platform/components/form.jsx`](../../web/src/platform/components/form.jsx)
(`Field`, `inputClass`, `submitClass`) in the platform area, and from the same-named file in each
other area. Areas never import from each other.

## Why

The user asked for it twice: plan boxes "show in the horizontal rectangle not in the vertical",
and later that every platform box should be the shape of the add-user box. A wide box reads like
a form on paper: the eye goes left to right across three short fields instead of scrolling down a
column, and the hint under each field stays next to the field it explains.

## Examples that follow it

- [`AddUserDialog.jsx`](../../web/src/platform/components/AddUserDialog.jsx): name, email, first password in one row
- [`ChangePasswordDialog.jsx`](../../web/src/platform/components/ChangePasswordDialog.jsx): current, new, new again in one row
- [`ChangePlanDialog.jsx`](../../web/src/platform/components/ChangePlanDialog.jsx): nine fields in three rows of three
- [`SuspendSubscriptionDialog.jsx`](../../web/src/platform/components/SuspendSubscriptionDialog.jsx): one reason field at `max-w-2xl`
- [`SignOutDialog.jsx`](../../web/src/platform/components/SignOutDialog.jsx): yes or no at `max-w-sm`
