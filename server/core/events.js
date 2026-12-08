// Validation shared by the Baseline and Week features (event fields and times).
const { DAYS, KINDS, EVENT_FIELDS } = require('./constants');
const { ValidationError } = require('./errors');
const { isISODate, isTime } = require('./dates');

// Checks event fields. With partial=true only the given fields are checked (for edits).
function cleanEventFields(data, input, { partial = false } = {}) {
  const out = {};
  for (const key of EVENT_FIELDS) {
    if (!(key in input)) continue;
    let v = input[key];
    if (typeof v === 'string') v = v.trim();
    switch (key) {
      case 'title': if (!v) throw new ValidationError('Title is required.'); break;
      case 'personId': if (!data.people.some((p) => p.id === v)) throw new ValidationError(`Unknown person "${v}".`); break;
      case 'day': if (!DAYS.includes(v)) throw new ValidationError(`Day must be one of ${DAYS.join(', ')}.`); break;
      case 'start': case 'end': if (!isTime(v)) throw new ValidationError(`${key} must be a time like 17:30.`); break;
      case 'category': if (!v) v = 'other'; break;
      case 'kind': if (!KINDS.includes(v)) throw new ValidationError(`Type must be one of ${KINDS.join(', ')}.`); break;
      case 'note': v = v || ''; break;
      case 'activeFrom': case 'activeTo':
        v = v || null;
        if (v && !isISODate(v)) throw new ValidationError(`${key} must be a date.`);
        break;
      case 'goalId':
        // null = match a goal automatically, 'none' = not part of any goal, or a goal's id
        v = v || null;
        if (v && v !== 'none' && !data.goals.some((g) => g.id === v)) throw new ValidationError('That goal no longer exists.');
        break;
      case 'milestoneId':
        v = v || null;
        if (v && !(data.milestones || []).some((m) => m.id === v)) throw new ValidationError('That milestone no longer exists.');
        break;
    }
    out[key] = v;
  }
  if (!partial) {
    for (const key of ['title', 'personId', 'day', 'start', 'end']) {
      if (!(key in out)) throw new ValidationError(`${key} is required.`);
    }
    out.category ??= 'other';
    out.kind ??= 'class';
    out.note ??= '';
  }
  return out;
}

function checkTimes(event) {
  if (event.start >= event.end) throw new ValidationError('End time must be after start time.');
  if (event.activeFrom && event.activeTo && event.activeFrom > event.activeTo) {
    throw new ValidationError('"Active to" must be after "Active from".');
  }
}

function pruneOverride(wc, c) {
  const o = wc.changes.find((ch) => ch.type === 'override' && ch.classId === c.id);
  if (!o) return;
  for (const k of Object.keys(o.fields)) if ((o.fields[k] ?? null) === (c[k] ?? null)) delete o.fields[k];
  if (!Object.keys(o.fields).length) wc.changes.splice(wc.changes.indexOf(o), 1);
}

module.exports = { cleanEventFields, checkTimes, pruneOverride };
