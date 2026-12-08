// Pieces shared by the Goals and Recommendations views.
import { DAY_SHORT, DAY_LONG, BALANCE } from './constants.js';
import { el, fmtHours, attachTip, api } from './helpers.js';
import { state } from './state.js';
import { setMode } from '../shell.js';

// ---------- shared pieces for Goals and Recommendations ----------

export async function loadInsights() {
  const r = await api('GET', `/api/insights?date=${state.weekDate}&person=${state.person}`);
  state.insights = r;
  return r;
}

export function card(title, ...children) {
  const c = el('section', 'card');
  if (title) c.append(el('h2', '', title));
  c.append(...children.filter(Boolean));
  return c;
}

export function sectionTitle(text, ...right) {
  const t = el('div', 'section-title');
  t.append(el('h2', '', text), el('div', 'spacer'), ...right);
  return t;
}

export const LEVELS = {
  good: { icon: '✓', label: 'Working well' },
  idea: { icon: 'i', label: 'Idea to try' },
  attention: { icon: '!', label: 'Needs attention' },
};

export function findingEl(f, principles) {
  const n = el('div', `finding ${f.level}`);
  const icon = el('span', 'icon', LEVELS[f.level].icon);
  icon.setAttribute('aria-hidden', 'true');
  const t = el('div', 't', f.title);
  t.append(el('span', 'lvl', LEVELS[f.level].label));
  n.append(icon, t, el('div', 'd', f.detail));
  if (f.items.length) {
    const ul = el('ul');
    for (const it of f.items) ul.append(el('li', '', it));
    if (f.items.length > 4) {
      // Long lists stay folded so the page reads calmly.
      const det = el('details', 'table-view');
      det.style.gridColumn = '2';
      det.append(el('summary', '', `Show ${f.items.length} items`), ul);
      n.append(det);
    } else {
      n.append(ul);
    }
  }
  if (f.principles.length) {
    const why = el('div', 'why');
    why.append(document.createTextNode('Why: '));
    for (const pid of f.principles) {
      const p = principles.find((x) => x.id === pid);
      if (!p) continue;
      const a = el('a', '', p.title);
      a.href = `#principle-${pid}`;
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (state.mode !== 'recommendations') { setMode('recommendations'); setTimeout(() => flashPrinciple(pid), 400); } else flashPrinciple(pid);
      });
      why.append(a);
    }
    n.append(why);
  }
  return n;
}

export function flashPrinciple(pid) {
  const target = document.getElementById(`principle-${pid}`);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.add('flash');
  setTimeout(() => target.classList.remove('flash'), 1600);
}

// Stacked bar per day: how the waking day splits into school, classes, study, routines and free time.
// onPick(bucket, day or null) makes the legend and the bars clickable (school and free time have nothing to open).
export function balanceChart(r, onPick) {
  const clickable = (node, key, day) => {
    if (!onPick || ['school', 'free'].includes(key)) return;
    node.classList.add('pick');
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.addEventListener('click', () => onPick(key, day));
    node.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') onPick(key, day); });
  };
  const wrap = el('div');
  const legend = el('div', 'balance-legend');
  for (const b of BALANCE) {
    const item = el('span', 'item');
    const sw = el('span', 'sw');
    sw.style.setProperty('--c', b.color);
    item.append(sw, document.createTextNode(`${b.label} `), el('b', '', fmtHours(r.total[b.key])));
    clickable(item, b.key, null);
    legend.append(item);
  }
  wrap.append(legend);

  const max = Math.max(1, ...r.days.map((d) => (d.balance ? BALANCE.reduce((n, b) => n + d.balance.minutes[b.key], 0) : 0)));
  for (const d of r.days) {
    const row = el('div', 'bal-row');
    row.append(el('span', 'lbl', DAY_SHORT[d.day]));
    const bar = el('div', 'bal-bar');
    if (d.balance) {
      for (const b of BALANCE) {
        const m = d.balance.minutes[b.key];
        if (!m) continue;
        const seg = el('div', 'seg');
        seg.style.setProperty('--c', b.color);
        seg.style.width = `${(m / max) * 100}%`;
        attachTip(seg, `${DAY_LONG[d.day]} · ${b.label}: ${fmtHours(m)}`);
        clickable(seg, b.key, d.day);
        bar.append(seg);
      }
    }
    row.append(bar, el('span', 'free-lbl', d.balance ? `${fmtHours(d.balance.minutes.free)} free` : '—'));
    wrap.append(row);
  }
  const axis = el('div', 'bal-axis');
  axis.append(el('span'), el('span', '', 'Each bar runs from the first activity of the day until bedtime.'), el('span'));
  wrap.append(axis);

  const details = el('details', 'table-view');
  details.append(el('summary', '', 'Show as table'));
  const table = el('table');
  const head = el('tr');
  head.append(el('th', '', 'Day'), ...BALANCE.map((b) => el('th', '', b.label)));
  table.append(head);
  for (const d of r.days) {
    const tr = el('tr');
    tr.append(el('td', '', DAY_LONG[d.day]), ...BALANCE.map((b) => el('td', '', d.balance ? fmtHours(d.balance.minutes[b.key]) : '—')));
    table.append(tr);
  }
  details.append(table);
  wrap.append(details);
  return wrap;
}
