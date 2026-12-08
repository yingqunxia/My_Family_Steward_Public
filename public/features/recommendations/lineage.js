// Goal -> milestones -> time this week, with the gaps highlighted, and what could be improved.
import { DAY_LONG } from '../../shared/constants.js';
import { el, button, fmtDate, fmtHours, todayISO } from '../../shared/helpers.js';
import { card } from '../../shared/insights-ui.js';
import { setMode } from '../../shell.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const isOpen = (m, today) => !m.done && (!m.date || (m.endDate || m.date) >= today);
const isLate = (m, today) => !m.done && m.date && (m.endDate || m.date) < today;

// Puts together each goal's milestones and planned time, plus everything that has no goal.
function lineage(r, milestones, today) {
  const mine = milestones.filter((m) => m.personId === r.personId);
  const known = new Set([...r.goals, ...r.otherGoals].map((g) => g.id));
  const stepsOf = (g) => mine.filter((m) => m.goalId === g.id).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const rows = r.goals.map((g) => {
    const steps = stepsOf(g);
    return { goal: g, steps, next: steps.find((m) => isOpen(m, today)), late: steps.filter((m) => isLate(m, today)) };
  });
  return {
    rows,
    // Goals not worked on this week still show their milestones.
    others: r.otherGoals.map((goal) => ({ goal, steps: stepsOf(goal) })).filter((x) => x.steps.length),
    looseSteps: mine.filter((m) => !known.has(m.goalId) && isOpen(m, today)),
    looseMinutes: r.unlinked.reduce((n, u) => n + u.minutes, 0),
  };
}

function cell(title, detail, gap) {
  const c = el('div', `link-cell${gap ? ' gap' : ''}`);
  c.append(el('b', '', title));
  if (detail) c.append(el('small', '', detail));
  return c;
}

// Every milestone of a goal, oldest first. note says what is missing when the cell is a gap.
function stepsCell(steps, today, note) {
  const done = steps.filter((m) => m.done).length;
  const c = cell(steps.length ? `${done} of ${steps.length} done` : 'No milestones', note, !!note);
  for (const m of steps) {
    const late = isLate(m, today);
    const row = el('div', `step${m.done ? ' done' : ''}`);
    row.append(el('span', '', `${m.done ? '✓ ' : ''}${m.title}`),
      el('span', `when${late ? ' late' : ''}`, `${m.date ? fmtDate(m.date, true) : 'No date'}${late ? ' · overdue' : ''}`));
    c.append(row);
  }
  return c;
}

function lineageCard({ rows, others, looseSteps, looseMinutes }) {
  const today = todayISO();
  const c = card('From goals to this week', el('p', 'hint', 'Goal → all its milestones → time planned this week. Orange marks a gap.'));
  const table = el('div', 'link-table');
  table.append(...['Goal', 'Milestones', 'Time this week'].map((h) => el('div', 'link-head', h)));
  for (const { goal, steps, next, late } of rows) {
    const note = !steps.length ? 'Break the goal into steps' : late.length ? `${late.length} overdue` : next ? '' : 'No next step';
    const stepCell = stepsCell(steps, today, note);
    const short = goal.targetMinutes && goal.plannedMinutes < goal.targetMinutes * 0.8;
    const time = !goal.plannedMinutes ? cell('No time planned', '', true)
      : cell(`${fmtHours(goal.plannedMinutes)}${goal.targetMinutes ? ` of ${fmtHours(goal.targetMinutes)}` : ''}`,
        goal.targetMinutes ? plural(goal.days, 'day') : `${plural(goal.days, 'day')} · no weekly target`, short);
    table.append(cell(goal.title, goal.deadline ? `by ${fmtDate(goal.deadline, true)}` : 'Ongoing'), stepCell, time);
  }
  for (const { goal, steps } of others) {
    table.append(cell(goal.title, 'Not active this week'), stepsCell(steps, today, ''), cell('—'));
  }
  if (looseSteps.length || looseMinutes) {
    table.append(
      cell('No goal', 'Not connected to anything', true),
      looseSteps.length ? stepsCell(looseSteps, today, 'Not linked to a goal') : cell('—'),
      looseMinutes ? cell(fmtHours(looseMinutes), 'study with no goal', true) : cell('—'),
    );
  }
  if (!table.children[3]) c.append(el('p', 'hint', 'No active goals this week. Start on the Goals page.'));
  else c.append(table);
  return c;
}

// Most useful first. Each: { title, detail, page } where page is where to act on it.
function opportunities(r, { rows, looseSteps, looseMinutes }) {
  const list = [];
  const add = (title, detail, page) => list.push({ title, detail, page });
  const names = (items) => items.map((x) => `“${x.goal.title}”`).join(', ');

  const late = rows.filter((x) => x.late.length);
  if (late.length) add('Deal with overdue milestones', `${names(late)}: tick them off, or give them a new date.`, 'goals');
  const idle = rows.filter((x) => !x.goal.plannedMinutes);
  if (idle.length) add('Give every goal some time', `${names(idle)} has nothing planned this week.`, 'week');
  const bare = rows.filter((x) => !x.steps.length);
  if (bare.length) add('Break goals into milestones', `${names(bare)}: add two to four checkable steps so the weekly time has a target.`, 'goals');
  if (looseSteps.length) {
    add(`Connect ${plural(looseSteps.length, 'coming milestone')} to a goal`, `${looseSteps.slice(0, 3).map((m) => m.title).join(', ')}${looseSteps.length > 3 ? '…' : ''}. Link each to a goal, or add the goal it belongs to.`, 'milestones');
  }
  const short = rows.filter((x) => x.goal.plannedMinutes && x.goal.targetMinutes && x.goal.plannedMinutes < x.goal.targetMinutes * 0.8);
  if (short.length) add('Top up goals below target', short.map((x) => `“${x.goal.title}” needs ${fmtHours(x.goal.targetMinutes - x.goal.plannedMinutes)} more`).join('; '), 'week');
  const untargeted = rows.filter((x) => !x.goal.targetMinutes);
  if (untargeted.length) add('Set weekly time targets', `Without one it is hard to say whether ${names(untargeted)} gets enough.`, 'goals');
  if (looseMinutes) add(`Decide what ${fmtHours(looseMinutes)} of study is for`, 'Link it to a goal, or turn some of it into free time.', 'goals');

  const days = r.days.filter((d) => d.balance).map((d) => ({ day: d.day, free: d.balance.minutes.free }));
  const full = days.filter((d) => d.free < 30);
  const roomy = days.filter((d) => d.free >= 90).sort((a, b) => b.free - a.free);
  if (full.length) {
    add('Ease the fullest days', `${full.map((d) => DAY_LONG[d.day]).join(', ')} has under 30 minutes free.${roomy.length ? ` Move something to ${roomy.slice(0, 2).map((d) => `${DAY_LONG[d.day]} (${fmtHours(d.free)} free)`).join(' or ')}.` : ''}`, 'week');
  }
  // The "study has no goal" idea is already covered above.
  for (const idea of r.timeUse.ideas.filter((i) => !/has no goal/.test(i.title))) add(idea.title, idea.detail, 'week');
  return list;
}

function opportunityCard(list) {
  const c = card('Optimisation opportunities');
  if (!list.length) c.append(el('p', 'hint', 'No gaps found this week.'));
  list.forEach((o, i) => {
    const row = el('div', 'chance');
    const text = el('div');
    text.append(el('b', '', o.title), el('div', 'hint', o.detail));
    const label = { goals: 'Goals', milestones: 'Milestones', week: 'Week' }[o.page];
    row.append(el('span', 'rank', String(i + 1)), text, button(label, 'small', () => setMode(o.page)));
    c.append(row);
  });
  return c;
}

export function lineageCards(r, milestones) {
  const data = lineage(r, milestones, todayISO());
  return [lineageCard(data), opportunityCard(opportunities(r, data))];
}
