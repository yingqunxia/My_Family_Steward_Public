// Checks that the in-browser API (public/server-bundle.js) answers exactly like the local Express server.
// Uses a copy of the made-up sample family. No database or network needed.
//   node tests/browser-bundle-test.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-test-'));
const dataFile = path.join(tmp, 'schedule.json');
const seed = fs.readFileSync(path.join(__dirname, '..', 'sample', 'schedule.json'), 'utf8');
fs.writeFileSync(dataFile, seed);
process.env.SCHEDULE_DATA_FILE = dataFile;

(async () => {
  await require('../scripts/build-browser');
  const bundlePath = path.join(tmp, 'bundle.mjs');
  fs.copyFileSync(path.join(__dirname, '..', 'public', 'server-bundle.js'), bundlePath);
  const browser = (await import(require('url').pathToFileURL(bundlePath).href)).default;

  // The browser side keeps its data in memory; the Express side uses the file.
  let stored = { data: JSON.parse(seed), version: 1 };
  browser.setBackend({
    read: async () => ({ data: JSON.parse(JSON.stringify(stored.data)), version: stored.version }),
    write: async (data, version) => { assert.strictEqual(version, stored.version); stored = { data, version: version + 1 }; },
  });

  const server = require('../server/app').createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const gets = ['/api/meta', '/api/classes', '/api/week?date=2026-10-19', '/api/week?date=2027-02-01', '/api/terms',
    '/api/goals', '/api/leaves', '/api/milestones', '/api/fees', '/api/fee-classes', '/api/insights?date=2026-10-19&person=child1'];
  let compared = 0;
  for (const url of gets) {
    const res = await fetch(base + url);
    if (!res.ok) continue; // not every endpoint exists for every data set
    assert.deepStrictEqual(await browser.request('GET', url), await res.json(), url);
    compared++;
  }
  assert.ok(compared >= 3, 'compared too few endpoints');

  // A write: same result on both sides, and the browser side saved (version went up).
  const body = { id: 'zz', type: 'holiday', name: 'Test holiday', start: '2031-01-01', end: '2031-01-05' };
  const post = await fetch(base + '/api/terms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (post.ok) {
    const before = stored.version;
    const noId = ({ id, ...rest }) => rest; // ids are random
    assert.deepStrictEqual(noId(await browser.request('POST', '/api/terms', body, { email: 'a@b.c' })), noId(await post.json()));
    assert.strictEqual(stored.version, before + 1);
  }
  // A mistake comes back as a readable error.
  await assert.rejects(browser.request('POST', '/api/terms', { name: '' }), /./);
  await assert.rejects(browser.request('GET', '/api/nope'), /No such page/);

  server.close();
  console.log(`browser bundle tests passed (${compared} endpoints compared)`);
})().catch((e) => { console.error(e); process.exit(1); });
