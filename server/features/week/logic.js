// Week: one real week = the baseline with that week's overrides, skips, extra events and notes.
const { DAYS, LEAVE_EXTRA_MINUTES } = require('../../core/constants');
const { ValidationError } = require('../../core/errors');
const { DAY_MS, parseISO, addDays, mondayOf, isISODate, toMin, termForDate, weekStartOf } = require('../../core/dates');
const { load, mutate, newId } = require('../../core/storage');
const { cleanEventFields, checkTimes, pruneOverride } = require('../../core/events');

// The fully resolved week: baseline (only on term days, within each class's active dates)
// with that week's overrides, skips and one-off events applied.
function getWeek(anyDate) {
  return resolveWeek(load(), anyDate);
}

function resolveWeek(data, anyDate) {
  if (!isISODate(anyDate)) throw new ValidationError('Week must be a date.');
  const weekStart = mondayOf(anyDate);
  const dates = DAYS.map((_, i) => addDays(weekStart, i));
  const wc = data.weekChanges.find((w) => weekStartOf(w, data.terms) === weekStart);
  const changes = wc ? wc.changes : [];

  const events = [];
  for (const c of data.classes) {
    const date = dates[DAYS.indexOf(c.day)];
    if (!termForDate(data.terms, date)) continue;
    if (c.activeFrom && date < c.activeFrom) continue;
    if (c.activeTo && date > c.activeTo) continue;

    const override = changes.find((ch) => ch.type === 'override' && ch.classId === c.id);
    const cancelled = changes.some((ch) => ch.type === 'cancel' && ch.classId === c.id);
    const e = { ...c, ...(override ? override.fields : {}), origin: 'baseline', classId: c.id };
    e.status = cancelled ? 'skipped' : override ? 'changed' : 'normal';
    e.date = dates[DAYS.indexOf(e.day)];
    events.push(e);
  }
  for (const ch of changes) {
    if (ch.type !== 'add') continue;
    events.push({ ...ch.event, origin: 'week', status: 'added', date: dates[DAYS.indexOf(ch.event.day)] });
  }
  events.sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start.localeCompare(b.start));

  // Leave on a date, and homework lengthened because of a missed class.
  const leaves = data.leaves.filter((l) => l.date >= weekStart && l.date <= dates[6]);
  for (const e of events) {
    const id = e.classId || e.id;
    const leave = leaves.find((l) => l.classId === id && l.date === e.date);
    if (leave && e.status !== 'skipped') {
      e.status = 'leave';
      e.leave = { id: leave.id, reason: leave.reason };
    }
    const extended = leaves.find((l) => l.homework && l.homework.eventId === id && l.homework.date === e.date);
    if (extended) e.extendedFor = { leaveId: extended.id, className: extended.className, minutes: LEAVE_EXTRA_MINUTES };
  }

  const termDays = dates.map((d) => termForDate(data.terms, d));
  const term = termDays.find(Boolean) || null;
  const weekNumber = term ? Math.floor((parseISO(weekStart) - parseISO(mondayOf(term.start))) / (7 * DAY_MS)) + 1 : null;
  const weekEnd = dates[6];
  const milestones = data.milestones.filter((m) => m.date && m.date <= weekEnd && (m.endDate || m.date) >= weekStart);

  return {
    weekStart,
    dates,
    term: term ? { id: term.id, name: term.name, start: term.start, end: term.end } : null,
    weekNumber,
    inTerm: termDays.map(Boolean),
    events,
    notes: wc ? wc.notes : [],
    pending: wc && wc.pending ? wc.pending : [],
    milestones,
  };
}

function weekFor(data, anyDate, { create = true } = {}) {
  if (!isISODate(anyDate)) throw new ValidationError('Week must be a date.');
  const weekStart = mondayOf(anyDate);
  let wc = data.weekChanges.find((w) => weekStartOf(w, data.terms) === weekStart);
  if (!wc && create) {
    wc = { weekStart, notes: [], changes: [] };
    data.weekChanges.push(wc);
  }
  if (wc && !wc.weekStart) {
    // Pin weeks that were placed by term + week number, so later term-date edits don't move them.
    wc.weekStart = weekStart;
    delete wc.termId;
    delete wc.week;
  }
  return wc;
}

function addWeekEvent(weekDate, input) {
  return mutate((data) => {
    const fields = cleanEventFields(data, input);
    delete fields.activeFrom;
    delete fields.activeTo;
    checkTimes(fields);
    const event = { id: newId('w'), ...fields };
    weekFor(data, weekDate).changes.push({ type: 'add', event });
    return event;
  });
}

// Edits an event for one week only. A baseline event gets an override; a one-off event is edited directly.
function updateWeekEvent(weekDate, id, input) {
  return mutate((data) => applyWeekEdit(data, weekDate, id, input));
}

function applyWeekEdit(data, weekDate, id, input) {
  const wc = weekFor(data, weekDate);
  const fields = cleanEventFields(data, input, { partial: true });
  delete fields.activeFrom;
  delete fields.activeTo;

  const added = wc.changes.find((ch) => ch.type === 'add' && ch.event.id === id);
  if (added) {
    const next = { ...added.event, ...fields };
    checkTimes(next);
    added.event = next;
    return next;
  }
  const c = data.classes.find((x) => x.id === id);
  if (!c) throw new ValidationError('That event no longer exists.');
  let o = wc.changes.find((ch) => ch.type === 'override' && ch.classId === id);
  if (!o) { o = { type: 'override', classId: id, fields: {} }; wc.changes.push(o); }
  Object.assign(o.fields, fields);
  checkTimes({ ...c, ...o.fields });
  // Editing an event that was skipped this week brings it back.
  wc.changes = wc.changes.filter((ch) => !(ch.type === 'cancel' && ch.classId === id));
  pruneOverride(wc, c);
  return { ...c, ...o.fields };
}

// Removes an event from one week only: skips a baseline event, or deletes a one-off event.
function deleteWeekEvent(weekDate, id) {
  return mutate((data) => {
    const wc = weekFor(data, weekDate);
    const i = wc.changes.findIndex((ch) => ch.type === 'add' && ch.event.id === id);
    if (i >= 0) return wc.changes.splice(i, 1)[0].event;
    const c = data.classes.find((x) => x.id === id);
    if (!c) throw new ValidationError('That event no longer exists.');
    wc.changes = wc.changes.filter((ch) => ch.classId !== id);
    wc.changes.push({ type: 'cancel', classId: id });
    return c;
  });
}

// Undoes this week's edit or skip of a baseline event.
function restoreWeekEvent(weekDate, classId) {
  return mutate((data) => {
    const wc = weekFor(data, weekDate, { create: false });
    if (wc) wc.changes = wc.changes.filter((ch) => ch.classId !== classId);
    return data.classes.find((x) => x.id === classId) || null;
  });
}

// Takes an event out of this week and puts it on the week's "To reschedule" list.
function moveToPending(weekDate, id, reason) {
  return mutate((data) => {
    const week = resolveWeek(data, weekDate);
    const e = week.events.find((x) => (x.classId || x.id) === id && x.status !== 'skipped');
    if (!e) throw new ValidationError('That event is not in this week.');
    const wc = weekFor(data, weekDate);
    const i = wc.changes.findIndex((ch) => ch.type === 'add' && ch.event.id === id);
    if (i >= 0) wc.changes.splice(i, 1);
    else {
      wc.changes = wc.changes.filter((ch) => ch.classId !== id);
      wc.changes.push({ type: 'cancel', classId: id });
    }
    const item = {
      id: newId('p'),
      personId: e.personId,
      title: e.title,
      category: e.category,
      kind: e.kind,
      note: e.note || '',
      minutes: toMin(e.end) - toMin(e.start),
      from: { date: e.date, day: e.day, start: e.start, end: e.end },
      reason: String(reason || '').trim(),
      createdAt: new Date().toISOString(),
    };
    (wc.pending ||= []).push(item);
    return item;
  });
}

function deletePending(weekDate, pendingId) {
  return mutate((data) => {
    const wc = weekFor(data, weekDate, { create: false });
    const i = wc && wc.pending ? wc.pending.findIndex((p) => p.id === pendingId) : -1;
    if (i < 0) throw new ValidationError('That item is no longer on the list.');
    return wc.pending.splice(i, 1)[0];
  });
}

function setWeekNote(weekDate, day, text) {
  if (!DAYS.includes(day)) throw new ValidationError('Unknown day.');
  return mutate((data) => {
    const wc = weekFor(data, weekDate);
    wc.notes = wc.notes.filter((n) => n.day !== day);
    const t = String(text || '').trim();
    if (t) wc.notes.push({ day, text: t });
    wc.notes.sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day));
    return wc.notes;
  });
}

module.exports = { getWeek, resolveWeek, applyWeekEdit, addWeekEvent, updateWeekEvent, deleteWeekEvent, restoreWeekEvent, moveToPending, deletePending, setWeekNote };
