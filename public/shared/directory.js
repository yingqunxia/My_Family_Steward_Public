// Families, their members and their accounts, for the Families and Users pages. Online this is Firestore
// (cloud-store.js). On this computer there is no login, so changes here are a preview kept in the browser:
// nothing is sent online or written to the schedule data.
//   family: { id, name, own, people: [{ id, name }], users: [{ email, role, personId, pages, allPeople, people }] }
import { pref, setPref } from './helpers.js';
import { state } from './state.js';
import { cloudDirectoryNow } from './cloud.js';
import { SUPERADMINS } from './access-model.js';

const OWN = 'family-1'; // the family whose schedule is on this computer
const newMember = (name) => ({ id: `p${Math.random().toString(36).slice(2, 10)}`, name, aliases: [], color: '#8b5cf6' });
const admin = (email, familyId) => ({ email, familyId, role: 'admin', personId: null, pages: {}, allPeople: true, people: [] });

function stored() {
  const families = pref('previewFamilies', []);
  const users = pref('previewUsers', []).map((u) => ({ familyId: OWN, ...u }));
  // Families added by the first version of the preview kept their admin on the family itself.
  for (const f of families) for (const email of f.admins || []) if (!users.some((u) => u.email === email)) users.push(admin(email, f.id));
  if (!families.some((f) => f.id === OWN)) families.unshift({ id: OWN, name: 'My Family' });
  // The app owner is always the admin of their own family.
  const owner = users.find((u) => u.email === SUPERADMINS[0]);
  if (!owner) users.unshift({ ...admin(SUPERADMINS[0], OWN), personId: state.meta.allPeople.find((p) => p.id === 'parent1')?.id || null });
  else Object.assign(owner, { familyId: OWN, role: 'admin' });
  // people: null = not edited here yet (our own family then shows the members in the schedule data).
  return { families: families.map(({ admins, ...f }) => ({ ...f, people: f.people?.length || f.edited ? f.people : null })), users };
}
const change = (fn) => {
  const data = stored();
  fn(data);
  setPref('previewFamilies', data.families);
  setPref('previewUsers', data.users);
};
const taken = (users, email) => users.some((u) => u.email === email);

const local = {
  async listFamilies() {
    const { families, users } = stored();
    return families.map((f) => ({
      ...f,
      own: f.id === OWN,
      people: f.people || (f.id === OWN ? state.meta.allPeople : []),
      users: users.filter((u) => u.familyId === f.id),
    }));
  },
  async saveUser({ isNew, oldEmail, ...user }) {
    change((d) => {
      const renamed = oldEmail && oldEmail !== user.email;
      if ((isNew || renamed) && taken(d.users, user.email)) throw new Error('That email already has access.');
      d.users = [...d.users.filter((u) => u.email !== user.email && u.email !== oldEmail), user];
    });
  },
  removeUser: async (email) => change((d) => { d.users = d.users.filter((u) => u.email !== email); }),
  savePeople: async (familyId, edit) => change((d) => {
    const f = d.families.find((x) => x.id === familyId);
    f.people = edit(f.people || (familyId === OWN ? state.meta.allPeople : []));
    f.edited = true;
  }),
  async createFamily(name, adminName, email) {
    change((d) => {
      if (taken(d.users, email)) throw new Error('That email already belongs to a family.');
      const id = `preview-${Date.now()}`;
      const person = newMember(adminName);
      d.families.push({ id, name, people: [person], edited: true });
      d.users.push({ ...admin(email, id), personId: person.id });
    });
  },
  async updateFamily(id, { name, admin: next }) {
    change((d) => {
      const family = d.families.find((f) => f.id === id);
      family.name = name;
      if (!next) return;
      const old = d.users.find((u) => u.email === next.oldEmail);
      if (next.email !== next.oldEmail && taken(d.users, next.email)) throw new Error('That email already belongs to a family.');
      const people = family.people || [];
      const found = people.find((p) => p.id === next.personId);
      const person = found ? { ...found, name: next.name } : newMember(next.name);
      family.people = found ? people.map((p) => (p.id === person.id ? person : p)) : [...people, person];
      family.edited = true;
      d.users = [...d.users.filter((u) => u !== old), { ...(old || admin(next.email, id)), email: next.email, personId: person.id }];
    });
  },
  deleteFamily: async (id) => change((d) => {
    d.families = d.families.filter((f) => f.id !== id);
    d.users = d.users.filter((u) => u.familyId !== id);
  }),
};

export const directory = () => cloudDirectoryNow() || local;
export const isEmail = (s) => /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(s);
