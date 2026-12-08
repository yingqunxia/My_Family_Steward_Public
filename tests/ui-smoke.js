// Opens every tab in headless Chrome/Edge and reports page errors and empty views.
//   node tests/ui-smoke.js [http://localhost:3000]
// Needs the server running. Uses the Chrome DevTools protocol over a pipe-less websocket (Node 22+ has WebSocket built in).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const base = process.argv[2] || 'http://localhost:3000';
const TABS = ['goals', 'week', 'baseline', 'terms', 'milestones', 'recommendations', 'leave', 'fees', 'families', 'users'];
const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const browser = candidates.find((p) => fs.existsSync(p));
if (!browser) { console.error('No Chrome or Edge found.'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-smoke-'));
  const port = 9300 + Math.floor(Math.random() * 100);
  const proc = spawn(browser, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
  let problems = 0;
  try {
    let targets;
    for (let i = 0; i < 50; i++) {
      try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); }
    }
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    let id = 0;
    const pending = new Map();
    const errors = [];
    ws.addEventListener('message', (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
    });
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');

    for (const tab of TABS) {
      errors.length = 0;
      await send('Page.navigate', { url: `${base}/#${tab}` });
      // wait until this tab's view has been drawn (the tab is selected and the page has stopped changing)
      let last = '';
      let stable = 0;
      for (let i = 0; i < 60; i++) {
        await sleep(250);
        const s = await send('Runtime.evaluate', { expression: '(document.querySelector(".tab[aria-selected=true]") || {}).dataset?.mode + "|" + document.querySelector("#view").innerHTML.length', returnByValue: true });
        const cur = s.result.result.value;
        stable = cur === last ? stable + 1 : 0;
        if (cur.startsWith(tab + '|') && stable >= 3 && !cur.endsWith('|0')) break;
        last = cur;
      }
      const r = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({ text: (document.querySelector("#view") || {}).innerText || "", blocks: document.querySelectorAll("#view *").length })',
        returnByValue: true,
      });
      const view = JSON.parse(r.result.result.value);
      const errors404 = errors.filter((e) => !/favicon/.test(e));
      const ok = view.blocks > 1 && !/Couldn't load|Couldn't reach/.test(view.text) && !errors404.length;
      if (!ok) problems++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${tab}: ${view.blocks} elements | ${view.text.slice(0, 70).replace(/\s+/g, ' ')}${errors404.length ? ' | ERRORS: ' + errors404.slice(0, 3).join(' || ') : ''}`);
    }
    // a screenshot of the week view, for a quick look
    await send('Page.navigate', { url: `${base}/#week` });
    await send('Page.reload', {});
    await sleep(1500);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const out = path.join(os.tmpdir(), 'ui-smoke-week.png');
    fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
    console.log('screenshot:', out);
    ws.close();
  } finally {
    proc.kill();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
  process.exit(problems ? 1 : 0);
})();
