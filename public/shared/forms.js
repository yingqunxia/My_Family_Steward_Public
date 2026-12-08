// Small aligned form and table builders for the admin pages (see .form-grid in nav.css).
import { el } from './helpers.js';

export const field = (label, control) => {
  const l = el('label', 'field');
  l.append(el('span', '', label), control);
  return l;
};
export const input = (type, value = '') => {
  const i = el('input');
  i.type = type;
  i.value = value;
  return i;
};
export const select = (options, value) => {
  const s = el('select');
  for (const [v, text] of options) s.append(new Option(text, v, false, v === value));
  return s;
};
export const check = (label, checked) => {
  const l = el('label', 'check');
  const box = input('checkbox');
  box.checked = checked;
  l.append(box, document.createTextNode(label));
  return [l, box];
};

// rows: [{ cells: [text or node], onClick? }]
export function table(headings, rows, className = '') {
  const wrap = el('div', 'table-wrap');
  const t = el('table', `data-table ${className}`);
  const head = el('tr');
  head.append(...headings.map((h) => el('th', '', h)));
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  for (const { cells, onClick } of rows) {
    const tr = el('tr');
    for (const c of cells) {
      const td = el('td');
      td.append(c);
      tr.append(td);
    }
    if (onClick) {
      tr.tabIndex = 0;
      tr.addEventListener('click', onClick);
      tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') onClick(); });
    }
    body.append(tr);
  }
  t.append(thead, body);
  wrap.append(t);
  return wrap;
}
