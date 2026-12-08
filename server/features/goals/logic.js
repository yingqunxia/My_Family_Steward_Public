// Goals: what each person is working towards.
const { CATEGORIES, GOAL_TYPES, GOAL_STATUSES } = require('../../core/constants');
const { ValidationError } = require('../../core/errors');
const { mondayOf, isISODate } = require('../../core/dates');
const { mutate, newId } = require('../../core/storage');

function cleanGoal(data, input, existing = {}) {
  const g = { ...existing };
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  if ('title' in input) { g.title = str(input.title); if (!g.title) throw new ValidationError('Goal title is required.'); }
  if ('personId' in input) {
    if (!data.people.some((p) => p.id === input.personId)) throw new ValidationError(`Unknown person "${input.personId}".`);
    g.personId = input.personId;
  }
  if ('type' in input) { if (!GOAL_TYPES.includes(input.type)) throw new ValidationError('Unknown goal type.'); g.type = input.type; }
  if ('status' in input) { if (!GOAL_STATUSES.includes(input.status)) throw new ValidationError('Unknown goal status.'); g.status = input.status; }
  for (const k of ['why', 'obstacle', 'plan']) if (k in input) g[k] = str(input[k]);
  if ('categories' in input) {
    const cats = Array.isArray(input.categories) ? input.categories : [];
    for (const c of cats) if (!CATEGORIES.includes(c)) throw new ValidationError(`Unknown category "${c}".`);
    g.categories = [...new Set(cats)];
  }
  if ('keywords' in input) {
    const kws = Array.isArray(input.keywords) ? input.keywords : String(input.keywords || '').split(',');
    g.keywords = kws.map((k) => String(k).trim()).filter(Boolean);
  }
  if ('targetMinutes' in input) {
    const t = input.targetMinutes === '' || input.targetMinutes == null ? null : Number(input.targetMinutes);
    if (t != null && (!Number.isFinite(t) || t < 0 || t > 7 * 24 * 60)) throw new ValidationError('Weekly target must be a number of minutes.');
    g.targetMinutes = t == null ? null : Math.round(t);
  }
  for (const k of ['deadline', 'weekStart']) {
    if (!(k in input)) continue;
    const v = input[k] || null;
    if (v && !isISODate(v)) throw new ValidationError(`${k} must be a date.`);
    g[k] = k === 'weekStart' && v ? mondayOf(v) : v;
  }
  return g;
}

function addGoal(input) {
  return mutate((data) => {
    const g = cleanGoal(data, input, {
      id: newId('g'), personId: data.people[0]?.id, type: 'ongoing', status: 'active', why: '', obstacle: '', plan: '',
      categories: [], keywords: [], targetMinutes: null, deadline: null, weekStart: null,
    });
    if (!g.title) throw new ValidationError('Goal title is required.');
    data.goals.push(g);
    return g;
  });
}

function updateGoal(id, input) {
  return mutate((data) => {
    const g = data.goals.find((x) => x.id === id);
    if (!g) throw new ValidationError('That goal no longer exists.');
    Object.assign(g, cleanGoal(data, input, g));
    // Milestones stay with their person.
    for (const m of data.milestones || []) if (m.goalId === id && m.personId !== g.personId) m.goalId = null;
    return g;
  });
}

function deleteGoal(id) {
  return mutate((data) => {
    const i = data.goals.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That goal no longer exists.');
    // Events pinned to this goal are left alone (a Goals user may not write the schedule);
    // the insights treat a pin to a missing goal as automatic matching.
    for (const m of data.milestones || []) if (m.goalId === id) m.goalId = null;
    return data.goals.splice(i, 1)[0];
  });
}

module.exports = { addGoal, updateGoal, deleteGoal };
