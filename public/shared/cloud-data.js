// Online, one family's data is split into documents named <section>__<personId> (or <section>__family for what belongs
// to everyone), so firestore.rules can allow or refuse each one by page and by person. split() and merge() convert
// between those documents and the single data object the feature code works on. No Firebase in here: it is unit tested.

// Which pages let a member read / change each section. firestore.rules repeats this table: change both together.
export const SECTIONS = {
  schedule: { read: ['week', 'goals', 'recommendations', 'leave'], write: ['week', 'leave'] },
  goals: { read: ['goals', 'milestones', 'week', 'recommendations'], write: ['goals'] },
  milestones: { read: ['milestones', 'week', 'goals', 'recommendations'], write: ['milestones', 'goals'] },
  rules: { read: ['recommendations'], write: ['recommendations'] },
  leave: { read: ['leave', 'week', 'recommendations'], write: ['leave', 'week'] },
  fees: { read: ['fees'], write: ['fees'] },
};
const LISTS = { goals: 'goals', milestones: 'milestones', rules: 'rules', leave: 'leaves', fees: 'fees' };
const SETTINGS = { leave: ['leaveClasses', 'leaveSort'], fees: ['feeClasses', 'feeSort'] };
const SHARED_KEYS = ['version', 'schemaVersion', 'importedAt', 'people', 'terms'];
const KNOWN = [...SHARED_KEYS, 'classes', 'weekChanges', 'visiblePeople', ...Object.values(LISTS), ...Object.values(SETTINGS).flat()];
export const SHARED = 'shared__family';
const ARCHIVE = 'archive__family'; // imported data no page uses; admins only

const DAY_MS = 86400000;
// Weeks imported from Excel are placed by term + week number; give them a date so the parts can be matched again.
function weekStartOf(wc, terms) {
  if (wc.weekStart) return wc.weekStart;
  const t = (terms || []).find((x) => x.id === wc.termId);
  if (!t || !t.start) return null;
  const d = new Date(`${t.start}T00:00:00Z`);
  const monday = d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS;
  return new Date(monday + (wc.week - 1) * 7 * DAY_MS).toISOString().slice(0, 10);
}

export function split(data) {
  const docs = {};
  const known = new Set((data.people || []).map((p) => p.id));
  const owner = (personId) => (known.has(personId) ? personId : 'family');
  const doc = (section, who) => (docs[`${section}__${who}`] ||= {});
  const push = (section, who, key, item) => (doc(section, who)[key] ||= []).push(item);

  docs[SHARED] = Object.fromEntries(SHARED_KEYS.filter((k) => k in data).map((k) => [k, data[k]]));
  const rest = Object.keys(data).filter((k) => !KNOWN.includes(k));
  if (rest.length) docs[ARCHIVE] = Object.fromEntries(rest.map((k) => [k, data[k]]));

  const classOwner = {};
  for (const c of data.classes || []) { classOwner[c.id] = owner(c.personId); push('schedule', classOwner[c.id], 'classes', c); }

  // In date order, so the same data always gives the same documents.
  const weeks = (data.weekChanges || []).map((wc) => [weekStartOf(wc, data.terms), wc])
    .filter(([start]) => start) // without one it belongs to no week, so no page ever shows it
    .sort((x, y) => x[0].localeCompare(y[0]));
  for (const [weekStart, wc] of weeks) {
    const parts = {};
    const part = (who) => (parts[who] ||= { weekStart, changes: [], pending: [], notes: [] });
    for (const ch of wc.changes || []) part(ch.type === 'add' ? owner(ch.event.personId) : classOwner[ch.classId] || 'family').changes.push(ch);
    for (const p of wc.pending || []) part(owner(p.personId)).pending.push(p);
    if (wc.notes && wc.notes.length) part('family').notes.push(...wc.notes);
    for (const [who, value] of Object.entries(parts)) push('schedule', who, 'weeks', value);
  }

  for (const [section, key] of Object.entries(LISTS)) for (const item of data[key] || []) push(section, owner(item.personId), key, item);
  for (const [section, keys] of Object.entries(SETTINGS)) {
    for (const k of keys) if (data[k] && data[k].length) doc(section, 'family')[k] = data[k];
  }
  return docs;
}

// Every list is always present, even when empty or not readable, so the storage defaults never invent starting data.
export function merge(docs) {
  const data = { people: [], terms: [], ...docs[ARCHIVE], ...docs[SHARED], classes: [], weekChanges: [] };
  for (const key of [...Object.values(LISTS), ...Object.values(SETTINGS).flat()]) data[key] = [];
  const order = data.people.map((p) => p.id).concat('family');
  const weeks = new Map();
  const ids = Object.keys(docs).sort((a, b) => order.indexOf(a.split('__')[1]) - order.indexOf(b.split('__')[1]));
  for (const id of ids) {
    const section = id.split('__')[0];
    const value = docs[id];
    data.classes.push(...(value.classes || []));
    for (const key of [LISTS[section], ...(SETTINGS[section] || [])]) if (key && value[key]) data[key].push(...value[key]);
    for (const w of value.weeks || []) {
      if (!weeks.has(w.weekStart)) weeks.set(w.weekStart, { weekStart: w.weekStart, notes: [], changes: [], pending: [] });
      const into = weeks.get(w.weekStart);
      for (const k of ['notes', 'changes', 'pending']) into[k].push(...(w[k] || []));
    }
  }
  data.weekChanges = [...weeks.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  data.milestones.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  return data;
}

// user: { role, pages, allPeople, people }
const hasPage = (user, pages, levels) => pages.some((p) => levels.includes(user.pages?.[p]));
const seesPerson = (user, who) => who === 'family' || user.allPeople || (user.people || []).includes(who);

export function canRead(user, id) {
  const [section, who] = id.split('__');
  if (user.role === 'admin' || section === 'shared') return true;
  return !!SECTIONS[section] && seesPerson(user, who) && hasPage(user, SECTIONS[section].read, ['view', 'edit']);
}

export function canWrite(user, id) {
  const [section, who] = id.split('__');
  if (user.role === 'admin') return true;
  return !!SECTIONS[section] && seesPerson(user, who) && hasPage(user, SECTIONS[section].write, ['edit']);
}

// The documents this user should fetch, given the family's people.
export function readableIds(user, people) {
  const all = [SHARED, ARCHIVE];
  for (const section of Object.keys(SECTIONS)) for (const who of [...people.map((p) => p.id), 'family']) all.push(`${section}__${who}`);
  return all.filter((id) => canRead(user, id));
}

// Documents that differ between two split() results.
export function changedIds(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((id) => JSON.stringify(before[id] || {}) !== JSON.stringify(after[id] || {}));
}
