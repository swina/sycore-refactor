/**
 * own-mark.ts — SY.CORE's mark in the presets it writes: a My preset known on any browser, not only by the
 * slots this browser remembers (backup.ts mySlots).
 *
 * Where: 8 bytes at 1188 of the unpacked preset, in the zone after the parameter sections (1188..1979: FF in
 * every dump read). Checked on the unit 2026-12-07 (Probe › Mark test, slot 471): a mark there stays when the
 * MicroFreak saves the preset itself (a knob turned, Save) — the marks put after Seq B and in the steps' bytes
 * 14–15 were cleared by that save. Chunk 42 holds it (the editor reads 48 chunks of a preset it loads).
 * Written only where that zone is as expected (the sections end before it, the bytes FF or the mark already):
 * another firmware with longer sections gets no mark, never a parameter overwritten.
 */
import { unpack7, pack7, parsePresetStream, type Rows } from './sysex'

export const OWN_MARK_AT = 1188
export const OWN_MARK = 'SYCORE01'.split('').map(c => c.charCodeAt(0))
const END = OWN_MARK_AT + OWN_MARK.length

const isMark = (b: number[]) => OWN_MARK.every((x, i) => b[OWN_MARK_AT + i] === x)

/** The rows with SY.CORE's mark in (unchanged when the zone is not as expected, or already marked). */
export function withOwnMark(rows: Rows): Rows {
  const b = unpack7(rows)
  if (b.length < END || isMark(b)) return rows
  if (parsePresetStream(b).end > OWN_MARK_AT) return rows
  if (!b.slice(OWN_MARK_AT, END).every(x => x === 0xff)) return rows
  OWN_MARK.forEach((x, i) => { b[OWN_MARK_AT + i] = x })
  return pack7(b)
}

/** A preset written by SY.CORE (its rows: at least the first 43 chunks). */
export function hasOwnMark(rows: Rows): boolean {
  const b = unpack7(rows)
  return b.length >= END && isMark(b)
}
