/**
 * chord-root.ts — the Chord Root app's logic (MIDI Flow app CHORD_ROOT, MidiSource.CHORD_ROOT):
 * the chord held on its IN is recognised (lib/chord-detector) and its root goes out as a bass note
 * (Cm → C2). Not a chord (one or two notes, an unknown shape): the lowest note held is the root.
 * The engine (core/engines/chord-root.js) sends through the app's MIDI Flow OUT.
 */
import { detectChord, noteLabel } from '@/lib/chord-detector'

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const OCTAVE_MIN = 0
export const OCTAVE_MAX = 5
/** A strummed / arpeggiated chord arrives one note at a time: the root is decided once it settles. */
export const SETTLE_MS = 25

export interface ChordRoot {
  /** the chord's name (Cm, G7…), null when the notes held are not a known chord */
  chord: string | null
  /** the root's pitch class, 0 (C) … 11 (B) */
  rootPc: number
}

export function chordRoot(notes: number[]): ChordRoot | null {
  if (!notes.length) return null
  const c = detectChord(notes)
  if (c) return { chord: c.name, rootPc: NOTE_NAMES.indexOf(c.root) }
  return { chord: null, rootPc: ((Math.min(...notes) % 12) + 12) % 12 }
}

/** The bass note of a root at an octave (C2 = 36: octave 2). */
export function bassNote(rootPc: number, octave: number): number {
  const o = Math.max(OCTAVE_MIN, Math.min(OCTAVE_MAX, Math.round(octave)))
  return (o + 1) * 12 + rootPc
}

export { noteLabel }

export interface ChordRootSettings {
  /** the app sends (off: the chord is still shown, nothing goes out) */
  on: boolean
  /** octave of the bass note (C2 = 2) */
  octave: number
  /** the bass keeps sounding when the chord is released, until the next chord (or Hold off) */
  hold: boolean
  /** velocity of the bass: null = the chord's (its first note) */
  velocity: number | null
}

export const DEFAULT_SETTINGS: ChordRootSettings = { on: true, octave: 2, hold: false, velocity: null }

export function sanitizeSettings(raw: any): ChordRootSettings {
  const s = { ...DEFAULT_SETTINGS }
  if (raw && typeof raw === 'object') {
    if (typeof raw.on === 'boolean') s.on = raw.on
    if (Number.isFinite(raw.octave)) s.octave = Math.max(OCTAVE_MIN, Math.min(OCTAVE_MAX, Math.round(raw.octave)))
    if (typeof raw.hold === 'boolean') s.hold = raw.hold
    if (raw.velocity === null || (Number.isFinite(raw.velocity) && raw.velocity >= 1 && raw.velocity <= 127)) s.velocity = raw.velocity === null ? null : Math.round(raw.velocity)
  }
  return s
}

/** Chord Root is in MIDI Flow: it has OUT cables, IN cables, or sends into another app. */
export function chordRootInFlow(
  routingMatrix: Record<string, string[]> | undefined,
  inputRouting: Record<string, { app: string }[]> | undefined,
  src = 'CHORD_ROOT',
): boolean {
  if ((routingMatrix?.[src] ?? []).length) return true
  return Object.entries(inputRouting ?? {}).some(([from, es]) => (from === src && es?.length) || (es ?? []).some(e => e?.app === src))
}
