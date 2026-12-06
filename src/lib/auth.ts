/**
 * auth.ts — Local authentication using IndexedDB.
 * Replaces Firebase Auth with a simple credential store.
 * The FIRST user registered automatically becomes 'admin'.
 * Subsequent users get 'demo' role (can be promoted via AdminPanel).
 */

import { db as idb, setDoc, getDoc, getDocs, doc, collection } from './idb';
import { IS_DEMO, demoGuestUser } from './demo';
import { WORK_UID } from './work-uid';
import { newSalt, unlockSecrets, lockSecrets } from './secrets';

// ---------------------------------------------------------------------------
// Types (mirrors FirebaseUser shape)
// ---------------------------------------------------------------------------
export interface LocalUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAnonymous: boolean;
  displayName: string | null;
  providerData: { providerId: string; displayName: string; email: string }[];
  // internal
  __passwordHash?: string;
}

type AuthStateListener = (user: LocalUser | null) => void;

// The first user registered in the local DB automatically becomes admin.
// This is correct for an offline-first single-owner app.

// ---------------------------------------------------------------------------
// Simple hash (not crypto-secure, only for local offline use)
// ---------------------------------------------------------------------------
async function simpleHash(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + 's1core_salt_2026');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const SESSION_KEY = 's1core_session';
let _currentUser: LocalUser | null = null;
const _listeners: Set<AuthStateListener> = new Set();

function notify(user: LocalUser | null) {
  _listeners.forEach(fn => fn(user));
}

// ---------------------------------------------------------------------------
// Guest: SY.CORE opens with no login. The personal profile (this local login) is only for what is
// personal — notifications, the Freesound and AI keys — so nobody else using this computer uses them.
// ---------------------------------------------------------------------------
// 'anon': the prefix userKey() already gives when nobody is logged in (lib/userKey.ts) — one place for the guest's data
export const GUEST_UID = WORK_UID;
export function guestUser(): LocalUser {
  return {
    uid: GUEST_UID,
    email: '',
    emailVerified: false,
    isAnonymous: true,
    displayName: 'Guest',
    providerData: [{ providerId: 'guest', displayName: 'Guest', email: '' }],
  };
}
/** The demo build keeps its own guest (its data under 'demo-guest'). Not stored as a session. */
const defaultGuest = (): LocalUser => (IS_DEMO ? demoGuestUser() : guestUser());
export const isGuestUser = (u: LocalUser | null | undefined) => !!u?.isAnonymous;

// Restore session from localStorage on module load
(function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      const u = JSON.parse(raw) as LocalUser;
      _currentUser = u;
      // Defer notification to next tick so listeners can be added first
      setTimeout(() => notify(_currentUser), 0);
    } else {
      // no login: the guest (docs/plans/open-access.md phase 1) — the whole app, no profile
      _currentUser = defaultGuest();
      setTimeout(() => notify(_currentUser), 0);
    }
  } catch (_) {
    _currentUser = defaultGuest();
    setTimeout(() => notify(_currentUser), 0);
  }
})();

// ---------------------------------------------------------------------------
// Public auth object (mirrors firebase/auth exports)
// ---------------------------------------------------------------------------
export const auth = {
  get currentUser(): LocalUser | null { return _currentUser; },

  signOut(): Promise<void> {
    // back to the guest: the app goes on, without the profile's personal things
    _currentUser = defaultGuest();
    localStorage.removeItem(SESSION_KEY);
    lockSecrets();                     // the profile's keys locked again (lib/secrets.ts)
    notify(_currentUser);
    return Promise.resolve();
  }
};

// ---------------------------------------------------------------------------
// Auth functions (mirrors firebase/auth)
// ---------------------------------------------------------------------------
export function onAuthStateChanged(
  _auth: typeof auth,
  callback: (user: LocalUser | null) => void
): () => void {
  _listeners.add(callback);
  // Immediately call with current state
  callback(_currentUser);
  return () => { _listeners.delete(callback); };
}

export async function signInWithEmailAndPassword(
  _auth: typeof auth,
  email: string,
  password: string
): Promise<{ user: LocalUser }> {
  const uid = btoa(email.toLowerCase()).replace(/=/g, '');
  const ref = doc(null as any, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const err: any = new Error('Invalid email or password.');
    err.code = 'auth/user-not-found';
    throw err;
  }
  const userData = snap.data()!;
  const hash = await simpleHash(password);
  if (userData.__passwordHash && userData.__passwordHash !== hash) {
    const err: any = new Error('Invalid email or password.');
    err.code = 'auth/wrong-password';
    throw err;
  }
  // the personal keys (Freesound, AI) unlocked with the password, before the profile loads them
  await unlockWithPassword(uid, password, userData);
  // Always read the stored role from the profile (may have been updated)
  const user = buildUser(uid, email, userData);
  _currentUser = user;
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  notify(user);
  return { user };
}

export async function createUserWithEmailAndPassword(
  _auth: typeof auth,
  email: string,
  password: string
): Promise<{ user: LocalUser }> {
  const uid = btoa(email.toLowerCase()).replace(/=/g, '');
  const ref = doc(null as any, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const err: any = new Error('Email already in use.');
    err.code = 'auth/email-already-in-use';
    throw err;
  }
  const hash = await simpleHash(password);

  // The first registered user in the local DB gets 'admin' role.
  // Subsequent users get 'demo'. Role can be changed later via AdminPanel.
  const existingUsers = await getDocs(collection(null as any, 'users'));
  const isFirstUser = existingUsers.docs.length === 0;
  const role = isFirstUser ? 'admin' : 'demo';

  const profile = {
    id: uid,
    uid,
    email,
    role,
    generationsCount: 0,
    __passwordHash: hash,
    createdAt: new Date().toISOString()
  };
  await setDoc(ref, profile);
  await unlockWithPassword(uid, password, profile);
  const user = buildUser(uid, email, profile);
  _currentUser = user;
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  notify(user);
  return { user };
}

// Google sign-in is replaced by a simple "guest" login or skipped
export class GoogleAuthProvider {}
export async function signInWithPopup(
  _auth: typeof auth,
  _provider: any
): Promise<{ user: LocalUser }> {
  const err: any = new Error('Google Sign-In is not available in offline mode. Please use Email/Password.');
  err.code = 'auth/operation-not-allowed';
  throw err;
}

// ---------------------------------------------------------------------------
// Personal keys (lib/secrets.ts): the salt in the profile document, created on first use
// ---------------------------------------------------------------------------
async function unlockWithPassword(uid: string, password: string, data: any): Promise<void> {
  try {
    let salt = data?.secretsSalt as string | undefined;
    if (!salt) {
      salt = newSalt();
      await setDoc(doc(null as any, 'users', uid), { secretsSalt: salt }, { merge: true });
    }
    await unlockSecrets(uid, password, salt);
  } catch (e) {
    console.error('[auth] could not unlock the personal keys', e);
  }
}

/** The profile logged in, keys locked (a new tab): its password unlocks them. False if wrong. */
export async function unlockProfile(password: string): Promise<boolean> {
  const u = _currentUser;
  if (!u || u.isAnonymous) return false;
  const snap = await getDoc(doc(null as any, 'users', u.uid));
  const data = snap.exists() ? snap.data() : null;
  if (!data) return false;
  if (data.__passwordHash && data.__passwordHash !== await simpleHash(password)) return false;
  await unlockWithPassword(u.uid, password, data);
  return true;
}

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
function buildUser(uid: string, email: string, data: any): LocalUser {
  return {
    uid,
    email,
    emailVerified: true,
    isAnonymous: false,
    displayName: data.displayName || null,
    providerData: [{ providerId: 'password', displayName: data.displayName || '', email }],
    __passwordHash: data.__passwordHash
  };
}

// Type alias for compatibility
export type User = LocalUser;
