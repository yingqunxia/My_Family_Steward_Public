// ---------- dates (ISO yyyy-mm-dd strings, computed in UTC so time zones never shift a day) ----------

const DAY_MS = 86400000;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const toISO = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (s, n) => toISO(parseISO(s) + n * DAY_MS);
const mondayOf = (s) => toISO(parseISO(s) - ((new Date(parseISO(s)).getUTCDay() + 6) % 7) * DAY_MS);
const isISODate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseISO(s));
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
const isSleepTitle = (t) => /睡觉|sleep|bedtime/i.test(t);
const isHomeworkTitle = (t) => /homework|作业|\bhw\b/i.test(t) && !/review/i.test(t);

function termForDate(terms, date) {
  return terms.find((t) => t.type !== 'holiday' && t.start && t.end && t.start <= date && date <= t.end) || null;
}

// A week change is stored by its Monday, or (for weeks imported before their term had dates)
// by term + week number, which resolves once the term's dates are set.
function weekStartOf(wc, terms) {
  if (wc.weekStart) return wc.weekStart;
  const term = terms.find((t) => t.id === wc.termId);
  if (!term || !term.start || !term.end) return null;
  return wc.week === 'last' ? mondayOf(term.end) : addDays(mondayOf(term.start), (wc.week - 1) * 7);
}

module.exports = { DAY_MS, parseISO, toISO, addDays, mondayOf, isISODate, isTime, toMin, toHHMM, isSleepTitle, isHomeworkTitle, termForDate, weekStartOf };
