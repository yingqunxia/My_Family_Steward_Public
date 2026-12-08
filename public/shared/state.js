// The one shared state object for the browser app.
import { DAYS } from './constants.js';
import { todayISO, pref } from './helpers.js';

// ---------- state ----------

export const state = {
  mode: 'week',
  weekDate: todayISO(),
  focusDay: DAYS[(new Date().getDay() + 6) % 7],
  // 'all' or a list of person ids. (Older single-person setting is carried over.)
  calendarPeople: pref('calendarPeople', null) ?? (pref('calendarPerson', 'all') === 'all' ? 'all' : [pref('calendarPerson', 'all')]),
  leaveFilter: { person: 'all', className: 'all', term: 'all', followUp: 'all' },
  showSkipped: pref('showSkipped', false),
  showRoutines: pref('showRoutines', false),
  person: pref('person', null),
  session: null, // who is using the app and what they may open (set at start-up)
  meta: null,
  week: null,
  insights: null,
};

export const person = (id) => (state.meta.allPeople || state.meta.people).find((p) => p.id === id) || { id, name: id, color: '#888' };
