// Milestones: exams, competitions and performances.
const { ValidationError } = require('../../core/errors');
const { isISODate } = require('../../core/dates');
const { load, mutate, newId } = require('../../core/storage');

function cleanMilestone(data, input, existing = {}) {
  const m = { ...existing };
  for (const k of ['title', 'personId', 'category', 'date', 'endDate', 'note', 'goalId', 'done']) {
    if (!(k in input)) continue;
    if (k === 'done') { m.done = input.done === true || input.done === 'true'; continue; }
    let v = typeof input[k] === 'string' ? input[k].trim() : input[k];
    if (k === 'title' && !v) throw new ValidationError('Title is required.');
    if (k === 'personId' && !data.people.some((p) => p.id === v)) throw new ValidationError(`Unknown person "${v}".`);
    if ((k === 'date' || k === 'endDate') && v && !isISODate(v)) throw new ValidationError(`${k} must be a date.`);
    m[k] = v || (k === 'note' || k === 'category' ? '' : null);
  }
  // A milestone can only belong to a goal of the same person.
  if (m.goalId && !(data.goals || []).some((g) => g.id === m.goalId && g.personId === m.personId)) {
    if (input.goalId) throw new ValidationError('Choose a goal that belongs to this person.');
    m.goalId = null;
  }
  if (!m.date) throw new ValidationError('Date is required.');
  if (m.endDate && m.endDate < m.date) throw new ValidationError('End date must be after the date.');
  return m;
}

const sortMilestones = (data) => data.milestones.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));

function listMilestones() {
  return load().milestones;
}

function addMilestone(input) {
  return mutate((data) => {
    const m = { id: newId('m'), venue: '', ...cleanMilestone(data, { personId: data.people[0]?.id, endDate: null, note: '', category: '', ...input }) };
    data.milestones.push(m);
    sortMilestones(data);
    return m;
  });
}

function updateMilestone(id, input) {
  return mutate((data) => {
    const m = data.milestones.find((x) => x.id === id);
    if (!m) throw new ValidationError('That milestone no longer exists.');
    Object.assign(m, cleanMilestone(data, input, m));
    sortMilestones(data);
    return m;
  });
}

function deleteMilestone(id) {
  return mutate((data) => {
    const i = data.milestones.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That milestone no longer exists.');
    return data.milestones.splice(i, 1)[0];
  });
}

module.exports = { listMilestones, addMilestone, updateMilestone, deleteMilestone };
