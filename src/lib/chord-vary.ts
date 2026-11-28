/**
 * chord-vary.ts — variations of a progression (the Chord Prog's Generate Variation, and Vary).
 *
 * The library's progressions are mostly 4 chords; a slot of 8 or 16 steps used to repeat them as
 * they are. With a Variation, the repeats change, in the key the chords sit in (detectScale):
 * - substitutions: a chord moved two degrees in the scale (I ↔ vi, IV ↔ ii, I ↔ iii …): the same
 *   function, two notes shared, another colour; its voicing kept (each note moved in the scale);
 * - a cadence on the last chord: V back to the start (in minor the harmonic V, its third raised);
 *   Strong now and then a borrowed chord instead (♭VII, iv);
 * - Strong: a second progression of the same key / root in between (A B A′ B′, generateStyled).
 * Light: every other repeat varied (A A′ A A″), one substitution each; Strong: every repeat, two.
 * Pure: `rnd` for tests.
 */
import { detectScale, MODE_SCALES } from './chord-key'
import { detectChord } from './chord-detector'
import { transposeDiatonic, degreeShift, chordRootPc } from './seq-gen/harmony'

export type ChordVariation = 'off' | 'light' | 'strong'
export const CHORD_VARIATIONS: readonly ChordVariation[] = ['off', 'light', 'strong']
export const isChordVariation = (v: unknown): v is ChordVariation => CHORD_VARIATIONS.includes(v as ChordVariation)

export interface VaryChord { chordName: string; notes: number[] }
export interface VaryKey { root: number; scale: readonly number[] }

const m12 = (n: number) => ((n % 12) + 12) % 12

/** The key (tonic + scale) the chords sit in; null when none can be told. */
export function varyKeyOf(chords: readonly VaryChord[]): VaryKey | null {
  const s = detectScale(chords)
  const scale = s ? MODE_SCALES[s.scale] : null
  return s && scale ? { root: s.root, scale } : null
}

const named = (notes: number[], fallback: string): VaryChord => ({ chordName: detectChord(notes)?.name ?? fallback, notes })

/** The chord's degree in the key (0 … len−1). */
function degreeOf(c: VaryChord, key: VaryKey): number {
  const root = chordRootPc(c.chordName, c.notes) ?? m12(Math.min(...c.notes))
  const len = key.scale.length
  return ((degreeShift(root, key.root, key.scale) % len) + len) % len
}

/** The chord moved `shift` degrees in the key, its voicing kept. */
export function shiftChord(c: VaryChord, shift: number, key: VaryKey): VaryChord {
  if (!c.notes.length || !shift) return { chordName: c.chordName, notes: c.notes.slice() }
  return named(c.notes.map(n => transposeDiatonic(n, shift, key.root, key.scale)), c.chordName)
}

/** Notes of pitch class `from` (relative to the key) moved by `by` semitones. */
const alter = (notes: number[], key: VaryKey, from: number, by: number) => notes.map(n => (m12(n - key.root) === from ? n + by : n))

/** The nearest way to move from degree `d` to degree `to` (−3 … +3 on 7 degrees). */
function towards(d: number, to: number, len: number) {
  let s = ((to - d) % len + len) % len
  if (s > len / 2) s -= len
  return s
}

export type CadenceKind = 'V' | 'bVII' | 'iv'

/** The chord turned into a cadence chord of the key (its voicing moved there). */
export function cadenceChord(c: VaryChord, key: VaryKey, kind: CadenceKind = 'V'): VaryChord {
  const len = key.scale.length
  if (len !== 7 || !c.notes.length) return { chordName: c.chordName, notes: c.notes.slice() }
  const has = (pc: number) => key.scale.includes(pc)
  const d = degreeOf(c, key)
  if (kind === 'V') {
    const v = shiftChord(c, towards(d, 4, len), key)
    // a minor v (its third the key's ♭7): raised to the leading tone, a major V
    return has(10) && !has(11) ? named(alter(v.notes, key, 10, 1), v.chordName) : v
  }
  if (kind === 'bVII') {
    const v = shiftChord(c, towards(d, 6, len), key)
    // in major the vii° (on the 7th): its root lowered, ♭VII
    return has(11) ? named(alter(v.notes, key, 11, -1), v.chordName) : v
  }
  const v = shiftChord(c, towards(d, 3, len), key)
  // in major the IV: its third (the 6th) lowered, iv
  return has(9) && has(4) ? named(alter(v.notes, key, 9, -1), v.chordName) : v
}

/**
 * A variation of the chords: `subs` of them (never the first: the progression's identity) moved
 * two degrees, and with `cadence` the last one a cadence chord. Without a key: unchanged.
 */
export function varyChords(chords: readonly VaryChord[], o: { subs: number; cadence?: CadenceKind | null; key?: VaryKey | null; rnd?: () => number }): VaryChord[] {
  const rnd = o.rnd ?? Math.random
  const key = o.key ?? varyKeyOf(chords)
  const out = chords.map(c => ({ chordName: c.chordName, notes: c.notes.slice() }))
  if (!key || !out.length) return out
  const last = out.length - 1
  // candidates: not the first, not the last when it becomes the cadence
  const pool = out.map((_, i) => i).filter(i => i > 0 && !(o.cadence && i === last) && out[i].notes.length)
  for (let k = 0; k < o.subs && pool.length; k++) {
    const i = pool.splice(Math.floor(rnd() * pool.length), 1)[0]
    const rootOf = (c: VaryChord | undefined) => (c?.notes.length ? degreeOf(c, key) : -1)
    const dirs = rnd() < 0.5 ? [-2, 2] : [2, -2]
    // not onto the neighbour's degree (a repeated chord is no variation)
    const pick = dirs.find(s => {
      const nd = ((rootOf(out[i]) + s) % 7 + 7) % 7
      return nd !== rootOf(out[i - 1]) && nd !== rootOf(out[i + 1])
    }) ?? dirs[0]
    out[i] = shiftChord(out[i], pick, key)
  }
  if (o.cadence && out[last].notes.length) {
    const already = degreeOf(out[last], key) === 4
    if (!(already && o.cadence === 'V')) out[last] = cadenceChord(out[last], key, o.cadence)
  }
  return out
}

/** The cadence for a level: Light always V; Strong V, now and then ♭VII or iv. */
export function cadenceFor(level: ChordVariation, rnd: () => number = Math.random): CadenceKind | null {
  if (level === 'off') return null
  if (level === 'light') return 'V'
  const r = rnd()
  return r < 0.6 ? 'V' : r < 0.8 ? 'bVII' : 'iv'
}

/**
 * `numSteps` chords from the progression(s): the cycles one after the other (A, or A B), the repeats
 * varied by the level, the cadence on the very last chord. Off: the cycles as they are (as before).
 */
export function fillWithVariations(sources: readonly (readonly VaryChord[])[], numSteps: number, level: ChordVariation, rnd: () => number = Math.random): VaryChord[] {
  const srcs = sources.filter(s => s.length)
  if (!srcs.length || numSteps <= 0) return []
  const key = level === 'off' ? null : varyKeyOf(srcs.flat())
  const out: VaryChord[] = []
  for (let c = 0; out.length < numSteps; c++) {
    const src = srcs[c % srcs.length]
    const repeat = c >= srcs.length
    const varied = !!key && repeat && (level === 'strong' || c % 2 === 1)
    const cyc = varied ? varyChords(src, { subs: level === 'strong' ? 2 : 1, key, rnd }) : src.map(ch => ({ chordName: ch.chordName, notes: ch.notes.slice() }))
    out.push(...cyc.slice(0, numSteps - out.length))
  }
  // a cadence closing the slot, back to its start (only when something repeats)
  const len = srcs.reduce((n, s) => n + s.length, 0)
  if (key && numSteps > len) {
    const kind = cadenceFor(level, rnd)
    const last = out.length - 1
    if (kind && !(kind === 'V' && degreeOf(out[last], key) === 4)) out[last] = cadenceChord(out[last], key, kind)
  }
  return out
}
