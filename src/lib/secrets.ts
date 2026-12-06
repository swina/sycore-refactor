/**
 * secrets.ts — the personal keys (Freesound, AI) encrypted with the profile's password
 * (docs/plans/open-access.md, phase 3, D3).
 *
 * PBKDF2-SHA-256 (a random salt per profile, stored in its `users/<uid>` document) derives an AES-GCM key
 * from the password; each key is sealed with a random IV. The derived key lives in memory while the
 * profile is logged in, and in sessionStorage so a reload of the same tab does not ask again; closing
 * the tab, or Logout, locks the keys. Without the password the stored values cannot be read, not even
 * from DevTools. A forgotten password = the keys entered again (nothing else is lost).
 */

export const PBKDF2_ITERATIONS = 250_000
const SS_PREFIX = 'sycore_secrets_'

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

export function newSalt(): string {
  return b64(crypto.getRandomValues(new Uint8Array(16)))
}

export async function deriveKey(password: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(salt), iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'],
  )
}

/** `v1.<iv>.<ciphertext>` (base64). */
export async function seal(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)))
  return `v1.${b64(iv)}.${b64(ct)}`
}

/** The text sealed; throws with another key (a wrong password) or a damaged value. */
export async function unseal(key: CryptoKey, sealed: string): Promise<string> {
  const [v, iv, ct] = sealed.split('.')
  if (v !== 'v1' || !iv || !ct) throw new Error('Not a sealed value')
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct))
  return new TextDecoder().decode(pt)
}

// ── The unlocked key of the profile logged in ─────────────────────────────────

const unlocked = new Map<string, CryptoKey>()

/** Derives and keeps the profile's key (memory + this tab's sessionStorage). */
export async function unlockSecrets(uid: string, password: string, salt: string): Promise<CryptoKey> {
  const key = await deriveKey(password, salt)
  unlocked.set(uid, key)
  try {
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key))
    sessionStorage.setItem(SS_PREFIX + uid, b64(raw))
  } catch {}
  return key
}

/** The profile's key if unlocked (this tab), else null: its keys are locked until the password is given. */
export async function secretKeyOf(uid: string | null | undefined): Promise<CryptoKey | null> {
  if (!uid) return null
  const k = unlocked.get(uid)
  if (k) return k
  try {
    const raw = sessionStorage.getItem(SS_PREFIX + uid)
    if (!raw) return null
    const key = await crypto.subtle.importKey('raw', unb64(raw), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt'])
    unlocked.set(uid, key)
    return key
  } catch { return null }
}

/** Logout: every key forgotten (memory and sessionStorage). */
export function lockSecrets(): void {
  unlocked.clear()
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i)
      if (k?.startsWith(SS_PREFIX)) sessionStorage.removeItem(k)
    }
  } catch {}
}
