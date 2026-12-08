/**
 * backup.ts — the user's own MicroFreak presets, saved to a file and added back (no MIDI Control Center).
 *
 * Export: the presets that are the user's — the slots SY.CORE wrote (remembered), and the free slots of the
 * bank (the Sync's layout: after its presets, or named Init then) that are no longer named Init — each read
 * whole (146 rows: the sound and its sequences A / B) into one JSON file.
 * Restore: never over the user's bank — each preset is ADDED on the next slot named Init (the editor's own
 * write: guarded, acknowledged, read back and compared). The file is SY.CORE's, not MCC's .mfprojz.
 */
import { ref, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import { CHUNKS_FULL, PRESET_SLOTS, cleanName, isWritableSlot, type SlotLayout } from './sysex'

export const BACKUP_FORMAT = 'sycore-microfreak-presets'

export interface BackupPreset { slot: number; name: string; category: number; rows: number[][] }
export interface MfBackup { format: typeof BACKUP_FORMAT; version: 1; exportedAt: string; presets: BackupPreset[] }

// ── The slots SY.CORE wrote: slot → name (the user's presets, even after a new Sync) ──
const LS_MINE = 'SYCORE_MF_MY_SLOTS'
function readMine(): Record<number, string> {
  try { const v = JSON.parse(localStorage.getItem(userKey(LS_MINE)) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
}
export const mySlots = ref<Record<number, string>>(readMine())
watch(mySlots, v => { try { localStorage.setItem(userKey(LS_MINE), JSON.stringify(v)) } catch {} }, { deep: true })
export function rememberMySlot(slot: number, name: string): void {
  mySlots.value = { ...mySlots.value, [slot]: name }
}

/** A slot no longer the user's (deleted: back to Init). */
export function forgetMySlot(slot: number): void {
  if (!(slot in mySlots.value)) return
  const next = { ...mySlots.value }
  delete next[slot]
  mySlots.value = next
}

/** The Sync layout once `slot` is Init again: a slot inside the bank becomes one of its free Init slots. */
export function layoutWithInit(layout: SlotLayout | null, slot: number): SlotLayout | null {
  if (!layout || slot >= layout.firstFree || layout.inits.includes(slot)) return layout
  return { ...layout, inits: [...layout.inits, slot].sort((a, b) => a - b) }
}

const isInitName = (n: string | null | undefined) => /^init$/i.test((n ?? '').trim())

/** The slots that may be the user's, in order: written by SY.CORE, and the bank's free area (to check by name). */
export function candidateSlots(layout: SlotLayout | null | undefined, mine: Record<number, string>): number[] {
  const set = new Set<number>(Object.keys(mine).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= PRESET_SLOTS))
  for (let n = 1; n <= PRESET_SLOTS; n++) if (isWritableSlot(n, layout)) set.add(n)
  return [...set].sort((a, b) => a - b)
}

/** The user's presets among slots and their names (read on the unit): not Init, not empty. */
export function ownPresets(named: { slot: number; name: string | null }[]): { slot: number; name: string }[] {
  return named.filter(x => x.name && !isInitName(x.name)).map(x => ({ slot: x.slot, name: x.name! }))
}

export function makeBackup(presets: BackupPreset[], at = new Date().toISOString()): MfBackup {
  return { format: BACKUP_FORMAT, version: 1, exportedAt: at, presets }
}

/** A file read back: its presets (only whole ones: 146 rows of bytes, a name), else an error. */
export function parseBackup(text: string): { presets: BackupPreset[] } | { error: string } {
  let j: any
  try { j = JSON.parse(text) } catch { return { error: 'Not a JSON file.' } }
  if (j?.format !== BACKUP_FORMAT || !Array.isArray(j.presets)) return { error: 'Not a SY.CORE MicroFreak presets file.' }
  const ok = (r: unknown) => Array.isArray(r) && r.length === CHUNKS_FULL && r.every(row => Array.isArray(row) && row.every(b => Number.isInteger(b) && b >= 0 && b <= 255))
  const presets = j.presets
    .filter((p: any) => ok(p?.rows) && typeof p?.name === 'string' && cleanName(p.name))
    .map((p: any) => ({ slot: Number(p.slot) || 0, name: cleanName(p.name), category: Number.isInteger(p.category) ? p.category : 0, rows: p.rows }))
  if (!presets.length) return { error: 'No whole preset in the file.' }
  return { presets }
}

export const backupFileName = (at = new Date()) => `microfreak-my-presets-${at.toISOString().slice(0, 10)}.json`
