// History › Import: MIDI files (one .mid, several, or a zip — the History's or the Session's export) back
// as takes (stores/useSessionTakesStore.ts), never straight into a slot: Preview / Load them from there.
// The kind from the zip's folder (Drum, DM_Bass, Chord, Seq, Bass, Arp, Capt), else the name (Drum_A,
// DM_Bass_B, Bank4…), else Seq. The slot from the name (A–H, Slot5, Bank4, Bass2, Arp3, S3 / C3), else the
// first. Seq / Bass / Arp: the Sequencer's Main / Bass / Arp lanes; DM_Bass: the Drum Machine's bassline.
// The notes are put on the slot's grid: Drum / Bass / Seq on 16ths, Chord a step per chord (each as long
// as up to the next one), Capt as played (quantized to 16ths, its source kept).
import { parseMidi } from 'midi-file'
import { beatsToDuration, DURATION_BEATS } from '@/lib/music-theory'
import { nameCapturedChord, DEFAULT_CHORD_STEP } from '@/stores/useChordProgStore'
import { DEFAULT_STEP } from '@/stores/useStepSequencerStore'
import type { TakeApp } from '@/stores/useSessionTakesStore'

export interface ImportedNote { tick: number; len: number; pitch: number; velocity: number; channel: number }
export interface ImportedMidi { notes: ImportedNote[]; tpb: number; endTick: number }

const LETTERS = 'ABCDEFGH'

/** Every note of a MIDI file (all tracks), in ticks; channel 1–16. */
export function readMidiNotes(bytes: Uint8Array): ImportedMidi {
  const m = parseMidi(bytes)
  const tpb = (m.header as any).ticksPerBeat || 480
  const notes: ImportedNote[] = []
  let endTick = 0
  for (const tr of m.tracks) {
    let t = 0
    const open = new Map<string, { tick: number; velocity: number }[]>()
    for (const e of tr as any[]) {
      t += e.deltaTime
      if (e.type === 'noteOn' && e.velocity > 0) {
        const k = `${e.channel}:${e.noteNumber}`
        if (!open.has(k)) open.set(k, [])
        open.get(k)!.push({ tick: t, velocity: e.velocity })
      } else if (e.type === 'noteOff' || (e.type === 'noteOn' && e.velocity === 0)) {
        const on = open.get(`${e.channel}:${e.noteNumber}`)?.shift()
        if (on) notes.push({ tick: on.tick, len: Math.max(1, t - on.tick), pitch: e.noteNumber, velocity: on.velocity, channel: e.channel + 1 })
      }
    }
    endTick = Math.max(endTick, t)
  }
  notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch)
  return { notes, tpb, endTick }
}

/** The take's kind from the zip folder / the file name. */
export function appOfPath(path: string): TakeApp {
  const parts = path.split('/')
  const folder = (parts.length > 1 ? parts[parts.length - 2] : '').toLowerCase()
  const byFolder: Record<string, TakeApp> = { drum: 'drum', dm_bass: 'bass', 'dm bass': 'bass', chord: 'chord', seq: 'seq', bass: 'seqbass', arp: 'arp', capt: 'capt' }
  if (byFolder[folder]) return byFolder[folder]
  const n = parts[parts.length - 1].toLowerCase()
  if (/^dm_bass/.test(n)) return 'bass'
  if (/^bass_|_bass\d_/.test(n)) return 'seqbass'
  if (/^arp_|_arp\d_/.test(n)) return 'arp'
  if (/^drum|_drum/.test(n)) return 'drum'
  if (/^chord|_slot\d/.test(n)) return 'chord'
  if (/^capt|_s\d_/.test(n)) return 'capt'
  return 'seq'
}

/** The slot from the file name: A–H (Drum_A, Seq_B, Chord_C_Verse), Slot5 / Bank4 / S3 / C3 (1-based). */
export function targetOfName(path: string, app: TakeApp): string | number {
  const n = path.split('/').pop()!.replace(/\.midi?$/i, '')
  const letterOf = (): number | null => {
    const m = n.match(/(?:^|_)(?:dm_bass|drum|chord|seq|bass|arp)_([A-H])(?:_|$)/i) ?? n.match(/(?:^|_)([A-H])(?:_|$)/)
    return m ? LETTERS.indexOf(m[1].toUpperCase()) : null
  }
  const numOf = (): number | null => {
    const m = n.match(/(?:^|_)(?:slot|bank|bass|arp|s|c|capt_c)(\d)(?:_|$)/i)
    return m ? Math.max(0, Math.min(7, Number(m[1]) - 1)) : null
  }
  const i = letterOf() ?? numOf() ?? 0
  return app === 'drum' || app === 'bass' ? LETTERS[i] : i
}

const T16 = (tpb: number) => tpb / 4
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)))
/** Length in 16ths: the file's end (whole bars), at least one bar. */
const sixteenths = (m: ImportedMidi, max: number) => {
  const last = m.notes.reduce((a, n) => Math.max(a, n.tick + n.len), 0)
  const end = Math.max(m.endTick, last)
  return Math.max(16, Math.min(max, Math.ceil(end / T16(m.tpb) / 16 - 1e-6) * 16))
}

/** Sequencer bank: notes starting on the same 16th = a step; its gate and ties from the length. */
export function seqTakeData(m: ImportedMidi) {
  const t16 = T16(m.tpb)
  const n = sixteenths(m, 64)
  const steps = Array.from({ length: n }, () => ({ ...DEFAULT_STEP, notes: [60] as number[] }))
  const hit = new Set<number>()
  for (const x of m.notes) {
    const i = Math.round(x.tick / t16)
    if (i < 0 || i >= n) continue
    const st = steps[i]
    if (!hit.has(i)) {
      hit.add(i)
      const len = x.len / t16
      const tie = Math.max(0, Math.floor(len - 0.01))
      Object.assign(st, { active: true, notes: [x.pitch], velocity: clamp(x.velocity, 1, 127), tieSteps: tie,
        gate: clamp(((len - tie) || 1) * 100, 5, 100), edited: true })
    } else if (!st.notes.includes(x.pitch) && st.notes.length < 4) st.notes = [...st.notes, x.pitch]
  }
  return { numSteps: n, basePatternLength: n, steps }
}

/** Chord Prog slot: the notes starting together = a chord step, as long as up to the next one (up to 16 steps). */
export function chordTakeData(m: ImportedMidi) {
  const groups: ImportedNote[][] = []
  const tol = m.tpb / 16
  for (const x of m.notes) {
    const g = groups[groups.length - 1]
    if (g && Math.abs(g[0].tick - x.tick) <= tol) { if (!g.some(y => y.pitch === x.pitch)) g.push(x) } else groups.push([x])
  }
  const end = Math.max(m.endTick, ...m.notes.map(x => x.tick + x.len))
  const steps: any[] = []
  // a gap before the first chord: a rest step
  if (groups.length && groups[0][0].tick >= m.tpb / 2) {
    steps.push({ ...DEFAULT_CHORD_STEP, duration: beatsToDuration(groups[0][0].tick / m.tpb) })
  }
  groups.slice(0, 16 - steps.length).forEach((g, i, arr) => {
    const next = arr[i + 1]?.[0].tick ?? end
    const duration = beatsToDuration(Math.max(1 / 8, (next - g[0].tick) / m.tpb))
    const durT = DURATION_BEATS[duration] * m.tpb
    const notes = g.map(x => x.pitch).sort((a, b) => a - b)
    const len = Math.max(...g.map(x => x.len))
    steps.push({ ...DEFAULT_CHORD_STEP, active: true, notes, chordName: nameCapturedChord(notes),
      velocity: clamp(Math.max(...g.map(x => x.velocity)), 1, 127), duration, gate: clamp((len / durT) * 100, 10, 100) })
  })
  const numSteps = Math.max(1, steps.length)
  while (steps.length < 16) steps.push({ ...DEFAULT_CHORD_STEP })
  return { steps, numSteps, playMode: 'chord', arpRate: '16n' }
}

/** Drum: each pad's steps (1 bar, 16ths) — a note goes to the pad playing that MIDI note now (`padNotes`,
 *  the Drum Machine's Transpose taken off); notes no pad plays are left out. */
export function drumTakeData(m: ImportedMidi, padNotes: number[], transpose = 0) {
  const t16 = T16(m.tpb)
  const steps = padNotes.map(() => Array.from({ length: 16 }, () => ({ active: false, velocity: 100, accent: false, ratchet: 1, tie: 0 })))
  let used = 0
  for (const x of m.notes) {
    const pad = padNotes.indexOf(x.pitch - transpose)
    const i = Math.round(x.tick / t16)
    if (pad < 0 || i < 0 || i >= 16) continue
    steps[pad][i] = { active: true, velocity: clamp(x.velocity, 1, 127), accent: false, ratchet: 1, tie: 0 }
    used++
  }
  return used ? steps : null
}

/** Drum Machine bassline: 1 bar of 16ths on the voices (`voices` of them): a note overlapping one
 *  already there goes to the next voice. */
export function bassTakeData(m: ImportedMidi, voices = 1) {
  const t16 = T16(m.tpb)
  const steps = Array.from({ length: Math.max(1, voices) }, () => Array.from({ length: 16 }, () => ({ active: false, velocity: 100, accent: false, ratchet: 1, tie: 0, note: 36 })))
  const busyUntil = steps.map(() => -1)
  let used = 0
  for (const x of m.notes) {
    const i = Math.round(x.tick / t16)
    if (i < 0 || i >= 16) continue
    const v = busyUntil.findIndex(b => b <= i)
    if (v < 0) continue
    const len = Math.max(1, Math.round(x.len / t16))
    steps[v][i] = { active: true, velocity: clamp(x.velocity, 1, 127), accent: false, ratchet: 1, tie: len > 1 ? len - 1 : 0, note: x.pitch }
    busyUntil[v] = i + len
    used++
  }
  return used ? steps : null
}

/** Capture pad clip: whole bars, the note-ons on 16ths, the notes as played kept as its source. */
export function captTakeData(m: ImportedMidi) {
  const t16 = T16(m.tpb)
  const n = sixteenths(m, 16 * 64)
  const src = m.notes.map(x => ({ s: x.tick / t16, len: Math.max(0.25, x.len / t16), pitch: x.pitch, velocity: x.velocity, channel: x.channel }))
  const notes = src.map(x => ({ step: Math.min(n - 1, Math.round(x.s)), len: Math.max(0.25, Math.round(x.len * 4) / 4), pitch: x.pitch, velocity: x.velocity, channel: x.channel }))
  return { steps: n, notes, src }
}

export interface ImportContext {
  /** The pads' MIDI notes of the Drum sequence (by letter), now. */
  drumPadNotes: (target: string) => number[]
  drumTranspose?: number
  /** The bassline's voices count of the sequence. */
  bassVoices: (target: string) => number
}

/** The style in a History export's file name (`<date>_<time>_<slot>_<KIND>_<Style_Key>`), else none. */
export function styleOfName(path: string): string | undefined {
  const n = path.split('/').pop()!.replace(/\.midi?$/i, '')
  const m = n.match(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_[^_]+_(?:GEN|AI|BEFORE|START|IMPORT)_(.+?)_*$/)
  return m ? m[1].split('_').map(x => x.replace(/-/g, ' ')).join(' · ') : undefined
}

/** A file as a take (null: nothing it could hold). */
export function midiToTake(path: string, bytes: Uint8Array, ctx: ImportContext):
  { app: TakeApp; target: string | number; data: unknown; style?: string } | null {
  const m = readMidiNotes(bytes)
  if (!m.notes.length) return null
  const app = appOfPath(path)
  const target = targetOfName(path, app)
  const data = app === 'seq' || app === 'seqbass' || app === 'arp' ? seqTakeData(m)
    : app === 'chord' ? chordTakeData(m)
    : app === 'drum' ? drumTakeData(m, ctx.drumPadNotes(String(target)), ctx.drumTranspose ?? 0)
    : app === 'bass' ? bassTakeData(m, ctx.bassVoices(String(target)))
    : captTakeData(m)
  const style = styleOfName(path)
  return data ? { app, target, data, ...(style ? { style } : {}) } : null
}
