// Chords for the Sequencer's Generate: steps with chords built on the scale, from a style's progression.
// The progression's chords own equal regions of the pattern (the harmonic rhythm, at least a beat each);
// the onsets (from Rhythm, Density = how many) play the chord of their region. Alt: chords and single
// notes alternate inside each region — a region's first onset a chord, then a note (one of the chord's
// tones, above it), a chord… — so the line follows the same harmony.

export type ChordMode = 'off' | 'chords' | 'alt'
export const CHORD_MODES: ChordMode[] = ['off', 'chords', 'alt']

/** The notes of the chord on `degree` of the scale, stacked in thirds (every other scale note), `voices` 1–4. */
export function chordNotes(degree: number, scale: readonly number[], keyPc: number, octave: number, voices: number): number[] {
  const base = (octave + 1) * 12 + keyPc
  const len = scale.length
  const out: number[] = []
  for (let i = 0; i < Math.max(1, Math.min(4, Math.round(voices))); i++) {
    const deg = degree + i * 2
    out.push(base + scale[deg % len] + Math.floor(deg / len) * 12)
  }
  return out.filter(n => n >= 0 && n <= 127)
}

/** Steps per chord: the pattern split evenly by the progression, at least 4 steps (a beat at 1/16). */
export function regionLength(steps: number, progLen: number): number {
  return Math.max(4, Math.floor(steps / Math.max(1, progLen)))
}

export interface ChordGenOptions {
  steps: number
  /** the steps that play (Rhythm + Density) */
  onsets: Set<number>
  /** scale degrees, one per chord */
  progression: readonly number[]
  keyPc: number
  scale: readonly number[]
  /** the chords' octave */
  octave: number
  /** the octave of Alt's single notes (the chord's octave or above) */
  noteOctave: number
  voices: number
  alt: boolean
  rng?: () => number
}

export interface ChordGenStep {
  notes: number[]
  /** true: a chord, false: a single note (Alt) */
  chord: boolean
  /** the first onset of its region (the chord changes) */
  change: boolean
}

/** Every onset → its chord (or, with Alt, a chord / note in turn within each region). */
export function chordSteps(o: ChordGenOptions): Map<number, ChordGenStep> {
  const rng = o.rng ?? Math.random
  const prog = o.progression.length ? o.progression : [0]
  const len = o.scale.length
  const regLen = regionLength(o.steps, prog.length)
  const out = new Map<number, ChordGenStep>()
  let region = -1
  let k = 0
  let lastNote: number | null = null
  for (const i of [...o.onsets].filter(i => i >= 0 && i < o.steps).sort((a, b) => a - b)) {
    const r = Math.floor(i / regLen)
    const change = r !== region
    if (change) { region = r; k = 0 }
    const degree = ((prog[r % prog.length] % len) + len) % len
    const chord = chordNotes(degree, o.scale, o.keyPc, o.octave, o.voices)
    if (!o.alt || k % 2 === 0) {
      out.set(i, { notes: chord, chord: true, change })
    } else {
      // a tone of the chord (root, 3rd, 5th) in the notes' octave; a different one from the last if it can
      const tones = chordNotes(degree, o.scale, o.keyPc, o.noteOctave, 3)
      const pool = tones.length > 1 && lastNote !== null ? tones.filter(n => n !== lastNote) : tones
      const n = pool[Math.floor(rng() * pool.length)] ?? tones[0]
      lastNote = n
      out.set(i, { notes: [n], chord: false, change })
    }
    k++
  }
  return out
}
