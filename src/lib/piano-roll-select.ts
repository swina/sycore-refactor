/**
 * piano-roll-select.ts — several notes selected and moved together in MIDI Capture's piano roll. Pure.
 *
 * A note on the canvas is at least MIN_NOTE_MS wide (as drawn and hit-tested). A move keeps the notes' spacing:
 * the time step snapped to the grid (Alt: free), and the whole group stops at the edges (pitch 0–127, start not
 * before the recording's origin) instead of squashing against them.
 */
export interface PRNote { pitch: number; startTime: number; duration: number; velocity: number; channel?: number }

export const MIN_NOTE_MS = 50

/** The notes touched by a box: times [t0, t1] (absolute ms), pitches [p0, p1]; in any order. */
export function notesInBox(notes: readonly PRNote[], box: { t0: number; t1: number; p0: number; p1: number }): number[] {
  const tA = Math.min(box.t0, box.t1), tB = Math.max(box.t0, box.t1)
  const pA = Math.min(box.p0, box.p1), pB = Math.max(box.p0, box.p1)
  const out: number[] = []
  notes.forEach((n, i) => {
    const end = n.startTime + Math.max(n.duration, MIN_NOTE_MS)
    if (n.pitch >= pA && n.pitch <= pB && end >= tA && n.startTime <= tB) out.push(i)
  })
  return out
}

/** The step snapped to the grid (a step of whole grid units: the notes keep their place against it). */
export const snapDelta = (dMs: number, gridMs: number) => (gridMs > 0 ? Math.round(dMs / gridMs) * gridMs : dMs)

/** The move the whole group can make: pitches kept in 0–127, starts not before `minStart`. */
export function clampMove(notes: readonly PRNote[], idx: Iterable<number>, dMs: number, dPitch: number, minStart: number) {
  let lo = 127, hi = 0, first = Infinity
  for (const i of idx) {
    const n = notes[i]
    if (!n) continue
    lo = Math.min(lo, n.pitch); hi = Math.max(hi, n.pitch); first = Math.min(first, n.startTime)
  }
  if (first === Infinity) return { dMs: 0, dPitch: 0 }
  return {
    dMs: Math.max(dMs, minStart - first),
    dPitch: Math.max(-lo, Math.min(127 - hi, dPitch)),
  }
}

/** The notes with the selected ones moved (a new array, same order: the selection's indices stay right). */
export function moveNotes<T extends PRNote>(notes: readonly T[], idx: Iterable<number>, dMs: number, dPitch: number): T[] {
  const sel = new Set(idx)
  return notes.map((n, i) => (sel.has(i) ? { ...n, startTime: Math.round(n.startTime + dMs), pitch: n.pitch + dPitch } : n))
}

/** The notes without the selected ones. */
export function removeNotes<T>(notes: readonly T[], idx: Iterable<number>): T[] {
  const sel = new Set(idx)
  return notes.filter((_, i) => !sel.has(i))
}
