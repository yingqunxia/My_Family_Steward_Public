# Baseline (the normal term week)

- One entry per recurring event: title, person, day, start, end, category, type, note, goal, and optional **active from / to** dates. It shows only on dates inside a term (see `terms.md`) and inside its active dates.
- The Week view starts from the baseline, then applies that week's overrides, skips and one-off events.
- Three ways to change a baseline event:
  - **Baseline tab, Save** (`PUT /api/classes/:id`): changes the event in place, so every week changes, past ones too.
  - **Week tab, Save this week only**: an override for that week; the baseline stays as it is.
  - **Week tab, Save for future weeks** (also the drag-and-drop "Future weeks" choice): `PUT /api/classes/:id/from-week/:week`.

## Save for future weeks
- The event keeps its id and gets the new values with `activeFrom` set to that week's Monday.
- A copy with the old values (new id) is kept for earlier weeks, with `activeTo` the day before that Monday (or its own earlier `activeTo`). Overrides, skips and leaves dated before that week move to the copy. Leaves and overrides from that week on stay with the original id.
- This week's override of the changed fields is dropped, since the baseline now holds them.
- If the event already starts on or after that week, there is no earlier part, so it is edited in place and no copy is made.
- Each save from a different week leaves one more old-version copy in the Baseline list.

## Code
- `server/features/baseline/logic.js` (`updateClassFromWeek`), `routes.js` (`/api/classes`); validation in `core/events.js`.
- `public/features/baseline/view.js`; the dialog is `public/shared/calendar/event-dialog.js`, `saveFutureWeeks` in `drag.js`.
- Test: `tests/future-weeks-test.js`.
