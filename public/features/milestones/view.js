// Milestones view.
import { $, el, button, daysBetween, todayISO, fmtRange, toast, api } from '../../shared/helpers.js';
import { editOnly } from '../../shared/view-only.js';
import { state, person } from '../../shared/state.js';
import { fillSelect } from '../../shared/calendar/event-dialog.js';
import { render, refreshMeta } from '../../shell.js';

// ---------- Milestones ----------

export async function renderMilestones() {
  await refreshMeta();
  const list = await api('GET', '/api/milestones');
  const today = todayISO();
  $('#toolbar').replaceChildren(
    el('div', 'week-label', 'Milestones'),
    el('div', 'hint', 'Steps towards goals, exams and performances. Orange ones are not linked to a goal: click to link.'),
    el('div', 'spacer'),
    editOnly(button('+ Add milestone', 'primary', () => openMilestoneDialog(null))),
  );

  const panel = el('div', 'panel');
  const upcoming = list.filter((m) => !m.date || (m.endDate || m.date) >= today);
  const past = list.filter((m) => m.date && (m.endDate || m.date) < today).reverse();
  const row = (m, isPast) => {
    const goal = state.meta.goals.find((g) => g.id === m.goalId);
    const r = el('div', `milestone-row${isPast ? ' past' : ''}${goal ? '' : ' unlinked'}`);
    r.tabIndex = 0;
    r.style.setProperty('--person', person(m.personId).color);
    const when = el('div', 'when', m.date ? fmtRange(m.date, m.endDate) : 'No date');
    const what = el('div', 'what', m.done ? `✓ ${m.title}` : m.title);
    const sub = [person(m.personId).name, m.category, m.note].filter(Boolean).join(' · ');
    if (sub) what.append(el('small', '', sub));
    r.title = sub ? `${m.title}: ${sub}` : m.title; // the full text, when the line is cut short
    r.append(el('span', 'dot'), when, what, el('span', 'goal-tag', goal ? `→ ${goal.title}` : 'No goal'));
    if (!isPast && m.date) {
      const n = daysBetween(today, m.date);
      if (n <= 14) r.append(el('span', 'soon', n <= 0 ? 'Now' : n === 1 ? 'Tomorrow' : `in ${n} days`));
    }
    r.addEventListener('click', () => openMilestoneDialog(m));
    r.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') openMilestoneDialog(m); });
    return r;
  };
  const loose = upcoming.filter((m) => !state.meta.goals.some((g) => g.id === m.goalId)).length;
  panel.append(el('h3', '', `Upcoming (${upcoming.length})${loose ? ` · ${loose} not linked to a goal` : ''}`), ...upcoming.map((m) => row(m, false)));
  if (past.length) panel.append(el('h3', '', `Past (${past.length})`), ...past.map((m) => row(m, true)));
  $('#view').replaceChildren(panel);
}

// preset fills a new milestone (used by the Goals page).
export function openMilestoneDialog(m, preset = {}) {
  const d = $('#milestoneDialog');
  const form = $('#milestoneForm');
  const err = $('#milestoneError');
  err.textContent = '';
  form.reset();
  const v = m || preset;
  $('#milestoneDialogTitle').textContent = m ? 'Edit milestone' : 'Add milestone';
  fillSelect(form.personId, state.meta.people.map((p) => [p.id, p.name]), v.personId || state.meta.people[0].id);
  const goalOptions = () => {
    const goals = state.meta.goals.filter((g) => g.personId === form.personId.value);
    fillSelect(form.goalId, [['', '— no goal —'], ...goals.map((g) => [g.id, g.title])], goals.some((g) => g.id === v.goalId) ? v.goalId : '');
  };
  goalOptions();
  form.personId.onchange = goalOptions;
  form.done.checked = !!v.done;
  form.title.value = v.title || '';
  form.category.value = v.category || '';
  form.date.value = v.date || '';
  form.endDate.value = v.endDate || '';
  form.note.value = v.note || '';

  const read = () => {
    const f = Object.fromEntries(new FormData(form));
    if (!f.title.trim()) throw new Error('Please enter a title.');
    if (!f.date) throw new Error('Please choose a date.');
    return { ...f, endDate: f.endDate || null, goalId: f.goalId || null, done: form.done.checked };
  };
  const act = (fn, done) => async () => {
    err.textContent = '';
    try { await fn(); d.close(); toast(done); render(); } catch (ex) { err.textContent = ex.message; }
  };
  const left = el('div', 'left');
  if (m) {
    left.append(button('Delete', 'danger', act(async () => {
      if (!confirm(`Delete "${m.title}"?`)) throw new Error('Not deleted.');
      await api('DELETE', `/api/milestones/${m.id}`);
    }, 'Milestone deleted')));
  }
  $('#milestoneActions').replaceChildren(
    left,
    button('Cancel', 'ghost', () => d.close()),
    button(m ? 'Save' : 'Add', 'primary', act(() => (m ? api('PUT', `/api/milestones/${m.id}`, read()) : api('POST', '/api/milestones', read())), m ? 'Milestone saved' : 'Milestone added')),
  );
  d.showModal();
  if (!m) form.title.focus();
}
