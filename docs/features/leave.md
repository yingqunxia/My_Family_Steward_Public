# Leave

Classes missed on a date. Records table columns: Date, Day, Person, Class, Time, Term, Reason, Teacher told, Requested by, Action, Follow-up, Comment.

- **Follow-up:** blank, Needed (highlighted) or Done; can be filtered and sorted.

- **Layout:** the sort controls sit at the top right of the Records table, on the same row as the class and term filters. **+ Record leave** is a floating button at the bottom right of the page. Both tables ("Times on leave, by class" and Records) show **15 rows a page** with page buttons underneath; changing a filter or the sort goes back to page 1, editing a record keeps the page.
- **Every field can be edited** (click a row): person, date, class, start and end time, reason, teacher told, requested by, action and comment. Changing the person, the date or the class matches the record to the schedule again: a class on that day brings its category and times (unless you change the times in the same edit), and the 30 extra homework minutes are taken back from the old week and given in the new one. A record that would duplicate another (same person, date and class) is refused. The Term column follows the date.
- **Sorting** works as on the Fees page: click a header (again to reverse), Shift+click to add up to three sort columns, or use **Sort...** next to the filters; **Save sort** keeps the order for everyone (stored as `leaveSort`). Filters apply first; Export CSV follows the sorted, filtered rows. Shared code: `public/shared/table-sort.js`.
- **Class dropdown:** fed by the **Classes** page of the Leave tab (Records | Classes), which works like the one on the Fees tab: it starts as every Baseline class, remove the wrong ones, add names, "Add from Baseline", then Save. **Other** is always the last choice. A record whose class is no longer in the list keeps showing it. The Leave and Fees lists are separate. Names are **edited in place** (click a name and type); **Save** and **Discard changes** sit right above the list, with a note when there are unsaved changes (empty names are dropped and duplicates merged on save). Leaving the page, or switching between Records and Classes, with unsaved changes asks first. Renaming only changes the dropdown: existing records keep the name they have.
- **Linked to the schedule:** recording a leave from the Week view, or choosing a class that matches the person's class on that day, links the record to that class and brings its times (they can still be overridden when editing).
- **Not linked:** any other class. **Start time** and **End time** (both, or neither) can be typed in so the Time column can still be filled.
- **Term column:** the term, or the school holiday, the date falls in (the dialog shows it under the date as you pick one). It is empty only for dates outside every term and holiday.
- **Reason** and **Comment** are separate free-text fields; Comment is for anything else to remember.
- Missing a Writing, Science or Chinese class adds 30 minutes to that subject's next homework (linked records only).
- Export CSV includes every column.

## Code
`server/features/leave/logic.js`, `routes.js` (`/api/leaves`, `/api/leave-classes`, `/api/leave-sort`); `public/features/leave/view.js`; dialog `#leaveDialog` in `public/index.html`.
