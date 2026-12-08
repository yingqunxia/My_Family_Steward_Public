# Fees

Table of what each person owes for each class. Source: `Human Input/Feature List.xlsx` (Fees sheet).

- **Columns:** Name, Class, Date range, Amount, **Amount Confirmed**, Paid, Comment.
- **Amount Confirmed** is Yes or Not yet (default Not yet): whether the amount is final. Amount defaults to 0, so a 0 that is Not yet means "to be decided". The toolbar next to the pending total says how many amounts are not confirmed. Sort key `confirmed` (Not yet first).
- **Date range** is one of: a **term** (pick from Terms), a **year** (e.g. 2026) or **custom** dates (from / to).
- **Layout:** the sort controls ("Sorted by…", **Sort...**, **Save sort**) sit at the top right of the table. **+ Add fee** is a floating button at the bottom right of the page. The table shows **15 fees a page**, with "Showing 16–29 of 29" and page buttons underneath; sorting goes back to page 1, editing a row keeps the page.
- **Filters** (top left of the table): Name, Class, Date range, Amount Confirmed and Paid, each a dropdown (default "all"). They combine: a fee must match every filter that is set. **Clear filters** appears while any is set. The pending total and the "not confirmed" count in the toolbar follow the filters (labelled "Filtered pending"). Filters live in the browser only (not saved) and apply on top of sorting and paging; changing one goes back to page 1. Class and Date range list only values that exist in the fees.
- **Sorting:** click a column header to sort by it, click again to reverse (▲ / ▼). **Shift+click** other headers to add them as further sort columns (up to 3; the small number next to the arrow shows the priority). Or use **Sort...** in the toolbar to pick up to three columns and their order in one dialog, which also works on a phone. Date range sorts by start date; Paid puts Pending first.
- **Save sort** (toolbar) keeps the current sort order, shared by everyone, and the Fees page opens with it next time. It is enabled only while the table's sort differs from the saved one. **Clear sort** in the Sort dialog, then Save sort, goes back to the original order.
- **Amount** defaults to 0 (in the form, and on the server when missing).
- **Paid** is `yes` or `pending`. The toolbar shows the total still pending.
- Click a row to edit or delete it. (The Classes editor is a shared component, `public/shared/class-list.js`, also used by Leave.) **Class** is a dropdown fed by the **Classes** page of the Fees tab, plus **Other** as the last choice (the Classes page works as described for Leave: Names are edited in place (click a name and type); Save and Discard changes sit right above the list, with a note when there are unsaved changes (empty names are dropped and duplicates merged on save). Leaving the page, or switching between Records and Classes, with unsaved changes asks first. Renaming only changes the dropdown: existing records keep the name they have.) (always there, not part of the list; a fee saved as Other has class "Other").
- **Classes page:** the list of classes that can have fees. It starts as every Baseline entry of type "class" (not study or routine). Remove the wrong ones, add new names, or use "Add from Baseline" to bring back / pick up new ones, then Save. A fee keeps showing its class even if that class is later removed from the list.
- A term that has fees cannot be deleted until those fees are changed or deleted.

## Data (`fees` array in schedule.json)
`{ id, personId, className, rangeType: 'term'|'year'|'custom', termId, year, start, end, amount, paid: 'yes'|'pending', comment }`
Only the fields for the chosen `rangeType` are kept; the others are null.

Also stored: `feeClasses`, an array of class names (sorted, no duplicates), and `feeSort`, the saved sort order `[{ key, dir }]` (keys: name, class, range, amount, paid, comment).

## Code
- `server/features/fees/logic.js` (validation, add/update/delete, class list), `routes.js` (`/api/fees`, `/api/fee-classes`, `/api/fee-sort`).
- `public/features/fees/view.js` (table and dialog); the dialog markup is `#feeDialog` in `public/index.html`.
- Tests: fee calls at the end of `tests/api-snapshot.js`.
