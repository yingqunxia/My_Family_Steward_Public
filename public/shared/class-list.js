// The Classes sub-page shared by Fees and Leave: an editable list of class names (Remove, Add, Add from Baseline, Save).
// path is the list's API address, tabs is the page's tab switcher, hint explains where the list is used.
import { $, el, button, toast, api } from './helpers.js';
import { editOnly, readOnly } from './view-only.js';
import { render } from '../shell.js';

// Small two-button switch (for example Records | Classes) shown at the left of a toolbar.
export function subTabs(items, current, onSelect) {
  const wrap = el('div', 'seg');
  for (const [key, label] of items) {
    const b = button(label, key === current ? 'primary' : 'ghost', () => { if (confirmLeave()) onSelect(key); });
    b.setAttribute('aria-pressed', String(key === current));
    wrap.append(b);
  }
  return wrap;
}


// The editor that is on screen (if any), so leaving the page can warn about unsaved changes.
let openEditor = null;

// Asks before leaving the Classes page with changes that were not saved. Returns true if it is fine to leave.
export function confirmLeave() {
  if (!openEditor || !openEditor.list.isConnected || !openEditor.isDirty()) return true;
  if (!window.confirm('You have unsaved changes to the class list. Leave without saving?')) return false;
  openEditor = null;
  return true;
}

export async function renderClassListEditor({ path, tabs, hint }) {
  const saved = await api('GET', path);
  const baseline = await api('GET', '/api/classes');
  const draft = [...saved];
  const clean = () => draft.map((c) => c.trim());
  const sameAsSaved = () => { const c = clean(); return c.length === saved.length && c.every((n, i) => n === saved[i]); };

  $('#toolbar').replaceChildren(tabs, el('div', 'hint', hint));

  const panel = el('div', 'panel');
  const list = el('div', 'fee-class-list');
  const add = el('input');
  add.placeholder = 'Add a class name';
  add.autocomplete = 'off';
  const info = el('div', 'hint');

  // Save and Discard sit right above the list, where the changes are made.
  const save = button('Save', 'primary', async () => {
    try { await api('PUT', path, { classes: clean() }); toast('Class list saved'); render(); } catch (err) { toast(err.message); }
  });
  const undo = button('Discard changes', 'ghost', () => render());
  const tools = el('div', 'table-tools');
  tools.append(info, el('div', 'spacer'), undo, save);

  // Updates the Save button and the note without rebuilding the list (so typing keeps its place).
  const updateState = () => {
    const changed = !sameAsSaved();
    save.disabled = !changed;
    undo.disabled = !changed;
    const names = clean();
    const lower = names.map((n) => n.toLowerCase());
    const notes = [];
    if (changed) notes.push('You have unsaved changes: click Save to keep them.');
    if (names.some((n) => !n)) notes.push('Empty names are dropped when you save.');
    if (lower.some((n, i) => n && lower.indexOf(n) !== i)) notes.push('Duplicate names are merged when you save.');
    info.textContent = notes.join(' ');
    info.classList.toggle('unsaved', changed);
  };
  openEditor = { list, isDirty: () => !sameAsSaved() };

  const refresh = () => {
    list.replaceChildren(...draft.map((c, i) => {
      const row = el('div', 'fee-class-row');
      const name = el('input');
      name.value = c;
      name.autocomplete = 'off';
      name.setAttribute('aria-label', 'Class name');
      name.disabled = readOnly();
      name.addEventListener('input', () => { draft[i] = name.value; updateState(); });
      name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); name.blur(); } });
      row.append(name, editOnly(button('Remove', 'danger', () => { draft.splice(i, 1); refresh(); })));
      return row;
    }));
    if (!draft.length) list.append(el('p', 'hint', 'No classes. Add some below, or use "Add from Baseline".'));
    const missing = [...new Set(baseline.filter((c) => c.kind === 'class').map((c) => c.title))].filter((n) => !clean().includes(n));
    fromBaseline.disabled = !missing.length;
    fromBaseline.textContent = missing.length ? `Add from Baseline (${missing.length})` : 'Add from Baseline';
    fromBaseline.onclick = () => { draft.push(...missing); draft.sort((a, b) => a.localeCompare(b)); refresh(); };
    updateState();
  };
  const addName = () => {
    const name = add.value.trim();
    if (!name || clean().some((c) => c.toLowerCase() === name.toLowerCase())) { add.value = ''; return; }
    draft.push(name);
    draft.sort((a, b) => a.localeCompare(b));
    add.value = '';
    refresh();
  };
  add.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addName(); } });
  const fromBaseline = button('Add from Baseline', 'ghost', () => {});
  const adder = el('div', 'fee-class-add');
  adder.append(add, button('Add', 'ghost', addName), fromBaseline);

  panel.append(editOnly(tools), list, editOnly(adder));
  $('#view').replaceChildren(panel);
  refresh();
}
