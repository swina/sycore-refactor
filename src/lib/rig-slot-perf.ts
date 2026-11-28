/**
 * rig-slot-perf.ts — the Rig's Performance settings per row and slot (A–H): Density, Swing, Gate,
 * Intensity, Transpose (its place in the cycle) and, on the Sequencer rows, Key CP / Own / Key / Stay.
 *
 * The row's knobs stay what the apps read; each slot keeps its own copy. The row's slot is the one
 * playing (stopped: the last one that played). When it changes, the slot's settings come onto the row
 * (a slot never set takes the row's as they are: nothing changes at first); a change while it is the
 * row's slot is kept in it. Saved with the session (core/sessions.ts).
 */
import { seqKeyModeOf, type SeqKeyMode } from './seq-key-mode'

export const SLOT_PERF_SLOTS = 8

export interface SlotPerf {
  density: number
  swing: number
  gate: number
  intensity: number
  /** the place in TRANSPOSE_CYCLE (rig-actions.ts) */
  transpose: number
  /** Sequencer rows only: CP / Own / Key / Stay (lib/seq-key-mode.ts) */
  keyMode?: SeqKeyMode
}
/** row id → its slots (null: never set) */
export type SlotPerfMap = Record<string, (SlotPerf | null)[]>

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d

function parsePerf(v: any): SlotPerf | null {
  if (!v || typeof v !== 'object') return null
  const p: SlotPerf = {
    density: num(v.density, 0, 127, 64),
    swing: num(v.swing, 0, 127, 0),
    gate: num(v.gate, 0, 127, 127),
    intensity: num(v.intensity, 0, 127, 127),
    transpose: num(v.transpose, 0, 7, 0),
  }
  const km = seqKeyModeOf(v.keyMode) ?? (typeof v.keyCp === 'boolean' ? (v.keyCp ? 'cp' : 'own') : null) // (keyCp: saved before)
  if (km) p.keyMode = km
  return p
}

/** A saved map (anything else: empty). */
export function parseSlotPerf(raw: unknown): SlotPerfMap {
  const out: SlotPerfMap = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [id, slots] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(slots)) continue
    out[id] = Array.from({ length: SLOT_PERF_SLOTS }, (_, i) => parsePerf(slots[i]))
  }
  return out
}

const samePerf = (a: SlotPerf | null | undefined, b: SlotPerf) =>
  !!a && a.density === b.density && a.swing === b.swing && a.gate === b.gate && a.intensity === b.intensity
  && a.transpose === b.transpose && a.keyMode === b.keyMode

/**
 * Follows each row's slot. `step` with the row's slot now and its settings now: the settings to put
 * on the row (its slot changed to one already set), or null (the row's settings are kept in its slot).
 */
export class SlotPerfFollow {
  private seen = new Map<string, number | null>()
  constructor(public map: SlotPerfMap) {}

  /** The slot a row's settings go to now (null: none yet). */
  slotOf(id: string): number | null {
    return this.seen.get(id) ?? null
  }

  /** Forget the slots seen (a map loaded): the next step puts each row's slot settings on it. */
  reset(map?: SlotPerfMap): void {
    if (map) this.map = map
    this.seen.clear()
  }

  step(id: string, slot: number | null, now: SlotPerf): SlotPerf | null {
    const was = this.seen.has(id) ? this.seen.get(id)! : undefined
    if (slot === null || slot < 0 || slot >= SLOT_PERF_SLOTS) {
      // stopped: the last slot that played keeps the changes
      if (was === undefined || was === null) { this.seen.set(id, null); return null }
      slot = was
    }
    const slots = (this.map[id] ??= Array(SLOT_PERF_SLOTS).fill(null))
    if (was !== slot) {
      this.seen.set(id, slot)
      const saved = slots[slot]
      if (saved && !samePerf(saved, now)) return { ...saved }
      if (!saved) slots[slot] = { ...now }
      return null
    }
    if (!samePerf(slots[slot], now)) slots[slot] = { ...now }
    return null
  }
}
