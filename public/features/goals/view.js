// Goals view.
import { DAY_SHORT, NON_GOAL_CATEGORIES } from '../../shared/constants.js';
import { $, el, button, fmtHours, mondayOf, daysBetween, todayISO, fmtDate, inDaysText, toast, attachTip, api } from '../../shared/helpers.js';
import { editOnly } from '../../shared/view-only.js';
import { state, person } from '../../shared/state.js';
import { eventColor, categoryLabel } from '../../shared/colors.js';
import { personPicker, weekNav } from '../../shared/controls.js';
import { fillSelect } from '../../shared/calendar/event-dialog.js';
import { loadInsights, card, sectionTitle, findingEl, flashPrinciple } from '../../shared/insights-ui.js';
import { milestoneList } from './milestone-list.js';
import { dayChartCard, goalTimeCard, ideasCard } from './time-cards.js';
import { render, setMode, refreshMeta } from '../../shell.js';

// ---------- Goals ----------

export async function renderGoals() {
  await refreshMeta();
  const r = await loadInsights();
  const milestones = await api('GET', '/api/milestones');
  const p = person(state.person);

  $('#toolbar').replaceChildren(
    ...weekNav(r),
    el('div', 'spacer'),
    personPicker(),
    editOnly(button('+ Add goal', 'primary', () => openGoalDialog(null))),
  );

  const main = el('div', 'main');
  if (!r.hasRoutine) {
    main.append(el('div', 'notice', `${p.name}'s week only has classes so far. Add daily routines (meals, homework, bedtime) in the Baseline tab to see free time and balance.`));
  }
  main.append(sectionTitle(`${p.name}'s goals`, el('span', 'hint', 'Time is matched by category or title; edit an event to link it directly.')));
  if (!r.goals.length) main.append(card(null, el('p', 'hint', 'No active goals this week. Use “+ Add goal” — the steps on the right help.')));
  for (const g of r.goals) {
    const c = goalCard(g, p);
    c.append(milestoneList(g, milestones));
    main.append(c);
  }

  main.append(...[dayChartCard(r), goalTimeCard(r), ideasCard(r)].filter(Boolean));

  if (r.goalFindings.length) {
    const c = card('Suggestions for the goals');
    for (const f of r.goalFindings) c.append(findingEl(f, r.principles));
    main.append(c);
  }

  const others = r.otherGoals;
  if (others.length) {
    const det = el('details', 'table-view');
    det.append(el('summary', '', `Other goals (${others.length}) – paused, done, past deadline or for another week`));
    for (const g of others) {
      const row = el('div', 'milestone-row');
      row.append(el('div', 'when', g.status === 'active' ? (g.deadline ? fmtDate(g.deadline, true) : 'Other week') : g.status), el('div', 'what', g.title));
      row.addEventListener('click', () => openGoalDialog(g));
      det.append(row);
    }
    main.append(card(null, det));
  }

  const side = el('div', 'side');
  side.append(coachCard(r));
  const page = el('div', 'page');
  page.append(main, side);
  $('#view').replaceChildren(page);
}

function goalCard(g, p) {
  const c = el('article', 'goal');
  const color = g.categories.length ? eventColor(p, g.categories[0]) : p.color;
  c.style.setProperty('--c', color);
  const head = el('div', 'head');
  head.append(el('span', 'dot'), el('span', 'title', g.title));
  if (g.type === 'focus' && g.deadline) {
    const pill = el('span', `pill${g.daysLeft != null && g.daysLeft <= 14 ? ' soon' : ''}`, `Focus · ${fmtDate(g.deadline)} · ${inDaysText(daysBetween(todayISO(), g.deadline))}`);
    head.append(pill);
  } else {
    head.append(el('span', 'pill', g.type === 'focus' ? 'Focus' : 'Ongoing'));
  }
  head.append(editOnly(button('Edit', 'small', () => openGoalDialog(g))));
  c.append(head);
  if (g.why) c.append(el('div', 'why', g.why));

  const meter = el('div', 'meter');
  if (g.targetMinutes) {
    const track = el('div', 'track');
    const fill = el('div', 'fill');
    fill.style.width = `${Math.min(100, (g.plannedMinutes / g.targetMinutes) * 100)}%`;
    track.append(fill);
    attachTip(track, `${fmtHours(g.plannedMinutes)} planned of ${fmtHours(g.targetMinutes)} weekly target`);
    meter.append(track, el('span', 'val', `${fmtHours(g.plannedMinutes)} of ${fmtHours(g.targetMinutes)}`));
  } else {
    meter.append(el('span', 'val', g.plannedMinutes ? `${fmtHours(g.plannedMinutes)} planned this week on ${g.days} day${g.days === 1 ? '' : 's'}` : 'No time planned this week'));
    meter.append(el('span', '', '· no weekly target set'));
  }
  c.append(meter);

  if (g.blocks.length) {
    const det = el('details');
    det.append(el('summary', '', `${g.blocks.length} session${g.blocks.length === 1 ? '' : 's'} this week`));
    const list = el('div', 'sessions');
    for (const b of g.blocks) list.append(el('span', '', `${DAY_SHORT[b.day]} ${b.start}–${b.end} ${b.title}`));
    det.append(list);
    c.append(det);
  }
  if (g.obstacle || g.plan) {
    const plan = el('div', 'plan');
    if (g.obstacle) { plan.append(el('b', '', 'Obstacle: '), document.createTextNode(`${g.obstacle}  `)); }
    if (g.plan) { plan.append(el('b', '', 'If–then: '), document.createTextNode(g.plan)); }
    c.append(plan);
  }
  return c;
}

function coachCard(r) {
  const c = el('section', 'card coach');
  c.append(el('h2', '', 'Setting a good goal'), el('p', 'hint', 'Questions to answer together, in the child’s own words (WOOP).'));
  const ol = el('ol');
  for (const s of r.coach) {
    const li = el('li');
    li.append(el('b', '', s.step), el('span', '', s.prompt));
    ol.append(li);
  }
  c.append(ol);
  const tips = el('div', 'tips');
  for (const t of [
    'Keep 3 or fewer focus goals at a time; everything else is ongoing.',
    'Several short sessions on different days beat one long one.',
    'Leave some free time every day — rest helps learning stick.',
    'Let the child choose some of the times. Praise effort and strategy, not just results.',
  ]) tips.append(el('div', '', `• ${t}`));
  const more = el('a', '', 'Why these work →');
  more.href = '#recommendations';
  more.addEventListener('click', (ev) => { ev.preventDefault(); setMode('recommendations'); setTimeout(() => flashPrinciple('ifthen'), 400); });
  tips.append(more);
  c.append(tips);
  return c;
}

function openGoalDialog(g) {
  const d = $('#goalDialog');
  const form = $('#goalForm');
  const err = $('#goalError');
  err.textContent = '';
  form.reset();
  $('#goalDialogTitle').textContent = g ? 'Edit goal' : 'Add goal';
  fillSelect(form.personId, state.meta.people.map((p) => [p.id, p.name]), g ? g.personId : state.person);
  form.title.value = g ? g.title : '';
  form.type.value = g ? g.type : 'focus';
  form.status.value = g ? g.status : 'active';
  form.deadline.value = g?.deadline || '';
  form.targetHours.value = g?.targetMinutes ? g.targetMinutes / 60 : '';
  form.why.value = g?.why || '';
  form.obstacle.value = g?.obstacle || '';
  form.plan.value = g?.plan || '';
  form.keywords.value = g ? (g.keywords || []).join(', ') : '';
  form.thisWeekOnly.checked = !!g?.weekStart;

  const picks = $('#goalCategories');
  picks.replaceChildren();
  for (const c of state.meta.categories.filter((x) => !NON_GOAL_CATEGORIES.includes(x))) {
    const l = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.value = c;
    box.checked = !!g && g.categories.includes(c);
    l.append(box, document.createTextNode(categoryLabel(c)));
    picks.append(l);
  }

  const read = () => {
    const f = Object.fromEntries(new FormData(form));
    if (!f.title.trim()) throw new Error('Please write the goal.');
    const hours = f.targetHours === '' ? null : Number(f.targetHours);
    return {
      title: f.title, personId: f.personId, type: f.type, status: f.status,
      deadline: f.deadline || null,
      targetMinutes: hours == null ? null : Math.round(hours * 60),
      why: f.why, obstacle: f.obstacle, plan: f.plan,
      categories: [...picks.querySelectorAll('input:checked')].map((x) => x.value),
      keywords: f.keywords,
      weekStart: form.thisWeekOnly.checked ? (g?.weekStart || mondayOf(state.weekDate)) : null,
    };
  };
  const act = (fn, done) => async () => {
    err.textContent = '';
    try { await fn(); d.close(); toast(done); render(); } catch (ex) { err.textContent = ex.message; }
  };
  const left = el('div', 'left');
  if (g) {
    left.append(button('Delete', 'danger', act(async () => {
      if (!confirm(`Delete the goal "${g.title}"?`)) throw new Error('Not deleted.');
      await api('DELETE', `/api/goals/${g.id}`);
    }, 'Goal deleted')));
  }
  $('#goalActions').replaceChildren(
    left,
    button('Cancel', 'ghost', () => d.close()),
    button(g ? 'Save' : 'Add goal', 'primary', act(() => (g ? api('PUT', `/api/goals/${g.id}`, read()) : api('POST', '/api/goals', read())), g ? 'Goal saved' : 'Goal added')),
  );
  d.showModal();
  if (!g) form.title.focus();
}
