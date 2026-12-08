// Users (family admins and the superadmin): the people of each family. A user with an email can sign in, with the
// pages and data chosen for them. The superadmin sees every family.
// Stored as the family's member list plus one users/<email> record for those who sign in.
import { $, el, button, toast, api } from '../../shared/helpers.js';
import { state } from '../../shared/state.js';
import { card } from '../../shared/insights-ui.js';
import { directory } from '../../shared/directory.js';
import { GRANTABLE, SUPERADMINS } from '../../shared/access-model.js';
import { table } from '../../shared/forms.js';
import { userForm } from './user-form.js';
import { render, refreshMeta } from '../../shell.js';

let editing = null; // { familyId, personId, email } of the user being added (both null) or changed

// One row per person with their email, plus any sign-in that has no name yet.
function usersOf(family) {
  const used = new Set();
  const rows = family.people.map((person) => {
    const account = family.users.find((u) => u.personId === person.id) || null;
    if (account) used.add(account.email);
    return { person, account };
  });
  return rows.concat(family.users.filter((u) => !used.has(u.email)).map((account) => ({ person: null, account })));
}

function describe(account, family) {
  if (!account) return { role: 'Member', pages: 'Cannot sign in', sees: '—' };
  if (account.role === 'admin') return { role: 'Family admin', pages: 'Everything', sees: 'Everyone' };
  const pages = GRANTABLE.filter((p) => account.pages?.[p.id] && account.pages[p.id] !== 'none')
    .map((p) => (account.pages[p.id] === 'view' ? `${p.label} (view)` : p.label)).join(', ');
  const names = (account.people || []).map((id) => family.people.find((p) => p.id === id)?.name).filter(Boolean).join(', ');
  return { role: 'Member', pages: pages || 'None', sees: account.allPeople ? 'Everyone' : names || 'None' };
}

// Someone with schedule records cannot be deleted: the records would lose their owner.
async function recordCount(personId) {
  const data = await api('GET', '/api/export');
  const lists = ['classes', 'goals', 'milestones', 'leaves', 'fees'];
  return lists.reduce((n, k) => n + (data[k] || []).filter((x) => x.personId === personId).length, 0);
}

async function deleteUser(dir, family, person, account) {
  const who = person?.name || account.email;
  try {
    const records = person && family.own ? await recordCount(person.id) : 0;
    if (records) { toast(`${who} has ${records} schedule records, so cannot be deleted. Clear their email to stop them signing in.`); return; }
    const warning = person && !family.own ? ' Any schedule records of theirs will no longer be shown.' : '';
    if (!confirm(`Delete the user ${who}?${warning}`)) return;
    if (account) await dir.removeUser(account.email);
    if (person) {
      for (const u of family.users.filter((x) => x.email !== account?.email
        && (state.session.isSuper || !SUPERADMINS.includes(x.email)) && (x.people || []).includes(person.id))) {
        await dir.saveUser({ ...u, isNew: false, familyId: family.id, people: u.people.filter((id) => id !== person.id) });
      }
      await dir.savePeople(family.id, (list) => list.filter((p) => p.id !== person.id));
    }
    editing = null;
    await refreshMeta();
    toast('User deleted');
    render();
  } catch (err) { toast(err.message); }
}

function familyCard(dir, family) {
  const open = (person, account) => { editing = { familyId: family.id, personId: person?.id || null, email: account?.email || null }; render(); };
  const rows = usersOf(family).map(({ person, account }) => {
    const d = describe(account, family);
    const actions = el('div', 'row-actions');
    actions.append(button('Edit', 'small', () => open(person, account)));
    // Nobody deletes themselves or the app owner.
    if (!account || (account.email !== state.session.email && !SUPERADMINS.includes(account.email))) {
      actions.append(button('Delete', 'small danger', () => deleteUser(dir, family, person, account)));
    }
    const name = person ? el('b', '', person.name) : el('span', 'muted', 'Name not set');
    return { cells: [name, account?.email || '—', d.role, d.pages, d.sees, actions] };
  });
  const box = card(family.name);
  if (rows.length) box.append(table(['Name', 'Email', 'Role', 'Pages', 'Whose data', ''], rows, 'users-table'));
  else box.append(el('p', 'hint', 'No users yet.'));
  const actions = el('div', 'form-actions');
  actions.append(button('+ Add user', 'primary', () => open(null, null)));
  box.append(actions);
  return box;
}

export async function renderUsers() {
  const dir = directory();
  await refreshMeta();
  const families = await dir.listFamilies();
  $('#toolbar').replaceChildren(el('div', 'hint', state.session.local
    ? 'Step 2: the users of each family. Preview: changes here stay in this browser and change nothing online.'
    : 'Step 2: the users of each family. A user with an email can sign in.'));

  let form = null;
  const family = editing && families.find((f) => f.id === editing.familyId);
  if (family) {
    const target = {
      family,
      person: family.people.find((p) => p.id === editing.personId) || null,
      account: family.users.find((u) => u.email === editing.email) || null,
    };
    form = userForm(dir, target, {
      close: () => { editing = null; render(); },
      saved: async () => { editing = null; await refreshMeta(); toast('User saved'); render(); },
      remove: () => deleteUser(dir, family, target.person, target.account),
    });
  }
  const main = el('div', 'main');
  if (form) main.append(form);
  main.append(...families.map((f) => familyCard(dir, f)));

  const page = el('div', 'page single wide');
  page.append(main);
  $('#view').replaceChildren(page);
  form?.scrollIntoView({ block: 'nearest' });
}
