/**
 * backup.ts — Backup & Restore: all of this computer's SY.CORE work in one file, and back.
 *
 * The file is the same state the guide screenshots use (demo-state.ts exportDemoState): every localStorage key
 * and IndexedDB record of the work — MIDI Flow, devices, banks, Sequencer, Drum, songs, Rig, projects,
 * desktops… Left out: the personal things (AI keys and prompts, Freesound's key, tokens, the profile) and what
 * can't travel (folder handles, cached / backing audio).
 *
 * Restore replaces the work: the work's localStorage keys (WORK_UID_…) not in the file are removed, the ones in it
 * written; every IndexedDB store the file has is emptied and filled from it. The personal keys and the stores
 * left out are not touched. Then the page reloads (the stores read their data at start).
 */
import { exportDemoState, keepKey, SKIP_STORES, DEMO_FORMAT } from '@/lib/demo-state'
import { openDb } from '@/lib/db/connection'
import { WORK_UID } from '@/lib/work-uid'

export const BACKUP_FORMAT = 'sycore-backup'

export interface BackupState {
  format: string
  version: number
  at: string
  localStorage: Record<string, string>
  idb: Record<string, [unknown, unknown][]>
  [k: string]: unknown
}

export const isBackup = (s: any): s is BackupState =>
  !!s && (s.format === BACKUP_FORMAT || s.format === DEMO_FORMAT) && typeof s.localStorage === 'object' && typeof s.idb === 'object'

/** The old User Session file (session-manager.js exportSession, v1.x). */
export const isLegacySession = (s: any) => !!s && s.app === 'SY.CORE' && !!s.data && !s.format

export async function exportBackup(): Promise<BackupState> {
  return { ...(await exportDemoState()), format: BACKUP_FORMAT } as BackupState
}

export function backupFileName(at = new Date(), tag = '') {
  return `SYCORE_Backup_${tag ? tag + '_' : ''}${at.toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`
}

export function downloadJson(data: unknown, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** What a backup holds, to show before restoring. */
export function backupSummary(s: BackupState) {
  return {
    at: s.at,
    keys: Object.keys(s.localStorage).length,
    records: Object.values(s.idb).reduce((n, rows) => n + rows.length, 0),
  }
}

function decode(v: any): any {
  if (Array.isArray(v)) return v.map(decode)
  if (v && typeof v === 'object') {
    if (typeof v.__blob === 'string') {
      const b = atob(v.__blob); const u = new Uint8Array(b.length)
      for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i)
      return new Blob([u], { type: v.type || '' })
    }
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = decode(x)
    return o
  }
  return v
}

/** The localStorage part of a restore (pure on a Storage, for the tests). */
export function restoreLocalStorage(storage: Storage, saved: Record<string, string>) {
  const work = `${WORK_UID}_`
  const drop: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i)!
    if (k.startsWith(work) && keepKey(k) && !(k in saved)) drop.push(k)
  }
  drop.forEach(k => storage.removeItem(k))
  let n = 0
  for (const [k, v] of Object.entries(saved)) if (keepKey(k)) { storage.setItem(k, v); n++ }
  return { removed: drop.length, written: n }
}

export async function restoreBackup(s: BackupState) {
  if (!isBackup(s)) throw new Error('Not a SY.CORE backup file.')
  const ls = restoreLocalStorage(localStorage, s.localStorage)
  const db = await openDb()
  let records = 0
  for (const [store, rows] of Object.entries(s.idb)) {
    if (SKIP_STORES.has(store) || !db.objectStoreNames.contains(store)) continue
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store)
      os.clear()
      for (const [key, value] of rows) { if (key == null) os.put(decode(value)); else os.put(decode(value), key as IDBValidKey); records++ }
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
    })
  }
  return { ...ls, records }
}
