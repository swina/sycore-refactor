import { describe, it, expect, beforeEach, vi } from 'vitest'
import 'fake-indexeddb/auto'
import { setActivePinia, createPinia } from 'pinia'
import { deriveKey, newSalt, seal, unseal, unlockSecrets, secretKeyOf, lockSecrets } from '@/lib/secrets'

describe('personal keys sealed with the password (open access phase 3)', () => {
  it('seal / unseal round trip; another password cannot read it', async () => {
    const salt = newSalt()
    const k = await deriveKey('pw-one', salt, 1000)
    const sealed = await seal(k, 'sk-secret')
    expect(sealed.startsWith('v1.')).toBe(true)
    expect(sealed).not.toContain('sk-secret')
    expect(await unseal(k, sealed)).toBe('sk-secret')
    const wrong = await deriveKey('pw-two', salt, 1000)
    await expect(unseal(wrong, sealed)).rejects.toThrow()
  })

  it('unlocked in this tab (sessionStorage) until logout', async () => {
    lockSecrets()
    await unlockSecrets('u1', 'pw', newSalt())
    expect(await secretKeyOf('u1')).not.toBeNull()
    lockSecrets()
    expect(await secretKeyOf('u1')).toBeNull()
  })
})

describe('a profile with keys: sealed in the store, plain only in memory', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.resetModules(); setActivePinia(createPinia()) })

  it('sign up → save keys sealed; a clear key from before is sealed on load; locked without the password', async () => {
    const authMod = await import('@/lib/auth')
    const { getDoc, setDoc, doc } = await import('@/lib/idb')
    const email = `t${Date.now()}@x.io`
    const { user } = await authMod.createUserWithEmailAndPassword(authMod.auth, email, 'pw')
    const { useAuthStore } = await import('@/stores/useAuthStore')
    const s = useAuthStore()
    s.init()
    await vi.waitFor(() => expect(s.profile?.uid).toBe(user.uid))
    expect(s.keysLocked).toBe(false)

    expect(await s.saveFreesoundApiKey('fs-123')).toBe(true)
    let raw = (await getDoc(doc(null as any, 'users', user.uid))).data() as any
    expect(raw.freesoundApiKey).toBeUndefined()
    expect(raw.freesoundApiKeySealed).toMatch(/^v1\./)
    expect(s.profile?.freesoundApiKey).toBe('fs-123')

    // a key stored in clear before phase 3: sealed when the profile loads unlocked
    await setDoc(doc(null as any, 'users', user.uid), { aiApiKey: 'sk-old' }, { merge: true })
    await (s as any).unlockKeys('pw')
    expect(s.profile?.aiApiKey).toBe('sk-old')
    raw = (await getDoc(doc(null as any, 'users', user.uid))).data() as any
    expect(raw.aiApiKey).toBeUndefined()
    expect(raw.aiApiKeySealed).toMatch(/^v1\./)

    // another tab: no key in memory / sessionStorage → locked, nothing plain in the profile
    lockSecrets()
    expect(await s.unlockKeys('wrong')).toBe(false)
    expect(await s.unlockKeys('pw')).toBe(true)
    expect(s.profile?.freesoundApiKey).toBe('fs-123')
  })
})
