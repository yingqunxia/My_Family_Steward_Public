// Firestore side of the deployed app: the storage backend, the first-time move to per-family documents,
// and the user / family records behind the Access and Families pages.
//   users/<email>                        { familyId, role, personId, pages, allPeople, people }
//   families/<id>                        { name }
//   families/<id>/data/<section>__<who>  { json, version }   (see cloud-data.js)
import { split, merge, canWrite, readableIds, changedIds, SHARED } from './cloud-data.js';

const MAX_BACKUPS = 20;
const record = (data, who, fs, version = 1) => ({ json: JSON.stringify(data), version, updatedAt: fs.serverTimestamp(), updatedBy: who });
const newMember = (name) => ({ id: `p${Math.random().toString(36).slice(2, 10)}`, name, aliases: [], color: '#8b5cf6' });
const newAccount = (familyId, role, pages = {}) => ({ familyId, role, personId: null, pages, allPeople: true, people: [] });

export function dataStore(db, fs, me, { ConflictError, ValidationError }) {
  const ref = (id) => fs.doc(db, 'families', me.familyId, 'data', id);
  const fetch = async (id) => {
    const snap = await fs.getDocFromServer(ref(id));
    return { id, version: snap.exists() ? snap.data().version : 0, value: snap.exists() ? JSON.parse(snap.data().json) : null };
  };
  return {
    async read() {
      const shared = await fetch(SHARED);
      if (!shared.value) throw new Error('This family has no data yet.');
      const ids = readableIds(me, shared.value.people || []).filter((id) => id !== SHARED);
      const found = [shared, ...await Promise.all(ids.map(fetch))];
      const data = merge(Object.fromEntries(found.filter((d) => d.value).map((d) => [d.id, d.value])));
      if (me.role !== 'admin' && !me.allPeople) data.visiblePeople = me.people || [];
      const versions = Object.fromEntries(found.map((d) => [d.id, d.version]));
      return { data, version: { versions, before: split(structuredClone(data)) } };
    },
    // Saves only the documents that changed, and only if nobody else saved them since they were read.
    async write(data, { versions, before }) {
      const after = split(data);
      const ids = changedIds(before, after);
      if (ids.some((id) => !canWrite(me, id))) throw new ValidationError('You can view this but not change it. Ask your family admin.');
      try {
        await fs.runTransaction(db, async (tx) => {
          const current = await Promise.all(ids.map((id) => tx.get(ref(id))));
          current.forEach((snap, i) => {
            if ((snap.exists() ? snap.data().version : 0) !== (versions[ids[i]] || 0)) throw new ConflictError();
          });
          current.forEach((snap, i) => {
            const version = snap.exists() ? snap.data().version : 0;
            if (version) tx.set(fs.doc(ref(ids[i]), 'backups', `slot-${version % MAX_BACKUPS}`), { json: snap.data().json, version, savedAt: fs.serverTimestamp() });
            tx.set(ref(ids[i]), record(after[ids[i]] || {}, me.email, fs, version + 1));
          });
        });
      } catch (err) {
        if (err.code === 'permission-denied') throw new ValidationError('You do not have permission to change this.');
        throw err;
      }
    },
  };
}

// Run once by the superadmin: copies the old single document (app/schedule, kept as it is) into the first family.
export async function migrateFirstFamily(db, fs, email, earlierUsers, { request, setBackend }) {
  const old = await fs.getDocFromServer(fs.doc(db, 'app', 'schedule'));
  const stored = old.exists() ? JSON.parse(old.data().json) : { version: 1, people: [], terms: [], classes: [], weekChanges: [], milestones: [] };
  // Read it through the app once, so fields added since it was last saved get their starting values.
  setBackend({ read: async () => ({ data: stored, version: 0 }) });
  const data = await request('GET', '/api/export');
  const familyId = 'family-1';
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, 'families', familyId), { name: 'My Family', createdAt: fs.serverTimestamp() });
  for (const [id, value] of Object.entries(split(data))) batch.set(fs.doc(db, 'families', familyId, 'data', id), record(value, email, fs));
  // People who could already use the app keep the same access until an admin changes it.
  const everything = Object.fromEntries(['goals', 'week', 'milestones', 'recommendations', 'leave', 'fees'].map((p) => [p, 'edit']));
  for (const other of earlierUsers.filter((e) => e !== email)) batch.set(fs.doc(db, 'users', other), newAccount(familyId, 'member', everything));
  const owner = (data.people || []).find((p) => p.id === 'parent1');
  batch.set(fs.doc(db, 'users', email), { ...newAccount(familyId, 'admin'), personId: owner ? owner.id : null });
  await batch.commit();
}

export function cloudDirectory(db, fs, me) {
  const userRef = (email) => fs.doc(db, 'users', email);
  const familyRef = (id) => fs.doc(db, 'families', id);
  const sharedRef = (id) => fs.doc(db, 'families', id, 'data', SHARED);
  const usersOf = async (id) => (await fs.getDocs(fs.query(fs.collection(db, 'users'), fs.where('familyId', '==', id))))
    .docs.map((d) => ({ email: d.id, ...d.data() }));
  const load = async (id, family) => {
    const [shared, users] = await Promise.all([fs.getDocFromServer(sharedRef(id)), usersOf(id)]);
    return { id, name: family.name, own: id === me.familyId, users, people: shared.exists() ? JSON.parse(shared.data().json).people || [] : [] };
  };
  // An admin may not look up an address that belongs to another family, so that shows up as "denied".
  const readable = async (fn) => {
    try { return await fn(); } catch (err) {
      if (err.code === 'permission-denied') throw new Error('Not allowed. That email may already belong to another family.');
      throw err;
    }
  };
  const mustBeFree = async (email) => {
    if ((await fs.getDocFromServer(userRef(email))).exists()) throw new Error('That email already belongs to a family.');
  };
  return {
    // The superadmin sees every family (its members' names and accounts, not its schedule); an admin sees their own.
    async listFamilies() {
      if (!me.isSuper) return [await load(me.familyId, (await fs.getDocFromServer(familyRef(me.familyId))).data())];
      const all = (await fs.getDocs(fs.collection(db, 'families'))).docs.filter((f) => !f.data().deleted);
      const list = await Promise.all(all.map((f) => load(f.id, f.data())));
      return list.sort((x, y) => Number(y.own) - Number(x.own) || x.name.localeCompare(y.name));
    },
    saveUser: ({ email, isNew, oldEmail, ...user }) => readable(async () => {
      const renamed = !isNew && oldEmail && oldEmail !== email;
      if (!isNew && !renamed) return fs.setDoc(userRef(email), user);
      return fs.runTransaction(db, async (tx) => {
        if ((await tx.get(userRef(email))).exists()) throw new Error('That email already has access.');
        tx.set(userRef(email), user);
        if (renamed) tx.delete(userRef(oldEmail));
      });
    }),
    removeUser: (email) => fs.deleteDoc(userRef(email)),
    async savePeople(familyId, edit) {
      await fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(sharedRef(familyId));
        const shared = JSON.parse(snap.data().json);
        shared.people = edit(shared.people || []);
        tx.set(sharedRef(familyId), record(shared, me.email, fs, snap.data().version + 1));
      });
    },
    async createFamily(name, adminName, adminEmail) {
      await mustBeFree(adminEmail);
      const ref = fs.doc(fs.collection(db, 'families'));
      const person = newMember(adminName);
      const batch = fs.writeBatch(db);
      batch.set(ref, { name, createdAt: fs.serverTimestamp() });
      batch.set(fs.doc(ref, 'data', SHARED), record({ version: 1, people: [person], terms: [] }, me.email, fs));
      batch.set(userRef(adminEmail), { ...newAccount(ref.id, 'admin'), personId: person.id });
      await batch.commit();
    },
    async updateFamily(id, { name, admin: next }) {
      if (next && next.email !== next.oldEmail) await mustBeFree(next.email);
      await fs.updateDoc(familyRef(id), { name });
      if (!next) return;
      const snap = await fs.getDocFromServer(sharedRef(id));
      const found = (JSON.parse(snap.data().json).people || []).find((p) => p.id === next.personId);
      const person = found ? { ...found, name: next.name } : newMember(next.name);
      await this.savePeople(id, (list) => (found ? list.map((p) => (p.id === person.id ? person : p)) : [...list, person]));
      const batch = fs.writeBatch(db);
      batch.set(userRef(next.email), { ...newAccount(id, 'admin'), personId: person.id });
      if (next.oldEmail && next.oldEmail !== next.email) batch.delete(userRef(next.oldEmail));
      await batch.commit();
    },
    // Takes away everyone's access and hides the family. Its data stays in Firestore, so a mistake can be undone.
    async deleteFamily(id) {
      if (id === me.familyId) throw new Error('You cannot delete your own family.');
      const batch = fs.writeBatch(db);
      for (const u of await usersOf(id)) batch.delete(userRef(u.email));
      batch.update(familyRef(id), { deleted: true });
      await batch.commit();
    },
  };
}
