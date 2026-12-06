import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import {
  isProfileUid, profilesInStorage, adoptedProfile, migrateLocalData, migrateIdbData, importProfileData,
  DATA_V2_FLAG, DATA_V2_IDB_FLAG,
} from '@/lib/data-v2'
import { openDb } from '@/lib/db/connection'
import { doc, getDoc, setDoc, collection, getDocs } from '@/lib/idb'

const uidOf = (email: string) => btoa(email).replace(/=/g, '')
const ME = uidOf('me@x.io')
const OTHER = uidOf('other@x.io')

async function putRaw(store: string, value: any, key?: string) {
  const db = await openDb()
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(store, 'readwrite')
    key === undefined ? tx.objectStore(store).put(value) : tx.objectStore(store).put(value, key)
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
  })
}
async function getRaw(store: string, key: string) {
  const db = await openDb()
  return new Promise<any>((res, rej) => {
    const r = db.transaction(store, 'readonly').objectStore(store).get(key)
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
}

describe('open access phase 2: the work data becomes the computer\'s', () => {
  beforeEach(() => localStorage.clear())

  it('a profile uid is btoa(email); plain keys are not profiles', () => {
    expect(isProfileUid(ME)).toBe(true)
    expect(isProfileUid('SYCORE')).toBe(false)
    expect(isProfileUid('S1')).toBe(false)
    expect(isProfileUid('anon')).toBe(false)
    expect(isProfileUid('demo-guest')).toBe(true)
  })

  it('the logged-in profile is adopted, else the one with the most data', () => {
    localStorage.setItem(`${ME}_SYCORE_WORKSPACE`, '1')
    localStorage.setItem(`${OTHER}_SYCORE_WORKSPACE`, '1')
    localStorage.setItem(`${OTHER}_S1_MIX_MASTER`, '1')
    localStorage.setItem('SYCORE_THEME', 'x')
    expect([...profilesInStorage().entries()].sort()).toEqual([[ME, 1], [OTHER, 2]].sort())
    expect(adoptedProfile()).toBe(OTHER)
    localStorage.setItem('s1core_session', JSON.stringify({ uid: ME, isAnonymous: false }))
    expect(adoptedProfile()).toBe(ME)
  })

  it('moves the adopted work keys to anon_, AI keys stay personal, others untouched, once', () => {
    localStorage.setItem('s1core_session', JSON.stringify({ uid: ME, isAnonymous: false }))
    localStorage.setItem(`${ME}_SYCORE_WORKSPACE`, 'mine')
    localStorage.setItem(`${ME}_SYCORE_AI_CONFIG`, 'secret')
    localStorage.setItem(`${OTHER}_SYCORE_WORKSPACE`, 'theirs')
    localStorage.setItem('anon_SYCORE_WORKSPACE', 'guest')
    const r = migrateLocalData()
    expect(r).toEqual({ adopted: ME, moved: 1 })
    expect(localStorage.getItem('anon_SYCORE_WORKSPACE')).toBe('mine')
    expect(localStorage.getItem(`${ME}_SYCORE_WORKSPACE`)).toBeNull()
    expect(localStorage.getItem(`${ME}_SYCORE_AI_CONFIG`)).toBe('secret')
    expect(localStorage.getItem(`${OTHER}_SYCORE_WORKSPACE`)).toBe('theirs')
    expect(JSON.parse(localStorage.getItem(DATA_V2_FLAG)!).adopted).toBe(ME)
    expect(migrateLocalData()).toBeNull()
  })

  it('IndexedDB: the adopted records become the computer\'s (read under any profile), replaced ones kept as bak-', async () => {
    localStorage.setItem(`${ME}_SYCORE_WORKSPACE`, 'mine')
    localStorage.setItem('anon_SYCORE_WORKSPACE', 'guest')
    migrateLocalData()
    await putRaw('user_sequences', { id: `${ME}__s1`, name: 'Mine' })
    await putRaw('user_sequences', { id: 'anon__s1', name: 'Guest' })
    await putRaw('kv_large', { big: 1 }, `${ME}_SYCORE_DRUM`)
    await migrateIdbData()
    expect(localStorage.getItem(DATA_V2_IDB_FLAG)).not.toBeNull()
    // any uid in the path reads the computer's records
    expect((await getDoc(doc(null as any, 'users', OTHER, 'sequences', 's1'))).data()?.name).toBe('Mine')
    expect((await getDocs(collection(null as any, 'users', 'whoever', 'sequences'))).docs.map(d => d.id)).toEqual(['s1'])
    expect((await getRaw('user_sequences', 'bak-anon__s1'))?.name).toBe('Guest')
    expect(await getRaw('user_sequences', `${ME}__s1`)).toBeUndefined()
    expect(await getRaw('kv_large', 'anon_SYCORE_DRUM')).toEqual({ big: 1 })
    expect(await getRaw('kv_large', 'bak-anon_SYCORE_WORKSPACE')).toBe('guest')
    // writes go to the computer's too
    await setDoc(doc(null as any, 'users', ME, 'sequences', 's2'), { name: 'New' })
    expect((await getRaw('user_sequences', 'anon__s2'))?.name).toBe('New')
  })

  it('import from another profile: its work data replaces the computer\'s', async () => {
    localStorage.setItem(`${OTHER}_SYCORE_WORKSPACE`, 'theirs')
    localStorage.setItem('anon_SYCORE_WORKSPACE', 'mine')
    const r = await importProfileData(OTHER)
    expect(r.keys).toBe(1)
    expect(localStorage.getItem('anon_SYCORE_WORKSPACE')).toBe('theirs')
    expect(await getRaw('kv_large', 'bak-anon_SYCORE_WORKSPACE')).toBe('mine')
  })
})
