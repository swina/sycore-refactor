import { describe, it, expect } from 'vitest'
import { restoreLocalStorage, isBackup, isLegacySession, backupSummary, backupFileName } from '@/lib/backup'
import { WORK_UID } from '@/lib/work-uid'

class MemStorage {
  m = new Map<string, string>()
  get length() { return this.m.size }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, String(v)) }
  removeItem(k: string) { this.m.delete(k) }
  clear() { this.m.clear() }
}
const w = (k: string) => `${WORK_UID}_${k}`

describe('Backup & Restore', () => {
  it('restore replaces the work keys, keeps secrets and other profiles', () => {
    const s = new MemStorage()
    s.setItem(w('SYCORE_SEQ'), 'old')
    s.setItem(w('SYCORE_NEW_PROJECT'), 'made after the backup')
    s.setItem(w('SYCORE_AI_KEY'), 'secret')            // personal: never in a backup, never removed
    s.setItem('otheruid_SYCORE_SEQ', 'other profile')  // another profile's data: untouched
    const r = restoreLocalStorage(s as unknown as Storage, { [w('SYCORE_SEQ')]: 'saved', SYCORE_MF_WELCOME_DONE: '1' })
    expect(s.getItem(w('SYCORE_SEQ'))).toBe('saved')
    expect(s.getItem(w('SYCORE_NEW_PROJECT'))).toBeNull()
    expect(s.getItem(w('SYCORE_AI_KEY'))).toBe('secret')
    expect(s.getItem('otheruid_SYCORE_SEQ')).toBe('other profile')
    expect(s.getItem('SYCORE_MF_WELCOME_DONE')).toBe('1')
    expect(r).toEqual({ removed: 1, written: 2 })
  })
  it('a secret key in a file is not written', () => {
    const s = new MemStorage()
    restoreLocalStorage(s as unknown as Storage, { [w('SYCORE_AI_KEY')]: 'x' })
    expect(s.length).toBe(0)
  })
  it('knows a backup, a demo state and an old User Session file', () => {
    const b = { format: 'sycore-backup', version: 1, at: '2026-12-08T10:00:00Z', localStorage: { a: '1' }, idb: { s: [[null, {}], [null, {}]] } }
    expect(isBackup(b)).toBe(true)
    expect(isBackup({ ...b, format: 'sycore-demo-state' })).toBe(true)
    expect(isBackup({ app: 'SY.CORE', data: {} })).toBe(false)
    expect(isLegacySession({ app: 'SY.CORE', version: '1.1', data: {} })).toBe(true)
    expect(isLegacySession(b)).toBe(false)
    expect(backupSummary(b as any)).toEqual({ at: b.at, keys: 1, records: 2 })
  })
  it('file name', () => {
    expect(backupFileName(new Date('2026-12-08T10:20:30.456Z'))).toBe('SYCORE_Backup_2026-12-08T10-20-30.json')
    expect(backupFileName(new Date('2026-12-08T10:20:30Z'), 'before-restore')).toBe('SYCORE_Backup_before-restore_2026-12-08T10-20-30.json')
  })
})
