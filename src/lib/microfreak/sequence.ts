// MicroFreak sequences A and B in a preset dump: read, write, and a SY.CORE Sequencer bank turned
// into one. Decoded 2026-12-06 from recordings saved on the unit (docs/notes/microfreak-preset-454
// *.json: notes, chords, rests, ties, Cutoff recorded on lane 1) and factory preset 1.
//
// The unpacked preset (4088 bytes) after the parameter sections:
//   Seq A: 64 steps × 16 bytes from 1980, then its trailer (18 bytes) at 3004;
//   Seq B: 64 steps × 16 bytes from 3022, then its trailer at 4046.
// A step: [0..3] notes (MIDI, FF = none; a chord fills them in order) · [4..7] velocities (one per
// note) · [8..11] mod lanes 1–4, a value 0..254 (absolute: the parameter's position; FF is never
// written — the unit's "none": a lane of FF / ~54% values was not heard, 2026-12-06) · [12] gate:
// 01 note, 02 tied into the next step, 00 rest / empty · [13] the lanes holding a value on this step, a bit
// each (01 lane 1, 03 lanes 1 and 2: Decay recorded on the unit as lane 2, 451, 2026-12-08; a value 00 with its
// bit set is a value) · [14..15] 00.
//   rest (Hold): notes FF, velocities 00 × 4, gate 00 · never written: notes FF, velocities 64 × 4.
// A trailer: [0..7] the mod lanes' parameters, 2 bytes each (FF FF none; Cutoff = 01 01, Env Decay / Rel = 02 06) ·
// `32 10 <?> <01: the sequence selected>` · 00 00 00 00 <A5: recorded> 00 (the 3rd byte: 00 / 01 in the
// unit's recordings, 00 for both in factory preset 1 — left as it is). The A5: in every sequence recorded on
// the unit, FF in one never recorded (454's Seq B, the Init slots) — written FF, the unit did not play a
// sequence SY.CORE wrote (468 "Fat Floor", 2026-12-07): written A5 since — it plays (464, checked 2026-12-07).
import { unpack7, pack7, parsePresetStream, findParam, setParamValue, type Rows } from './sysex'

export type SeqId = 'A' | 'B'
export const SEQ_STEPS = 64
const STEP_BYTES = 16
const PRESET_BYTES = 4088
const SEQ_AT: Record<SeqId, { steps: number; trailer: number }> = {
  A: { steps: 1980, trailer: 3004 },
  B: { steps: 3022, trailer: 4046 },
}
const MAGIC = [0x32, 0x10]
/** The trailer's byte 16: A5 = a sequence recorded (the unit plays it), FF = never recorded. */
const RECORDED_AT = 16
const RECORDED = 0xa5
/** A mod lane value's top: FF stays unwritten (the unit's "none", as for notes). */
export const MOD_MAX = 254
/** Mod lane parameter codes known (the rest: recorded on the unit, to map). */
export const MOD_TARGETS: Record<string, number> = { Cutoff: 0x0101, Decay: 0x0206 }

export type Gate = 'note' | 'tie' | 'rest' | 'empty'
export interface MfStep {
  /** up to 4 MIDI notes; [] for a rest / empty step */
  notes: number[]
  /** one per note, 1..127 */
  velocities: number[]
  gate: Gate
  /** lanes 1–4: 0..254 (MOD_MAX), null = no value on this step */
  mod: (number | null)[]
}
export interface MfSequence {
  steps: MfStep[]
  /** lanes 1–4's parameter code (MOD_TARGETS), null = none */
  lanes: (number | null)[]
  /** the sequence the unit has selected */
  selected: boolean
}

function check(b: Uint8Array) {
  if (b.length !== PRESET_BYTES) throw new Error(`a preset is ${PRESET_BYTES} bytes unpacked, got ${b.length}`)
  for (const id of ['A', 'B'] as SeqId[]) {
    const t = SEQ_AT[id].trailer + 8
    if (b[t] !== MAGIC[0] || b[t + 1] !== MAGIC[1]) throw new Error(`sequence ${id}: trailer not where expected (firmware layout?)`)
  }
}

export const restStep = (): MfStep => ({ notes: [], velocities: [], gate: 'rest', mod: [null, null, null, null] })

/** A sequence of an unpacked preset. */
export function readSequence(b: Uint8Array, id: SeqId): MfSequence {
  check(b)
  const at = SEQ_AT[id]
  const steps: MfStep[] = []
  for (let k = 0; k < SEQ_STEPS; k++) {
    const o = at.steps + k * STEP_BYTES
    const notes: number[] = []
    const velocities: number[] = []
    for (let i = 0; i < 4; i++) if (b[o + i] !== 0xff) { notes.push(b[o + i]); velocities.push(b[o + 4 + i]) }
    const g = b[o + 12]
    const gate: Gate = g === 1 ? 'note' : g === 2 ? 'tie' : b[o + 4] === 0x64 && !notes.length ? 'empty' : 'rest'
    const mod = [0, 1, 2, 3].map(l => ((b[o + 13] >> l) & 1 ? b[o + 8 + l] : null))
    steps.push({ notes, velocities, gate, mod })
  }
  const lanes = [0, 1, 2, 3].map(l => {
    const v = (b[at.trailer + 2 * l] << 8) | b[at.trailer + 2 * l + 1]
    return v === 0xffff ? null : v
  })
  return { steps, lanes, selected: b[at.trailer + 11] === 1 }
}

/**
 * Writes `steps` (at most 64; the rest written empty) as sequence `id` of an unpacked preset, its
 * lanes' parameters `lanes`; `select`: the unit plays this one (the other unselected).
 * A step's lane value is written where that lane has a parameter (its bit set in byte 13).
 */
export function writeSequence(b: Uint8Array, id: SeqId, steps: MfStep[], lanes: (number | null)[] = [null, null, null, null], select = true) {
  check(b)
  const at = SEQ_AT[id]
  for (let k = 0; k < SEQ_STEPS; k++) {
    const o = at.steps + k * STEP_BYTES
    const s = steps[k]
    b.fill(0, o, o + STEP_BYTES)
    if (!s || s.gate === 'empty') { b.fill(0xff, o, o + 4); b.fill(0x64, o + 4, o + 8); continue }
    const n = s.gate === 'rest' ? 0 : Math.min(4, s.notes.length)
    b.fill(0xff, o, o + 4)
    for (let i = 0; i < n; i++) {
      b[o + i] = Math.max(0, Math.min(127, Math.round(s.notes[i])))
      b[o + 4 + i] = Math.max(1, Math.min(127, Math.round(s.velocities[i] ?? s.velocities[0] ?? 100)))
    }
    b[o + 12] = n ? (s.gate === 'tie' ? 2 : 1) : 0
    for (let l = 0; l < 4; l++) {
      const m = s.mod?.[l]
      if (m != null && lanes[l] != null) { b[o + 8 + l] = Math.max(0, Math.min(MOD_MAX, Math.round(m))); b[o + 13] |= 1 << l }
    }
  }
  for (let l = 0; l < 4; l++) {
    const v = lanes[l] ?? null
    b[at.trailer + 2 * l] = v == null ? 0xff : (v >> 8) & 0xff
    b[at.trailer + 2 * l + 1] = v == null ? 0xff : v & 0xff
  }
  // recorded: what the unit marks on a sequence it recorded (FF, as never written, it is not played);
  // a sequence of empty steps only is left as it was
  if (steps.some(x => x && x.gate !== 'empty')) b[at.trailer + RECORDED_AT] = RECORDED
  if (select) for (const other of ['A', 'B'] as SeqId[]) b[SEQ_AT[other].trailer + 11] = other === id ? 1 : 0
}

/** Seq.Length: 61 values, index = steps − 4 (16 steps = 12, checked). */
export const lengthIndex = (n: number) => Math.max(0, Math.min(60, Math.round(n) - 4))

/** The Arp / Seq Sync divisions, in the order of the unit's Sync knob (11 values; checked on the unit 2026-12-06). */
export const SYNC_DIVS = ['1/1', '1/2', '1/2T', '1/4', '1/4T', '1/8', '1/8T', '1/16', '1/16T', '1/32', '1/32T'] as const
/** A SY.CORE Sequencer Time (1/16, 1/8T…) as the unit's Sync division index; null: none like it (dotted, 1/64…). */
export const syncDivIndex = (time: string | null | undefined): number | null => {
  const i = (SYNC_DIVS as readonly string[]).indexOf(time ?? '')
  return i < 0 ? null : i
}

/**
 * The rows with sequence `id` written, Seq.Length set to `length` and the sequencer on (Arp.SeqOn).
 * `div` (a SYNC_DIVS index): the sequence synced (Arp.Sync on) at that division — it then follows the
 * MIDI Clock it gets (else its own tempo) like the SY.CORE Sequencer.
 */
export function rowsWithSequence(rows: Rows, id: SeqId, steps: MfStep[], opts: { length?: number; lanes?: (number | null)[]; seqOn?: boolean; div?: number | null } = {}): Rows {
  const b = unpack7(rows)
  writeSequence(b, id, steps, opts.lanes)
  const p = parsePresetStream(b)
  const len = findParam(p, 'Seq', 'Length')
  if (len && len.steps === 60) setParamValue(b, 'Seq', 'Length', Math.round((lengthIndex(opts.length ?? Math.min(steps.length, SEQ_STEPS)) * 32767) / 60))
  if (opts.seqOn !== false) {
    const on = findParam(p, 'Arp', 'SeqOn')
    if (on && on.steps === 1 && on.index !== 1) setParamValue(b, 'Arp', 'SeqOn', 32767)
  }
  if (opts.div != null) {
    const div = findParam(p, 'Arp', 'Div')
    const sync = findParam(p, 'Arp', 'Sync')
    if (div && div.steps === SYNC_DIVS.length - 1) setParamValue(b, 'Arp', 'Div', Math.round((Math.max(0, Math.min(10, opts.div)) * 32767) / 10))
    if (sync && sync.steps === 1) setParamValue(b, 'Arp', 'Sync', 32767)
  }
  return pack7(b)
}

/** Sequence `id` of a preset's rows. */
export const sequenceFromRows = (rows: Rows, id: SeqId) => readSequence(unpack7(rows), id)

// ── From a SY.CORE Sequencer bank ───────────────────────────────────────────

export interface SyStep {
  active: boolean
  notes: number[]
  velocity: number
  /** the note held over this many next steps */
  tieSteps?: number
  param1Value?: number
  /** how long the note sounds in its step, % (the Sequencer's gate) */
  gate?: number
}

/**
 * A Sequencer bank's steps as a MicroFreak sequence (64 steps at most, chords at 4 notes).
 * A tie holds the note over the next inactive steps (tied, the last one a plain note); into an
 * active step it is a legato (gate tied). `p1ToCutoff`: P1 (0..127) recorded on lane 1 as Cutoff.
 * `gateToDecay` (1..100): each note's gate % as the Envelope's Decay on the next lane — gate 100 % puts the Decay
 * knob at that % of its travel, shorter gates lower (the MicroFreak has one Gate for the sequence: with Sustain
 * low, the Decay is what makes a step's note short or long). The steps a tie holds take the note's.
 */
export function decayValue(gate: number | undefined, amount: number): number {
  const g = Math.max(0, Math.min(100, gate ?? 75)) / 100
  return Math.round(g * (Math.max(0, Math.min(100, amount)) / 100) * MOD_MAX)
}

export function stepsFromSequencer(src: SyStep[], numSteps: number, opts: { p1ToCutoff?: boolean; gateToDecay?: number | null } = {}): { steps: MfStep[]; length: number; lanes: (number | null)[] } {
  const length = Math.max(1, Math.min(SEQ_STEPS, Math.round(numSteps), src.length))
  const steps: MfStep[] = Array.from({ length }, restStep)
  const mod = (s: SyStep | undefined) => (opts.p1ToCutoff && s && typeof s.param1Value === 'number' ? Math.round((Math.max(0, Math.min(127, s.param1Value)) * MOD_MAX) / 127) : null)
  // the lanes: Cutoff first, Decay next (lane 1 when Cutoff is off)
  const lanes: (number | null)[] = [null, null, null, null]
  const cutLane = opts.p1ToCutoff ? 0 : -1
  if (cutLane >= 0) lanes[cutLane] = MOD_TARGETS.Cutoff
  const decLane = opts.gateToDecay != null ? cutLane + 1 : -1
  if (decLane >= 0) lanes[decLane] = MOD_TARGETS.Decay
  const withDecay = (m: (number | null)[], v: number | null) => { const out = [...m]; if (decLane >= 0) out[decLane] = v; return out }
  for (let k = 0; k < length; k++) {
    const s = src[k]
    if (cutLane >= 0) { const m = [...steps[k].mod]; m[cutLane] = mod(s); steps[k].mod = m }   // a held step keeps its Decay
    if (!s?.active || !s.notes?.length || steps[k].gate !== 'rest') continue
    const notes = [...new Set(s.notes.filter(n => Number.isFinite(n)))].slice(0, 4)
    if (!notes.length) continue
    const velocities = notes.map(() => Math.max(1, Math.min(127, Math.round(s.velocity ?? 100))))
    const dec = decLane >= 0 ? decayValue(s.gate, opts.gateToDecay!) : null
    steps[k] = { ...steps[k], notes, velocities, gate: 'note', mod: withDecay(steps[k].mod, dec) }
    const tie = Math.max(0, Math.round(s.tieSteps ?? 0))
    let last = k
    for (let j = k + 1; j <= k + tie && j < length; j++) {
      if (src[j]?.active && src[j].notes?.length) { steps[last].gate = 'tie'; break }   // legato into the next note
      steps[last].gate = 'tie'
      steps[j] = { ...steps[j], notes: [...notes], velocities: [...velocities], gate: 'note', mod: withDecay(steps[j].mod, dec) }
      last = j
    }
  }
  return { steps, length, lanes }
}

/** What a preset's sequences hold (the editor's display): per sequence the steps with a note (a tie
 *  counts), the last such step, and the one the unit has selected. null: not a full preset / another layout. */
export interface SeqSummary { A: { notes: number; last: number; selected: boolean }; B: { notes: number; last: number; selected: boolean } }
export function sequencesSummary(rows: Rows): SeqSummary | null {
  try {
    const b = unpack7(rows)
    const one = (id: SeqId) => {
      const q = readSequence(b, id)
      let notes = 0, last = 0
      q.steps.forEach((st, k) => { if (st.gate === 'note' || st.gate === 'tie') { notes++; last = k + 1 } })
      return { notes, last, selected: q.selected }
    }
    return { A: one('A'), B: one('B') }
  } catch { return null }
}
