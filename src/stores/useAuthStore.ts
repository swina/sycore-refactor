import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { auth, onAuthStateChanged, isGuestUser, unlockProfile, type LocalUser } from '@/lib/auth'
import { db, getDoc, getDocs, collection, query, doc, setDoc, deleteField } from '@/lib/idb'
import { secretKeyOf, seal, unseal } from '@/lib/secrets'
import { DEFAULT_ROLES_CONFIG, type RoleConfig } from '@/lib/roles'
import type { UserProfile, UserRole } from '@/types/user'

const ADMIN_EMAIL = 'swina.allen@gmail.com'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<LocalUser | null>(null)
  const profile = ref<UserProfile | null>(null)
  const loadingAuth = ref(true)
  /** A profile whose personal keys are locked (a new tab: no password yet) — Personal profile › Unlock. */
  const keysLocked = ref(false)

  const isAdmin = computed(() => user.value?.email === ADMIN_EMAIL)
  /** No personal profile: the whole app, no notifications / Freesound / AI keys (docs/plans/open-access.md). */
  const isGuest = computed(() => isGuestUser(user.value))

  // Role limits (lib/roles.ts) only in a build that asks for them (VITE_ROLE_LIMITS=1, a future hosted
  // edition): the local app is the whole app for everyone, guest included (open-access D2).
  const ROLE_LIMITS = import.meta.env.VITE_ROLE_LIMITS === '1'
  /** the whole app: every feature, no slot / generation cap */
  const FULL_ACCESS: RoleConfig = { ...DEFAULT_ROLES_CONFIG.producer, slots: Infinity, gens: Infinity }
  function getLimits(role?: UserRole): RoleConfig {
    const rolesConfig = DEFAULT_ROLES_CONFIG
    if (!ROLE_LIMITS) return FULL_ACCESS
    const r = role || profile.value?.role || 'demo'
    return rolesConfig[r as keyof typeof rolesConfig] || rolesConfig.demo
  }

  async function loadProfile(firebaseUser: LocalUser | null): Promise<void> {
    if (!firebaseUser) {
      profile.value = null
      loadingAuth.value = false
      return
    }
    if (isGuestUser(firebaseUser)) {
      keysLocked.value = false
      // the guest's profile lives in memory: never written to 'users' (so it never becomes the first user / admin)
      profile.value = {
        uid: firebaseUser.uid, id: firebaseUser.uid, email: '', role: 'producer' as UserRole,
        createdAt: new Date().toISOString(), generationsCount: 0,
      }
      loadingAuth.value = false
      return
    }
    try {
      const userRef  = doc(db, 'users', firebaseUser.uid)
      const userSnap = await getDoc(userRef)

      if (userSnap.exists()) {
        profile.value = await openSecrets(firebaseUser.uid, userSnap.data() as any)
      } else {
        const usersCol = await getDocs(query(collection(db, 'users')))
        const isFirstUser = usersCol.docs.length === 0

        const newProfile: UserProfile = {
          uid:   firebaseUser.uid,
          email: firebaseUser.email || '',
          role:  isFirstUser ? 'admin' : 'demo',
          createdAt: new Date().toISOString(),
          id: firebaseUser.uid,
          generationsCount: 0,
        }
        await setDoc(userRef, newProfile as any)
        profile.value = newProfile
        console.log(`[AuthStore] New profile created. Role: ${newProfile.role}`)
      }
    } catch (e) {
      console.error('Failed to load profile', e)
      profile.value = null
    } finally {
      loadingAuth.value = false
    }
  }

  // ── Personal keys, sealed with the password (lib/secrets.ts; open-access D3) ──
  // Stored: `<name>Sealed`; in memory (profile.value) the plain value, only while unlocked.
  const SECRET_FIELDS = ['freesoundApiKey', 'aiApiKey'] as const
  async function openSecrets(uid: string, data: any): Promise<UserProfile> {
    const key = await secretKeyOf(uid)
    const out: any = { ...data }
    const legacy: Record<string, any> = {}
    keysLocked.value = false
    for (const f of SECRET_FIELDS) {
      const sealed = data[`${f}Sealed`]
      const plain = data[f]
      delete out[`${f}Sealed`]
      delete out[f]
      if (!key) { if (sealed || plain) keysLocked.value = true; continue }
      if (sealed) {
        try { out[f] = await unseal(key, sealed) } catch { keysLocked.value = true }
      } else if (plain) {
        // a key stored in clear before: sealed now, the clear copy removed
        out[f] = plain
        legacy[`${f}Sealed`] = await seal(key, plain)
        legacy[f] = deleteField()
      }
    }
    if (Object.keys(legacy).length) {
      try { await setDoc(doc(db, 'users', uid), legacy, { merge: true }) } catch (e) { console.error('[AuthStore] sealing keys failed', e) }
    }
    return out as UserProfile
  }

  /** Sealed and stored; false for the guest or locked keys (nothing stored in clear). */
  async function saveSecret(field: typeof SECRET_FIELDS[number], value: string): Promise<boolean> {
    if (!user.value || isGuest.value) return false
    const key = await secretKeyOf(user.value.uid)
    if (!key) { keysLocked.value = true; return false }
    const trimmed = (value || '').trim()
    await setDoc(doc(db, 'users', user.value.uid), {
      [`${field}Sealed`]: trimmed ? await seal(key, trimmed) : deleteField(),
      [field]: deleteField(),
    } as any, { merge: true })
    if (profile.value) profile.value = { ...profile.value, [field]: trimmed || undefined } as any
    return true
  }

  /** Personal profile › Unlock: the password unlocks the keys in this tab. */
  async function unlockKeys(password: string): Promise<boolean> {
    if (!(await unlockProfile(password))) return false
    await loadProfile(user.value)
    return true
  }

  function init(): () => void {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      user.value = firebaseUser as LocalUser | null
      await loadProfile(firebaseUser as LocalUser | null)
    })
    return unsubscribe
  }

  async function saveFreesoundApiKey(key: string): Promise<boolean> {
    return saveSecret('freesoundApiKey', key)
  }

  async function saveAiApiKey(key: string): Promise<boolean> {
    return saveSecret('aiApiKey', key)
  }

  async function logout(): Promise<void> {
    await auth.signOut()                 // back to the guest (onAuthStateChanged sets it)
    user.value = auth.currentUser
    await loadProfile(auth.currentUser)
  }

  return {
    user, profile, loadingAuth,
    isAdmin, isGuest, keysLocked, unlockKeys,
    getLimits, init, logout, saveFreesoundApiKey, saveAiApiKey,
  }
})