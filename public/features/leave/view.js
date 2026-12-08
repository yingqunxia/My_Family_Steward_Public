// Leave view.
import { DAYS, DAY_SHORT, DAY_LONG } from '../../shared/constants.js';
import { $, el, button, todayISO, fmtDate, toast, api } from '../../shared/helpers.js';
import { editOnly } from '../../shared/view-only.js';
import { state, person } from '../../shared/state.js';
import { categoryLabel } from '../../shared/colors.js';
import { defaultPerson } from '../../shared/controls.js';
import { fillSelect } from '../../shared/calendar/event-dialog.js';
import { card } from '../../shared/insights-ui.js';
import { render, refreshMeta } from '../../shell.js';
import { subTabs, renderClassListEditor } from '../../shared/class-list.js';
import { createTableSort } from '../../shared/table-sort.js';
import { createPager } from '../../shared/pager.js';

// ---------- Leave ----------

const HOMEWORK_AFTER_LEAVE = ['writing', 'science', 'chinese'];
const OTHER_CLASS = 'Other';
const FOLLOW_UP = { '': '—', needed: 'Needed', done: 'Done' };

// Which part of the Leave tab is showing: the records, or the list of classes offered when recording a leave.
let sub = 'records';
const tabs = () => subTabs([['records', 'Records'], ['classes', 'Classes']], sub, (key) => { sub = key; render(); });

// Sorting (click headers, Shift+click, Sort..., Save sort) is shared with Fees: see shared/table-sort.js.
// The Term column sorts by when the term or holiday starts.
const recordsPager = createPager();
const summaryPager = createPager();
let added = null; // id of a leave just recorded, to bring it into view
const firstPages = () => { recordsPager.reset(); summaryPager.reset(); };
const termStart = (l) => (state.meta.terms.find((t) => t.name === l.term) || {}).start || '';
const sorter = createTableSort({
  onChange: () => recordsPager.reset(),
  path: '/api/leave-sort',
  noun: 'leave records',
  columns: [
    { key: 'date', label: 'Date', value: (l) => l.date },
    { key: 'day', label: 'Day', value: (l) => DAYS.indexOf(l.weekday) },
    { key: 'person', label: 'Person', value: (l) => person(l.personId).name },
    { key: 'class', label: 'Class', value: (l) => l.className },
    { key: 'time', label: 'Time', value: (l) => l.start || '' },
    { key: 'term', label: 'Term', value: termStart },
    { key: 'reason', label: 'Reason', value: (l) => l.reason || '' },
    { key: 'teacher', label: 'Teacher told', value: (l) => (l.teacherNotified ? 1 : 0) },
    { key: 'requestedBy', label: 'Requested by', value: (l) => (l.requestedBy ? person(l.requestedBy).name : '') },
    { key: 'action', label: 'Action', value: (l) => l.action || '' },
    { key: 'followUp', label: 'Follow-up', value: (l) => ({ needed: 0, done: 1 }[l.followUp] ?? 2) },
    { key: 'comment', label: 'Comment', value: (l) => l.comment || '' },
  ],
});

// Records a leave: from a class in the Week view (preset.classId), or typed in on the Leave page.
export async function openLeaveDialog(leave, preset = {}) {
  const d = $('#leaveDialog');
  const form = $('#leaveForm');
  const err = $('#leaveError');
  err.textContent = '';
  form.reset();
  const v = leave || { personId: state.calendarPeople === 'all' ? state.person : defaultPerson(), date: todayISO(), className: '', reason: '', ...preset };
  const fromSchedule = !!(leave ? leave.classId : preset.classId);
  $('#leaveDialogTitle').textContent = leave ? 'Edit leave' : 'Record leave';
  fillSelect(form.personId, state.meta.people.map((p) => [p.id, p.name]), v.personId);
  form.date.value = v.date;
  form.start.value = v.start || '';
  form.end.value = v.end || '';
  form.reason.value = v.reason || '';
  // Usually a parent asks for the leave, so they come first.
  const parentsFirst = [...state.meta.allPeople].sort((a, b) => ['parent1', 'parent2'].includes(b.id) - ['parent1', 'parent2'].includes(a.id));
  fillSelect(form.requestedBy, [['', '—'], ...parentsFirst.map((p) => [p.id, p.name])], v.requestedBy || '');
  form.action.value = v.action || '';
  form.comment.value = v.comment || '';
  form.followUp.value = v.followUp || '';
  form.teacherNotified.checked = !!v.teacherNotified;
  // Editing a record: every field can be changed. Recording from a class in the Week view: that class is fixed.
  const locked = fromSchedule && !leave;
  form.personId.disabled = locked;
  form.date.disabled = locked;
  form.className.disabled = locked;
  form.start.disabled = locked;
  form.end.disabled = locked;

  // Shows which term or school holiday the date is in.
  const showPeriod = () => {
    const date = form.date.value;
    const p = date && state.meta.terms.find((t) => t.start && t.end && t.start <= date && date <= t.end);
    $('#leavePeriod').textContent = !date ? '' : p ? `${p.type === 'holiday' ? 'School holiday' : 'Term'}: ${p.name}` : 'This date is not in a term or a school holiday.';
  };
  form.date.onchange = showPeriod;
  showPeriod();

  // The class dropdown comes from the Classes page of this tab; "Other" is always the last choice.
  const names = (await api('GET', '/api/leave-classes')).filter((c) => c.toLowerCase() !== OTHER_CLASS.toLowerCase());
  // A record whose class is no longer in the list (or was typed freely before) keeps showing its class.
  if (v.className && v.className !== OTHER_CLASS && !names.includes(v.className)) names.push(v.className);
  names.push(OTHER_CLASS);
  fillSelect(form.className, names.map((n) => [n, n]), v.className || names[0]);

  const extra = HOMEWORK_AFTER_LEAVE.includes(v.category)
    ? ` Because this is a ${categoryLabel(v.category)} class, the next ${categoryLabel(v.category)} homework gets 30 extra minutes.`
    : '';
  $('#leaveHint').textContent = leave
    ? (leave.classId ? 'Linked to the schedule. Every field can be changed; if the person, date or class changes, the record is matched to the schedule again and its times come from the class unless you change them.' : 'Not linked to a class on the schedule. Every field can be changed; if the person, date or class changes it is matched to the schedule again.')
    : (fromSchedule ? `${v.className} on ${fmtDate(v.date, true)}.${extra}` : 'If the class name matches the schedule on that day, it is linked automatically and its times are used. Otherwise enter the times yourself (optional).');

  const act = (fn, done) => async () => {
    err.textContent = '';
    try { await fn(); d.close(); toast(done); render(); } catch (ex) { err.textContent = ex.message; }
  };
  const left = el('div', 'left');
  if (leave) {
    left.append(button('Delete', 'danger', act(async () => {
      if (!confirm('Delete this leave record?')) throw new Error('Not deleted.');
      await api('DELETE', `/api/leaves/${leave.id}`);
    }, 'Leave deleted')));
  }
  const save = async () => {
    const times = { start: form.start.value || null, end: form.end.value || null };
    const followUp = { requestedBy: form.requestedBy.value || null, action: form.action.value, comment: form.comment.value, followUp: form.followUp.value, teacherNotified: form.teacherNotified.checked };
    if (leave) return api('PUT', `/api/leaves/${leave.id}`, { personId: form.personId.value, date: form.date.value, className: form.className.value, ...times, reason: form.reason.value, ...followUp });
    const body = { personId: form.personId.value, date: form.date.value, className: form.className.value, ...(fromSchedule ? {} : times), reason: form.reason.value, ...followUp };
    if (preset.classId) body.classId = preset.classId;
    const saved = await api('POST', '/api/leaves', body);
    if (state.mode === 'leave') added = saved.id;
    if (saved.homework) toast(`${saved.homework.title} on ${fmtDate(saved.homework.date)} is now ${saved.homework.after.start}–${saved.homework.after.end}`);
    return saved;
  };
  $('#leaveActions').replaceChildren(
    left,
    button('Cancel', 'ghost', () => d.close()),
    button(leave ? 'Save' : 'Record leave', 'primary', act(save, leave ? 'Leave saved' : 'Leave recorded')),
  );
  d.showModal();
}

function leaveCsv(rows) {
  const cols = ['Date', 'Weekday', 'Person', 'Class', 'Category', 'Start', 'End', 'Term', 'Reason', 'Teacher notified', 'Requested by', 'Action', 'Follow-up', 'Comment', 'Linked to schedule', 'Recorded at'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map((l) => [l.date, DAY_LONG[l.weekday], person(l.personId).name, l.className, categoryLabel(l.category), l.start, l.end, l.term, l.reason, l.teacherNotified ? 'Yes' : 'No', l.requestedBy ? person(l.requestedBy).name : '', l.action, l.followUp ? FOLLOW_UP[l.followUp] : '', l.comment, l.classId ? 'Yes' : 'No', l.createdAt.slice(0, 10)].map(esc).join(','));
  // The BOM makes Excel open Chinese text correctly.
  const blob = new Blob(['\ufeff' + [cols.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `leave-records-${todayISO()}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function renderLeave() {
  if (sub === 'classes') {
    return renderClassListEditor({ path: '/api/leave-classes', tabs: tabs(), hint: 'These classes appear in the Class dropdown when you record or edit a leave. Edit a name, or remove the ones that are not classes (existing records keep the name they have). "Other" is always available too.' });
  }
  await refreshMeta();
  await sorter.load();
  const all = await api('GET', '/api/leaves');
  const f = state.leaveFilter;
  // A new record that the filters would hide: clear them so it can be seen.
  const fresh = all.find((l) => l.id === added);
  if (fresh) {
    if (f.person !== 'all' && f.person !== fresh.personId) f.person = 'all';
    if (f.className !== 'all' && f.className !== fresh.className) f.className = 'all';
    if (f.term !== 'all' && f.term !== (fresh.term || 'No term')) f.term = 'all';
    if (f.followUp !== 'all' && f.followUp !== fresh.followUp) f.followUp = 'all';
  }

  const personSeg = el('div', 'segmented');
  for (const [id, name] of [['all', 'Everyone'], ...state.meta.people.map((p) => [p.id, p.name])]) {
    const b = button(name, '', () => { f.person = id; f.className = 'all'; firstPages(); render(); });
    b.setAttribute('aria-pressed', String(f.person === id));
    personSeg.append(b);
  }
  const byPerson = all.filter((l) => f.person === 'all' || l.personId === f.person);
  const rows = sorter.sorted(byPerson.filter((l) => (f.className === 'all' || l.className === f.className) && (f.term === 'all' || (l.term || 'No term') === f.term)
    && (f.followUp === 'all' || l.followUp === f.followUp)));

  $('#toolbar').replaceChildren(
    tabs(),
    el('div', 'hint', 'Classes missed. Mark a class as leave from the Week view, or add one here.'),
    el('div', 'spacer'),
    personSeg,
    button('Export CSV', '', () => leaveCsv(rows)),
  );
  // The Record button floats at the bottom right of the page.
  const addButton = editOnly(button('+ Record leave', 'fab', () => openLeaveDialog(null, f.person !== 'all' ? { personId: f.person } : {})));

  const main = el('div', 'main');

  // Summary: how many times each class was missed.
  const counts = {};
  for (const l of byPerson.filter((x) => f.term === 'all' || (x.term || 'No term') === f.term)) {
    const k = `${l.personId}|${l.className}`;
    counts[k] ||= { personId: l.personId, className: l.className, n: 0, last: l.date };
    counts[k].n++;
    if (l.date > counts[k].last) counts[k].last = l.date;
  }
  const summary = Object.values(counts).sort((a, b) => b.n - a.n || a.className.localeCompare(b.className));
  const sCard = card('Times on leave, by class');
  if (!summary.length) sCard.append(el('p', 'hint', 'No leave recorded yet.'));
  else {
    const t = el('table', 'data-table');
    const head = el('tr');
    head.append(el('th', '', 'Person'), el('th', '', 'Class'), el('th', '', 'Times'), el('th', '', 'Latest'));
    const thead = el('thead');
    thead.append(head);
    const tbody = el('tbody');
    for (const r of summaryPager.slice(summary)) {
      const tr = el('tr');
      const who = el('span', 'who');
      who.style.setProperty('--person', person(r.personId).color);
      who.append(el('i'), document.createTextNode(person(r.personId).name));
      const tdWho = el('td');
      tdWho.append(who);
      tr.append(tdWho, el('td', '', r.className), el('td', '', String(r.n)), el('td', 'muted', fmtDate(r.last, true)));
      tr.addEventListener('click', () => { f.person = r.personId; f.className = r.className; firstPages(); render(); });
      tbody.append(tr);
    }
    t.append(thead, tbody);
    sCard.append(el('p', 'hint', 'Click a row to see its records.'), t);
    const summaryPages = summaryPager.controls();
    if (summaryPages) sCard.append(summaryPages);
  }
  main.append(sCard);

  // Records, with filters.
  const rCard = card(`Records (${rows.length})`);
  const filters = el('div', 'filters');
  const select = (value, options, onChange) => {
    const sel = el('select');
    fillSelect(sel, options, value);
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  };
  const classNames = [...new Set(byPerson.map((l) => l.className))].sort();
  const terms = [...new Set(all.map((l) => l.term || 'No term'))];
  filters.append(
    select(f.className, [['all', 'All classes'], ...classNames.map((c) => [c, c])], (v) => { f.className = v; firstPages(); render(); }),
    select(f.term, [['all', 'All terms'], ...terms.map((t) => [t, t])], (v) => { f.term = v; firstPages(); render(); }),
    select(f.followUp, [['all', 'All follow-ups'], ['needed', 'Follow-up needed'], ['done', 'Follow-up done']], (v) => { f.followUp = v; firstPages(); render(); }),
    el('div', 'spacer'),
    ...sorter.controls(),
  );
  rCard.append(filters);
  if (!rows.length) rCard.append(el('p', 'hint', 'No records match.'));
  else {
    const wrap = el('div', 'table-wrap');
    const t = el('table', 'data-table leave-table');
    const thead = el('thead');
    const head = el('tr');
    head.append(...sorter.columnHeaders());
    thead.append(head);
    const tbody = el('tbody');
    recordsPager.show(rows.findIndex((l) => l.id === added));
    for (const l of recordsPager.slice(rows)) {
      const tr = el('tr', l.id === added ? 'just-saved' : '');
      tr.tabIndex = 0;
      const who = el('span', 'who');
      who.style.setProperty('--person', person(l.personId).color);
      who.append(el('i'), document.createTextNode(person(l.personId).name));
      const tdWho = el('td');
      tdWho.append(who);
      tr.append(
        el('td', '', fmtDate(l.date, true)),
        el('td', 'muted', DAY_SHORT[l.weekday]),
        tdWho,
        el('td', '', l.className),
        el('td', 'muted', l.start ? `${l.start}–${l.end}` : '—'),
        el('td', 'muted', l.term || '—'),
        el('td', '', l.reason || ''),
        // Not told yet and still to come: highlighted so it isn't forgotten.
        el('td', !l.teacherNotified && l.date >= todayISO() ? 'todo' : 'muted', l.teacherNotified ? 'Yes' : 'Not yet'),
        el('td', l.requestedBy ? '' : 'muted', l.requestedBy ? person(l.requestedBy).name : '—'),
        el('td', l.action ? '' : 'muted', l.action || '—'),
        el('td', l.followUp === 'needed' ? 'todo' : 'muted', FOLLOW_UP[l.followUp] || '—'),
        el('td', l.comment ? '' : 'muted', l.comment || '—'),
      );
      tr.title = l.classId ? 'Linked to the schedule' : 'Not linked to a class on the schedule';
      tr.addEventListener('click', () => openLeaveDialog(l));
      tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') openLeaveDialog(l); });
      tbody.append(tr);
    }
    t.append(thead, tbody);
    wrap.append(t);
    rCard.append(wrap);
    const recordPages = recordsPager.controls();
    if (recordPages) rCard.append(recordPages);
  }
  main.append(rCard);

  const page = el('div', 'page single wide');
  page.append(main);
  $('#view').replaceChildren(page, addButton);
  page.querySelector('.just-saved')?.scrollIntoView({ block: 'center' });
  added = null;
}
