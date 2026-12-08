// Controls shared by several views: person picker, week navigation, day tabs, toggles.
import { DAYS, DAY_SHORT } from './constants.js';
import { el, button, addDays, todayISO, fmtRange, setPref } from './helpers.js';
import { state } from './state.js';
import { render } from '../shell.js';

// Calendar: everyone, one person, or any mix. From "Everyone", clicking a name shows just that person;
// after that, clicking names adds or removes them. Removing the last one goes back to everyone.
export function calendarPersonPicker() {
  const wrap = el('div', 'segmented');
  const ids = state.meta.people.map((p) => p.id);
  const save = (sel) => {
    state.calendarPeople = sel.length && sel.length < ids.length ? ids.filter((x) => sel.includes(x)) : 'all';
    setPref('calendarPeople', state.calendarPeople);
    if (Array.isArray(state.calendarPeople) && state.calendarPeople.length === 1) {
      state.person = state.calendarPeople[0];
      setPref('person', state.person);
    }
    render();
  };
  const everyone = button('Everyone', '', () => save([]));
  everyone.setAttribute('aria-pressed', String(state.calendarPeople === 'all'));
  wrap.append(everyone);
  for (const p of state.meta.people) {
    const selected = Array.isArray(state.calendarPeople) && state.calendarPeople.includes(p.id);
    const b = button(p.name, '', () => {
      if (state.calendarPeople === 'all') save([p.id]);
      else save(selected ? state.calendarPeople.filter((x) => x !== p.id) : [...state.calendarPeople, p.id]);
    });
    b.setAttribute('aria-pressed', String(selected));
    b.title = state.calendarPeople === 'all' ? `Show only ${p.name}` : selected ? `Hide ${p.name}` : `Add ${p.name}`;
    const dot = el('span', 'seg-dot');
    dot.style.background = p.color;
    b.prepend(dot);
    wrap.append(b);
  }
  return wrap;
}

export const showsPerson = (personId) => state.calendarPeople === 'all' || state.calendarPeople.includes(personId);
// The person a new event or leave starts with: the first one shown.
export const defaultPerson = () => (state.calendarPeople === 'all' ? state.meta.people[0].id : state.calendarPeople[0]);

// One person at a time (Goals and Recommendations).
export function personPicker() {
  const wrap = el('div', 'segmented');
  for (const p of state.meta.people) {
    const b = button(p.name, '', () => { state.person = p.id; setPref('person', p.id); render(); });
    b.setAttribute('aria-pressed', String(state.person === p.id));
    wrap.append(b);
  }
  return wrap;
}

export function weekNav(info) {
  const label = el('div', 'week-label', info.term ? `${info.term.name} · Week ${info.weekNumber}` : 'School holidays');
  label.append(el('small', '', fmtRange(info.dates[0], info.dates[6])));
  const prev = button('‹', '', () => { state.weekDate = addDays(info.weekStart, -7); render(); });
  const next = button('›', '', () => { state.weekDate = addDays(info.weekStart, 7); render(); });
  prev.setAttribute('aria-label', 'Previous week');
  next.setAttribute('aria-label', 'Next week');
  return [
    prev,
    button('Today', '', () => { state.weekDate = todayISO(); state.focusDay = DAYS[(new Date().getDay() + 6) % 7]; render(); }),
    next,
    label,
  ];
}

function checkboxToggle(label, checked, onChange, title) {
  const t = el('label', 'toggle');
  const box = el('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.addEventListener('change', () => onChange(box.checked));
  t.append(box, document.createTextNode(label));
  if (title) t.title = title;
  return t;
}

export function dayTabs(dates) {
  const wrap = el('div', 'day-tabs');
  DAYS.forEach((d, i) => {
    const b = button(dates ? `${DAY_SHORT[d]} ${Number(dates[i].slice(8))}` : DAY_SHORT[d], '', () => {
      state.focusDay = d;
      render();
    });
    b.setAttribute('aria-pressed', String(state.focusDay === d));
    wrap.append(b);
  });
  return wrap;
}

export function calendarToggles(skippedCount) {
  const out = [checkboxToggle('Meals & travel', state.showRoutines, (v) => { state.showRoutines = v; setPref('showRoutines', v); render(); },
    'Show meals, travel, bath and other routines')];
  if (skippedCount) {
    out.push(checkboxToggle(`Skipped (${skippedCount})`, state.showSkipped, (v) => { state.showSkipped = v; setPref('showSkipped', v); render(); },
      'Baseline events removed for this week only'));
  }
  return out;
}
