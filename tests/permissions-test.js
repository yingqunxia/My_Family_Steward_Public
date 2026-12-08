// Checks the per-person document split and the page permissions (no database needed).
// It does not run firestore.rules itself; that needs the Firebase emulator (Java).
//   node tests/permissions-test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const load = (p) => import(pathToFileURL(path.join(__dirname, '..', p)).href);

(async () => {
  const m = await load('public/shared/cloud-data.js');
  const { levelFor } = await load('public/shared/access-model.js');
  const file = path.join(__dirname, '..', 'data', 'schedule.json');
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {
    people: [{ id: 'a' }, { id: 'b' }], terms: [], classes: [{ id: 'c1', personId: 'a' }, { id: 'c2', personId: 'b' }],
    weekChanges: [{ weekStart: '2026-10-19', notes: [{ day: 'mon', text: 'n' }], changes: [{ type: 'cancel', classId: 'c2' }] }],
    goals: [], milestones: [], rules: [], leaves: [], fees: [{ id: 'f1', personId: 'b' }],
  };

  // Deleting a goal that classes are pinned to must not need permission to write the schedule.
  const source = fs.readFileSync(path.join(__dirname, '..', 'server/features/goals/logic.js'), 'utf8');
  assert(!/data\.(classes|weekChanges)/.test(source.slice(source.indexOf('function deleteGoal'))), 'deleteGoal writes the schedule');

  // Nothing is lost: splitting, merging and splitting again gives the same documents and the same number of records.
  const docs = m.split(data);
  const back = m.merge(docs);
  assert.deepStrictEqual(m.changedIds(docs, m.split(back)), []);
  for (const k of ['people', 'terms', 'classes', 'goals', 'milestones', 'rules', 'leaves', 'fees']) {
    assert.strictEqual(back[k].length, (data[k] || []).length, k);
  }
  const count = (d, k) => d.weekChanges.reduce((n, w) => n + (w[k] || []).length, 0);
  for (const k of ['changes', 'notes', 'pending']) assert.strictEqual(count(back, k), count(data, k), `week ${k}`);

  // A member who may only view one person's Week gets that person's documents and no fees, and can change nothing.
  const [first, second] = data.people.map((p) => p.id);
  const kid = { role: 'member', pages: { week: 'view' }, allPeople: false, people: [first] };
  const ids = m.readableIds(kid, data.people);
  assert.ok(ids.includes(`schedule__${first}`));
  assert.ok(!ids.includes(`schedule__${second}`));
  assert.ok(!ids.some((id) => id.startsWith('fees') || id.startsWith('archive')));
  assert.ok(!ids.some((id) => m.canWrite(kid, id)));
  const seen = m.merge(Object.fromEntries(Object.entries(docs).filter(([id]) => ids.includes(id))));
  assert.ok(seen.classes.every((c) => c.personId === first));
  assert.strictEqual(seen.fees.length, 0);

  assert.strictEqual(levelFor({ role: 'member', pages: { week: 'edit' } }, 'terms'), 'view');
  assert.strictEqual(levelFor({ role: 'member', pages: {} }, 'terms'), 'none');
  assert.strictEqual(levelFor({ role: 'member', pages: { week: 'view' } }, 'baseline'), 'view');
  assert.strictEqual(levelFor({ role: 'member', pages: {} }, 'users'), 'none');
  assert.strictEqual(levelFor({ role: 'admin', isSuper: false }, 'families'), 'none');
  console.log('permission tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
