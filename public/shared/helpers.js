// Small DOM, date and network helpers used everywhere.
import { SNAP, MONTHS } from './constants.js';
import { isCloud, cloudRequest } from './cloud.js';

export const $ = (sel, root = document) => root.querySelector(sel);

// ---------- small helpers ----------

export function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

export function button(label, className, onClick) {
  const b = el('button', className, label);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
export const snap = (mins) => Math.round(mins / SNAP) * SNAP;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const fmtHours = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`);

const DAY_MS = 86400000;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const toISO = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (s, n) => toISO(parseISO(s) + n * DAY_MS);
export const mondayOf = (s) => toISO(parseISO(s) - ((new Date(parseISO(s)).getUTCDay() + 6) % 7) * DAY_MS);
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / DAY_MS);
export function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
export function fmtDate(s, withYear = false) {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}
export function fmtRange(a, b) {
  if (!b || a === b) return fmtDate(a, true);
  const [ya, ma] = a.split('-');
  const [yb, mb] = b.split('-');
  if (ya === yb && ma === mb) return `${Number(a.slice(8))} – ${fmtDate(b, true)}`;
  if (ya === yb) return `${fmtDate(a)} – ${fmtDate(b, true)}`;
  return `${fmtDate(a, true)} – ${fmtDate(b, true)}`;
}
export const inDaysText = (n) => (n < 0 ? `${-n} days ago` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

export function pref(key, fallback) {
  try { const v = localStorage.getItem(`schedule.${key}`); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
export function setPref(key, value) {
  try { localStorage.setItem(`schedule.${key}`, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

// A small hover tooltip for chart marks.
export function attachTip(node, text) {
  const tip = $('#chartTip');
  node.addEventListener('mouseenter', () => { tip.textContent = text; tip.classList.add('show'); });
  node.addEventListener('mousemove', (ev) => {
    const x = Math.min(ev.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = `${x}px`;
    tip.style.top = `${ev.clientY + 14}px`;
  });
  node.addEventListener('mouseleave', () => tip.classList.remove('show'));
}

export async function api(method, url, body) {
  if (isCloud()) return cloudRequest(method, url, body); // deployed: the API runs in the browser (shared/cloud.js)
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}
