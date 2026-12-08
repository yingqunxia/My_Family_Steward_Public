// The time cards on the Goals page: the daily chart with drill-down, time on each goal, and what could change.
import { DAY_SHORT, DAY_LONG, BALANCE } from '../../shared/constants.js';
import { el, button, fmtHours } from '../../shared/helpers.js';
import { card, balanceChart } from '../../shared/insights-ui.js';

function barRow(name, minutes, max, note, { target = null, muted = false } = {}) {
  const row = el('div', `time-row${muted ? ' muted' : ''}`);
  const track = el('div', 'time-track');
  const fill = el('div', 'time-fill');
  fill.style.width = `${(minutes / max) * 100}%`;
  track.append(fill);
  if (target) {
    const mark = el('div', 'time-target');
    mark.style.left = `${(target / max) * 100}%`;
    mark.title = `Weekly target ${fmtHours(target)}`;
    track.append(mark);
  }
  row.append(el('span', 'time-name', name), track, el('span', 'time-note', note));
  return row;
}

export function goalTimeCard(r) {
  const loose = r.unlinked.reduce((n, u) => n + u.minutes, 0);
  const max = Math.max(60, loose, ...r.goals.flatMap((g) => [g.plannedMinutes, g.targetMinutes || 0]));
  const c = card('Time on each goal this week');
  if (!r.goals.length) c.append(el('p', 'hint', 'No active goals this week.'));
  for (const g of [...r.goals].sort((a, b) => b.plannedMinutes - a.plannedMinutes)) {
    const days = g.days ? ` · ${g.days} day${g.days === 1 ? '' : 's'}` : '';
    const target = g.targetMinutes ? ` of ${fmtHours(g.targetMinutes)}` : '';
    c.append(barRow(g.title, g.plannedMinutes, max, `${fmtHours(g.plannedMinutes)}${target}${days}`, { target: g.targetMinutes }));
  }
  if (loose) c.append(barRow('Study with no goal', loose, max, fmtHours(loose), { muted: true }));
  if (r.goals.some((g) => !g.targetMinutes)) c.append(el('p', 'hint', 'Set a weekly time target (Edit on a goal) to see whether it is getting enough.'));
  return c;
}

// The daily bar chart; clicking a colour opens what is behind it.
export function dayChartCard(r) {
  const detail = el('div', 'drill');
  const open = (bucket, day) => {
    const blocks = r.timeUse.blocks.filter((b) => b.bucket === bucket && (!day || b.day === day));
    const label = BALANCE.find((b) => b.key === bucket).label;
    const total = blocks.reduce((n, b) => n + b.minutes, 0);
    const head = el('div', 'drill-head');
    head.append(el('h3', '', `${label} · ${day ? DAY_LONG[day] : 'whole week'} · ${fmtHours(total)}`), button('Close', 'small ghost', () => detail.replaceChildren()));
    const groups = new Map();
    for (const b of blocks) groups.set(b.title, [...(groups.get(b.title) || []), b]);
    const rows = [...groups].map(([title, list]) => ({ title, list, minutes: list.reduce((n, b) => n + b.minutes, 0) }))
      .sort((x, y) => y.minutes - x.minutes);
    const max = Math.max(1, ...rows.map((x) => x.minutes));
    detail.replaceChildren(head);
    for (const x of rows) {
      const item = el('details', 'drill-item');
      const summary = el('summary');
      summary.append(barRow(x.title, x.minutes, max, `${fmtHours(x.minutes)} · ${x.list.length}×`));
      const flags = [...new Set(x.list.flatMap((b) => b.flags))];
      if (flags.length) summary.append(el('div', 'drill-flag', `Check: ${flags.join(' · ')}`));
      item.append(summary);
      for (const b of x.list) item.append(el('div', 'time-sub', `${DAY_SHORT[b.day]} ${b.start}–${b.end} (${fmtHours(b.minutes)})${b.flags.length ? ` — ${b.flags.join(', ')}` : ''}`));
      detail.append(item);
    }
    if (!rows.length) detail.append(el('p', 'hint', 'Nothing to show.'));
    else detail.append(el('p', 'hint', 'Each activity is counted in full, so overlapping events can add up to more than the chart shows.'));
    detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  return card('This week at a glance',
    el('p', 'hint', 'Click Classes, Study or Routines (in the legend for the week, or on a bar for one day) to see what is inside.'),
    balanceChart(r, open),
    detail);
}

export function ideasCard(r) {
  if (!r.timeUse.ideas.length) return null;
  const c = card('What could change');
  for (const idea of r.timeUse.ideas) {
    const n = el('div', 'time-idea');
    n.append(el('b', '', idea.title), el('div', 'hint', idea.detail));
    c.append(n);
  }
  return c;
}
