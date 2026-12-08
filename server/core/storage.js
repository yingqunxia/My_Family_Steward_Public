// All reads and writes of the schedule data go through here (load, mutate, transaction).
// Features never touch files or a database directly. The backend is data/schedule.json locally and Firestore (in the
// browser) when deployed, both behind read() and write(data, version, who).
//
// Each API request runs inside transaction(): the data is read once, the (synchronous) logic works on that copy,
// and it is written back only if something changed. If someone else saved in between, the request is run again.
const { AsyncLocalStorage } = require('async_hooks');
const crypto = require('crypto');
const { DEFAULT_RULES, SEED_GOALS, LEAVE_RULE } = require('./constants');
const { baselineClassNames } = require('./class-list');
const { ConflictError } = require('./errors');

let backend = null; // set by setBackend(); locally it defaults to the JSON file
const requestData = new AsyncLocalStorage();
const MAX_ATTEMPTS = 4;

// The browser build and the tests plug in their own backend.
const setBackend = (b) => { backend = b; };
const getBackend = () => backend || (backend = require('./storage-file'));

// ---------- defaults ----------

function applyDefaults(data) {
  // Fill in sections added after the first import, so older files keep working.
  if (!data.rules) data.rules = DEFAULT_RULES.map((r) => ({ ...r, personId: data.people?.[0]?.id }));
  if (!data.goals) {
    data.goals = SEED_GOALS.map((g, i) => ({
      id: `g${i + 1}`, personId: data.people?.[0]?.id, status: 'active', weekStart: null,
      targetMinutes: null, obstacle: '', plan: '', ...g,
    }));
  }
  if (!data.leaves) {
    data.leaves = [];
    if (!data.rules.some((r) => r.check === LEAVE_RULE.check)) data.rules.push({ ...LEAVE_RULE, personId: data.people?.[0]?.id });
  }
  for (const t of data.terms) t.type ||= 'term';
  if (!data.fees) data.fees = [];
  for (const f of data.fees) f.amountConfirmed ??= false; // fees made before this field existed
  if (!data.leaveSort) data.leaveSort = []; // saved sort order of the Leave records table
  if (!data.feeSort) data.feeSort = []; // saved sort order of the Fees table: [{ key, dir }]
  // Classes that can have fees / leave records; each starts as every Baseline class and is then edited on its own page.
  if (!data.feeClasses) data.feeClasses = baselineClassNames(data);
  if (!data.leaveClasses) data.leaveClasses = baselineClassNames(data);
  return data;
}

// ---------- access ----------

// The data for the current request (or, in scripts, straight from the local file).
function load() {
  const state = requestData.getStore();
  if (state) return state.data;
  if (!getBackend().readSync) throw new Error('load() was called outside a request.');
  return applyDefaults(getBackend().readSync().data);
}

// Applies a change to the data and returns whatever the change returns. It is saved when the request ends.
function mutate(fn) {
  const state = requestData.getStore();
  if (state) {
    const result = fn(state.data);
    state.dirty = true;
    return result;
  }
  if (!getBackend().writeSync) throw new Error('mutate() was called outside a request.');
  const data = applyDefaults(getBackend().readSync().data);
  const result = fn(data);
  getBackend().writeSync(data);
  return result;
}

// Runs fn (which uses load/mutate) on a fresh copy of the data and saves the result if it changed.
// `who` is the signed-in email, recorded with the save.
async function transaction(fn, who) {
  for (let attempt = 1; ; attempt++) {
    const { data, version } = await getBackend().read();
    const state = { data: applyDefaults(data), dirty: false };
    const result = await requestData.run(state, fn);
    if (!state.dirty) return result;
    try {
      await getBackend().write(state.data, version, who);
      return result;
    } catch (err) {
      if (!(err instanceof ConflictError) || attempt >= MAX_ATTEMPTS) throw err;
    }
  }
}

const newId = (prefix) => `${prefix}${crypto.randomBytes(4).toString('hex')}`;

module.exports = { load, mutate, transaction, newId, setBackend };
