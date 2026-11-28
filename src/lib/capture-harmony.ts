/**
 * capture-harmony.ts — Harmony: a capture slot (C1–C8, Rig › Captures) driving the Sequencer's lanes
 * (Seq / Bass / Arp, any of them) with its notes, in place of the Chord Prog. Each clip keeps its own
 * targets (Clip.harmony — set in the Performance box's Harmony section or in the Piano Roll).
 *
 * While a clip with a lane as target plays, that lane follows the clip's notes sounding as Key mode
 * does: the lowest the root, three or more the chord (Fit CHD); the Chord Prog doesn't move it. The clip
 * itself plays as recorded (it is the harmony: it doesn't follow the chords). When no clip drives the
 * lane any more, it goes back to its own Key mode (CP / Own / Key / Stay).
 *
 * The bus: the captures engine (core/engines/rig-captures.js) emits, each Sequencer lane
 * (core/engines/sequencer.js) listens — no import between the two engines.
 */

export type HarmonyLane = 'seq' | 'bass' | 'arp'
export const HARMONY_LANES: readonly HarmonyLane[] = ['seq', 'bass', 'arp']
export const HARMONY_LANE_LABEL: Record<HarmonyLane, string> = { seq: 'Seq', bass: 'Bas', arp: 'Arp' }
/** The Sequencer lane of a Harmony target. */
export const HARMONY_SEQ_LANE: Record<HarmonyLane, 'main' | 'bass' | 'arp'> = { seq: 'main', bass: 'bass', arp: 'arp' }

/** A clip's Harmony targets, cleaned (known lanes, once each, in order). */
export function harmonyOf(clip: { harmony?: unknown } | null | undefined): HarmonyLane[] {
  const h = Array.isArray(clip?.harmony) ? clip!.harmony as unknown[] : []
  return HARMONY_LANES.filter(l => h.includes(l))
}

/** The targets with `lane` switched on / off. */
export function toggleHarmonyLane(list: readonly HarmonyLane[], lane: HarmonyLane): HarmonyLane[] {
  const on = list.includes(lane)
  return HARMONY_LANES.filter(l => (l === lane ? !on : list.includes(l)))
}

/** The pitches sounding on step `pos` of a clip (a note from its step to its end), lowest first. */
export function soundingAt(notes: readonly { step: number; len: number; pitch: number }[], pos: number): number[] {
  const out = new Set<number>()
  for (const n of notes) if (n.step <= pos && pos < n.step + Math.max(1, n.len)) out.add(n.pitch)
  return [...out].sort((a, b) => a - b)
}

/** What a lane follows: the notes sounding (null: no clip drives it any more), from `at` (performance.now ms). */
export type HarmonyListener = (lane: 'main' | 'bass' | 'arp', notes: number[] | null, at: number | null) => void
const listeners = new Set<HarmonyListener>()
export function onCaptureHarmony(fn: HarmonyListener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export function emitCaptureHarmony(lane: HarmonyLane, notes: number[] | null, at: number | null = null) {
  for (const fn of listeners) { try { fn(HARMONY_SEQ_LANE[lane], notes, at) } catch {} }
}
