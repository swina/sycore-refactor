/**
 * demo-state.ts — the browser's SY.CORE state in a file, for the guide screenshots (scripts/guide-shots).
 *
 * `SY_DEMO_EXPORT()` in the browser console downloads `sycore-demo-state.json`: every localStorage key and every
 * IndexedDB record (s1core_db) of this computer's work — MIDI Flow, devices, banks, Sequencer, songs, desktops… —
 * and the names of the MIDI ports (the screenshots' virtual ports take them). Left out, never in the file: the
 * personal things (AI keys and prompts, Freesound's key, tokens, the profile), and what can't travel (folder
 * handles, cached audio). Blobs (device pictures) are written as base64.
 * The runner restores it in a clean browser before the app starts (scripts/guide-shots/restore-state.js).
 */
import { DB_NAME, DB_VERSION, STORES, openDb } from '@/lib/db/connection'

export const DEMO_FORMAT = 'sycore-demo-state'

/** Keys / stores never written: personal, secret, or not portable. */
const SECRET_KEY = /SYCORE_AI_|api[_-]?key|token|secret|password|passwd|credential|^firebase:/i
export const SKIP_STORES = new Set(['users', 'support_tickets', 'freesound_cache', 'sound_folder_handles', 'timeline_audio_cache', 'backing_tracks', 'user_backing_tracks'])
const MAX_BLOB = 2 * 1024 * 1024

export const keepKey = (k: string) => !SECRET_KEY.test(k)

async function encode(v: unknown): Promise<unknown> {
  if (v instanceof Blob) {
    if (v.size > MAX_BLOB) return null
    const buf = new Uint8Array(await v.arrayBuffer())
    let s = ''
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    return { __blob: btoa(s), type: v.type }
  }
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return null
  if (Array.isArray(v)) return Promise.all(v.map(encode))
  if (v && typeof v === 'object') {
    if (typeof (v as any).kind === 'string' && typeof (v as any).getFile === 'function') return null   // a FileSystemHandle
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) if (keepKey(k) || typeof x !== 'string') out[k] = await encode(x)
    return out
  }
  return v
}

export async function exportDemoState() {
  const localStorageOut: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!
    if (keepKey(k)) localStorageOut[k] = localStorage.getItem(k) ?? ''
  }
  const db = await openDb()
  const idb: Record<string, [unknown, unknown][]> = {}
  for (const store of Object.keys(STORES)) {
    if (SKIP_STORES.has(store) || !db.objectStoreNames.contains(store)) continue
    const [keys, values] = await new Promise<[IDBValidKey[], unknown[]]>((res, rej) => {
      const os = db.transaction(store, 'readonly').objectStore(store)
      const rk = os.getAllKeys(), rv = os.getAll()
      rv.onsuccess = () => res([rk.result, rv.result])
      rv.onerror = () => rej(rv.error)
    })
    const rows: [unknown, unknown][] = []
    for (let i = 0; i < keys.length; i++) {
      if (typeof keys[i] === 'string' && !keepKey(keys[i] as string)) continue
      const v = await encode(values[i])
      if (v != null) rows.push([STORES[store] ? null : keys[i], v])
    }
    idb[store] = rows
  }
  let midiPorts = { inputs: [] as string[], outputs: [] as string[] }
  try {
    const a = await navigator.requestMIDIAccess?.()
    if (a) midiPorts = { inputs: [...a.inputs.values()].map(p => p.name ?? ''), outputs: [...a.outputs.values()].map(p => p.name ?? '') }
  } catch { /* no MIDI */ }
  // the stores and the version: the restore makes the same database (the app then opens it as its own)
  return { format: DEMO_FORMAT, version: 1, at: new Date().toISOString(), db: DB_NAME, dbVersion: DB_VERSION, stores: STORES, localStorage: localStorageOut, idb, midiPorts }
}

/** The console command: the state downloaded as a file. */
export async function downloadDemoState() {
  const s = await exportDemoState()
  const blob = new Blob([JSON.stringify(s)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'sycore-demo-state.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  const n = Object.values(s.idb).reduce((m, r) => m + r.length, 0)
  console.log(`[SY.CORE] demo state: ${Object.keys(s.localStorage).length} localStorage keys, ${n} IndexedDB records, ${s.midiPorts.outputs.length} MIDI outputs — ${a.download}`)
  return a.download
}

if (typeof window !== 'undefined') (window as any).SY_DEMO_EXPORT = downloadDemoState
