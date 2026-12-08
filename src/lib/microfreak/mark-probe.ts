/**
 * mark-probe.ts — a test, on the unit, of a mark SY.CORE could leave in its own presets (so a Sync would
 * know them on any browser, 2026-12-07). The zones every dump read so far leaves unused (11 dumps: factory,
 * saved on the unit, written by SY.CORE, the Init template):
 *   gap  — 1188..1979, after the parameter sections (byte 1187 = 20), all FF;
 *   tail — 4064..4087, after Seq B's trailer, all 00;
 *   step — bytes 14..15 of every step, all 00.
 * The probe writes a preset with a different mark in each zone; the unit then saves it itself (a knob turned,
 * Save on the same slot); the probe reads it back: a mark still there survives the unit's own save.
 * The name reply's bytes 9..20 are shown too. Read on 1, 128–130, 300, 440–512 (docs/notes/microfreak-mark-test.json,
 * 2026-12-07): no mark of who wrote a preset — factory 440..448 and SY.CORE's 449..468 alike (12 = 10, 18 = 01),
 * an Init slot 12 = 18 (bit 3: empty); 20 = 31 / 32 / 33… on factory presets, 33 on all SY.CORE's and the Init slots
 * (and factory 1): the preset's format, not its origin. So the mark, if any, has to be in the preset.
 */
import { unpack7, pack7, hex, type Rows } from './sysex'

export type MarkZone = 'gap' | 'tail' | 'stepA' | 'stepB'
const ascii = (s: string) => s.split('').map(c => c.charCodeAt(0))
export const MARKS: Record<MarkZone, { at: number; bytes: number[]; was: number; label: string }> = {
  gap: { at: 1188, bytes: ascii('SYCGAP01'), was: 0xff, label: 'after the parameters (1188)' },
  tail: { at: 4064, bytes: ascii('SYCTAIL1'), was: 0x00, label: 'after Seq B (4064)' },
  stepA: { at: 1980 + 14, bytes: [0x53, 0x41], was: 0x00, label: 'Seq A step 1, bytes 14–15' },
  stepB: { at: 3022 + 14, bytes: [0x53, 0x42], was: 0x00, label: 'Seq B step 1, bytes 14–15' },
}
export const MARK_NAME = 'SY Mark Test'

/** The rows with every mark in. */
export function markRows(rows: Rows): Rows {
  const b = unpack7(rows)
  for (const m of Object.values(MARKS)) m.bytes.forEach((x, i) => { b[m.at + i] = x })
  return pack7(b)
}

export type MarkState = 'kept' | 'cleared' | 'changed'
/** Each zone as read: the mark kept, cleared (back to what it was in every dump), or something else. */
export function checkMarks(rows: Rows): { zone: MarkZone; label: string; state: MarkState; read: string }[] {
  const b = unpack7(rows)
  return (Object.keys(MARKS) as MarkZone[]).map(zone => {
    const m = MARKS[zone]
    const got = b.slice(m.at, m.at + m.bytes.length)
    const state: MarkState = got.every((x, i) => x === m.bytes[i]) ? 'kept' : got.every(x => x === m.was) ? 'cleared' : 'changed'
    return { zone, label: m.label, state, read: hex(got) }
  })
}

/** A name reply's bytes 9..20 (bank, program, the unknown 11..18, category), hex. */
export function nameReplyFields(raw: number[]): string {
  return hex(raw.slice(9, 21))
}
