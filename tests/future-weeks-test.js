// Checks "Save for future weeks": the change starts at the chosen week and earlier weeks keep the old version.
//   node tests/future-weeks-test.js
const assert = require('assert');
const storage = require('../server/core/storage');
const baseline = require('../server/features/baseline/logic');
const { resolveWeek } = require('../server/features/week/logic');

const data = {
  people: [{ id: 'p1', name: 'A' }],
  terms: [{ id: 't1', type: 'term', start: '2026-01-05', end: '2026-06-28' }],
  classes: [{ id: 'c1', title: 'Piano', personId: 'p1', day: 'tue', start: '16:00', end: '17:00', category: 'other', kind: 'class', note: '', activeFrom: null, activeTo: null, goalId: null }],
  weekChanges: [
    { weekStart: '2026-01-12', changes: [{ type: 'cancel', classId: 'c1' }] },
    { weekStart: '2026-02-02', changes: [{ type: 'override', classId: 'c1', fields: { start: '15:00', end: '16:00' } }] },
  ],
  leaves: [{ id: 'l1', classId: 'c1', date: '2026-01-20' }, { id: 'l2', classId: 'c1', date: '2026-03-11' }],
  goals: [], milestones: [],
};
const mem = { data, version: 1 };
storage.setBackend({
  read: async () => ({ data: JSON.parse(JSON.stringify(mem.data)), version: mem.version }),
  write: async (d) => { mem.data = d; mem.version++; },
});

const timeIn = (weekDate) => storage.transaction(() => resolveWeek(storage.load(), weekDate).events.map((e) => `${e.day} ${e.start} ${e.status}`));

(async () => {
  // Change from the week of 2 Feb: move to Wed 17:00-18:00 (the 2 Feb override of the same event is absorbed).
  await storage.transaction(() => baseline.updateClassFromWeek('c1', '2026-02-04', { day: 'wed', start: '17:00', end: '18:00' }));

  assert.deepStrictEqual(await timeIn('2026-01-06'), ['tue 16:00 normal']);
  assert.deepStrictEqual(await timeIn('2026-01-13'), ['tue 16:00 skipped'], 'a past skip stays');
  assert.deepStrictEqual(await timeIn('2026-01-20'), ['tue 16:00 leave'], 'a past leave stays');
  assert.deepStrictEqual(await timeIn('2026-02-02'), ['wed 17:00 normal'], 'the chosen week uses the new version');
  assert.deepStrictEqual(await timeIn('2026-03-09'), ['wed 17:00 leave'], 'a future leave stays on the event');
  assert.strictEqual(mem.data.classes.length, 2);
  assert.strictEqual(mem.data.classes[0].activeTo, '2026-02-01');
  assert.strictEqual(mem.data.classes[1].activeFrom, '2026-02-02');

  // An event that starts later has nothing in the past, so it is edited in place.
  await storage.transaction(() => baseline.updateClassFromWeek('c1', '2026-03-02', { start: '18:00', end: '19:00' }));
  assert.strictEqual(mem.data.classes.length, 3, 'the Feb version is kept for February');
  assert.deepStrictEqual(await timeIn('2026-02-09'), ['wed 17:00 normal']);
  assert.deepStrictEqual(await timeIn('2026-03-09'), ['wed 18:00 leave']);
  await storage.transaction(() => baseline.updateClassFromWeek('c1', '2026-02-02', { end: '19:30' }));
  assert.strictEqual(mem.data.classes.length, 3, 'no split when the event already starts that week');

  console.log('future-weeks tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
