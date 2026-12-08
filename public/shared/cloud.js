// The deployed app (Firebase Hosting) has no server. After Google sign-in, the API runs right here in the browser:
// public/server-bundle.js holds the same feature code as the local server, and each family's data lives in Firestore
// documents that firestore.rules opens only to the accounts that may see them (see cloud-store.js).
// On localhost (`npm start`) none of this is used: api() talks to the local server and there is no login.
import { dataStore, cloudDirectory, migrateFirstFamily } from './cloud-store.js';
import { SUPERADMINS } from './access-model.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';
// Accounts that could use the app before permissions existed; they keep their access after the one-time move.
const EARLIER_USERS = [];

let server = null; // the in-browser API once signed in; null when running locally
let signOutFn = null;
let user = null;
let directoryApi = null;

export const isCloud = () => !!server;
export const cloudDirectoryNow = () => directoryApi;
export const cloudRequest = (method, url, body) => server.request(method, url, body, user);

// Resolves with who signed in (see users/<email>), or with nothing when running locally.
export async function initCloud() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return;
  const res = await fetch('/__/firebase/init.json');
  if (!res.ok) throw new Error('Firebase is not set up for this address.');
  const config = await res.json();
  // Phones block the sign-in pop-up and the cross-site storage it needs, so they use a full-page redirect instead.
  // The redirect must go through this site's own address (Hosting serves /__/auth/handler on every site).
  const mobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
  if (mobile) config.authDomain = location.host;

  const [{ initializeApp }, fa, fs, bundle] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`), import('../server-bundle.js'),
  ]);
  const app = initializeApp(config);
  const auth = fa.getAuth(app);
  signOutFn = () => fa.signOut(auth).then(() => location.reload());
  const redirectError = await fa.getRedirectResult(auth).then(() => null, (e) => e); // back from the Google page
  await auth.authStateReady();
  const provider = new fa.GoogleAuthProvider();
  const signIn = mobile ? () => fa.signInWithRedirect(auth, provider) : () => fa.signInWithPopup(auth, provider);
  if (!auth.currentUser) await showLogin(signIn, redirectError);
  const email = auth.currentUser.email.toLowerCase();
  user = { email };
  showUserBox(email);

  const db = fs.getFirestore(app);
  const isSuper = SUPERADMINS.includes(email);
  const userRef = fs.doc(db, 'users', email);
  let found = await fs.getDocFromServer(userRef);
  if (!found.exists() && isSuper) {
    await migrateFirstFamily(db, fs, email, EARLIER_USERS, bundle.default);
    found = await fs.getDocFromServer(userRef);
  }
  if (!found.exists()) throw new Error(`${email} has no access yet. Ask your family admin to add this email.`);
  const me = { email, isSuper, ...found.data() };

  const { request, setBackend } = bundle.default;
  setBackend(dataStore(db, fs, me, bundle.default));
  server = { request };
  directoryApi = cloudDirectory(db, fs, me);
  return me;
}

function showLogin(signIn, firstError) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'login';
    box.innerHTML = '<h1>My Family Steward</h1><p>Sign in with your Google account to continue.</p>'
      + '<button class="primary" type="button">Sign in with Google</button><p class="form-error" role="alert"></p>';
    const err = box.querySelector('.form-error');
    if (firstError) err.textContent = `Sign-in failed: ${firstError.code || firstError.message}`;
    box.querySelector('button').addEventListener('click', async () => {
      err.textContent = '';
      try { await signIn(); box.remove(); resolve(); } catch (e) { err.textContent = `Sign-in failed: ${e.code || e.message}`; }
    });
    document.body.append(box);
  });
}

function showUserBox(email) {
  const box = document.querySelector('#userbox');
  box.querySelector('.user-email').textContent = email;
  box.querySelector('button').addEventListener('click', () => signOutFn());
  box.hidden = false;
}
