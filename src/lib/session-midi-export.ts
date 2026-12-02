// Session > Export MIDI: the current session's slots as standard MIDI files, one zip, a folder per kind:
// Drum (Drum Machine A–H, drums only, 1 bar), DM_Bass (its basslines), Chord (Chord Prog slots A–H, each
// step its duration), Seq / Bass / Arp (the Sequencer lanes' banks A–H, 16ths, gate + ties), Capt (the Rig's capture pads C1–C8, as quantized). Empty slots are left out.
// Straight time: the Sequencer's Time multiplier, swing and strum/arp of the Chord Prog are not applied.
import { DURATION_BEATS } from '@/lib/music-theory'
import { buildDrumExportEvents, drumEventsToMidi, hasActiveSteps } from '@/lib/drum-export'
import type { DrumTrack } from '@/types/drum-machine'

export const TPB = 480
const T16 = TPB / 4
export const LETTERS = 'ABCDEFGH'

export interface MidiNote {
  tick: number
  len: number      // ticks
  pitch: number
  velocity: number
  channel: number  // 1–16
}

function varLen(n: number): number[] {
  const out = [n & 0x7f]
  n >>>= 7
  while (n) { out.unshift((n & 0x7f) | 0x80); n >>>= 7 }
  return out
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)))

/** A standard MIDI file, format 0, 480 ticks per beat: name, tempo, 4/4, the notes; it ends at `endTick`. */
export function notesToMidi(notes: MidiNote[], bpm: number, name: string, endTick = 0): Uint8Array {
  const uspb = Math.round(60_000_000 / (bpm || 120))
  const evs: { t: number; b: number[]; off: boolean }[] = []
  for (const n of notes) {
    const ch = (clamp(n.channel || 1, 1, 16) - 1) & 0x0f
    const p = clamp(n.pitch, 0, 127)
    const on = Math.max(0, Math.round(n.tick))
    const off = Math.max(on + 1, Math.round(n.tick + n.len))
    evs.push({ t: on, b: [0x90 | ch, p, clamp(n.velocity || 100, 1, 127)], off: false })
    evs.push({ t: off, b: [0x80 | ch, p, 0], off: true })
  }
  evs.sort((a, b) => a.t - b.t || Number(b.off) - Number(a.off))
  const nameBytes = Array.from(new TextEncoder().encode(name))
  const tr: number[] = [
    0x00, 0xff, 0x03, ...varLen(nameBytes.length), ...nameBytes,
    0x00, 0xff, 0x51, 0x03, (uspb >> 16) & 0xff, (uspb >> 8) & 0xff, uspb & 0xff,
    0x00, 0xff, 0x58, 0x04, 4, 2, 24, 8,
  ]
  let prev = 0
  for (const ev of evs) { tr.push(...varLen(ev.t - prev), ...ev.b); prev = ev.t }
  const end = Math.max(prev, Math.round(endTick))
  tr.push(...varLen(end - prev), 0xff, 0x2f, 0x00)
  const len = tr.length
  return new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (TPB >> 8) & 0xff, TPB & 0xff,
    0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff,
    ...tr,
  ])
}

// ── Sequencer lanes (Seq / Bass / Arp) ──
export interface SeqStepLike { active?: boolean; notes?: number[]; velocity?: number; gate?: number; tieSteps?: number }
export interface SeqBankLike { numSteps: number; steps: (SeqStepLike | null)[] }

/** A bank's notes: a step a 16th, its gate (%) plus its tied steps. Null: no active step. */
export function seqBankNotes(bank: SeqBankLike | null | undefined, channel: number): { notes: MidiNote[]; endTick: number } | null {
  if (!bank) return null
  const n = Math.min(bank.numSteps || 0, bank.steps?.length ?? 0)
  const notes: MidiNote[] = []
  for (let i = 0; i < n; i++) {
    const st = bank.steps[i]
    if (!st?.active || !st.notes?.length) continue
    const len = Math.max(10, Math.floor(T16 * ((st.gate ?? 75) / 100)) + (st.tieSteps || 0) * T16)
    for (const p of st.notes) notes.push({ tick: i * T16, len, pitch: p, velocity: st.velocity ?? 100, channel })
  }
  return notes.length ? { notes, endTick: n * T16 } : null
}

// ── Chord Prog ──
export interface ChordStepLike { active?: boolean; notes?: number[]; velocity?: number; gate?: number; duration?: string; transpose?: number }
export interface ChordSlotLike { numSteps: number; steps: (ChordStepLike | null)[] }

/** A slot's chords: each step as long as its duration (an inactive step a rest), its gate (%), its transpose. */
export function chordSlotNotes(slot: ChordSlotLike | null | undefined, channel: number, transpose = 0): { notes: MidiNote[]; endTick: number } | null {
  if (!slot) return null
  const n = Math.min(slot.numSteps || 0, slot.steps?.length ?? 0)
  const notes: MidiNote[] = []
  let t = 0
  for (let i = 0; i < n; i++) {
    const st = slot.steps[i]
    const dur = Math.round((DURATION_BEATS[(st?.duration ?? '4n') as keyof typeof DURATION_BEATS] ?? 1) * TPB)
    if (st?.active && st.notes?.length) {
      const len = Math.max(10, Math.round(dur * ((st.gate ?? 80) / 100)))
      for (const p of st.notes) notes.push({ tick: t, len, pitch: p + transpose + (st.transpose || 0), velocity: st.velocity ?? 100, channel })
    }
    t += dur
  }
  return notes.length ? { notes, endTick: t } : null
}

// ── Capture pads ──
export interface ClipLike { steps: number; notes: { step: number; len: number; pitch: number; velocity: number; channel: number }[] }

export function clipNotes(clip: ClipLike | null | undefined): { notes: MidiNote[]; endTick: number } | null {
  if (!clip?.notes?.length) return null
  const notes = clip.notes.map(n => ({ tick: n.step * T16, len: Math.max(1, n.len * T16), pitch: n.pitch, velocity: n.velocity, channel: n.channel || 1 }))
  return { notes, endTick: (clip.steps || 16) * T16 }
}

// ── The whole session ──
export interface SessionExportInput {
  bpm: number
  chord?: { slots: (ChordSlotLike | null)[]; channel: number; transpose?: number }
  drum?: {
    sequences: Record<string, DrumTrack[]>
    basslineSequences?: Record<string, DrumTrack[]>
    basslineSourceSlots?: number[]
    swing?: number
    transpose?: number
    bassChannel?: number
  }
  seq?: { banks: (SeqBankLike | null)[]; channel: number }
  bass?: { banks: (SeqBankLike | null)[]; channel: number }
  arp?: { banks: (SeqBankLike | null)[]; channel: number }
  captures?: (ClipLike | null)[]
  /** A slot's name (Verse…) for its file, '' none: e.g. (kind, slot) => slotName(kind, slot). */
  nameOf?: (kind: 'chord' | 'drum' | 'dmBass' | 'seq' | 'bass' | 'arp', slot: number) => string
}

export const fileSafe = (s: string) => String(s).replace(/[\\/:*?"<>|]+/g, '_').trim()

/** The files of the zip: `Folder/Name.mid` → bytes. */
export function sessionMidiFiles(input: SessionExportInput): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {}
  const bpm = input.bpm || 120
  const fname = (kind: Parameters<NonNullable<SessionExportInput['nameOf']>>[0], prefix: string, i: number) => {
    const n = fileSafe(input.nameOf?.(kind, i) ?? '')
    return `${prefix}${LETTERS[i]}${n ? `_${n}` : ''}`
  }
  const put = (folder: string, name: string, r: { notes: MidiNote[]; endTick: number } | null) => {
    if (r) files[`${folder}/${name}.mid`] = notesToMidi(r.notes, bpm, name, r.endTick)
  }

  input.chord?.slots.slice(0, 8).forEach((sl, i) =>
    put('Chord', fname('chord', 'Chord_', i), chordSlotNotes(sl, input.chord!.channel, input.chord!.transpose ?? 0)))

  const d = input.drum
  if (d) {
    for (let i = 0; i < 8; i++) {
      const key = LETTERS[i]
      const tracks = d.sequences[key]
      const bassTracks = d.basslineSequences?.[key]
      const withBass = hasActiveSteps(bassTracks)
      if (!hasActiveSteps(tracks) && !withBass) continue
      const evs = buildDrumExportEvents({ tracks: tracks ?? [], fillSteps: null, bpm, swing: d.swing ?? 0, bars: 1,
        basslineTracks: withBass ? bassTracks : null, basslineSourceSlots: d.basslineSourceSlots, transpose: d.transpose ?? 0 })
      const drums = evs.filter(e => e.kind === 'drum')
      const bass = evs.filter(e => e.kind === 'bass')
      if (drums.length) {
        const name = fname('drum', 'Drum_', i)
        files[`Drum/${name}.mid`] = drumEventsToMidi(drums, bpm, { name })
      }
      if (bass.length) {
        const name = fname('dmBass', 'DM_Bass_', i)
        files[`DM_Bass/${name}.mid`] = drumEventsToMidi(bass, bpm, { name, bassChannel: d.bassChannel || 2 })
      }
    }
  }

  for (const [kind, folder] of [['seq', 'Seq'], ['bass', 'Bass'], ['arp', 'Arp']] as const) {
    const lane = input[kind]
    lane?.banks.slice(0, 8).forEach((b, i) => put(folder, fname(kind, `${folder}_`, i), seqBankNotes(b, lane.channel)))
  }

  input.captures?.slice(0, 8).forEach((c, i) => put('Capt', `Capt_C${i + 1}`, clipNotes(c)))
  return files
}

// ── History (the session takes, stores/useSessionTakesStore.ts): every take as a MIDI file ──
export interface TakeLike { id: string; app: 'drum' | 'bass' | 'chord' | 'seq' | 'seqbass' | 'arp' | 'capt'; target: string | number; kind: string; source?: string; at: number; data: unknown; style?: string }

export interface TakesExportInput {
  bpm: number
  takes: TakeLike[]
  /** A drum take holds only the steps: the tracks' notes / lengths / mutes come from the Drum Machine now. */
  drumTracks?: Record<string, DrumTrack[]>
  /** The bassline voices now (their lengths / mutes; a bass take holds only their steps). */
  bassVoices?: Record<string, DrumTrack[]>
  /** Pads that are the bassline's (left out of a drum take while the bassline is on). */
  bassSourceSlots?: number[]
  drumTranspose?: number
  swing?: number
  chordChannel?: number
  /** The Sequencer lanes' channels: Main (seq), Bass lane (seqbass), Arp lane (arp). */
  seqChannel?: number
  seqBassChannel?: number
  arpChannel?: number
  /** The Drum Machine's bassline channel (DM Bass). */
  bassChannel?: number
}

const pad2 = (n: number) => String(n).padStart(2, '0')
/** 2026-12-02_15-42-58 (local time). */
export const stamp = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`
}
const takeTarget = (t: TakeLike) => (t.app === 'drum' || t.app === 'bass' ? String(t.target)
  : t.app === 'capt' ? `S${Number(t.target) + 1}` : `${t.app === 'chord' ? 'Slot' : t.app === 'seqbass' ? 'Bass' : t.app === 'arp' ? 'Arp' : 'Bank'}${Number(t.target) + 1}`)
const takeKind = (t: TakeLike) => (t.kind === 'gen' ? (t.source === 'ai' ? 'AI' : 'GEN') : t.kind.toUpperCase())

/** A bass take: the voices' steps, a 16th each, their note, ties and lengths. */
export function bassTakeNotes(steps: unknown, voices: DrumTrack[] | undefined, channel: number): { notes: MidiNote[]; endTick: number } | null {
  if (!Array.isArray(steps)) return null
  const notes: MidiNote[] = []
  const solo = !!voices?.some(v => v.solo)
  steps.forEach((vs: any, vi) => {
    const v = voices?.[vi] as any
    if (!Array.isArray(vs) || v?.muted || (solo && !v?.solo)) return
    const len = v?.length || 16
    for (let c = 0; c < 16; c++) {
      const st = vs[c % len]
      if (!st?.active) continue
      notes.push({ tick: c * T16, len: (st.tie > 0 ? st.tie : 1) * T16, pitch: st.note ?? 36, velocity: st.velocity ?? 100, channel })
    }
  })
  return notes.length ? { notes, endTick: 16 * T16 } : null
}

/** The files of the History zip: `Folder/<date>_<time>_<slot>_<KIND>.mid` → bytes; empty takes left out. */
export function takesMidiFiles(input: TakesExportInput): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {}
  const bpm = input.bpm || 120
  const FOLDER = { drum: 'Drum', bass: 'DM_Bass', chord: 'Chord', seq: 'Seq', seqbass: 'Bass', arp: 'Arp', capt: 'Capt' } as const
  for (const t of input.takes) {
    const folder = FOLDER[t.app]
    if (!folder) continue
    const style = t.style ? fileSafe(t.style).replace(/\s*·\s*/g, '_').replace(/\s+/g, '-').slice(0, 60) : ''
    let name = `${stamp(t.at)}_${takeTarget(t)}_${takeKind(t)}${style ? `_${style}` : ''}`
    while (files[`${folder}/${name}.mid`]) name += '_'
    const path = `${folder}/${name}.mid`
    const d = t.data as any
    if (t.app === 'drum') {
      if (!Array.isArray(d)) continue
      const now = input.drumTracks?.[String(t.target)] ?? []
      const src = new Set(input.bassSourceSlots ?? [])
      const tracks = d.map((steps: any, i: number) => ({ ...(now[i] ?? { midiNote: 36, length: 16 }), steps: steps ?? [],
        muted: !!now[i]?.muted || src.has(i) })) as DrumTrack[]
      if (!hasActiveSteps(tracks)) continue
      const evs = buildDrumExportEvents({ tracks, fillSteps: null, bpm, swing: input.swing ?? 0, bars: 1, transpose: input.drumTranspose ?? 0 })
      if (evs.length) files[path] = drumEventsToMidi(evs, bpm, { name })
      continue
    }
    const r = t.app === 'bass' ? bassTakeNotes(d, input.bassVoices?.[String(t.target)], input.bassChannel || 2)
      : t.app === 'chord' ? chordSlotNotes(d, input.chordChannel || 1)
      : t.app === 'seq' ? seqBankNotes(d, input.seqChannel || 1)
      : t.app === 'seqbass' ? seqBankNotes(d, input.seqBassChannel || input.seqChannel || 1)
      : t.app === 'arp' ? seqBankNotes(d, input.arpChannel || input.seqChannel || 1)
      : clipNotes(d)
    if (r) files[path] = notesToMidi(r.notes, bpm, name, r.endTick)
  }
  return files
}
