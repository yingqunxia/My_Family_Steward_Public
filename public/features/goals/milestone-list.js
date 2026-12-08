// The milestones under a goal card, or suggestions when it has none.
import { el, button, todayISO, fmtDate, fmtHours, daysBetween, inDaysText, toast, api } from '../../shared/helpers.js';
import { state } from '../../shared/state.js';
import { levelFor } from '../../shared/access-model.js';
import { openMilestoneDialog } from '../milestones/view.js';
import { suggestMilestones } from './suggest.js';
import { render } from '../../shell.js';

export function milestoneList(goal, all) {
  const today = todayISO();
  // Same rule as the data permissions: the Goals page or the Milestones page may change milestones.
  const canEdit = [levelFor(state.session, 'goals'), levelFor(state.session, 'milestones')].includes('edit');
  const mine = all.filter((m) => m.goalId === goal.id);
  const preset = { personId: goal.personId, goalId: goal.id };
  const box = el('div', 'goal-steps');
  const head = el('div', 'steps-head');
  head.append(el('b', '', mine.length ? `Milestones · ${mine.filter((m) => m.done).length} of ${mine.length} done` : 'No milestones yet'));
  if (canEdit) head.append(button('+ Add', 'small', () => openMilestoneDialog(null, preset)));
  box.append(head);

  for (const m of mine) {
    const late = !m.done && m.date && (m.endDate || m.date) < today;
    const row = el('div', `step${m.done ? ' done' : ''}`);
    const tick = el('input');
    tick.type = 'checkbox';
    tick.checked = !!m.done;
    tick.disabled = !canEdit;
    tick.setAttribute('aria-label', `Done: ${m.title}`);
    tick.addEventListener('change', async () => {
      try { await api('PUT', `/api/milestones/${m.id}`, { done: tick.checked }); render(); } catch (err) { toast(err.message); tick.checked = !tick.checked; }
    });
    const name = button(m.title, 'linklike', () => canEdit && openMilestoneDialog(m));
    row.append(tick, name, el('span', late ? 'when late' : 'when', m.date ? `${fmtDate(m.date)}${late ? ' · overdue' : ''}` : 'No date'));
    box.append(row);
  }

  const next = mine.find((m) => !m.done && m.date && (m.endDate || m.date) >= today);
  if (next) {
    const time = goal.plannedMinutes ? `${fmtHours(goal.plannedMinutes)} planned this week` : 'no time planned this week: add a session on the Week page';
    box.append(el('p', 'hint', `Next step ${inDaysText(daysBetween(today, next.date))}; ${time}.`));
  }

  if (!mine.length) {
    const ideas = suggestMilestones(goal, today);
    if (!ideas.length) box.append(el('p', 'hint', 'The deadline has passed. Move it or mark the goal done.'));
    else box.append(el('p', 'hint', 'Suggested steps. Choose one, put it in your own words, then add it.'));
    for (const s of ideas) {
      const row = el('div', 'step suggested');
      row.append(el('span', '', s.title), el('span', 'when', `by ${fmtDate(s.date)}`));
      if (canEdit) row.append(button('Use', 'small', () => openMilestoneDialog(null, { ...preset, title: s.title, date: s.date })));
      box.append(row);
    }
  }
  return box;
}
