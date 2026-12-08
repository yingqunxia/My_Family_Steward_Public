// Top-level rendering: shows the view for the current page, loading its code the first time it is opened.
import { $, el, api, setPref } from './shared/helpers.js';
import { state } from './shared/state.js';
import { confirmLeave } from './shared/class-list.js';
import { allowedPages, levelFor } from './shared/access-model.js';

const VIEWS = {
  baseline: () => import('./features/baseline/view.js').then((m) => m.renderBaseline),
  week: () => import('./features/week/view.js').then((m) => m.renderWeek),
  goals: () => import('./features/goals/view.js').then((m) => m.renderGoals),
  recommendations: () => import('./features/recommendations/view.js').then((m) => m.renderRecommendations),
  leave: () => import('./features/leave/view.js').then((m) => m.renderLeave),
  milestones: () => import('./features/milestones/view.js').then((m) => m.renderMilestones),
  terms: () => import('./features/terms/view.js').then((m) => m.renderTerms),
  fees: () => import('./features/fees/view.js').then((m) => m.renderFees),
  users: () => import('./features/users/view.js').then((m) => m.renderUsers),
  families: () => import('./features/families/view.js').then((m) => m.renderFamilies),
};
// Pages that make no sense before the family has any people.
const NEEDS_PEOPLE = ['goals', 'week', 'baseline', 'milestones', 'recommendations', 'leave', 'fees'];

// ---------- top-level rendering ----------

export async function render() {
  const allowed = allowedPages(state.session);
  if (!allowed.includes(state.mode)) state.mode = allowed[0];
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.mode === (['baseline', 'terms'].includes(state.mode) ? 'week' : state.mode))));
  document.body.dataset.mode = state.mode || ''; // lets the stylesheet lay out list pages differently from the calendar
  const access = state.mode ? levelFor(state.session, state.mode) : 'none';
  document.body.dataset.access = access;
  document.querySelector('.view-only')?.remove();
  const message = (text) => { $('#toolbar').replaceChildren(); $('#view').replaceChildren(el('p', 'hint', text)); };
  if (!state.mode) return message('You have no pages yet. Ask your family admin for access.');
  const people = state.meta.people;
  if (!people.length && NEEDS_PEOPLE.includes(state.mode)) return message('No users yet. An admin adds them under Admin → Users.');
  if (people.length && !people.some((p) => p.id === state.person)) { state.person = people[0].id; setPref('person', state.person); }
  if (Array.isArray(state.calendarPeople) && !state.calendarPeople.every((id) => people.some((p) => p.id === id))) state.calendarPeople = 'all';
  if (access === 'view') $('#toolbar').before(el('p', 'hint view-only', 'View only. Ask your family admin if you need to make changes.'));
  try {
    const renderView = await VIEWS[state.mode]();
    await renderView();
  } catch (err) {
    message(`Couldn't load: ${err.message}`);
  }
}

export function setMode(mode) {
  if (!confirmLeave()) return;
  state.mode = mode;
  history.replaceState(null, '', `#${mode}`);
  render();
}

export async function refreshMeta() {
  state.meta = await api('GET', '/api/meta');
}
