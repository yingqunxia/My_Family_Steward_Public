// My Family Steward – browser side. Talks to the local server (server/server.js) through /api/*.
import { $, el } from './shared/helpers.js';
import { state } from './shared/state.js';
import { render, setMode, refreshMeta } from './shell.js';
import { initCloud } from './shared/cloud.js';
import { buildNav } from './shared/nav.js';
import { allowedPages, SUPERADMINS } from './shared/access-model.js';
import { watchDialogs } from './shared/view-only.js';
import { setupBackupLink } from './shared/export-data.js';

// ---------- start ----------

// Keeps the sticky day headers just below the top bar (only shown on phones; 0 height otherwise).
function trackTopbarHeight() {
  const bar = $('.topbar');
  const update = () => document.documentElement.style.setProperty('--topbar', `${bar.offsetHeight}px`);
  new ResizeObserver(update).observe(bar);
  update();
}

async function init() {
  try {
    // Online this signs in and returns who it is; on this computer there is no login and everything is open.
    state.session = (await initCloud()) || { email: SUPERADMINS[0], familyId: 'family-1', role: 'admin', isSuper: true, local: true };
    setupBackupLink($('#backupLink'));
    trackTopbarHeight();
    buildNav(setMode);
    watchDialogs();
    await refreshMeta();
  } catch (err) {
    $('#view').replaceChildren(el('p', 'hint', `Couldn't start: ${err.message}`));
    return;
  }
  const fromHash = () => location.hash.slice(1);
  const allowed = allowedPages(state.session);
  state.mode = allowed.includes(fromHash()) ? fromHash() : allowed[0];
  // Back/forward buttons and typed links change the hash without reloading.
  window.addEventListener('hashchange', () => {
    const m = fromHash();
    if (allowed.includes(m) && m !== state.mode) { state.mode = m; render(); }
  });
  render();
}

init();
