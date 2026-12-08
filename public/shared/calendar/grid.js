// The calendar grid used by Week and Baseline.
import { PX_PER_MIN, SNAP, DAYS, DAY_LONG, ROUTINE_CATEGORIES, isSleep } from '../constants.js';
import { START_MIN, END_MIN, setRange } from '../range.js';
import { el, toMin, toHHMM, snap, clamp, todayISO, fmtDate } from '../helpers.js';
import { state, person } from '../state.js';
import { eventColor, categoryLabel } from '../colors.js';
import { showsPerson } from '../controls.js';
import { drag, startDrag } from './drag.js';
import { readOnly } from '../view-only.js';
import { openEventDialog, openNoteDialog } from './event-dialog.js';

// ---------- the calendar grid (shared by Week and Baseline) ----------

// Overlapping events share the column width. People always keep the same order
// (children first, then parents); each person's own overlaps get extra lanes on their side.
function layoutDay(events) {
  const order = (id) => state.meta.people.findIndex((p) => p.id === id);
  const items = events
    .map((e) => ({ e, s: toMin(e.start), en: toMin(e.end) }))
    .sort((a, b) => a.s - b.s || b.en - a.en);

  // Groups of events that overlap, directly or through each other.
  const groups = [];
  let current = [];
  let groupEnd = -1;
  for (const it of items) {
    if (current.length && it.s >= groupEnd) { groups.push(current); current = []; groupEnd = -1; }
    current.push(it);
    groupEnd = Math.max(groupEnd, it.en);
  }
  if (current.length) groups.push(current);

  for (const g of groups) {
    const people = [...new Set(g.map((it) => it.e.personId))].sort((a, b) => order(a) - order(b));
    let offset = 0;
    for (const pid of people) {
      const lanes = [];
      for (const it of g.filter((x) => x.e.personId === pid)) {
        let c = lanes.findIndex((end) => end <= it.s);
        if (c < 0) { c = lanes.length; lanes.push(it.en); } else lanes[c] = it.en;
        it.col = offset + c;
      }
      offset += lanes.length;
    }
    for (const it of g) it.cols = offset;
  }
  return items;
}

// Returns [calendar, legend].
export function buildCalendar({ mode, events, dates = null, inTerm = null, notes = [], milestones = [] }) {
  const today = todayISO();
  const people = events.filter((e) => showsPerson(e.personId));
  const sleeps = people.filter(isSleep);
  const visible = people.filter((e) => !isSleep(e) && (state.showRoutines || !ROUTINE_CATEGORIES.includes(e.category)));

  const all = [...visible, ...sleeps];
  setRange(
  Math.min(7 * 60, ...all.map((e) => Math.floor(toMin(e.start) / 60) * 60)),
  Math.max(22 * 60 + 30, ...all.map((e) => Math.ceil(toMin(e.end) / 30) * 30)),
);
  const height = (END_MIN - START_MIN) * PX_PER_MIN;

  const cal = el('div', 'calendar');
  cal.append(el('div', 'corner'));
  DAYS.forEach((day, i) => {
    const head = el('div', 'day-head');
    head.dataset.day = day;
    if (day === state.focusDay) head.classList.add('focus');
    head.append(el('div', 'name', DAY_LONG[day]));
    if (dates) {
      head.append(el('div', 'date', fmtDate(dates[i])));
      if (dates[i] === today) head.classList.add('today');
      for (const m of milestones.filter((x) => x.date <= dates[i] && (x.endDate || x.date) >= dates[i])) {
        const chip = el('span', 'milestone', `◆ ${m.title}`);
        chip.title = `${m.title}${m.note ? ` – ${m.note}` : ''}`;
        head.append(chip);
      }
      const text = notes.filter((n) => n.day === day).map((n) => n.text).join('\n');
      if (text) {
        const note = el('span', 'note', text);
        note.title = text;
        head.append(note);
      } else if (!readOnly()) {
        head.append(el('span', 'add-note', '+ note'));
      }
      if (!readOnly()) {
        head.classList.add('clickable');
        head.addEventListener('click', () => openNoteDialog(day, dates[i], text));
      }
    }
    cal.append(head);
  });

  const times = el('div', 'times');
  times.style.height = `${height}px`;
  for (let h = Math.ceil(START_MIN / 60) + (START_MIN % 60 ? 0 : 1); h * 60 < END_MIN; h++) {
    const t = el('span', 't', `${h % 12 || 12}${h < 12 || h === 24 ? 'am' : 'pm'}`);
    t.style.top = `${(h * 60 - START_MIN) * PX_PER_MIN}px`;
    times.append(t);
  }
  cal.append(times);

  DAYS.forEach((day, i) => {
    const col = el('div', 'day-col');
    col.dataset.day = day;
    col.style.height = `${height}px`;
    col.style.backgroundPosition = `0 ${((60 - (START_MIN % 60)) % 60) * PX_PER_MIN}px`;
    if (day === state.focusDay) col.classList.add('focus');
    if (mode === 'week' && !inTerm[i]) {
      col.classList.add('off-term');
      col.append(el('div', 'off-label', 'Not in a term'));
    }

    for (const it of layoutDay(visible.filter((e) => e.day === day))) col.append(eventBlock(it, mode));

    for (const s of sleeps.filter((e) => e.day === day)) {
      const line = el('div', 'bedtime');
      line.style.top = `${(toMin(s.start) - START_MIN) * PX_PER_MIN}px`;
      const who = new Set(sleeps.map((x) => x.personId)).size > 1 ? `${person(s.personId).name} ` : '';
      line.append(el('span', '', `☾ ${who}bed ${s.start}`));
      col.append(line);
    }

    if (dates && dates[i] === today) {
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      if (mins >= START_MIN && mins <= END_MIN) {
        const line = el('div', 'now-line');
        line.style.top = `${(mins - START_MIN) * PX_PER_MIN}px`;
        col.append(line);
      }
    }

    col.addEventListener('click', (ev) => {
      if (ev.target !== col || drag.justEnded || readOnly()) return;
      const start = clamp(snap(START_MIN + ev.offsetY / PX_PER_MIN - SNAP / 2), START_MIN, END_MIN - 30);
      openEventDialog(mode, null, { day, start: toHHMM(start), end: toHHMM(Math.min(start + 60, END_MIN)) });
    });
    cal.append(col);
  });
  return [cal, buildLegend(visible)];
}

// Colour key: each visible person's categories, in their colour family.
function buildLegend(events) {
  const legend = el('div', 'legend');
  for (const p of state.meta.people) {
    const cats = [...new Set(events.filter((e) => e.personId === p.id).map((e) => e.category))]
      .filter((c) => !ROUTINE_CATEGORIES.includes(c));
    if (!cats.length) continue;
    const group = el('div', 'group');
    group.append(el('span', 'who', p.name));
    for (const c of cats.sort()) {
      const item = el('span', 'item');
      const sw = el('span', 'sw');
      sw.style.setProperty('--c', eventColor(p, c));
      item.append(sw, document.createTextNode(categoryLabel(c)));
      group.append(item);
    }
    legend.append(group);
  }
  if (events.some((e) => e.kind === 'class')) {
    const key = el('span', 'item');
    key.append(el('span', 'fixed-key', '★'), document.createTextNode('Fixed class — everything else is flexible'));
    legend.append(key);
  }
  return legend;
}

function eventBlock(it, mode) {
  const e = it.e;
  const p = person(e.personId);
  const b = el('div', 'event');
  b.tabIndex = 0;
  b.style.setProperty('--c', eventColor(p, e.category));
  const top = (it.s - START_MIN) * PX_PER_MIN;
  const h = Math.max((it.en - it.s) * PX_PER_MIN, 18);
  b.style.top = `${top + 1}px`;
  b.style.height = `${h - 3}px`;
  b.style.left = `calc(${(it.col / it.cols) * 100}% + 3px)`;
  b.style.width = `calc(${100 / it.cols}% - 6px)`;
  if (e.category === 'school') b.classList.add('school');
  else if (ROUTINE_CATEGORIES.includes(e.category)) b.classList.add('routine');
  if (h < 36 && e.category !== 'school') b.classList.add('short');
  if (e.status === 'skipped') b.classList.add('skipped');
  if (e.status === 'leave') b.classList.add('leave');

  const title = el('div', 'title', e.title);
  // ★ = fixed class (set time); everything without it is flexible and worth reviewing each week.
  if (e.kind === 'class') {
    const star = el('span', 'fixed', '★');
    star.setAttribute('aria-label', 'Fixed class');
    title.prepend(star);
  }
  const tag = (text, cls = '') => title.append(el('span', `tag ${cls}`.trim(), text));
  if (e.status === 'changed' || e.status === 'added') tag('this week');
  if (e.status === 'skipped') tag('skipped');
  if (e.status === 'leave') tag('leave', 'leave-tag');
  if (e.extendedFor) tag(`+${e.extendedFor.minutes} min`);
  if (mode === 'baseline' && (e.activeFrom || e.activeTo)) {
    tag(e.activeFrom && e.activeTo ? `${fmtDate(e.activeFrom)}–${fmtDate(e.activeTo)}` : e.activeFrom ? `from ${fmtDate(e.activeFrom)}` : `until ${fmtDate(e.activeTo)}`);
  }
  b.append(title, el('div', 'time', `${e.start}–${e.end}`));
  b.title = `${e.title}\n${e.start}–${e.end} · ${p.name} · ${categoryLabel(e.category)}${e.note ? `\n${e.note}` : ''}`
    + `${e.leave ? `\nOn leave${e.leave.reason ? `: ${e.leave.reason}` : ''}` : ''}`
    + `${e.extendedFor ? `\n+${e.extendedFor.minutes} min because ${e.extendedFor.className} was missed` : ''}`;

  if (e.status !== 'skipped') {
    const handle = el('div', 'resize');
    b.append(handle);
    handle.addEventListener('pointerdown', (ev) => startDrag(ev, b, e, mode, 'resize'));
  }
  b.addEventListener('pointerdown', (ev) => {
    if (ev.target.classList.contains('resize')) return;
    startDrag(ev, b, e, mode, 'move');
  });
  b.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') openEventDialog(mode, e); });
  return b;
}
