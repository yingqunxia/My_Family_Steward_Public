# Terms and school holidays

- Each entry has a **type** (`term` or `holiday`), a name, a start and an end date. All four can be edited right on the Terms page (changes save as you leave the field). Entries cannot overlap; a refused change shows a message and the old value comes back.
- The Fees form reads the list fresh each time it opens, so renamed, re-dated or re-typed entries show up in its dropdown straight away, in date order with their dates (e.g. "2026 Term 1 (2 Feb – 2 Apr 2026)"). Fees already saved follow a renamed entry because they point to it by id.
- The Baseline only appears on dates inside a **term**. In a **holiday** (or any date outside a term) the Week view shows only that week's own events.
- Fees can use a term or a holiday as their date range.
- A term that has fees cannot be deleted.

## 2026
Terms 1-3 and all the holidays were added with `node scripts/add-2026-terms.js` (safe to run again). Dates are the Ministry of Education's 2026 NZ terms; Term 1 start (2 Feb) and Term 4 end (18 Dec) are the school's choice, so check them on the Terms page.

## Code
- `server/features/terms/logic.js`, `routes.js` (`/api/terms`); `core/dates.js` `termForDate` ignores holidays.
- `public/features/terms/view.js`.
