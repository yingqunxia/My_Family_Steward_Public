// Week view.
import { DAY_SHORT } from '../../shared/constants.js';
import { $, el, button, toMin, toHHMM, fmtHours, fmtDate, toast, api } from '../../shared/helpers.js';
import { editOnly } from '../../shared/view-only.js';
import { state, person } from '../../shared/state.js';
import { eventColor } from '../../shared/colors.js';
import { calendarPersonPicker, showsPerson, weekNav, dayTabs, calendarToggles } from '../../shared/controls.js';
import { buildCalendar } from '../../shared/calendar/grid.js';
import { openEventDialog } from '../../shared/calendar/event-dialog.js';
import { card } from '../../shared/insights-ui.js';
import { render } from '../../shell.js';

// ---------- Week view ----------

export async function renderWeek() {
  const week = await api('GET', `/api/week?date=${state.weekDate}`);
  state.week = week;
  const skipped = week.events.filter((e) => e.status === 'skipped').length;

  $('#toolbar').replaceChildren(
    ...weekNav(week),
    referenceLink('Baseline week', '#baseline'),
    referenceLink('Term dates', '#terms'),
    el('div', 'spacer'),
    ...calendarToggles(skipped),
    calendarPersonPicker(),
    dayTabs(week.dates),
  );

  $('#view').replaceChildren(...buildCalendar({
    mode: 'week',
    events: state.showSkipped ? week.events : week.events.filter((e) => e.status !== 'skipped'),
    dates: week.dates,
    inTerm: week.inTerm,
    notes: week.notes,
    milestones: week.milestones,
  }), ...pendingCard(week));
}

// The normal term week, and the term and holiday dates.
function referenceLink(label, href) {
  const a = el('a', '', label);
  a.href = href;
  return a;
}

// Things taken out of this week that still need a time. Schedule each one, then it leaves the list.
function pendingCard(week) {
  const items = week.pending.filter((p) => showsPerson(p.personId));
  if (!items.length) return [];
  const c = card(`To reschedule (${items.length})`,
    el('p', 'hint', 'These were taken out of this week. Add each one back where it fits (Schedule…), or remove it once it is sorted.'));
  c.classList.add('pending');
  for (const p of items) {
    const row = el('div', 'pending-row');
    row.style.setProperty('--c', eventColor(person(p.personId), p.category));
    const what = el('div', 'what');
    what.append(el('b', '', p.title));
    const was = `${person(p.personId).name} · was ${DAY_SHORT[p.from.day]} ${fmtDate(p.from.date)} ${p.from.start}–${p.from.end} · ${fmtHours(p.minutes)}`;
    what.append(el('small', '', p.reason ? `${was} · ${p.reason}` : was));
    const schedule = button('Schedule…', 'small', () => {
      const start = toMin(p.from.start);
      openEventDialog('week', null, {
        title: p.title, personId: p.personId, category: p.category, kind: p.kind, note: p.note,
        day: p.from.day, start: p.from.start, end: toHHMM(Math.min(start + p.minutes, 24 * 60 - 1)), pendingId: p.id,
      });
    });
    const remove = button('Remove', 'small ghost', async () => {
      try { await api('DELETE', `/api/weeks/${week.weekStart}/pending/${p.id}`); toast('Removed from the list'); render(); } catch (err) { toast(err.message); }
    });
    row.append(el('span', 'sw'), what, editOnly(schedule), editOnly(remove));
    c.append(row);
  }
  return [c];
}
