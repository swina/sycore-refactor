/**
 * rig-captures.ts — the Rig's capture clips (Launchpad row S1–S8 in Captures mode): a phrase played
 * live, recorded on the song grid, quantized to 1/16 and looped as a MIDI clip from a bar line.
 *
 * Positions are song sixteenths (float while recording): Live's grid (external-grid.ts), the Tone.js
 * transport's, or — nothing playing — a grid from the first note at the current tempo.
 *
 * Pure: buildClip turns the notes recorded into a clip, clipEventsAt gives what a clip plays on a
 * step. The engine (core/engines/rig-captures.js) records, keeps the slots and plays them.
 */

export const CLIP_SLOTS = 8

export interface RecordedNote {
  /** Song sixteenth of the note-on (float). */
  s: number
  pitch: number
  velocity: number
  /** MIDI channel 1–16. */
  channel: number
  /** Length in sixteenths (float); 0 while still held. */
  len: number
}

export interface ClipNote {
  /** Step in the clip (sixteenths from its first bar line). */
  step: number
  /** Length in sixteenths. */
  len: number
  pitch: number
  velocity: number
  channel: number
}

/** A note as played, before the quantize: sixteenths from the clip's first bar line (float). */
export interface ClipSourceNote {
  s: number
  len: number
  pitch: number
  velocity: number
  channel: number
}

export interface Clip {
  /** Loop length in sixteenths (whole bars). */
  steps: number
  /** What plays: note-ons on whole sixteenths. */
  notes: ClipNote[]
  /** The notes as played (or as edited in the Piano Roll), unquantized: the editor opens these, so the
   *  quantize can be picked there (1/16, 1/8…). Missing on clips recorded before it: the editor opens `notes`. */
  src?: ClipSourceNote[]
}

/** A first note up to this early (sixteenths) before a bar line belongs to that bar (played ahead). */
const EARLY = 1

/** The playing notes of the source ones: each note-on on the nearest sixteenth; the same pitch on the
 *  same step once (a note arriving on several channels — a layered or multi-part keyboard — would
 *  retrigger on the one channel the clip goes out on): the loudest. */
function quantizeSource(src: ClipSourceNote[], steps: number): ClipNote[] {
  const byKey = new Map<string, ClipNote>()
  for (const n of src) {
    const step = Math.max(0, Math.round(n.s))
    if (step >= steps) continue
    const c = { step, len: Math.max(0.25, n.len || 1), pitch: n.pitch, velocity: n.velocity, channel: n.channel }
    const k = `${step}:${n.pitch}`
    const had = byKey.get(k)
    if (!had || c.velocity > had.velocity) byKey.set(k, c)
  }
  const out = [...byKey.values()]
  out.sort((a, b) => a.step - b.step || a.pitch - b.pitch)
  return out
}

/**
 * The clip of a recording: from the bar line of its first note to the bar line nearest the stop
 * (at least one bar), every note-on quantized to the nearest sixteenth (the notes as played kept in
 * `src`). Null with no notes.
 */
export function buildClip(notes: RecordedNote[], stopS: number): Clip | null {
  if (!notes.length) return null
  const first = Math.min(...notes.map(n => n.s))
  const startBar = Math.floor((first + EARLY) / 16) * 16
  const bars = Math.max(1, Math.round((stopS - startBar) / 16))
  const steps = bars * 16
  const src = notes
    .map(n => ({ s: n.s - startBar, len: Math.max(0.5, n.len || 1), pitch: n.pitch, velocity: n.velocity, channel: n.channel }))
    .filter(n => Math.round(n.s) < steps)
  return { steps, notes: quantizeSource(src, steps), src }
}

/** A note in the Piano Roll (MIDI Capture): times in ms. */
export interface EditNote { pitch: number; velocity: number; channel: number; startTime: number; duration: number }

/** The clip in the Piano Roll: its notes as played (`src`, else the quantized ones) from `originMs`
 *  (the clip's first bar line), a sixteenth = `sixteenthMs`. */
export function clipToEditNotes(clip: Clip, sixteenthMs: number, originMs = 0): EditNote[] {
  const src = clip.src ?? clip.notes.map(n => ({ s: n.step, len: n.len, pitch: n.pitch, velocity: n.velocity, channel: n.channel }))
  return src
    .map(n => ({ pitch: n.pitch, velocity: n.velocity, channel: n.channel, startTime: originMs + n.s * sixteenthMs, duration: n.len * sixteenthMs }))
    .sort((a, b) => a.startTime - b.startTime)
}

/** The Piano Roll's notes back into a clip: as long as before (`minSteps`), whole bars more when a
 *  note goes past its end; a note dragged before its first bar line goes on its 1. Null with no notes. */
export function editNotesToClip(notes: EditNote[], sixteenthMs: number, originMs: number, minSteps: number): Clip | null {
  if (!notes.length) return null
  const src = notes
    .map(n => ({ s: Math.max(0, (n.startTime - originMs) / sixteenthMs), len: Math.max(0.25, (n.duration || sixteenthMs) / sixteenthMs), pitch: n.pitch, velocity: n.velocity, channel: n.channel || 1 }))
    .sort((a, b) => a.s - b.s || a.pitch - b.pitch)
  const last = Math.max(...src.map(n => Math.round(n.s)))
  const steps = Math.max(16, minSteps, Math.ceil((last + 1) / 16) * 16)
  return { steps, notes: quantizeSource(src, steps), src }
}

/** Notes (ms) snapped to `gridMs` from `originMs`: the note-ons, and with `ends` their ends too
 *  (at least one grid step long). */
export function quantizeEditNotes<T extends { startTime: number; duration: number }>(notes: T[], gridMs: number, originMs: number, ends = false): T[] {
  return notes.map(n => {
    const start = originMs + Math.round((n.startTime - originMs) / gridMs) * gridMs
    if (!ends) return { ...n, startTime: start }
    const end = originMs + Math.round((n.startTime + n.duration - originMs) / gridMs) * gridMs
    return { ...n, startTime: start, duration: Math.max(gridMs, end - start) }
  })
}

/** The notes a clip plays on its step `pos` (0 … steps − 1). */
export function clipEventsAt(clip: Clip, pos: number): ClipNote[] {
  return clip.notes.filter(n => n.step === pos)
}

/** The slot a stopped recording goes to: the one selected, else the first empty; null when full. */
export function targetSlot(clips: (Clip | null)[], selected: number | null): number | null {
  if (selected != null && selected >= 0 && selected < clips.length) return selected
  const i = clips.findIndex(c => !c)
  return i === -1 ? null : i
}

/** One line about a clip: its bars and notes. */
export function clipSummary(clip: Clip | null): string {
  if (!clip) return 'empty'
  return `${clip.steps / 16} bar${clip.steps > 16 ? 's' : ''} · ${clip.notes.length} notes`
}
