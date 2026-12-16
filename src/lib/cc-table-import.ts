/**
 * Reads a CC mapping file into a virtual instrument's CC table (VirtualInstrumentCcTableModal.vue).
 *
 * Accepted shapes:
 *  - a device CC export with `controllers: [{ cc, name, description?, group? }]`
 *    (e.g. src/data/midi-cc/sycore-rs802-midi-cc.json)
 *  - `{ ccTable: [{ cc, name }] }` or a plain array of `{ cc, name }`
 *  - `{ ccMap: { name: cc } }` (names taken from the keys)
 * Bank select (0 / 32) and channel mode messages (120–127) are left out, as in the factory templates.
 * A CC listed twice keeps its first name.
 */
import type { VirtualCcMapping } from '@/types/midi'

const SKIP = new Set([0, 32, 120, 121, 122, 123, 124, 125, 126, 127])

function toRow(raw: unknown): VirtualCcMapping | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const cc = typeof r.cc === 'string' ? parseInt(r.cc, 10) : r.cc
  if (typeof cc !== 'number' || !Number.isInteger(cc) || cc < 0 || cc > 127) return null
  const name = [r.name, r.label, r.parameter].find(v => typeof v === 'string' && v.trim()) as string | undefined
  return { cc, name: name?.trim() ?? `CC ${cc}` }
}

export function parseCcTableFile(data: unknown): VirtualCcMapping[] {
  let rows: unknown[] | null = null
  if (Array.isArray(data)) rows = data
  else if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    if (Array.isArray(d.controllers)) rows = d.controllers
    else if (Array.isArray(d.ccTable)) rows = d.ccTable
    else if (d.ccMap && typeof d.ccMap === 'object') {
      rows = Object.entries(d.ccMap as Record<string, unknown>).map(([name, cc]) => ({ cc, name }))
    }
  }
  if (!rows) throw new Error('No CC list found (expected controllers, ccTable, ccMap or an array of { cc, name })')
  const out: VirtualCcMapping[] = []
  const seen = new Set<number>()
  for (const raw of rows) {
    const row = toRow(raw)
    if (!row || SKIP.has(row.cc) || seen.has(row.cc)) continue
    seen.add(row.cc)
    out.push(row)
  }
  if (!out.length) throw new Error('The file has no usable CC entries')
  return out
}

/** The file's rows first, in its order and with its names; rows of `table` whose CC the file lacks are kept after. */
export function applyCcImport(table: VirtualCcMapping[], imported: VirtualCcMapping[]): VirtualCcMapping[] {
  const inFile = new Set(imported.map(r => r.cc))
  return [...imported.map(r => ({ ...r })), ...table.filter(r => !inFile.has(r.cc)).map(r => ({ ...r }))]
}
