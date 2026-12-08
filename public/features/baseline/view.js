// Baseline view.
import { $, el, api } from '../../shared/helpers.js';
import { calendarPersonPicker, dayTabs, calendarToggles } from '../../shared/controls.js';
import { buildCalendar } from '../../shared/calendar/grid.js';

// ---------- Baseline view ----------

export async function renderBaseline() {
  const classes = await api('GET', '/api/classes');
  const back = el('a', '', '← Week');
  back.href = '#week';
  $('#toolbar').replaceChildren(
    back,
    el('div', 'week-label', 'Baseline week'),
    el('div', 'hint', 'A normal term week. Changes here apply to every week.'),
    el('div', 'spacer'),
    ...calendarToggles(0),
    calendarPersonPicker(),
    dayTabs(null),
  );
  $('#view').replaceChildren(...buildCalendar({ mode: 'baseline', events: classes }));
}
