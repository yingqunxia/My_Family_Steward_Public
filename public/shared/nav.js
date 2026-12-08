// Draws the left panel from the pages this user may open. The panel can be hidden, and Admin folds open or closed.
import { $, el, button, pref, setPref } from './helpers.js';
import { state } from './state.js';
import { PAGES, levelFor } from './access-model.js';

const isPhone = () => window.matchMedia('(max-width: 760px)').matches;
const isShown = () => (isPhone() ? document.body.classList.contains('nav-open') : !document.body.classList.contains('nav-hidden'));

// On phones the panel slides over the page; on wider screens it is hidden or shown, and remembered.
function show(shown) {
  if (isPhone()) document.body.classList.toggle('nav-open', shown);
  else {
    document.body.classList.toggle('nav-hidden', !shown);
    setPref('navHidden', !shown);
  }
  $('#menuButton').setAttribute('aria-expanded', String(shown));
}

export function buildNav(go) {
  const allowed = (p) => levelFor(state.session, p.id) !== 'none';
  const pageButton = (page, className) => {
    const b = button(page.label, className, () => { if (isPhone()) show(false); go(page.id); });
    b.dataset.mode = page.id;
    return b;
  };
  const items = [];
  for (const page of PAGES.filter((p) => !p.parent)) {
    const children = PAGES.filter((c) => c.parent === page.id && !c.hidden && allowed(c));
    if (!page.group) {
      if (allowed(page)) items.push(pageButton(page, 'tab'), ...children.map((c) => pageButton(c, 'tab child')));
      continue;
    }
    if (!children.length) continue;
    const folder = el('div', 'nav-folder');
    folder.append(...children.map((c) => pageButton(c, 'tab child')));
    const head = button(page.label, 'tab folder', () => open(folder.hidden));
    const open = (isOpen) => {
      folder.hidden = !isOpen;
      head.setAttribute('aria-expanded', String(isOpen));
      setPref(`open.${page.id}`, isOpen);
    };
    // Starts open when the page in the address is inside it.
    open(children.some((c) => `#${c.id}` === location.hash) || pref(`open.${page.id}`, false));
    items.push(head, folder);
  }
  $('#nav').replaceChildren(...(items.length ? items : [el('p', 'hint', 'No pages yet.')]));

  document.body.classList.toggle('nav-hidden', pref('navHidden', false));
  $('#menuButton').setAttribute('aria-expanded', String(isShown()));
  $('#menuButton').onclick = () => show(!isShown());
  $('#hideNav').onclick = () => show(false);
  $('#scrim').onclick = () => show(false);
}
