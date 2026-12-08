// Families (superadmin only): add, rename or remove a family and choose its admin.
import { $, el, button, toast } from '../../shared/helpers.js';
import { state } from '../../shared/state.js';
import { card } from '../../shared/insights-ui.js';
import { directory, isEmail } from '../../shared/directory.js';
import { field, input, table } from '../../shared/forms.js';
import { render } from '../../shell.js';

let editing = null; // id of the family being edited

function familyForm(dir, family) {
  // The signed-in superadmin's own details are changed on the Users page.
  const current = family?.users.find((u) => u.role === 'admin' && u.email !== state.session.email) || null;
  const person = family?.people.find((p) => p.id === current?.personId) || null;
  const box = card(family ? `Edit ${family.name}` : 'Add a family');
  const name = input('text', family?.name || '');
  const adminName = input('text', person?.name || '');
  const email = input('email', current?.email || '');
  const grid = el('div', 'form-grid');
  grid.append(field('Family name', name));
  if (!family?.own) grid.append(field('Family admin’s name', adminName), field('Family admin’s email', email));
  const error = el('p', 'form-error');
  const submit = button(family ? 'Save' : 'Add family', 'primary', async () => {
    const title = name.value.trim();
    const who = adminName.value.trim();
    const address = email.value.trim().toLowerCase();
    if (!title || (!family?.own && (!who || !isEmail(address)))) { error.textContent = 'Enter the family name, and the admin’s name and email.'; return; }
    submit.disabled = true;
    try {
      if (family) {
        const admin = family.own ? null : { oldEmail: current?.email || null, email: address, name: who, personId: person?.id || null };
        await dir.updateFamily(family.id, { name: title, admin });
      } else await dir.createFamily(title, who, address);
      editing = null;
      toast(family ? 'Family saved' : 'Family added. Next: add its users.');
      render();
    } catch (err) { error.textContent = err.message; submit.disabled = false; }
  });
  const actions = el('div', 'form-actions');
  if (family) actions.append(button('Cancel', 'ghost', () => { editing = null; render(); }));
  actions.append(submit);
  box.append(grid);
  if (!family?.own) box.append(el('p', 'hint', 'The email must be a Google account (Gmail, or any address registered with Google): it is how they sign in.'));
  box.append(error, actions);
  return box;
}

export async function renderFamilies() {
  const dir = directory();
  const families = await dir.listFamilies();
  $('#toolbar').replaceChildren(el('div', 'hint', state.session.local
    ? 'Step 1: set up families, then their users. Preview: changes here stay in this browser and change nothing online.'
    : 'Step 1: set up families, then their users. Each family has its own separate data.'));

  const main = el('div', 'main');
  main.append(familyForm(dir, families.find((f) => f.id === editing)));

  const rows = families.map((f) => {
    const actions = el('div', 'row-actions');
    actions.append(button('Edit', 'small', () => { editing = f.id; render(); }));
    if (!f.own) {
      actions.append(button('Delete', 'small danger', async () => {
        if (!confirm(`Delete ${f.name}? Its ${f.users.length} user(s) with an email lose access.`)) return;
        try { await dir.deleteFamily(f.id); editing = null; toast('Family deleted'); render(); } catch (err) { toast(err.message); }
      }));
    }
    const admins = f.users.filter((u) => u.role === 'admin').map((u) => {
      const name = f.people.find((p) => p.id === u.personId)?.name;
      return name ? `${name} (${u.email})` : u.email;
    }).join(', ');
    return { cells: [f.name, admins || '—', f.people.map((p) => p.name).join(', ') || '—', actions] };
  });
  const list = card('Families');
  list.append(table(['Family', 'Admin', 'Users', ''], rows));
  main.append(list);

  const page = el('div', 'page single');
  page.append(main);
  $('#view').replaceChildren(page);
}
