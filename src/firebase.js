// Firebase Auth + Cloud Firestore (with persistent IndexedDB cache for instant profile loads)
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';

export const FIREBASE_PROJECT_ID = 'runo-no-mercy-3d';

const firebaseConfig = {
  projectId: FIREBASE_PROJECT_ID,
  appId: '1:990657670365:web:d0f8e69521ceda8122ff34',
  storageBucket: 'runo-no-mercy-3d.firebasestorage.app',
  apiKey: 'AIzaSyDtXslScbAOeoUHWqky_M83Hxibkpv4vY0',
  authDomain: 'runo-no-mercy-3d.firebaseapp.com',
  messagingSenderId: '990657670365',
};

const EMAIL_DOMAIN = '@users.runomercy.app';
const VALID_CHARS = ['monster', 'gecko', 'cat', 'shark', 'dragon', 'panda', 'bunny'];
const cleanName = s => [...String(s ?? '').replace(/[\p{Cc}\p{Cs}\p{Co}\u202a-\u202e\u2066-\u2069<>]/gu, '').trim()].slice(0, 14).join('');
const cleanChar = c => VALID_CHARS.includes(c) ? c : 'cat';
const toEmail = u => `${u.toLowerCase()}${EMAIL_DOMAIN}`;
const fromEmail = e => (e && e.endsWith(EMAIL_DOMAIN) ? e.slice(0, -EMAIL_DOMAIN.length) : null);

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

function mapAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/email-already-in-use') return { ok: false, field: 'user', text: 'এই ইউজারনেম আগেই নেওয়া হয়েছে' };
  if (code === 'auth/invalid-email') return { ok: false, field: 'user', text: 'ইউজারনেমে ৩ থেকে ২০টি ইংরেজি অক্ষর, সংখ্যা বা _ দাও' };
  if (code === 'auth/weak-password') return { ok: false, field: 'pass', text: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে' };
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return { ok: false, field: 'pass', text: 'ইউজারনেম বা পাসওয়ার্ড মেলেনি' };
  }
  if (code === 'auth/too-many-requests') return { ok: false, text: 'অনেকবার চেষ্টা হয়েছে, এক মিনিট পরে আবার দাও' };
  if (code === 'auth/network-request-failed') return { ok: false, text: 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না' };
  return { ok: false, text: 'লগইন করা যায়নি, একটু পরে আবার চেষ্টা করো' };
}

async function loadProfileDoc(fbUser) {
  const user = fromEmail(fbUser.email) || fbUser.uid.slice(0, 14);
  const ref = doc(db, 'users', fbUser.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const d = snap.data();
    return { uid: fbUser.uid, user: d.user || user, name: d.name || user, char: cleanChar(d.char) };
  }
  const fallback = { uid: fbUser.uid, user, name: user.slice(0, 14), char: 'cat' };
  await setDoc(ref, { ...fallback, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return fallback;
}

export async function fbSignup({ user, pass, name, char }) {
  const u = String(user ?? '').trim().toLowerCase();
  const p = String(pass ?? '');
  if (!/^[a-z0-9_]{3,20}$/.test(u)) return { ok: false, field: 'user', text: 'ইউজারনেমে ৩ থেকে ২০টি ইংরেজি অক্ষর, সংখ্যা বা _ দাও' };
  if (p.length < 6 || p.length > 100) return { ok: false, field: 'pass', text: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে' };
  const n = cleanName(name) || u.slice(0, 14);
  const ch = cleanChar(char);
  try {
    const cred = await createUserWithEmailAndPassword(auth, toEmail(u), p);
    const uid = cred.user.uid;
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), { uid, user: u, name: n, char: ch, createdAt: now, updatedAt: now });
    batch.set(doc(db, 'usernames', u), { uid, createdAt: now });
    await batch.commit();
    const idToken = await cred.user.getIdToken();
    return { ok: true, uid, user: u, name: n, char: ch, idToken };
  } catch (err) {
    return mapAuthError(err);
  }
}

export async function fbLogin({ user, pass }) {
  const u = String(user ?? '').trim().toLowerCase();
  const p = String(pass ?? '');
  if (!/^[a-z0-9_]{3,20}$/.test(u)) return { ok: false, field: 'user', text: 'ইউজারনেমে ৩ থেকে ২০টি ইংরেজি অক্ষর, সংখ্যা বা _ দাও' };
  try {
    const cred = await signInWithEmailAndPassword(auth, toEmail(u), p);
    const [profile, idToken] = await Promise.all([loadProfileDoc(cred.user), cred.user.getIdToken()]);
    return { ok: true, ...profile, idToken };
  } catch (err) {
    return mapAuthError(err);
  }
}

export async function fbSaveProfile({ name, char }) {
  const fbUser = auth.currentUser;
  const n = cleanName(name);
  const ch = cleanChar(char);
  if (!n) return { ok: false, text: 'একটা নাম দাও' };
  if (!fbUser || fbUser.isAnonymous) return { ok: true, name: n, char: ch };
  try {
    await updateDoc(doc(db, 'users', fbUser.uid), { name: n, char: ch, updatedAt: serverTimestamp() });
    return { ok: true, uid: fbUser.uid, user: fromEmail(fbUser.email), name: n, char: ch };
  } catch (err) {
    return { ok: false, text: 'প্রোফাইল সেভ করা যায়নি, একটু পরে চেষ্টা করো' };
  }
}

export async function fbLogout() {
  await signOut(auth);
}

export async function fbToken() {
  return auth.currentUser ? auth.currentUser.getIdToken() : null;
}

export function fbWatch(cb) {
  return onAuthStateChanged(auth, async fbUser => {
    if (!fbUser || fbUser.isAnonymous) return cb(null);
    try {
      const [profile, idToken] = await Promise.all([loadProfileDoc(fbUser), fbUser.getIdToken()]);
      cb({ ...profile, idToken });
    } catch {
      const u = fromEmail(fbUser.email) || fbUser.uid.slice(0, 14);
      cb({ uid: fbUser.uid, user: u, name: u, char: 'cat', idToken: await fbUser.getIdToken().catch(() => null) });
    }
  });
}

// Change the password: Firebase asks for the old one again first
export async function fbChangePassword(oldPass, newPass) {
  const u = auth.currentUser; if (!u) throw new Error('আগে লগ ইন করো');
  if (String(newPass).length < 6) throw new Error('নতুন পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে');
  try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, oldPass)); }
  catch { throw new Error('পুরোনো পাসওয়ার্ড মেলেনি'); }
  await updatePassword(u, newPass);
}
