// Leave: classes missed on a date. Missing a Writing, Science or Chinese class
// adds 30 minutes to that subject's next homework session.
const { DAYS, CATEGORIES, LEAVE_HOMEWORK_CATEGORIES, LEAVE_EXTRA_MINUTES } = require('../../core/constants');
const { ValidationError } = require('../../core/errors');
const { parseISO, addDays, mondayOf, isISODate, isTime, toMin, toHHMM, isSleepTitle, isHomeworkTitle } = require('../../core/dates');
const { load, mutate, newId } = require('../../core/storage');
const { cleanClassNames } = require('../../core/class-list');
const { cleanSortOrder } = require('../../core/sort-order');
const { resolveWeek, applyWeekEdit } = require('../week/logic');

// The next homework session of the same subject after the missed class (this week or next).
function findNextHomework(data, leave) {
  for (let w = 0; w < 2; w++) {
    const week = resolveWeek(data, addDays(mondayOf(leave.date), 7 * w));
    const found = week.events
      .filter((e) => e.personId === leave.personId && e.category === leave.category && isHomeworkTitle(e.title))
      .filter((e) => !['skipped', 'leave'].includes(e.status))
      .filter((e) => e.date > leave.date || (e.date === leave.date && e.start >= (leave.end || '00:00')))
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0];
    if (found) return { week, e: found };
  }
  return null;
}

// Adds 30 minutes to the next homework session: after it if that time is free, else before it.
function extendHomework(data, leave) {
  const found = findNextHomework(data, leave);
  if (!found) return null;
  const { week, e } = found;
  const busy = week.events.filter((x) => x !== e && x.personId === e.personId && x.date === e.date
    && !['skipped', 'leave'].includes(x.status) && !isSleepTitle(x.title));
  const free = (a, b) => !busy.some((x) => toMin(x.start) < b && a < toMin(x.end));
  const s0 = toMin(e.start);
  const e0 = toMin(e.end);
  let after;
  let clash = false;
  if (e0 + LEAVE_EXTRA_MINUTES < 24 * 60 && free(e0, e0 + LEAVE_EXTRA_MINUTES)) after = { start: e.start, end: toHHMM(e0 + LEAVE_EXTRA_MINUTES) };
  else if (s0 - LEAVE_EXTRA_MINUTES >= 0 && free(s0 - LEAVE_EXTRA_MINUTES, s0)) after = { start: toHHMM(s0 - LEAVE_EXTRA_MINUTES), end: e.end };
  else { after = { start: e.start, end: toHHMM(Math.min(e0 + LEAVE_EXTRA_MINUTES, 24 * 60 - 1)) }; clash = true; }
  const eventId = e.classId || e.id;
  applyWeekEdit(data, e.date, eventId, after);
  return { date: e.date, eventId, title: e.title, before: { start: e.start, end: e.end }, after, clash };
}

// Puts the homework back to its old time, unless it has been changed again since.
function undoHomeworkExtension(data, leave) {
  const h = leave.homework;
  if (!h) return;
  const e = resolveWeek(data, h.date).events.find((x) => (x.classId || x.id) === h.eventId && x.date === h.date);
  if (e && e.start === h.after.start && e.end === h.after.end) applyWeekEdit(data, h.date, h.eventId, h.before);
}

function decorateLeave(data, l) {
  // the term, or the school holiday, that the date falls in
  const term = data.terms.find((t) => t.start && t.end && t.start <= l.date && l.date <= t.end) || null;
  return {
    teacherNotified: false, requestedBy: null, action: '', comment: '', followUp: '', // records made before these fields existed
    ...l,
    weekday: DAYS[(new Date(parseISO(l.date)).getUTCDay() + 6) % 7],
    term: term ? term.name : null,
  };
}

// Follow-up details of a leave: teacher told?, who asked for it, what happens instead, a free comment,
// and whether something still needs doing (followUp: '' = nothing, 'needed', 'done').
function cleanLeaveFollowUp(data, input, l) {
  if ('teacherNotified' in input) l.teacherNotified = input.teacherNotified === true || input.teacherNotified === 'true';
  if ('requestedBy' in input) {
    const by = input.requestedBy || null;
    if (by && !data.people.some((p) => p.id === by)) throw new ValidationError(`Unknown person "${by}".`);
    l.requestedBy = by;
  }
  if ('action' in input) l.action = String(input.action || '').trim();
  if ('comment' in input) l.comment = String(input.comment || '').trim();
  if ('followUp' in input) {
    const f = input.followUp || '';
    if (!['', 'needed', 'done'].includes(f)) throw new ValidationError('Follow-up must be blank, Needed or Done.');
    l.followUp = f;
  }
}

function listLeaves() {
  const data = load();
  return data.leaves
    .map((l) => decorateLeave(data, l))
    .sort((a, b) => b.date.localeCompare(a.date) || (a.start || '').localeCompare(b.start || ''));
}

const SORT_KEYS = ['date', 'day', 'person', 'class', 'time', 'term', 'reason', 'teacher', 'requestedBy', 'action', 'followUp', 'comment'];

function listLeaveSort() {
  return load().leaveSort;
}

// Saves the sort order of the Leave records table (shared by everyone).
function setLeaveSort(input) {
  const list = cleanSortOrder(input, SORT_KEYS);
  return mutate((data) => {
    data.leaveSort = list;
    return list;
  });
}

function listLeaveClasses() {
  return load().leaveClasses;
}

// Replaces the list of classes offered when recording a leave (see core/class-list.js).
function setLeaveClasses(input) {
  const list = cleanClassNames(input);
  return mutate((data) => {
    data.leaveClasses = list;
    return list;
  });
}

// A leave that is not linked to a class on the schedule can have its own start and end time (both, or neither).
function checkLeaveTimes(l) {
  if (!l.start && !l.end) { l.start = null; l.end = null; return; }
  if (!l.start || !l.end) throw new ValidationError('Please enter both the start and the end time, or neither.');
  if (l.start >= l.end) throw new ValidationError('End time must be after start time.');
}

// Builds a leave record from the person, date and class name (and the other fields in input).
// A class name that matches that person's class on that day is linked to the schedule and brings its category and times;
// otherwise the record keeps the times typed in. With timesFromInput, typed times win even for a linked class.
// "keep" is an existing record being edited: its id and creation time are kept, and it is ignored by the duplicate check.
function buildLeave(data, input, { timesFromInput = false, keep = null } = {}) {
  const personId = input.personId;
  if (!data.people.some((p) => p.id === personId)) throw new ValidationError('Please choose a person.');
  if (!isISODate(input.date)) throw new ValidationError('Please choose the date of the leave.');
  const date = input.date;
  let cls = null;
  const dayEvents = resolveWeek(data, date).events.filter((e) => e.date === date && e.status !== 'skipped');
  if (input.classId) {
    cls = dayEvents.find((e) => (e.classId || e.id) === input.classId);
    if (!cls) throw new ValidationError('That class is not on the schedule on this date.');
    if (cls.personId !== personId) throw new ValidationError('That class belongs to someone else.');
  } else if (input.className) {
    // A typed class name that matches the schedule on that day is linked to it.
    cls = dayEvents.find((e) => e.personId === personId && e.title === String(input.className).trim()) || null;
    if (cls) input = { ...input, classId: cls.classId || cls.id };
  }
  const className = cls ? cls.title : String(input.className || '').trim();
  if (!className) throw new ValidationError('Please enter the class.');
  const dup = data.leaves.some((l) => l !== keep && l.personId === personId && l.date === date
    && (cls ? l.classId === input.classId : l.className === className));
  if (dup) throw new ValidationError('This leave is already recorded.');
  const time = (k) => (cls && !timesFromInput ? cls[k] : isTime(input[k]) ? input[k] : null);
  const leave = {
    id: keep ? keep.id : newId('l'),
    personId,
    classId: cls ? input.classId : null,
    className,
    category: cls ? cls.category : (CATEGORIES.includes(input.category) ? input.category : 'other'),
    date,
    start: time('start'),
    end: time('end'),
    reason: String(input.reason || '').trim(),
    teacherNotified: false,
    requestedBy: null,
    action: '',
    comment: '',
    followUp: '',
    createdAt: keep ? keep.createdAt : new Date().toISOString(),
    homework: null,
  };
  if (!cls || timesFromInput) checkLeaveTimes(leave);
  cleanLeaveFollowUp(data, input, leave);
  if (cls && LEAVE_HOMEWORK_CATEGORIES.includes(leave.category)) leave.homework = extendHomework(data, leave);
  return leave;
}

function addLeave(input) {
  return mutate((data) => {
    const leave = buildLeave(data, input);
    data.leaves.push(leave);
    return decorateLeave(data, leave);
  });
}

// Every field can be changed. Changing the person, the date or the class re-links the record to the schedule
// (and moves the 30 extra homework minutes if there are any); otherwise only the given fields change.
function updateLeave(id, input) {
  return mutate((data) => {
    const index = data.leaves.findIndex((x) => x.id === id);
    if (index < 0) throw new ValidationError('That leave record no longer exists.');
    const old = data.leaves[index];
    const next = {
      personId: input.personId ?? old.personId,
      date: input.date ?? old.date,
      className: 'className' in input ? String(input.className || '').trim() : old.className,
    };
    const startOf = (k) => (k in input ? input[k] || null : old[k]);
    const timesTouched = startOf('start') !== old.start || startOf('end') !== old.end;
    const identityChanged = next.personId !== old.personId || next.date !== old.date || next.className !== old.className;

    if (!identityChanged) {
      if ('reason' in input) old.reason = String(input.reason || '').trim();
      cleanLeaveFollowUp(data, input, old);
      if (timesTouched) {
        const times = { start: startOf('start'), end: startOf('end') };
        for (const k of ['start', 'end']) if (times[k] && !isTime(times[k])) throw new ValidationError(`${k} must be a time like 17:30.`);
        checkLeaveTimes(times);
        old.start = times.start;
        old.end = times.end;
      }
      return decorateLeave(data, old);
    }

    // Take the old record out (and its homework change back), then build it again from the new person / date / class.
    undoHomeworkExtension(data, old);
    data.leaves.splice(index, 1);
    const merged = {
      reason: old.reason, teacherNotified: old.teacherNotified, requestedBy: old.requestedBy, action: old.action, comment: old.comment, followUp: old.followUp || '',
      category: old.category, start: old.start, end: old.end,
      ...input, ...next,
    };
    const leave = buildLeave(data, merged, { timesFromInput: timesTouched, keep: old });
    data.leaves.splice(index, 0, leave);
    return decorateLeave(data, leave);
  });
}

function deleteLeave(id) {
  return mutate((data) => {
    const i = data.leaves.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That leave record no longer exists.');
    const [l] = data.leaves.splice(i, 1);
    undoHomeworkExtension(data, l);
    return l;
  });
}

module.exports = { listLeaveSort, setLeaveSort, listLeaveClasses, setLeaveClasses, listLeaves, addLeave, updateLeave, deleteLeave };
