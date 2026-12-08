// Multi-column sorting for a table, with a sort order that can be saved for everyone (used by Fees and Leave records).
//   columns: [{ key, label, value(row), num? }]   path: where the saved order is kept   noun: used in the dialog title
// Click a header to sort by that column (click again to reverse); Shift+click adds it as a further sort column;
// "Sort..." sets up to three columns at once; "Save sort" keeps the order for everyone.
import { $, el, button, toast, api } from './helpers.js';
import { editOnly } from './view-only.js';
import { render } from '../shell.js';
import { fillSelect } from './calendar/event-dialog.js';

const MAX_SORT = 3;
const sameSort = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function createTableSort({ columns, path, noun, onChange = () => {} }) {
  let sort = [];     // what the table is sorted by now: [{ key, dir }], most important first
  let saved = null;  // the saved order (loaded on first use)
  const sortText = (s) => s.map((x) => `${columns.find((c) => c.key === x.key).label} ${x.dir === 'asc' ? '▲' : '▼'}`).join(', ');

  // Loads the saved order the first time; call it before drawing the table.
  async function load() {
    if (!saved) { saved = await api('GET', path); sort = saved.map((s) => ({ ...s })); }
  }

  function sorted(rows) {
    if (!sort.length) return rows;
    return [...rows].sort((a, b) => {
      for (const { key, dir } of sort) {
        const col = columns.find((c) => c.key === key);
        const x = col.value(a);
        const y = col.value(b);
        const r = typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
        if (r) return dir === 'asc' ? r : -r;
      }
      return 0;
    });
  }

  // A clickable <th> for a column, showing the direction and the priority number.
  function header(col) {
    const th = el('th', 'sortable', col.label);
    if (col.num) th.classList.add('num');
    th.tabIndex = 0;
    const rank = sort.findIndex((s) => s.key === col.key);
    th.setAttribute('aria-sort', rank < 0 ? 'none' : sort[rank].dir === 'asc' ? 'ascending' : 'descending');
    if (rank >= 0 && sort.length > 1) th.dataset.rank = String(rank + 1);
    th.title = 'Click to sort. Shift+click to add as a further sort column.';
    const sortBy = (ev) => {
      if (ev.shiftKey) {
        // add this column, or reverse it if it is already one of the sort columns
        if (rank >= 0) sort[rank] = { key: col.key, dir: sort[rank].dir === 'asc' ? 'desc' : 'asc' };
        else if (sort.length < MAX_SORT) sort.push({ key: col.key, dir: 'asc' });
        else toast(`You can sort by up to ${MAX_SORT} columns.`);
      } else {
        sort = [{ key: col.key, dir: rank === 0 && sort.length === 1 && sort[0].dir === 'asc' ? 'desc' : 'asc' }];
      }
      onChange();
      render();
    };
    th.addEventListener('click', sortBy);
    th.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') sortBy(ev); });
    return th;
  }

  // A note of what the table is sorted by, "Sort..." and "Save sort".
  function controls() {
    const changed = !sameSort(sort, saved);
    const note = el('div', 'hint', sort.length ? `Sorted by ${sortText(sort)}${changed ? ' (not saved)' : ''}` : '');
    const save = button('Save sort', 'ghost', async () => {
      try { saved = await api('PUT', path, { sort }); toast('Sort order saved'); render(); } catch (err) { toast(err.message); }
    });
    save.disabled = !changed;
    save.title = 'Keep this sort order every time this page opens, for everyone.';
    return [note, button('Sort...', 'ghost', openDialog), editOnly(save)];
  }

  function openDialog() {
    const d = $('#sortDialog');
    const rows = [];
    const cols = [['', '(none)'], ...columns.map((c) => [c.key, c.label])];
    const box = $('#sortRows');
    $('#sortTitle').textContent = `Sort ${noun}`;
    box.replaceChildren();
    for (let i = 0; i < MAX_SORT; i++) {
      const colSel = el('select');
      const dirSel = el('select');
      fillSelect(colSel, cols, sort[i] ? sort[i].key : '');
      fillSelect(dirSel, [['asc', 'A to Z / low to high'], ['desc', 'Z to A / high to low']], sort[i] ? sort[i].dir : 'asc');
      const row = el('div', 'row');
      const l1 = el('label', '', i === 0 ? 'Sort by' : 'Then by');
      l1.append(colSel);
      const l2 = el('label', '', 'Order');
      l2.append(dirSel);
      row.append(l1, l2);
      box.append(row);
      rows.push([colSel, dirSel]);
    }
    const apply = () => {
      const seen = new Set();
      sort = rows.filter(([c]) => c.value && !seen.has(c.value) && seen.add(c.value)).map(([c, dsel]) => ({ key: c.value, dir: dsel.value }));
      d.close();
      onChange();
      render();
    };
    const clear = el('div', 'left');
    clear.append(button('Clear sort', 'ghost', () => { sort = []; d.close(); onChange(); render(); }));
    $('#sortActions').replaceChildren(clear, button('Cancel', 'ghost', () => d.close()), button('Apply', 'primary', apply));
    d.showModal();
  }

  return { load, sorted, columnHeaders: () => columns.map(header), controls };
}
