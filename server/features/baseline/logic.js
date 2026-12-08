// Baseline: the normal term week (one entry per recurring event).
const { ValidationError } = require('../../core/errors');
const { mutate, newId, load } = require('../../core/storage');
const { cleanEventFields, checkTimes, pruneOverride } = require('../../core/events');
const { isISODate, mondayOf, addDays, weekStartOf } = require('../../core/dates');

function listClasses() {
  return load().classes;
}

function addClass(input) {
  return mutate((data) => {
    const c = { id: newId('c'), ...cleanEventFields(data, input) };
    c.activeFrom ??= null;
    c.activeTo ??= null;
    checkTimes(c);
    data.classes.push(c);
    return c;
  });
}

function updateClass(id, input) {
  return mutate((data) => {
    const c = data.classes.find((x) => x.id === id);
    if (!c) throw new ValidationError('That event is no longer in the baseline.');
    const next = { ...c, ...cleanEventFields(data, input, { partial: true }) };
    checkTimes(next);
    Object.assign(c, next);
    // Week overrides that now match the baseline are no longer changes.
    for (const wc of data.weekChanges) pruneOverride(wc, c);
    return c;
  });
}

// Changes a baseline event from one week onward. Earlier weeks keep the old version: a copy of the event with the old
// values is kept for them (active to the day before that week), together with their overrides, skips and leaves.
function updateClassFromWeek(id, weekDate, input) {
  return mutate((data) => {
    if (!isISODate(weekDate)) throw new ValidationError('Week must be a date.');
    const weekStart = mondayOf(weekDate);
    const c = data.classes.find((x) => x.id === id);
    if (!c) throw new ValidationError('That event is no longer in the baseline.');
    const fields = cleanEventFields(data, input, { partial: true });
    delete fields.activeFrom;
    delete fields.activeTo;
    const next = { ...c, ...fields };
    const hasPast = !c.activeFrom || c.activeFrom < weekStart;
    if (hasPast) next.activeFrom = weekStart;
    checkTimes(next);

    if (hasPast) {
      const past = { ...c, id: newId('c'), activeTo: c.activeTo && c.activeTo < weekStart ? c.activeTo : addDays(weekStart, -1) };
      for (const wc of data.weekChanges) {
        const start = weekStartOf(wc, data.terms);
        if (!start || start >= weekStart) continue;
        for (const ch of wc.changes) if (ch.classId === id) ch.classId = past.id;
      }
      for (const l of data.leaves) {
        if (l.classId === id && l.date < weekStart) l.classId = past.id;
        if (l.homework && l.homework.eventId === id && l.homework.date < weekStart) l.homework.eventId = past.id;
      }
      data.classes.splice(data.classes.indexOf(c), 0, past);
    }

    // This week's override of the changed fields is now the baseline itself.
    const thisWeek = data.weekChanges.find((wc) => weekStartOf(wc, data.terms) === weekStart);
    const override = thisWeek && thisWeek.changes.find((ch) => ch.type === 'override' && ch.classId === id);
    if (override) for (const k of Object.keys(fields)) delete override.fields[k];
    Object.assign(c, next);
    for (const wc of data.weekChanges) pruneOverride(wc, c);
    return c;
  });
}

function deleteClass(id) {
  return mutate((data) => {
    const i = data.classes.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That event is no longer in the baseline.');
    const [removed] = data.classes.splice(i, 1);
    for (const wc of data.weekChanges) wc.changes = wc.changes.filter((ch) => ch.classId !== id);
    return removed;
  });
}

module.exports = { listClasses, addClass, updateClass, updateClassFromWeek, deleteClass };
