// Checks the storage layer without any database: reads, saves only when changed, and re-runs a request on a version clash.
//   node tests/storage-test.js
const assert = require('assert');
const storage = require('../server/core/storage');
const { ConflictError } = require('../server/core/errors');

function memoryBackend(start) {
  const b = { data: start, version: 1, writes: 0, reads: 0, clashNext: 0, last: null };
  b.read = async () => { b.reads++; return { data: JSON.parse(JSON.stringify(b.data)), version: b.version }; };
  b.write = async (data, version, who) => {
    if (b.clashNext > 0) { b.clashNext--; b.version++; throw new ConflictError(); }
    if (version !== b.version) throw new ConflictError();
    b.data = data; b.version++; b.writes++; b.last = who;
  };
  return b;
}

(async () => {
  const b = memoryBackend({ people: [], terms: [], classes: [], baseline: [], events: [] });
  storage.setBackend(b);

  const n = await storage.transaction(() => storage.load().terms.length);
  assert.strictEqual(n, 0);
  assert.strictEqual(b.writes, 0, 'a read-only request must not save');

  await storage.transaction(() => storage.mutate((d) => { d.terms.push({ id: 't1' }); }), 'a@example.com');
  assert.strictEqual(b.writes, 1);
  assert.strictEqual(b.last, 'a@example.com');
  assert.deepStrictEqual(b.data.terms, [{ id: 't1' }]);

  // Another save sneaks in first: the request runs again on the new data and still succeeds.
  b.clashNext = 1;
  let runs = 0;
  await storage.transaction(() => storage.mutate((d) => { runs++; d.terms.push({ id: 't2' }); }));
  assert.strictEqual(runs, 2);
  assert.strictEqual(b.data.terms.length, 2);

  // A request that throws saves nothing.
  const before = b.writes;
  await assert.rejects(storage.transaction(() => storage.mutate(() => { throw new Error('bad'); })), /bad/);
  assert.strictEqual(b.writes, before);

  // Gives up after repeated clashes.
  b.clashNext = 99;
  await assert.rejects(storage.transaction(() => storage.mutate((d) => { d.terms.length = 0; })), ConflictError);
  console.log('storage tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
