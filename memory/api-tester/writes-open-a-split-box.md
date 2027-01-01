---
name: writes-open-a-split-box
description: In new-api-tester every write API opens from a button into a box with the input boxes on the left (70%) and the JSON they make on the right (30%), updating as you type; once sent, the answer takes the JSON's place.
metadata:
  type: project
---

# A write opens a split box in the API tester

**Set by the owner on 2027-01-01**, while looking at the Finance tab: "when I click on a button, the
modal should open with all the fields on the left, and on the right the JSON of whatever I type; the
JSON takes 30% of the width".

This is for `new-api-tester`, for **every** endpoint that sends a body (POST, PATCH, PUT, DELETE
with a body). A read stays on the page as a card with its filters.

## What it looks like

- The page has a **button** for the write (orange, in the toolbar or on the row it acts on). Nothing
  to type is on the page itself.
- Clicking it opens the `Modal` from `components/ui/Kit.jsx` with `preview={body}`: the **input
  boxes on the left, 70% of the width**, in the `field-grid`, with tables for lists such as lines and
  parts; the **JSON that will be sent on the right, 30%**, changing as you type. The ratio lives in
  `.modal-split` in `styles/components.css`, so no screen sets its own.
- The box's heading shows the endpoint tag, and the footer holds the one main button.
- After sending, the right side shows **the answer** (`ModalAnswer`): the status or the error code,
  then the body or the field errors. **The page behind updates the moment the request succeeds**,
  from the answer where it is the whole record, or by reloading the list, so closing the box by any
  means (Done, the X, Escape, the scrim) never leaves stale values. The footer's button becomes
  **Done**, which only closes the box. A refusal keeps the box open so the boxes can be fixed and
  sent again.
- Nothing in the box is disabled or read-only ([[never-disable-a-control]]); a value the API would
  refuse can be typed and sent on purpose.

## Why

The tester is for seeing exactly what goes over the wire. With the boxes and the JSON side by side,
a person types and watches the request take shape, then sees the answer in the same place. The form
is where the work is, so it gets the room.
