/**
 * midi-looper.ts — the MIDI Looper's pure parts (docs/plans/midi-looper.md; engine: core/engines/midi-looper.js).
 *
 * Time is in sixteenths (floats: the notes keep their timing as played, nothing is quantized) on the looper's
 * timeline — Live's grid, the transport's, or from the first note when no clock runs. A loop starts on the bar
 * line of its first note (a note up to EARLY sixteenths ahead of a bar belongs to it) and lasts whole bars:
 *  - Beats: `bars` long, from that bar line (the recording stops by itself at its end);
 *  - Free (on the clock): until Stop, rounded to the nearest bar (at least one).
 * Its events: notes (start, length, pitch, velocity) and the sustain pedal (CC64 values), channel-free — a
 * track sends them on its target's channel. Never CCs: the controls (cutoff, resonance…) stay played live.
 *
 * A track has PARTS parts (A–H, like clips in a Session column): each its own mode, bars and loop; one plays
 * at a time per track (another one started takes over on the next bar).
 */

export const LOOPER_TRACKS = 8
export const PARTS = 8
export const PART_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const
export const BAR = 16
/** A first note up to this early (sixteenths) before a bar line belongs to that bar (played ahead). */
export const EARLY = 1
export const BEATS_BARS = [1, 2, 4, 8, 16] as const

export type LoopMode = 'beats' | 'free'

/**
 * Settings › Sync start: when a part started (or stopped) takes effect — the next beat, the next bar, or the
 * next 4-bar phrase on the timeline. The recording itself always starts on its first note's bar line.
 */
export type LooperSync = 'beat' | 'bar' | 'phrase'
export const LOOPER_SYNCS = [
  { id: 'beat', label: 'Beat', steps: 4, next: 'the next beat' },
  { id: 'bar', label: 'Bar', steps: BAR, next: 'the next bar' },
  { id: 'phrase', label: '4 bars', steps: 4 * BAR, next: 'the next 4 bars' },
] as const
const syncOf = (s: string) => LOOPER_SYNCS.find(x => x.id === s) ?? LOOPER_SYNCS[1]
/** The sync's grid (sixteenths): a part starts / stops on a step that is a multiple of it. */
export const syncSteps = (s: string) => syncOf(s).steps
/** "the next bar" … for the messages. */
export const syncNext = (s: string) => syncOf(s).next

/** The Launchpad's Song button on the Looper page: the bars of the part recorded next — 4 green, 8 amber, 16 red. */
export const LP_BARS = [4, 8, 16] as const
export const LP_BARS_COLOR = { 4: 'green', 8: 'amber', 16: 'red' } as const
export const nextLpBars = (b: number) => LP_BARS[(Math.max(0, LP_BARS.indexOf(b as any)) + 1) % LP_BARS.length]

export interface LooperSettings { sync: LooperSync; lpBars: typeof LP_BARS[number] }
export const defaultSettings = (): LooperSettings => ({ sync: 'bar', lpBars: 4 })
export function normalizeSettings(v: any): LooperSettings {
  const d = defaultSettings()
  return {
    sync: LOOPER_SYNCS.some(x => x.id === v?.sync) ? v.sync : d.sync,
    lpBars: (LP_BARS as readonly number[]).includes(v?.lpBars) ? v.lpBars : d.lpBars,
  }
}

export interface LoopNote { s: number; len: number; pitch: number; velocity: number }
export interface LoopSustain { s: number; value: number }

export interface Loop {
  /** Length in sixteenths (whole bars). */
  steps: number
  notes: LoopNote[]
  sustain: LoopSustain[]
}

/** What is recorded, on the timeline (sixteenths). `len` of a note still held: null. */
export interface RecNote { s: number; len: number | null; pitch: number; velocity: number }
export interface RecSustain { s: number; value: number }

export interface TrackSource {
  /** An input device's name; '' — what MIDI Flow cables into the Looper (none cabled: every input). */
  device: string
  /** 0–15, or -1: every channel. */
  channel: number
}
export interface TrackTarget {
  /** A device or virtual instrument; '' — the Looper's own cables in MIDI Flow. */
  device: string
  /** 0–15 */
  channel: number
}
export const TRACK_NAME_MAX = 24

/**
 * A track linked to one of the Rig's sequences: on the Launchpad's Looper page its column plays that app's
 * slots A–H (as the Rig page's row) instead of loops — e.g. track 8 → the Studio Drum Machine's patterns.
 */
export const LOOPER_LINKS = [
  { id: 'drum', label: 'Drum Machine' },
  { id: 'chord', label: 'Chord Prog' },
  { id: 'seq', label: 'Sequencer' },
  { id: 'bass', label: 'Seq Bass' },
  { id: 'arp', label: 'Seq Arp' },
] as const
export type LooperLink = '' | typeof LOOPER_LINKS[number]['id']
export const linkLabel = (id: string) => LOOPER_LINKS.find(l => l.id === id)?.label ?? ''

export interface TrackConfig {
  /** The user's name for it ('' — "Track n"). */
  name: string
  /** '' — a looper track; else the Rig sequence its column plays (its slots A–H). */
  link: LooperLink
  source: TrackSource
  target: TrackTarget
}

/** A preset as the Program Change panel keeps it per channel (types/midi PcChannelState): what a part recalls. */
export interface PartPreset {
  program: number | null
  bank: string | null
  soundName: string | null
  category: string | null
  msb: number
  lsb: number
  msgs?: number[][]
  engine?: string
}

/**
 * A part of a track: how it records (Beats: `bars`; Free: until stopped), its loop (null: empty), its own
 * channel (null: the track's — a multitimbral device, e.g. the Emulator X3: a part per channel, each its sound,
 * one prepared while another plays), and the preset its channel had when it was recorded (sent on the bar it
 * starts on, `pc` on).
 */
export interface Part {
  mode: LoopMode
  bars: number
  loop: Loop | null
  channel: number | null
  preset: PartPreset | null
  pc: boolean
  /** Quantize on playback: the grid in sixteenths (1 = 1/16), 0 = as played. The recording is kept as played. */
  quant: number
}

export const defaultTrackConfig = (i = 0): TrackConfig => ({
  name: '', link: '', source: { device: '', channel: -1 }, target: { device: '', channel: i % 16 },
})
export const defaultPart = (): Part => ({ mode: 'beats', bars: 4, loop: null, channel: null, preset: null, pc: true, quant: 0 })
/** The grids a part can be quantized to on playback (sixteenths): 1/16 is the Q button's. */
export const QUANT_GRIDS = [1, 2, 4] as const
export const QUANT_DEFAULT = 1
export const quantLabel = (q: number) => (q ? `1/${16 / q}` : 'off')

/** The channel a part plays on (0-based): its own, else its track's. */
export const partChannel = (part: Pick<Part, 'channel'> | null | undefined, cfg: Pick<TrackConfig, 'target'>) =>
  part?.channel ?? cfg.target.channel

/** A part's preset as text: "Strings · 002:029" ('' with none). */
export function presetLabel(p: PartPreset | null | undefined): string {
  if (!p || p.program == null) return p?.soundName ?? ''
  const pad = (n: number) => String(n).padStart(3, '0')
  const num = `${pad(p.msb || p.lsb || 0)}:${pad(p.program)}`
  return p.soundName ? `${p.soundName} · ${num}` : num
}

/** A track's name as shown: its own, else "Track n". */
export const trackLabel = (c: Partial<Pick<TrackConfig, 'name' | 'link'>> | null | undefined, i: number) =>
  c?.name?.trim() || (c?.link ? linkLabel(c.link) : '') || `Track ${i + 1}`

/** The bar line a recording starts on: that of its first note (or of `s` with no note yet). */
export function loopStartOf(firstS: number): number {
  return Math.floor((firstS + EARLY) / BAR) * BAR
}

/** Free mode: the length of a recording stopped at `stopS`, from `start` — whole bars, at least one. */
export function freeSteps(start: number, stopS: number): number {
  return Math.max(1, Math.round((stopS - start) / BAR)) * BAR
}

/**
 * The loop of a recording from `start` (a bar line), `steps` long: the events moved to the loop's time,
 * those from its end on left out, notes still held (or longer than the loop) cut at its end.
 * Sustain: its value at the loop's start first (pressed before the first note), then its changes.
 * Null with no note.
 */
export function buildLoop(notes: RecNote[], sustain: RecSustain[], start: number, steps: number): Loop | null {
  const out: LoopNote[] = []
  for (const n of notes) {
    const s = n.s - start
    if (s >= steps) continue
    const at = Math.max(0, s)
    const end = n.len == null ? steps : Math.min(steps, s + n.len)
    out.push({ s: at, len: Math.max(0.05, end - at), pitch: n.pitch, velocity: n.velocity })
  }
  if (!out.length) return null
  out.sort((a, b) => a.s - b.s || a.pitch - b.pitch)
  const ped: LoopSustain[] = []
  let before: number | null = null
  for (const e of [...sustain].sort((a, b) => a.s - b.s)) {
    const s = e.s - start
    if (s < 0) { before = e.value; continue }
    if (s >= steps) continue
    ped.push({ s, value: e.value })
  }
  if (before != null && before >= 64 && !(ped[0] && ped[0].s === 0)) ped.unshift({ s: 0, value: before })
  // a pedal still down at the loop's end: up at its end (else it would hold across the loop and into the next)
  const last = ped[ped.length - 1]
  if (last && last.value >= 64) ped.push({ s: steps - 0.05, value: 0 })
  return { steps, notes: out, sustain: ped }
}

/** A Sequencer step, as far as a copy into the Looper needs it. */
export interface SeqStepLike { active?: boolean; notes?: number[]; gate?: number; tieSteps?: number; velocity?: number; accent?: boolean }
/** The longest loop a Sequencer pattern is repeated to (to end on a bar line): 16 bars. */
const PATTERN_MAX = 16 * BAR

/**
 * A Sequencer lane's pattern (Main, Bass, Arp) as a Looper loop: each active step's notes at its time
 * (`per` sixteenths a step: 1 = 1/16, 2 = 1/8…), its gate (+ ties) as the length, the accent ×1.15 as
 * the Sequencer plays it; `shift` semitones added (Align, Transpose). The pattern is repeated until it
 * ends on a bar line (at most 16 bars; past them: rounded up to whole bars, the rest silent). Every
 * step is taken (Probability, Density, Direction, Fit: not — they are the Sequencer's live choices).
 * Null with no note.
 */
export function loopFromPattern(steps: SeqStepLike[], per = 1, shift = 0): Loop | null {
  const n = steps.length
  if (!n || !(per > 0)) return null
  const once = n * per
  let reps = 1
  while (reps * once <= PATTERN_MAX && Math.abs((reps * once) / BAR - Math.round((reps * once) / BAR)) > 1e-3) reps++
  if (reps * once > PATTERN_MAX) reps = 1
  const total = Math.max(1, Math.ceil((reps * once) / BAR - 1e-3)) * BAR
  const out: LoopNote[] = []
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i < n; i++) {
      const st = steps[i]
      if (!st?.active || !st.notes?.length) continue
      const s = Math.round((r * once + i * per) * 1000) / 1000
      if (s >= total) continue
      const dur = per * ((st.gate ?? 100) / 100) + per * Math.min(Math.max(0, st.tieSteps ?? 0), n - 1)
      const len = Math.max(0.05, Math.min(dur, total - s))
      const v = st.velocity ?? 100
      const velocity = Math.max(1, Math.min(127, st.accent ? Math.floor(v * 1.15) : Math.round(v)))
      for (const note of st.notes) {
        const pitch = Math.round(note + shift)
        if (pitch < 0 || pitch > 127) continue
        out.push({ s, len, pitch, velocity })
      }
    }
  }
  if (!out.length) return null
  out.sort((a, b) => a.s - b.s || a.pitch - b.pitch)
  return { steps: total, notes: out, sustain: [] }
}

/**
 * A loop quantized on playback to `grid` sixteenths: each note (and pedal move) on its nearest grid line — a note
 * rounded past the end wraps to the start. Lengths stay as played, at most up to the loop's end. The loop itself
 * (the recording) is not changed. grid 0: the loop as it is.
 */
export function quantizeLoop(loop: Loop, grid: number): Loop {
  if (!grid) return loop
  const q = (s: number) => { const r = Math.round(s / grid) * grid; return r >= loop.steps ? r - loop.steps : r }
  const notes = loop.notes.map(n => ({ ...n, s: q(n.s), len: Math.min(n.len, loop.steps) })).sort((a, b) => a.s - b.s)
  const sustain = loop.sustain.map(e => ({ ...e, s: e.s >= loop.steps - 0.05 ? e.s : q(e.s) })).sort((a, b) => a.s - b.s)
  return { steps: loop.steps, notes, sustain }
}

/** The events of a loop starting within step `pos` (0 ≤ pos < steps): `off` is their offset into the step. */
export function eventsInStep(loop: Loop, pos: number): { notes: (LoopNote & { off: number })[]; sustain: (LoopSustain & { off: number })[] } {
  const inStep = (s: number) => s >= pos && s < pos + 1
  return {
    notes: loop.notes.filter(n => inStep(n.s)).map(n => ({ ...n, off: n.s - pos })),
    sustain: loop.sustain.filter(e => inStep(e.s)).map(e => ({ ...e, off: e.s - pos })),
  }
}

/** The loop's position (step) at timeline step `song`, for a loop whose step 0 is at `origin`. */
export function loopPos(song: number, origin: number, steps: number): number {
  return ((song - origin) % steps + steps) % steps
}

/** A position (sixteenths, from 0) as bar.beat.sixteenth, counted from 1: 0 → "1.1.1", 21 → "2.2.2". */
export function barBeatSix(p: number): string {
  const q = Math.max(0, Math.floor(p))
  return `${Math.floor(q / BAR) + 1}.${Math.floor((q % BAR) / 4) + 1}.${(q % 4) + 1}`
}

/** Short text: "4 bars · 23 notes". */
export function loopSummary(loop: Loop | null): string {
  if (!loop) return 'empty'
  const bars = loop.steps / BAR
  return `${bars} bar${bars === 1 ? '' : 's'} · ${loop.notes.length} note${loop.notes.length === 1 ? '' : 's'}`
}

/** A saved track config, completed with the defaults (older or hand-edited data). */
export function normalizeConfig(c: any, i: number): TrackConfig {
  const d = defaultTrackConfig(i)
  if (!c || typeof c !== 'object') return d
  const ch = (v: any, min: number, def: number) => (Number.isInteger(v) && v >= min && v <= 15 ? v : def)
  return {
    name: typeof c.name === 'string' ? c.name.slice(0, TRACK_NAME_MAX) : '',
    link: LOOPER_LINKS.some(l => l.id === c.link) ? c.link : '',
    source: { device: typeof c.source?.device === 'string' ? c.source.device : '', channel: ch(c.source?.channel, -1, -1) },
    target: { device: typeof c.target?.device === 'string' ? c.target.device : '', channel: ch(c.target?.channel, 0, d.target.channel) },
  }
}

export function isLoop(v: any): v is Loop {
  return !!v && Number.isFinite(v.steps) && v.steps > 0 && Array.isArray(v.notes) && Array.isArray(v.sustain)
}

/** A saved part, completed with the defaults. */
export function normalizePart(p: any): Part {
  const d = defaultPart()
  if (!p || typeof p !== 'object') return d
  const okPreset = p.preset && typeof p.preset === 'object' && (p.preset.program == null || Number.isInteger(p.preset.program))
  return {
    mode: p.mode === 'free' ? 'free' : 'beats',
    bars: (BEATS_BARS as readonly number[]).includes(p.bars) ? p.bars : d.bars,
    loop: isLoop(p.loop) ? p.loop : null,
    channel: Number.isInteger(p.channel) && p.channel >= 0 && p.channel <= 15 ? p.channel : null,
    preset: okPreset ? p.preset : null,
    pc: p.pc !== false,
    quant: (QUANT_GRIDS as readonly number[]).includes(p.quant) ? p.quant : 0,
  }
}

/**
 * A saved track's parts (PARTS of them). Older data (one loop per track, mode / bars in its config):
 * that loop becomes part A, the other parts take its mode / bars.
 */
export function normalizeParts(t: any): Part[] {
  if (Array.isArray(t?.parts)) return Array.from({ length: PARTS }, (_, i) => normalizePart(t.parts[i]))
  const old = { mode: t?.config?.mode, bars: t?.config?.bars }
  return Array.from({ length: PARTS }, (_, i) => normalizePart({ ...old, loop: i === 0 ? t?.loop : null }))
}

/** A bar meter LED: off · green (a bar played) · greenFlash (the bar now) · amberFlash (the bar now, the last). */
export type MeterLed = 'off' | 'green' | 'greenFlash' | 'amberFlash'

/**
 * The bar meter on `leds` LEDs (the Launchpad's side buttons, from the top): at position `pos`
 * (sixteenths from the loop's start) of a loop `steps` long — the bars played lit, the bar now blinking
 * (amber on the last one), the rest off; at the loop's start, all off again. More bars than LEDs: an LED
 * per 2, 4… bars. `steps` null (Free, still recording): the bars so far, the meter starting over every `leds`.
 */
export function barMeter(pos: number, steps: number | null, leds = 8): MeterLed[] {
  const out: MeterLed[] = Array(leds).fill('off')
  const bar = Math.max(0, Math.floor(pos / BAR))
  if (steps == null) {
    const k = bar % leds
    for (let j = 0; j < k; j++) out[j] = 'green'
    out[k] = 'greenFlash'
    return out
  }
  const bars = Math.max(1, Math.round(steps / BAR))
  const per = Math.ceil(bars / leds)
  const n = Math.ceil(bars / per)
  const k = Math.min(n - 1, Math.floor((bar % bars) / per))
  for (let j = 0; j < k; j++) out[j] = 'green'
  out[k] = k === n - 1 ? 'amberFlash' : 'greenFlash'
  return out
}

/** A note in the Piano Roll (MIDI Capture): times in ms, channel 1–16. */
export interface LoopEditNote { pitch: number; velocity: number; channel: number; startTime: number; duration: number }

/** A loop's notes in the Piano Roll: from its start (0 ms), a sixteenth = `sixteenthMs`, on `channel` (1–16). */
export function loopToEditNotes(loop: Loop, sixteenthMs: number, channel = 1): LoopEditNote[] {
  return loop.notes
    .map(n => ({ pitch: n.pitch, velocity: n.velocity, channel, startTime: n.s * sixteenthMs, duration: n.len * sixteenthMs }))
    .sort((a, b) => a.startTime - b.startTime || a.pitch - b.pitch)
}

/**
 * The Piano Roll's notes back into a loop: at least `minSteps` long, whole bars more when a note starts past
 * its end; a note dragged before its 1 goes on its 1, one past the end is cut there. `sustain`: the pedal kept
 * (what falls inside the loop). Null with no notes.
 */
export function editNotesToLoop(notes: LoopEditNote[], sixteenthMs: number, minSteps: number, sustain: LoopSustain[] = []): Loop | null {
  if (!notes.length) return null
  const src = notes.map(n => ({ s: Math.max(0, n.startTime / sixteenthMs), len: Math.max(0.05, (n.duration || sixteenthMs) / sixteenthMs), pitch: n.pitch, velocity: n.velocity }))
  const last = Math.max(...src.map(n => n.s))
  const steps = Math.max(BAR, Math.ceil(minSteps / BAR) * BAR, (Math.floor(last / BAR) + 1) * BAR)
  const out = src
    .map(n => ({ ...n, len: Math.max(0.05, Math.min(n.len, steps - n.s)) }))
    .sort((a, b) => a.s - b.s || a.pitch - b.pitch)
  return { steps, notes: out, sustain: sustain.filter(e => e.s < steps) }
}
