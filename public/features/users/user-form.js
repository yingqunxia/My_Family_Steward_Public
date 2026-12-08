// The one form for a user: who they are, their email (if they sign in), and what they may open.
//   target: { family, person (null when new or not named yet), account (null if they have no email) }
import { el, button } from '../../shared/helpers.js';
import { state } from '../../shared/state.js';
import { card } from '../../shared/insights-ui.js';
import { GRANTABLE, LEVELS, SUPERADMINS } from '../../shared/access-model.js';
import { isEmail } from '../../shared/directory.js';
import { field, input, select, check } from '../../shared/forms.js';

const COLORS = ['#e5484d', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#0891b2', '#65a30d'];
export const newId = () => `p${Math.random().toString(36).slice(2, 10)}`;

export function userForm(dir, { family, person, account }, { close, saved, remove }) {
  const exists = !!(person || account);
  const box = card(exists ? `Edit ${person?.name || account.email}` : `Add a user to ${family.name}`);
  // Changing your own or the app owner's email or role would lock that person out.
  const locked = !!account && (account.email === state.session.email || SUPERADMINS.includes(account.email));

  const name = input('text', person?.name || '');
  const aliases = input('text', (person?.aliases || []).join(', '));
  const color = input('color', person?.color || COLORS[family.people.length % COLORS.length]);
  const startColor = color.value;
  const email = input('email', account?.email || '');
  email.disabled = locked;
  const role = select([['member', 'Member'], ['admin', 'Family admin']], account?.role || 'member');
  role.disabled = locked;
  const top = el('div', 'form-grid');
  top.append(field('Name', name), field('Email (Google account, optional)', email), field('Role', role),
    field('Other names (comma-separated)', aliases), field('Colour on the calendar', color));

  const levels = {};
  const pages = el('fieldset');
  pages.append(el('legend', '', 'Pages'));
  const grid = el('div', 'form-grid');
  const preset = account ? account.pages : { goals: 'view', week: 'view' };
  for (const p of GRANTABLE) {
    levels[p.id] = select(LEVELS, preset?.[p.id] || 'none');
    grid.append(field(p.label, levels[p.id]));
  }
  pages.append(grid, el('p', 'hint', 'Some pages use data from others: Week also shows leave, goals and milestones, and editing Week or Leave can change both the schedule and leave records. Fees are only visible with the Fees page.'));

  const whose = el('fieldset');
  whose.append(el('legend', '', 'Whose data'));
  const [allLabel, all] = check('Everyone, including users added later', !!account?.allPeople);
  const [ownLabel, own] = check('Their own', !account || !person || (account.people || []).includes(person.id));
  const others = family.people.filter((p) => p.id !== person?.id)
    .map((p) => [p.id, ...check(p.name, (account?.people || []).includes(p.id))]);
  const row = el('div', 'form-grid');
  row.append(ownLabel, ...others.map(([, label]) => label));
  whose.append(allLabel, row);
  const sync = () => {
    row.hidden = all.checked;
    pages.hidden = whose.hidden = !email.value.trim() || role.value === 'admin'; // no email, no sign-in
  };
  for (const control of [all, role, email]) control.addEventListener('input', sync);
  sync();

  const error = el('p', 'form-error');
  const save = async () => {
    const title = name.value.trim();
    const address = locked ? account.email : email.value.trim().toLowerCase();
    if (!title) { error.textContent = 'Please enter a name.'; return; }
    if (address && !isEmail(address)) { error.textContent = 'Please enter a valid email address.'; return; }
    if (!address && role.value === 'admin') { error.textContent = 'A family admin needs an email to sign in.'; return; }
    // A sign-in without a name yet may belong to someone already listed without an email.
    const match = person || family.people.find((p) => p.name.toLowerCase() === title.toLowerCase()
      && !family.users.some((u) => u.personId === p.id));
    const id = match?.id || newId();
    try {
      // The email first: if it is taken, nothing else changes.
      // Only the app owner can change the app owner's sign-in; others can still change the name and colour.
      if (address && (state.session.isSuper || !SUPERADMINS.includes(address))) {
        await dir.saveUser({
          email: address,
          isNew: !account,
          oldEmail: account?.email || null,
          familyId: family.id,
          role: role.value,
          personId: id,
          pages: Object.fromEntries(Object.entries(levels).map(([k, s]) => [k, s.value])),
          allPeople: role.value === 'admin' || all.checked,
          people: [...(own.checked ? [id] : []), ...others.filter(([, , b]) => b.checked).map(([k]) => k)],
        });
      } else if (account) await dir.removeUser(account.email);
      const changes = { id, name: title, color: color.value, aliases: aliases.value.split(/[,，]/).map((a) => a.trim()).filter(Boolean) };
      // Naming a sign-in after someone already listed: the form never showed their details, so keep any left untouched.
      if (!person && match) {
        if (color.value === startColor) delete changes.color;
        if (!changes.aliases.length) delete changes.aliases;
      }
      await dir.savePeople(family.id, (list) => (list.some((p) => p.id === id)
        ? list.map((p) => (p.id === id ? { ...p, ...changes } : p))
        : [...list, changes]));
      await saved();
    } catch (err) { error.textContent = err.message; }
  };

  const actions = el('div', 'form-actions');
  if (exists && !locked) actions.append(button('Delete user', 'danger', remove));
  actions.append(button('Cancel', 'ghost', close), button('Save', 'primary', save));
  box.append(top, pages, whose, error, actions);
  return box;
}
