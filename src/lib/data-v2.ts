/**
 * data-v2.ts — the work data becomes the computer's (docs/plans/open-access.md, phase 2, D1 / D5).
 *
 * Before: every localStorage key was `<uid>_<key>` and every IndexedDB record of a user collection
 * `<uid>__<id>`, so logging in / out changed what you saw. Now the work data is under WORK_UID
 * ('anon', lib/work-uid.ts) for everyone; only personal keys (AI) keep the profile's uid.
 *
 * Once (flag SYCORE_DATA_V2): the **adopted** profile's work data is moved to WORK_UID — the profile
 * logged in, else the one with the most data. Moved, not copied (localStorage is near its ~5 MB):
 * nothing is lost, the adopted data simply becomes the computer's. A value WORK_UID already had (e.g.
 * the guest's, phase 1) and that differs is kept in IndexedDB as `bak-anon_<key>` / `bak-anon__<id>`.
 * Other profiles' data stays where it is, never deleted: Personal profile › Import brings it in
 * (importProfileData, same move).
 *
 * Two parts: localStorage synchronously, before any store reads it (lib/data-v2-boot.ts, the first
 * import of main.js); IndexedDB asynchronously, before the stores load it (main.js, before authStore.init).
 */
import { WORK_UID, isPersonalKey } from './work-uid'
import { openDb } from './db/connection'

export const DATA_V2_FLAG = 'SYCORE_DATA_V2'
export const DATA_V2_IDB_FLAG = 'SYCORE_DATA_V2_IDB'
const SESSION_KEY = 's1core_session'
const BAK = `bak-${WORK_UID}`
/** IndexedDB stores whose records are `<uid>__<id>` (lib/db/firestore-api.ts parsePath, the Freesound cache). */
export const UID_STORES = [
  'user_presets', 'user_playlists', 'user_sequences', 'user_chord_progressions', 'user_favorite_chords',
  'user_backing_tracks', 'user_timeline_sets', 'user_system', 'freesound_cache',
]
/** Large values moved off localStorage (lib/big-storage.ts): out-of-line keys `<uid>_<key>`. */
const KV_STORE = 'kv_large'

type KV = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>

/** A profile's uid: btoa(email) without '=' (lib/auth.ts), or the demo build's guest. */
export function isProfileUid(p: string): boolean {
  if (p === 'demo-guest') return true
  if (p.length < 4 || !/^[A-Za-z0-9+/]+$/.test(p)) return false
  try { return atob(p + '='.repeat((4 - (p.length % 4)) % 4)).includes('@') } catch { return false }
}

function keysOf(st: KV): string[] {
  const out: string[] = []
  for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k != null) out.push(k) }
  return out
}

/** `<uid>_<rest>` of a profile's work data, else null. */
function splitKey(k: string): { uid: string; rest: string } | null {
  const i = k.indexOf('_')
  if (i <= 0) return null
  const uid = k.slice(0, i)
  const rest = k.slice(i + 1)
  if (!rest || !isProfileUid(uid) || isPersonalKey(rest)) return null
  return { uid, rest }
}

/** Profiles with work data in localStorage: uid → number of keys. */
export function profilesInStorage(st: KV = localStorage): Map<string, number> {
  const m = new Map<string, number>()
  for (const k of keysOf(st)) { const s = splitKey(k); if (s) m.set(s.uid, (m.get(s.uid) ?? 0) + 1) }
  return m
}

/** The profile whose work data becomes the computer's: the one logged in, else the one with the most. */
export function adoptedProfile(st: KV = localStorage): string | null {
  const found = profilesInStorage(st)
  try {
    const s = JSON.parse(st.getItem(SESSION_KEY) ?? 'null')
    if (s?.uid && !s.isAnonymous && found.has(s.uid)) return s.uid
  } catch {}
  let best: string | null = null
  for (const [uid, n] of found) if (best === null || n > (found.get(best) ?? 0)) best = uid
  return best
}

/** Moves `<uid>_<key>` (work data) to `anon_<key>`; the anon values it replaces are returned. */
export function moveLocalWork(uid: string, st: KV = localStorage): { moved: number; replaced: Record<string, string> } {
  const replaced: Record<string, string> = {}
  let moved = 0
  for (const k of keysOf(st)) {
    const s = splitKey(k)
    if (!s || s.uid !== uid) continue
    const v = st.getItem(k)
    if (v == null) continue
    const target = `${WORK_UID}_${s.rest}`
    const old = st.getItem(target)
    if (old != null && old !== v) replaced[target] = old
    st.removeItem(k)                                  // first: the move never needs more room
    try { st.setItem(target, v); moved++ } catch (e) {
      try { st.setItem(k, v) } catch {}               // put back: nothing lost
      if (old != null) delete replaced[target]
      console.error('[data-v2] could not move', k, e)
    }
  }
  return { moved, replaced }
}

let pendingBackups: Record<string, string> = {}

/** localStorage part, once: the adopted profile's work data becomes the computer's. Sync, at boot. */
export function migrateLocalData(st: KV = localStorage): { adopted: string | null; moved: number } | null {
  if (st.getItem(DATA_V2_FLAG)) return null
  const adopted = adoptedProfile(st)
  const r = adopted ? moveLocalWork(adopted, st) : { moved: 0, replaced: {} }
  pendingBackups = r.replaced
  st.setItem(DATA_V2_FLAG, JSON.stringify({ adopted, moved: r.moved, at: new Date().toISOString() }))
  return { adopted, moved: r.moved }
}

// ── IndexedDB ────────────────────────────────────────────────────────────────

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error) })
}

/** Moves `<uid>__<id>` records to `anon__<id>` (an anon record replaced: `bak-anon__<id>`), and kv_large's
 *  `<uid>_<key>` to `anon_<key>`; `backups` (anon localStorage values replaced) go to kv_large as `bak-…`. */
export async function moveIdbWork(uid: string, backups: Record<string, string> = {}): Promise<number> {
  const db = await openDb()
  let moved = 0
  for (const name of UID_STORES) {
    if (!db.objectStoreNames.contains(name)) continue
    const tx = db.transaction(name, 'readwrite')
    const os = tx.objectStore(name)
    const all = (await req(os.getAll())) as any[]
    const byId = new Map(all.map(r => [r?.id, r]))
    for (const r of all) {
      const id = r?.id
      if (typeof id !== 'string' || !id.startsWith(`${uid}__`)) continue
      const rest = id.slice(uid.length + 2)
      const target = `${WORK_UID}__${rest}`
      const old = byId.get(target)
      if (old && name !== 'freesound_cache') os.put({ ...old, id: `${BAK}__${rest}` })
      os.put({ ...r, id: target })
      os.delete(id)
      moved++
    }
    await done(tx)
  }
  if (db.objectStoreNames.contains(KV_STORE)) {
    const tx = db.transaction(KV_STORE, 'readwrite')
    const os = tx.objectStore(KV_STORE)
    const keys = (await req(os.getAllKeys())) as IDBValidKey[]
    for (const key of keys) {
      if (typeof key !== 'string') continue
      const s = splitKey(key)
      if (!s || s.uid !== uid) continue
      const v = await req(os.get(key))
      const target = `${WORK_UID}_${s.rest}`
      const old = await req(os.get(target))
      if (old !== undefined) os.put(old, `bak-${target}`)
      os.put(v, target)
      os.delete(key)
      moved++
    }
    for (const [k, v] of Object.entries(backups)) os.put(v, `bak-${k}`)
    await done(tx)
  }
  return moved
}

/** IndexedDB part, once (after migrateLocalData): the adopted profile's records become the computer's. */
export async function migrateIdbData(st: KV = localStorage): Promise<void> {
  if (st.getItem(DATA_V2_IDB_FLAG) || typeof indexedDB === 'undefined') return
  let adopted: string | null = null
  try { adopted = JSON.parse(st.getItem(DATA_V2_FLAG) ?? 'null')?.adopted ?? null } catch {}
  const moved = adopted ? await moveIdbWork(adopted, pendingBackups) : 0
  pendingBackups = {}
  st.setItem(DATA_V2_IDB_FLAG, JSON.stringify({ adopted, moved, at: new Date().toISOString() }))
  if (adopted) console.log(`[data-v2] work data of profile ${adopted} is now the computer's (${moved} records)`)
}

/** Another profile's work data (kept by the migration) brought in: it replaces the computer's, which is
 *  kept as `bak-…` in IndexedDB. The page is reloaded after it (the stores read the data again). */
export async function importProfileData(uid: string, st: KV = localStorage): Promise<{ keys: number; records: number }> {
  const r = moveLocalWork(uid, st)
  const records = typeof indexedDB === 'undefined' ? 0 : await moveIdbWork(uid, r.replaced)
  return { keys: r.moved, records }
}
