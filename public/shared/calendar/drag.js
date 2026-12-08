// Drag an event to move it, or its bottom edge to resize it.
import { PX_PER_MIN, SNAP, DAY_LONG } from '../constants.js';
import { START_MIN, END_MIN } from '../range.js';
import { $, toMin, toHHMM, snap, clamp, toast, api } from '../helpers.js';
import { state } from '../state.js';
import { openEventDialog } from './event-dialog.js';
import { render } from '../../shell.js';
import { readOnly } from '../view-only.js';

// ---------- drag to move / resize ----------

export const drag = { justEnded: false };

export function startDrag(ev, block, e, mode, kind) {
  if (ev.button !== 0) return;
  ev.stopPropagation();
  // On touch screens, tapping opens the editor; dragging would fight with scrolling.
  const canDrag = ev.pointerType !== 'touch' && e.status !== 'skipped' && !readOnly();
  const startX = ev.clientX;
  const startY = ev.clientY;
  const s0 = toMin(e.start);
  const en0 = toMin(e.end);
  const cols = [...document.querySelectorAll('.day-col')].filter((c) => c.offsetParent !== null);
  let moved = false;
  const result = { day: e.day, s: s0, en: en0 };

  const onMove = (mv) => {
    if (!canDrag) return;
    const dx = mv.clientX - startX;
    const dy = mv.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { moved = true; block.classList.add('dragging'); }
    const dMin = snap(dy / PX_PER_MIN);
    if (kind === 'resize') {
      result.en = clamp(en0 + dMin, s0 + SNAP, END_MIN);
      block.style.height = `${(result.en - s0) * PX_PER_MIN - 3}px`;
    } else {
      const d = en0 - s0;
      result.s = clamp(s0 + dMin, START_MIN, END_MIN - d);
      result.en = result.s + d;
      const target = cols.find((c) => { const r = c.getBoundingClientRect(); return mv.clientX >= r.left && mv.clientX < r.right; });
      if (target && target !== block.parentElement) {
        target.append(block);
        block.style.left = '3px';
        block.style.width = 'calc(100% - 6px)';
      }
      if (target) result.day = target.dataset.day;
      block.style.top = `${(result.s - START_MIN) * PX_PER_MIN + 1}px`;
    }
    block.querySelector('.time').textContent = `${toHHMM(result.s)}–${toHHMM(result.en)}`;
  };

  const onUp = async () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (!moved) { openEventDialog(mode, e); return; }
    drag.justEnded = true;
    setTimeout(() => { drag.justEnded = false; }, 0);
    const fields = { day: result.day, start: toHHMM(result.s), end: toHHMM(result.en) };
    if (fields.day === e.day && fields.start === e.start && fields.end === e.end) { render(); return; }
    try {
      await saveDrag(mode, e, fields);
    } catch (err) {
      toast(err.message);
    }
    render();
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

async function saveDrag(mode, e, fields) {
  const what = `${e.title}: ${DAY_LONG[fields.day]} ${fields.start}–${fields.end}`;
  if (mode === 'baseline') {
    await api('PUT', `/api/classes/${e.id}`, fields);
    toast(`Baseline updated – ${what}`);
  } else if (e.origin === 'week') {
    await api('PUT', `/api/weeks/${state.week.weekStart}/events/${e.id}`, fields);
    toast(`Updated – ${what}`);
  } else {
    const scope = await askScope(`${e.title} → ${DAY_LONG[fields.day]} ${fields.start}–${fields.end}`);
    if (scope === 'week') {
      await api('PUT', `/api/weeks/${state.week.weekStart}/events/${e.id}`, fields);
      toast(`Changed for this week only – ${what}`);
    } else if (scope === 'all') {
      await saveFutureWeeks(e, fields);
      toast(`Changed for future weeks – ${what}`);
    }
  }
}

function askScope(hint) {
  const d = $('#scopeDialog');
  $('#scopeHint').textContent = hint;
  d.returnValue = 'cancel';
  d.showModal();
  return new Promise((resolve) => d.addEventListener('close', () => resolve(d.returnValue), { once: true }));
}

// Changes the baseline from this week onward; earlier weeks keep the old version.
export async function saveFutureWeeks(e, fields) {
  await api('PUT', `/api/classes/${e.classId || e.id}/from-week/${state.week.weekStart}`, fields);
}
