// Add / edit an event, and day notes.
import { DAYS, DAY_LONG, ROUTINE_CATEGORIES } from '../constants.js';
import { $, el, button, todayISO, fmtDate, fmtRange, toast, api } from '../helpers.js';
import { state } from '../state.js';
import { categoryLabel } from '../colors.js';
import { defaultPerson } from '../controls.js';
import { saveFutureWeeks } from './drag.js';
import { openLeaveDialog } from '../../features/leave/view.js';
import { render } from '../../shell.js';

// ---------- event dialog ----------

export function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([v, label]) => { const o = el('option', '', label); o.value = v; return o; }));
  select.value = value;
}

function fillGoalSelect(select, personId, value) {
  const goals = state.meta.goals.filter((g) => g.personId === personId && g.status !== 'done');
  fillSelect(select, [
    ['', 'Automatic (by category or title)'],
    ['none', 'Not part of a goal'],
    ...goals.map((g) => [g.id, g.title]),
  ], value || '');
  if (select.value !== (value || '')) select.value = '';
}

// The person's milestones still ahead and not done, plus the one already chosen. With a goal chosen, only
// that goal's milestones; "Automatic" offers them all; "Not part of a goal" only those without a goal.
function fillMilestoneSelect(select, personId, goalId, value) {
  const ofGoal = (m) => (!goalId ? true : goalId === 'none' ? !state.meta.goals.some((g) => g.id === m.goalId) : m.goalId === goalId);
  const list = (state.meta.milestones || []).filter((m) => m.personId === personId && ofGoal(m)
    && (m.id === value || (!m.done && (!m.date || (m.endDate || m.date) >= todayISO()))))
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')); // undated last
  fillSelect(select, [['', '— no milestone —'], ...list.map((m) => [m.id, m.date ? `${m.title} (${fmtDate(m.date, true)})` : m.title])], value || '');
  if (select.value !== (value || '')) select.value = '';
}

function readEventForm(form, includeActive) {
  const f = Object.fromEntries(new FormData(form));
  const out = {
    title: f.title, personId: f.personId, day: f.day, start: f.start, end: f.end,
    category: f.category, kind: f.kind, note: f.note, goalId: f.goalId || null, milestoneId: f.milestoneId || null,
  };
  if (includeActive) { out.activeFrom = f.activeFrom || null; out.activeTo = f.activeTo || null; }
  if (!out.title.trim()) throw new Error('Please enter a title.');
  if (!out.start || !out.end) throw new Error('Please enter a start and end time.');
  if (out.start >= out.end) throw new Error('End time must be after start time.');
  return out;
}

export function openEventDialog(mode, e, preset = {}) {
  const d = $('#eventDialog');
  const form = $('#eventForm');
  const err = $('#eventError');
  err.textContent = '';
  form.reset();

  const v = e || {
    title: '', personId: defaultPerson(),
    category: 'other', kind: 'class', note: '', activeFrom: null, activeTo: null, goalId: null, milestoneId: null, ...preset,
  };
  const weekDates = mode === 'week' ? state.week.dates : null;
  fillSelect(form.personId, state.meta.people.map((p) => [p.id, p.name]), v.personId);
  fillSelect(form.day, DAYS.map((day, i) => [day, weekDates ? `${DAY_LONG[day]} ${fmtDate(weekDates[i])}` : DAY_LONG[day]]), v.day);
  fillSelect(form.category, state.meta.categories.map((c) => [c, categoryLabel(c)]), v.category);
  fillGoalSelect(form.goalId, v.personId, v.goalId);
  const refillMilestones = (value) => fillMilestoneSelect(form.milestoneId, form.personId.value, form.goalId.value, value);
  refillMilestones(v.milestoneId);
  form.goalId.onchange = () => refillMilestones(form.milestoneId.value);
  form.personId.onchange = () => {
    fillGoalSelect(form.goalId, form.personId.value, form.goalId.value);
    refillMilestones(form.milestoneId.value);
  };
  form.title.value = v.title;
  form.start.value = v.start;
  form.end.value = v.end;
  form.kind.value = v.kind || 'class';
  form.note.value = v.note || '';
  form.activeFrom.value = v.activeFrom || '';
  form.activeTo.value = v.activeTo || '';

  $('#activeRow').hidden = mode !== 'baseline';
  for (const input of form.querySelectorAll('input, select, textarea')) input.disabled = e?.status === 'skipped';

  // Runs an action, closes the dialog and refreshes; shows the error in the dialog if it fails.
  const act = (fn, done) => async () => {
    err.textContent = '';
    try {
      await fn();
      d.close();
      toast(done);
      render();
    } catch (ex) {
      err.textContent = ex.message;
    }
  };
  const fields = () => readEventForm(form, mode === 'baseline');
  // When scheduling an item from "To reschedule", it leaves the list once it is added.
  const addAndClear = async (url) => {
    await api('POST', url, fields());
    if (preset.pendingId) await api('DELETE', `/api/weeks/${state.week.weekStart}/pending/${preset.pendingId}`);
  };
  const weekUrl = mode === 'week' ? `/api/weeks/${state.week.weekStart}/events` : null;
  const id = e && (e.classId || e.id);
  const left = el('div', 'left');
  const cancel = button('Cancel', 'ghost', () => d.close());
  let hint = '';
  let buttons = [];

  if (mode === 'baseline' && !e) {
    $('#eventDialogTitle').textContent = 'Add to baseline';
    hint = 'This event will appear every week, in every term.';
    buttons = [cancel, button('Add', 'primary', act(() => api('POST', '/api/classes', fields()), 'Added to the baseline'))];
  } else if (mode === 'baseline') {
    $('#eventDialogTitle').textContent = 'Edit baseline event';
    hint = 'Changes apply to every week. To change just one week, use the Week tab.';
    left.append(button('Delete', 'danger', act(async () => {
      if (!confirm(`Delete "${e.title}" from every week?`)) throw new Error('Not deleted.');
      await api('DELETE', `/api/classes/${id}`);
    }, 'Deleted from the baseline')));
    buttons = [left, cancel, button('Save', 'primary', act(() => api('PUT', `/api/classes/${id}`, fields()), 'Baseline updated'))];
  } else if (!e) {
    $('#eventDialogTitle').textContent = 'Add event';
    hint = preset.pendingId
      ? 'Pick a new day and time. It leaves the “To reschedule” list once added.'
      : `Week of ${fmtRange(state.week.dates[0], state.week.dates[6])}`;
    buttons = [
      cancel,
      button('Add to every week', '', act(() => addAndClear('/api/classes'), 'Added to the baseline (every week)')),
      button('Add this week only', 'primary', act(() => addAndClear(weekUrl), 'Added for this week only')),
    ];
  } else if (e.origin === 'week') {
    $('#eventDialogTitle').textContent = 'Edit this-week event';
    hint = 'This event is only in this week.';
    left.append(button('Delete', 'danger', act(() => api('DELETE', `${weekUrl}/${id}`), 'Deleted')));
    buttons = [left, cancel, button('Save', 'primary', act(() => api('PUT', `${weekUrl}/${id}`, fields()), 'Saved'))];
  } else if (e.status === 'skipped') {
    $('#eventDialogTitle').textContent = 'Skipped this week';
    hint = 'This baseline event is skipped this week.';
    buttons = [cancel, button('Restore this week', 'primary', act(() => api('POST', `${weekUrl}/${id}/restore`), 'Restored'))];
  } else {
    $('#eventDialogTitle').textContent = 'Edit event';
    hint = e.status === 'changed'
      ? 'Part of the baseline, and already changed for this week.'
      : 'Part of the baseline. Choose whether to change only this week or future weeks.';
    left.append(button('Skip this week', 'danger', act(() => api('DELETE', `${weekUrl}/${id}`), 'Skipped for this week')));
    left.append(button('Delete from every week', 'danger', act(async () => {
      if (!confirm(`Delete "${e.title}" from the baseline (every week)?`)) throw new Error('Not deleted.');
      await api('DELETE', `/api/classes/${id}`);
    }, 'Deleted from the baseline')));
    if (e.status === 'changed') {
      left.append(button('Undo this week’s change', '', act(() => api('POST', `${weekUrl}/${id}/restore`), 'Back to the baseline')));
    }
    buttons = [
      left, cancel,
      button('Save for future weeks', '', act(() => saveFutureWeeks(e, fields()), 'Changed for future weeks')),
      button('Save this week only', 'primary', act(() => api('PUT', `${weekUrl}/${id}`, fields()), 'Changed for this week only')),
    ];
  }

  if (mode === 'week' && e && e.status !== 'skipped' && e.category !== 'school') {
    left.append(button('Reschedule later', '', act(() => api('POST', `/api/weeks/${state.week.weekStart}/events/${id}/reschedule`, { reason: '' }),
      'Moved to “To reschedule” below the calendar')));
  }

  // Leave for classes and other activities, one date at a time.
  if (mode === 'week' && e && e.status !== 'skipped' && !ROUTINE_CATEGORIES.includes(e.category) && e.category !== 'school') {
    if (e.status === 'leave') {
      hint = `On leave this day${e.leave.reason ? ` – ${e.leave.reason}` : ''}. ${hint}`;
      left.prepend(button('Cancel leave', '', act(() => api('DELETE', `/api/leaves/${e.leave.id}`), 'Leave cancelled')));
    } else {
      left.prepend(button('Mark as leave', '', () => {
        d.close();
        openLeaveDialog(null, { personId: e.personId, classId: id, className: e.title, date: e.date, category: e.category });
      }));
    }
  }

  $('#eventDialogHint').textContent = hint;
  $('#eventActions').replaceChildren(...buttons);
  d.showModal();
  if (!e) form.title.focus();
}

// ---------- day notes ----------

export function openNoteDialog(day, date, text) {
  const d = $('#noteDialog');
  const form = $('#noteForm');
  $('#noteDialogTitle').textContent = `Notes for ${DAY_LONG[day]} ${fmtDate(date)}`;
  form.text.value = text;
  d.returnValue = 'cancel';
  d.showModal();
  d.addEventListener('close', async () => {
    if (d.returnValue !== 'save') return;
    try {
      await api('PUT', `/api/weeks/${state.week.weekStart}/notes/${day}`, { text: form.text.value });
      toast('Notes saved');
      render();
    } catch (err) {
      toast(err.message);
    }
  }, { once: true });
}
