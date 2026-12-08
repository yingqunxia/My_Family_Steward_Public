// View-only pages: nothing that would save is offered. Buttons marked "edit-only" are hidden by nav.css,
// and a record can still be opened to read it, with its fields locked.
import { state } from './state.js';
import { levelFor } from './access-model.js';

export function readOnly(page = state.mode) {
  return levelFor(state.session, page) !== 'edit';
}

// Marks a control as one that changes data.
export function editOnly(node) {
  node.classList.add('edit-only');
  return node;
}

// The milestone dialog also opens from Goals, where edit access to Goals is enough.
function locked(dialog) {
  if (dialog.id === 'sortDialog') return false; // only re-orders what is on screen
  if (dialog.id === 'milestoneDialog' && state.mode === 'goals') return readOnly('goals') && readOnly('milestones');
  return readOnly();
}

export function watchDialogs() {
  for (const dialog of document.querySelectorAll('dialog')) {
    let disabled = [];
    new MutationObserver(() => {
      if (!dialog.open) {
        for (const field of disabled) field.disabled = false;
        disabled = [];
        return;
      }
      if (!locked(dialog)) return;
      disabled = [...dialog.querySelectorAll('input, select, textarea')].filter((field) => !field.disabled);
      for (const field of disabled) field.disabled = true;
      for (const b of dialog.querySelectorAll('.actions button')) {
        if (b.textContent === 'Cancel') b.textContent = 'Close';
        else if (b.textContent !== 'Close') b.hidden = true;
      }
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
}
