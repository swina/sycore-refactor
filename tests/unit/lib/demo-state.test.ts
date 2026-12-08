import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { exportDemoState, keepKey } from '@/lib/demo-state'
import { openDb } from '@/lib/db/connection'

// The browser's state for the guide screenshots: the work, never the personal things
describe('demo state', () => {
  beforeEach(() => localStorage.clear())
  it('keeps the work, leaves out AI keys, tokens, the profile', async () => {
    localStorage.setItem('anon_SYCORE_MF_SLOT_LAYOUT', '{"presets":468}')
    localStorage.setItem('guest_SYCORE_AI_CONFIG', '{"key":"sk-x"}')
    localStorage.setItem('SYCORE_LIVE_TOKEN', 'x')
    const db = await openDb()
    await new Promise(r => { const tx = db.transaction(['users', 'user_presets'], 'readwrite'); tx.objectStore('users').put({ id: 'u', freesoundApiKey: 'k' }); tx.objectStore('user_presets').put({ id: 'p1', name: 'Pad', apiKey: 'secret', author: 'me' }); tx.oncomplete = r })
    const s = await exportDemoState()
    expect(Object.keys(s.localStorage)).toEqual(['anon_SYCORE_MF_SLOT_LAYOUT'])
    expect(s.idb.users).toBeUndefined()
    expect(s.idb.user_presets).toEqual([[null, { id: 'p1', name: 'Pad', author: 'me' }]])
    expect(keepKey('SYCORE_MF_MY_SLOTS')).toBe(true)
  })
})
