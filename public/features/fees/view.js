// Fees view: a table of what each person owes for each class.
import { $, el, button, fmtRange, toast, api } from '../../shared/helpers.js';
import { editOnly } from '../../shared/view-only.js';
import { state, person } from '../../shared/state.js';
import { refreshMeta, render } from '../../shell.js';
import { fillSelect } from '../../shared/calendar/event-dialog.js';
import { subTabs, renderClassListEditor } from '../../shared/class-list.js';
import { createTableSort } from '../../shared/table-sort.js';
import { createPager } from '../../shared/pager.js';

const RANGE_LABELS = [['term', 'Term or holiday'], ['year', 'Year'], ['custom', 'Custom dates']];
const PAID_LABELS = [['pending', 'Pending'], ['yes', 'Yes']];
const CONFIRMED_LABELS = [['no', 'Not yet'], ['yes', 'Yes']];
const OTHER_CLASS = 'Other';

// Filters above the table; they combine (a fee must match every filter that is set). 'all' = no filter on that field.
const ALL = 'all';
const filter = { person: ALL, className: ALL, range: ALL, confirmed: ALL, paid: ALL };
const filtersActive = () => Object.values(filter).some((v) => v !== ALL);
const matches = (f) => (filter.person === ALL || f.personId === filter.person)
  && (filter.className === ALL || f.className === filter.className)
  && (filter.range === ALL || rangeText(f) === filter.range)
  && (filter.confirmed === ALL || (f.amountConfirmed ? 'yes' : 'no') === filter.confirmed)
  && (filter.paid === ALL || f.paid === filter.paid);

const money = (n) => n.toLocaleString('en-NZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function rangeText(f) {
  if (f.rangeType === 'term') return (state.meta.terms.find((t) => t.id === f.termId) || { name: 'Unknown term' }).name;
  if (f.rangeType === 'year') return String(f.year);
  return fmtRange(f.start, f.end);
}

const badgeCell = (kind, text) => {
  const td = el('td');
  td.append(el('span', `badge ${kind}`, text));
  return td;
};

// Which part of the Fees tab is showing: the fee table, or the list of classes that can have fees.
let sub = 'fees';

const switcher = () => subTabs([['fees', 'Fees'], ['classes', 'Classes']], sub, (key) => { sub = key; render(); });

// Sorting (columns, saved order, Sort... dialog) is shared with Leave: see shared/table-sort.js.
const pager = createPager();
let added = null; // id of a fee just added, to bring it into view
const sorter = createTableSort({
  onChange: () => pager.reset(),
  path: '/api/fee-sort',
  noun: 'fees',
  columns: [
    { key: 'name', label: 'Name', value: (f) => person(f.personId).name },
    { key: 'class', label: 'Class', value: (f) => f.className },
    { key: 'range', label: 'Date range', value: rangeSortKey },
    { key: 'amount', label: 'Amount', value: (f) => f.amount, num: true },
    { key: 'confirmed', label: 'Amount Confirmed', value: (f) => (f.amountConfirmed ? 1 : 0) },
    { key: 'paid', label: 'Paid', value: (f) => (f.paid === 'pending' ? 0 : 1) },
    { key: 'comment', label: 'Comment', value: (f) => f.comment || '' },
  ],
});

// Sorts date ranges by when they start.
function rangeSortKey(f) {
  if (f.rangeType === 'term') return (state.meta.terms.find((t) => t.id === f.termId) || {}).start || '';
  if (f.rangeType === 'year') return `${f.year}-01-01`;
  return f.start || '';
}

export async function renderFees() {
  if (sub === 'classes') {
    return renderClassListEditor({ path: '/api/fee-classes', tabs: switcher(), hint: 'These classes appear in the Class dropdown when you add a fee. Edit a name, or remove the ones that are not classes (existing fees keep the name they have). "Other" is always available too.' });
  }
  await refreshMeta();
  await sorter.load();
  const fees = await api('GET', '/api/fees');
  // A filter whose value no longer exists (e.g. the fee was deleted or edited) is dropped.
  const classNames = [...new Set(fees.map((f) => f.className))].sort();
  const ranges = [...new Set([...fees].sort((x, y) => rangeSortKey(x).localeCompare(rangeSortKey(y))).map(rangeText))]; // by start date
  if (filter.className !== ALL && !classNames.includes(filter.className)) filter.className = ALL;
  if (filter.range !== ALL && !ranges.includes(filter.range)) filter.range = ALL;
  // A new fee that the filters would hide: clear them so it can be seen.
  if (added && fees.some((f) => f.id === added && !matches(f))) Object.keys(filter).forEach((k) => { filter[k] = ALL; });
  const shown = fees.filter(matches);
  // Totals follow the filters.
  const pending = shown.filter((f) => f.paid === 'pending').reduce((sum, f) => sum + f.amount, 0);
  const unconfirmed = shown.filter((f) => !f.amountConfirmed).length;
  $('#toolbar').replaceChildren(
    switcher(),
    el('div', 'hint', fees.length ? `${filtersActive() ? 'Filtered pending' : 'Pending'}: ${money(pending)}${unconfirmed ? ` (${unconfirmed} amount${unconfirmed === 1 ? '' : 's'} not confirmed)` : ''}` : 'Class fees for a term, a year or any dates.'),
  );

  // The Add button floats at the bottom right of the page.
  const addButton = editOnly(button('+ Add fee', 'fab', () => openFeeDialog(null)));
  const panel = el('div', 'panel');
  if (!fees.length) {
    panel.append(el('p', 'hint', 'No fees yet.'));
    $('#view').replaceChildren(panel, addButton);
    return;
  }
  // Filters sit at the top left of the table, sorting controls at the top right.
  const select = (key, options) => {
    const sel = el('select');
    fillSelect(sel, options, filter[key]);
    sel.classList.toggle('active', filter[key] !== ALL); // a set filter stands out
    sel.addEventListener('change', () => { filter[key] = sel.value; pager.reset(); render(); });
    return sel;
  };
  const tools = el('div', 'table-tools filters');
  tools.append(
    select('person', [[ALL, 'All names'], ...state.meta.people.map((p) => [p.id, p.name])]),
    select('className', [[ALL, 'All classes'], ...classNames.map((c) => [c, c])]),
    select('range', [[ALL, 'All date ranges'], ...ranges.map((r) => [r, r])]),
    select('confirmed', [[ALL, 'Confirmed: any'], ...CONFIRMED_LABELS.map(([v, l]) => [v, `Confirmed: ${l}`])]),
    select('paid', [[ALL, 'Paid: any'], ...PAID_LABELS.map(([v, l]) => [v, `Paid: ${l}`])]),
  );
  if (filtersActive()) {
    tools.append(button('Clear filters', 'ghost', () => { Object.assign(filter, { person: ALL, className: ALL, range: ALL, confirmed: ALL, paid: ALL }); pager.reset(); render(); }));
  }
  tools.append(el('div', 'spacer'), ...sorter.controls());
  panel.append(tools);
  if (!shown.length) {
    panel.append(el('p', 'hint', 'No fees match the filters.'));
    $('#view').replaceChildren(panel, addButton);
    return;
  }
  const table = el('table', 'data-table');
  table.append(el('thead', '', ''));
  const head = el('tr');
  head.append(...sorter.columnHeaders());
  table.firstChild.append(head);
  const body = el('tbody');
  const ordered = sorter.sorted(shown);
  pager.show(ordered.findIndex((f) => f.id === added));
  for (const f of pager.slice(ordered)) {
    const tr = el('tr', f.id === added ? 'just-saved' : '');
    tr.tabIndex = 0;
    const who = el('span', 'who');
    const dot = el('i');
    dot.style.setProperty('--person', person(f.personId).color);
    who.append(dot, person(f.personId).name);
    const confirmed = badgeCell(f.amountConfirmed ? 'done' : '', f.amountConfirmed ? 'Yes' : 'Not yet');
    const paid = badgeCell(f.paid === 'pending' ? 'todo' : 'done', f.paid === 'pending' ? 'Pending' : 'Yes');
    const name = el('td');
    name.append(who);
    tr.append(name, el('td', '', f.className), el('td', '', rangeText(f)), el('td', 'num', money(f.amount)), confirmed, paid, el('td', 'muted', f.comment || ''));
    tr.addEventListener('click', () => openFeeDialog(f));
    tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') openFeeDialog(f); });
    body.append(tr);
  }
  table.append(body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  panel.append(wrap);
  const pages = pager.controls();
  if (pages) panel.append(pages);
  $('#view').replaceChildren(panel, addButton);
  body.querySelector('.just-saved')?.scrollIntoView({ block: 'center' });
  added = null;
}

async function openFeeDialog(f) {
  await refreshMeta(); // pick up any change made on the Terms page
  const d = $('#feeDialog');
  const form = $('#feeForm');
  const err = $('#feeError');
  err.textContent = '';
  form.reset();
  $('#feeDialogTitle').textContent = f ? 'Edit fee' : 'Add fee';
  fillSelect(form.personId, state.meta.people.map((p) => [p.id, p.name]), f ? f.personId : state.meta.people[0].id);
  fillSelect(form.rangeType, RANGE_LABELS, f ? f.rangeType : 'term');
  fillSelect(form.termId, state.meta.terms.map((t) => [t.id, t.start && t.end ? `${t.name} (${fmtRange(t.start, t.end)})` : t.name]), f && f.termId ? f.termId : (state.meta.terms[0] || {}).id || '');
  fillSelect(form.paid, PAID_LABELS, f ? f.paid : 'pending');
  fillSelect(form.amountConfirmed, CONFIRMED_LABELS, f && f.amountConfirmed ? 'yes' : 'no');
  // "Other" is always the last choice, for anything not in the class list.
  const classes = (await api('GET', '/api/fee-classes')).filter((c) => c.toLowerCase() !== OTHER_CLASS.toLowerCase());
  // A fee whose class was later removed from the list keeps showing its class.
  if (f && f.className !== OTHER_CLASS && !classes.includes(f.className)) classes.push(f.className);
  classes.push(OTHER_CLASS);
  fillSelect(form.elements.className, classes.map((c) => [c, c]), f ? f.className : classes[0]);
  form.year.value = f && f.year ? f.year : new Date().getFullYear();
  form.start.value = f && f.start ? f.start : '';
  form.end.value = f && f.end ? f.end : '';
  form.amount.value = f ? f.amount : '0';
  form.comment.value = f ? f.comment || '' : '';

  // Only the fields for the chosen date range type are shown.
  const syncRange = () => {
    const t = form.rangeType.value;
    $('#feeTermLabel').hidden = t !== 'term';
    $('#feeYearLabel').hidden = t !== 'year';
    $('#feeCustomRow').hidden = t !== 'custom';
  };
  form.rangeType.onchange = syncRange;
  syncRange();

  const read = () => {
    const v = Object.fromEntries(new FormData(form));
    if (!v.className) throw new Error('Please choose a class. Add classes on the Classes page of this tab.');
    if (v.amount === '') v.amount = '0';
    return v;
  };
  const act = (fn, done) => async () => {
    err.textContent = '';
    try { await fn(); d.close(); toast(done); render(); } catch (ex) { err.textContent = ex.message; }
  };
  const left = el('div', 'left');
  if (f) {
    left.append(button('Delete', 'danger', act(async () => {
      if (!confirm(`Delete this fee for ${f.className}?`)) throw new Error('Not deleted.');
      await api('DELETE', `/api/fees/${f.id}`);
    }, 'Fee deleted')));
  }
  $('#feeActions').replaceChildren(
    left,
    button('Cancel', 'ghost', () => d.close()),
    button(f ? 'Save' : 'Add', 'primary', act(async () => {
      if (f) await api('PUT', `/api/fees/${f.id}`, read());
      else added = (await api('POST', '/api/fees', read())).id;
    }, f ? 'Fee saved' : 'Fee added')),
  );
  d.showModal();
  if (!f) form.elements.amount.focus();
}
