import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// open access phase 1 (docs/plans/open-access.md): no login → the guest, the whole app
describe('guest by default', () => {
  beforeEach(() => { localStorage.clear(); vi.resetModules(); setActivePinia(createPinia()) })

  it('no session: the guest, not stored as a session', async () => {
    const { auth, GUEST_UID } = await import('@/lib/auth')
    expect(auth.currentUser?.uid).toBe(GUEST_UID)
    expect(auth.currentUser?.isAnonymous).toBe(true)
    expect(localStorage.getItem('s1core_session')).toBeNull()
  })

  it('a stored session is kept; signing out goes back to the guest', async () => {
    localStorage.setItem('s1core_session', JSON.stringify({ uid: 'abc', email: 'a@b.c', isAnonymous: false }))
    const { auth, GUEST_UID } = await import('@/lib/auth')
    expect(auth.currentUser?.uid).toBe('abc')
    await auth.signOut()
    expect(auth.currentUser?.uid).toBe(GUEST_UID)
    expect(localStorage.getItem('s1core_session')).toBeNull()
  })

  it('the guest: isGuest, full limits, profile only in memory', async () => {
    const { useAuthStore } = await import('@/stores/useAuthStore')
    const s = useAuthStore()
    s.init()
    await vi.waitFor(() => expect(s.loadingAuth).toBe(false))
    expect(s.isGuest).toBe(true)
    expect(s.profile?.role).toBe('producer')
    const l = s.getLimits()
    expect(l.features.seqGen).toBe(true)
    expect(l.features.aiPrompt).toBe(true)
    expect(s.getLimits('demo').slots).toBe(Infinity) // no role limits in the local app
  })
})
