// Sequencer P1–P8 → targets: per lane (Seq, Bass, Arp; every bank), a table of devices of MIDI Flow,
// each on its own MIDI channel, with the CC that each of the lane's eight parameters moves on it.
// A CC of 0 = that parameter isn't sent to the device (the steps still have it: Generate makes it).
// With rows the table decides alone; with none P1 / P2 go out as before (the bank's CC, lane CH, cables).
import { PARAM_OFF, type DeviceParamRoutes } from '@/lib/seq-device-params'

export const PARAM_COUNT = 8
/** P1…P8 */
export const PARAM_NUMBERS = Array.from({ length: PARAM_COUNT }, (_, i) => i + 1)
/** P3…P8: the ones with no CC of the bank (their RND% is the bank's `extraParamVariations`) */
export const EXTRA_PARAM_NUMBERS = PARAM_NUMBERS.slice(2)
export const DEFAULT_PARAM_VALUE = 64
export const DEFAULT_PARAM_VARIATION = 25

/** A step's field for P`k`: param1Value … param8Value. */
export const paramKey = (k: number) => `param${k}Value`

export type ParamLane = 'main' | 'bass' | 'arp'
export const PARAM_LANES: ParamLane[] = ['main', 'bass', 'arp']

export interface ParamTargetRow {
  device: string
  /** 1–16 */
  ch: number
  /** P1…P8: CC 1–127, 0 = not sent */
  ccs: number[]
}
export type ParamTargetTables = Record<ParamLane, ParamTargetRow[]>

const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt
}

export const emptyCcs = () => Array(PARAM_COUNT).fill(0)

export function normalizeRow(r: any): ParamTargetRow | null {
  if (!r || typeof r !== 'object') return null
  const ccs = emptyCcs()
  if (Array.isArray(r.ccs)) for (let i = 0; i < PARAM_COUNT; i++) ccs[i] = clampInt(r.ccs[i], 0, 127, 0)
  return { device: typeof r.device === 'string' ? r.device : '', ch: clampInt(r.ch, 1, 16, 1), ccs }
}

export function normalizeTables(o: any): ParamTargetTables {
  const out = { main: [], bass: [], arp: [] } as ParamTargetTables
  if (o && typeof o === 'object') {
    for (const lane of PARAM_LANES) {
      if (Array.isArray(o[lane])) out[lane] = o[lane].map(normalizeRow).filter(Boolean) as ParamTargetRow[]
    }
  }
  return out
}

/** The table decides (a row with a device), else the old P1 / P2 path. */
export const tableActive = (rows: readonly ParamTargetRow[]) => rows.some(r => !!r.device)

export interface ParamSend { device: string; ch: number; cc: number; value: number }

/** What a step sends: every row with a device, every parameter with a CC. */
export function stepSends(rows: readonly ParamTargetRow[], step: Record<string, any>): ParamSend[] {
  const out: ParamSend[] = []
  for (const r of rows) {
    if (!r.device) continue
    for (let i = 0; i < PARAM_COUNT; i++) {
      const cc = r.ccs[i]
      if (!(cc >= 1 && cc <= 127)) continue
      const v = Number(step?.[paramKey(i + 1)])
      out.push({ device: r.device, ch: r.ch, cc, value: Number.isFinite(v) ? clampInt(v, 0, 127, DEFAULT_PARAM_VALUE) : DEFAULT_PARAM_VALUE })
    }
  }
  return out
}

/** The first CC the table gives P`k` (for Generate's base value: the preset's value of that CC); null: none. */
export function firstCcOf(rows: readonly ParamTargetRow[], k: number): number | null {
  for (const r of rows) { const cc = r.ccs[k - 1]; if (r.device && cc >= 1 && cc <= 127) return cc }
  return null
}

/**
 * The old P1 / P2 → MIDI Flow device routes (Main lane) as rows: each device cabled or with a route gets
 * a row — its own CC, the bank's (no route of its own), or 0 (off) — so the same CCs go out as before.
 */
export function rowsFromDeviceRoutes(
  devices: readonly string[], routes: DeviceParamRoutes, p1cc: number | null, p2cc: number | null, chOf: (device: string) => number,
): ParamTargetRow[] {
  const ccFor = (own: number | null | undefined, bank: number | null) =>
    own === undefined || own === null ? clampInt(bank, 0, 127, 0) : own === PARAM_OFF ? 0 : clampInt(own, 0, 127, 0)
  return [...new Set(devices)].map(device => {
    const r = routes[device]
    const ccs = emptyCcs()
    ccs[0] = ccFor(r?.p1, p1cc)
    ccs[1] = ccFor(r?.p2, p2cc)
    return { device, ch: clampInt(chOf(device), 1, 16, 1), ccs }
  })
}
