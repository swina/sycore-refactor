// MicroFreak Editor model: the panel's parameters (the synth's MIDI CCs), their
// place in a SysEx preset dump, and the sound generator (random by character,
// mutate). Values are CC values 0..127.
//
// Unverified on the unit (to check): Param1–3 = Wave / Timbre / Shape, the
// Cycling Env's RiseLvl / FallLvl = its Rise / Fall times, and how CC 9 picks
// the oscillator (here: the middle of 23 equal slices of 0..127).
import { findParam, OSC_TYPES, CATEGORIES, unpack7, pack7, parsePresetStream, setParamValue, type MfPreset, type Rows } from './sysex'

export type EdSection = 'Oscillator' | 'Filter' | 'Cycling Env' | 'Envelope' | 'LFO' | 'Arp / Seq' | 'Keyboard'
export const ED_SECTIONS: EdSection[] = ['Oscillator', 'Filter', 'Cycling Env', 'Envelope', 'LFO', 'Arp / Seq', 'Keyboard']

export interface EdParam {
  id: string
  label: string
  section: EdSection
  cc: number
  /** Where the dump holds it ([section, param]); none when not found in the dump. */
  sysex?: [string, string]
  kind: 'cont' | 'type'
  /** Part of a generated sound (rates, Spice: no). */
  gen: boolean
}

export const ED_PARAMS: EdParam[] = [
  { id: 'type', label: 'Type', section: 'Oscillator', cc: 9, sysex: ['VCO', 'Type'], kind: 'type', gen: true },
  { id: 'wave', label: 'Wave', section: 'Oscillator', cc: 10, sysex: ['VCO', 'Param1'], kind: 'cont', gen: true },
  { id: 'timbre', label: 'Timbre', section: 'Oscillator', cc: 12, sysex: ['VCO', 'Param2'], kind: 'cont', gen: true },
  { id: 'shape', label: 'Shape', section: 'Oscillator', cc: 13, sysex: ['VCO', 'Param3'], kind: 'cont', gen: true },
  { id: 'cutoff', label: 'Cutoff', section: 'Filter', cc: 23, sysex: ['VCF', 'Cutoff'], kind: 'cont', gen: true },
  { id: 'reso', label: 'Resonance', section: 'Filter', cc: 83, sysex: ['VCF', 'Reso'], kind: 'cont', gen: true },
  { id: 'cyc_rise', label: 'Rise', section: 'Cycling Env', cc: 102, sysex: ['EG1', 'RiseLvl'], kind: 'cont', gen: true },
  { id: 'cyc_fall', label: 'Fall', section: 'Cycling Env', cc: 103, sysex: ['EG1', 'FallLvl'], kind: 'cont', gen: true },
  { id: 'cyc_hold', label: 'Hold', section: 'Cycling Env', cc: 28, sysex: ['EG1', 'Hold'], kind: 'cont', gen: true },
  { id: 'cyc_amount', label: 'Amount', section: 'Cycling Env', cc: 24, sysex: ['EG1', 'Amount'], kind: 'cont', gen: true },
  { id: 'env_attack', label: 'Attack', section: 'Envelope', cc: 105, sysex: ['EG2', 'Attack'], kind: 'cont', gen: true },
  { id: 'env_decay', label: 'Decay / Rel', section: 'Envelope', cc: 106, sysex: ['EG2', 'DecRel'], kind: 'cont', gen: true },
  { id: 'env_sustain', label: 'Sustain', section: 'Envelope', cc: 29, sysex: ['EG2', 'Sustain'], kind: 'cont', gen: true },
  { id: 'env_filter', label: 'Filter amt', section: 'Envelope', cc: 26, kind: 'cont', gen: true },
  { id: 'lfo_rate', label: 'Rate', section: 'LFO', cc: 93, sysex: ['LFO', 'Rate'], kind: 'cont', gen: true },
  { id: 'lfo_sync', label: 'Rate (sync)', section: 'LFO', cc: 94, sysex: ['LFO', 'Div'], kind: 'cont', gen: false },
  { id: 'arp_rate', label: 'Rate', section: 'Arp / Seq', cc: 91, sysex: ['Arp', 'Rate'], kind: 'cont', gen: false },
  { id: 'arp_sync', label: 'Rate (sync)', section: 'Arp / Seq', cc: 92, sysex: ['Arp', 'Div'], kind: 'cont', gen: false },
  { id: 'spice', label: 'Spice', section: 'Arp / Seq', cc: 2, sysex: ['Arp', 'Spice'], kind: 'cont', gen: false },
  { id: 'glide', label: 'Glide', section: 'Keyboard', cc: 5, sysex: ['Kbd', 'Glide'], kind: 'cont', gen: true },
]

export type EdValues = Record<string, number>

/** 23 values (index 0..22, as in the dump): the middle of each slice of 0..127. */
export const OSC_COUNT = 23
export const typeToCc = (index: number) => Math.min(127, Math.floor(((index + 0.5) * 128) / OSC_COUNT))
export const ccToType = (cc: number) => Math.min(OSC_COUNT - 1, Math.floor((cc * OSC_COUNT) / 128))

export const oscOptions = () =>
  Object.entries(OSC_TYPES).map(([i, name]) => ({ index: Number(i), name }))

const clamp7 = (v: number) => Math.max(0, Math.min(127, Math.round(v)))

/** A neutral start: every control at the middle, Basic Waves. */
export function defaultValues(): EdValues {
  const v: EdValues = {}
  for (const p of ED_PARAMS) v[p.id] = p.kind === 'type' ? typeToCc(1) : 64
  return v
}

/** The panel's values from a dump; `fromDump` lists the ids read from it (the rest keep `base`). */
export function valuesFromPreset(p: MfPreset, base: EdValues = defaultValues()): { values: EdValues; fromDump: string[] } {
  const values = { ...base }
  const fromDump: string[] = []
  for (const ed of ED_PARAMS) {
    if (!ed.sysex) continue
    const q = findParam(p, ed.sysex[0], ed.sysex[1])
    if (!q) continue
    if (ed.kind === 'type') {
      if (q.index === null) continue
      values[ed.id] = typeToCc(q.index)
    } else {
      values[ed.id] = clamp7((Math.max(0, q.value) / 32767) * 127)
    }
    fromDump.push(ed.id)
  }
  return { values, fromDump }
}

/** What has no CC, from the dump: shown read-only ("on the synth"). */
export function synthOnlyInfo(p: MfPreset): { label: string; value: string }[] {
  const idx = (s: string, n: string) => findParam(p, s, n)?.index ?? null
  const pct = (s: string, n: string) => {
    const q = findParam(p, s, n)
    return q ? `${Math.round((q.value / 32767) * 100)}%` : '—'
  }
  const show = (i: number | null, f: (i: number) => string) => (i === null ? '—' : f(i))
  const filterTypes = ['LPF', 'BPF', 'HPF']
  return [
    { label: 'Filter type', value: show(idx('VCF', 'Type'), i => filterTypes[i] ?? `#${i}`) },
    { label: 'Cycling Env mode', value: show(idx('EG1', 'Mode'), i => `#${i}`) },
    { label: 'Octave', value: show(idx('Kbd', 'Octave'), i => `${i - 3 > 0 ? '+' : ''}${i - 3}`) },
    { label: 'Paraphonic', value: show(idx('Gen', 'Parafon'), i => (i ? 'On' : 'Off')) },
    { label: 'Preset volume', value: show(idx('Gen', 'PrstVol'), i => `${i} / 24`) },
    { label: 'Arp', value: show(idx('Arp', 'Enable'), i => (i ? 'On' : 'Off')) },
    { label: 'Seq', value: show(idx('Arp', 'SeqOn'), i => (i ? 'On' : 'Off')) },
    { label: 'Hold', value: show(idx('Kbd', 'Hold'), i => (i ? 'On' : 'Off')) },
    { label: 'LFO shape', value: show(idx('LFO', 'Shape'), i => `#${i}`) },
    { label: 'Env sustain', value: pct('EG2', 'Sustain') },
  ]
}

export const categoryOf = (c: number | null) => (c === null ? '—' : CATEGORIES[c] ?? `#${c}`)

/**
 * The preset (1..512) a device channel plays, from its recorded Program Change
 * state (registration pcChannels[ch]: PC byte + bank select MSB). Null if none.
 */
export function presetFromPcState(info: { program?: number; msb?: number } | null | undefined): number | null {
  if (!info || typeof info.program !== 'number') return null
  const n = (info.msb ?? 0) * 128 + info.program + 1
  return n >= 1 && n <= 512 ? n : null
}

// ── Generator ───────────────────────────────────────────────────────────────

// Recipes refined with the tips of a MicroFreak tips video (docs/notes/microfreak-tips-transcription.md):
// the Filter amt knob is bipolar (centre = 0, left of it closes the filter: generated always ≥ centre);
// Cycling Env as a second envelope (Env mode: brass filter, FM keys, percussion pitch) or a free LFO
// (Run / Loop: pads, granular drones); stacked sources on one destination (LFO + Cyc Env → Wave);
// pressure scaling a Matrix amount through an Assign (Press → Assign 1 = "LFO › Pitch": vibrato by
// touch); Modal inharmonic, dull, short decay for percussion; granular start / density swept by a
// slow Cyc Env and a random LFO; strings paraphonic; Preset volume at its highest (factory: often low).

export type Character = 'Bass' | 'Pad' | 'Strings' | 'Lead' | 'Brass' | 'Keys' | 'Pluck' | 'Perc' | 'Texture' | 'Free'
export const CHARACTERS: Character[] = ['Bass', 'Pad', 'Strings', 'Lead', 'Brass', 'Keys', 'Pluck', 'Perc', 'Texture', 'Free']

/** The MicroFreak category (byte, see CATEGORIES) a Generate of `ch` is written with; null (Free): the preset's own. */
const CHARACTER_CATEGORY: Record<Character, string | null> = {
  Bass: 'Bass', Pad: 'Pad', Strings: 'Strings', Lead: 'Lead', Brass: 'Brass', Keys: 'Keys',
  Pluck: 'Keys', Perc: 'Percussion', Texture: 'SFX', Free: null,
}
export function categoryForCharacter(ch: string): number | null {
  const name = CHARACTER_CATEGORY[ch as Character]
  const i = name ? (CATEGORIES as readonly string[]).indexOf(name) : -1
  return i < 0 ? null : i
}

type Range = [number, number]   // 0..1 of the CC range
interface Recipe {
  types: number[]                                     // a type listed twice is picked twice as often
  ranges: Record<string, Range>
  /** Per oscillator: Wave / Timbre / Shape ranges that suit it (e.g. Modal: inharmonic, dull, short). */
  byType?: Record<number, Record<string, Range>>
}

// oscillator indexes: see OSC_TYPES
const RECIPES: Record<Character, Recipe> = {
  Bass: {
    types: [1, 2, 6, 7, 8, 15, 16],
    ranges: { cutoff: [0.18, 0.55], reso: [0, 0.5], env_attack: [0, 0.05], env_decay: [0.2, 0.5], env_sustain: [0.3, 0.8],
      env_filter: [0.55, 0.85], cyc_amount: [0, 0.35], glide: [0, 0.15], lfo_rate: [0.1, 0.5] },
  },
  Pad: {
    types: [2, 3, 4, 10, 12, 16, 20, 21, 9],
    ranges: { cutoff: [0.4, 0.85], reso: [0, 0.35], env_attack: [0.35, 0.8], env_decay: [0.5, 0.9], env_sustain: [0.6, 1],
      env_filter: [0.52, 0.75], cyc_rise: [0.3, 0.9], cyc_fall: [0.3, 0.9], cyc_amount: [0.2, 0.6], glide: [0, 0.2], lfo_rate: [0.05, 0.35] },
  },
  Strings: {
    types: [2, 2, 1, 16, 6],
    ranges: { cutoff: [0.45, 0.8], reso: [0, 0.25], env_attack: [0.3, 0.65], env_decay: [0.5, 0.85], env_sustain: [0.7, 1],
      env_filter: [0.52, 0.68], cyc_amount: [0, 0.3], glide: [0, 0.1], lfo_rate: [0.25, 0.5] },
  },
  Lead: {
    types: [1, 2, 6, 7, 8, 16, 17],
    ranges: { cutoff: [0.5, 0.95], reso: [0.1, 0.6], env_attack: [0, 0.1], env_decay: [0.3, 0.7], env_sustain: [0.5, 1],
      env_filter: [0.52, 0.8], cyc_amount: [0, 0.4], glide: [0.05, 0.35], lfo_rate: [0.35, 0.6] },
  },
  Brass: {
    types: [1, 1, 6, 16, 2, 7],
    ranges: { cutoff: [0.25, 0.55], reso: [0.05, 0.35], env_attack: [0.02, 0.15], env_decay: [0.35, 0.65], env_sustain: [0.55, 0.9],
      env_filter: [0.52, 0.7], cyc_rise: [0.08, 0.3], cyc_fall: [0.25, 0.55], cyc_hold: [0.2, 0.6], cyc_amount: [0.5, 0.85],
      glide: [0, 0.1], lfo_rate: [0.3, 0.55] },
  },
  Keys: {
    types: [8, 8, 4, 12, 6],
    ranges: { cutoff: [0.45, 0.85], reso: [0, 0.3], env_attack: [0, 0.03], env_decay: [0.35, 0.7], env_sustain: [0.15, 0.55],
      env_filter: [0.52, 0.75], cyc_rise: [0, 0.08], cyc_fall: [0.25, 0.6], cyc_hold: [0, 0.3], cyc_amount: [0.4, 0.8],
      glide: [0, 0.03], lfo_rate: [0.2, 0.5] },
  },
  Pluck: {
    types: [5, 12, 1, 8, 4],
    ranges: { cutoff: [0.3, 0.75], reso: [0, 0.45], env_attack: [0, 0.03], env_decay: [0.15, 0.45], env_sustain: [0, 0.15],
      env_filter: [0.55, 0.9], cyc_amount: [0, 0.3], glide: [0, 0.05], lfo_rate: [0.1, 0.5] },
  },
  Perc: {
    types: [12, 12, 12, 5, 22],
    ranges: { cutoff: [0.3, 0.7], reso: [0, 0.3], env_attack: [0, 0.02], env_decay: [0.08, 0.35], env_sustain: [0, 0.05],
      env_filter: [0.52, 0.75], cyc_rise: [0, 0.03], cyc_fall: [0.05, 0.25], cyc_hold: [0, 0.1], cyc_amount: [0.5, 0.9],
      glide: [0, 0.02], lfo_rate: [0.2, 0.6] },
    byType: { 12: { wave: [0.5, 0.95], timbre: [0.1, 0.4], shape: [0.05, 0.35] } },   // Modal: Inharm / Timbre / Decay
  },
  Texture: {
    types: [20, 21, 21, 22, 19, 3],
    ranges: { cutoff: [0.35, 0.8], reso: [0, 0.35], env_attack: [0.25, 0.7], env_decay: [0.6, 0.95], env_sustain: [0.7, 1],
      env_filter: [0.5, 0.62], cyc_rise: [0.5, 0.95], cyc_fall: [0.5, 0.95], cyc_amount: [0.4, 0.8], glide: [0, 0.2], lfo_rate: [0.05, 0.3] },
  },
  Free: { types: Object.keys(OSC_TYPES).map(Number), ranges: { env_filter: [0.52, 1] } },
}

export type Rng = () => number

/** A new sound of `character` (only the generator's params; the rest keep `base`). */
export function randomSound(character: Character, base: EdValues = defaultValues(), rng: Rng = Math.random): EdValues {
  const r = RECIPES[character]
  const v = { ...base }
  let type = 1
  for (const p of ED_PARAMS) {      // the oscillator comes first in ED_PARAMS: its ranges apply below
    if (!p.gen) continue
    if (p.kind === 'type') { type = r.types[Math.floor(rng() * r.types.length)]; v[p.id] = typeToCc(type); continue }
    const [lo, hi] = r.byType?.[type]?.[p.id] ?? r.ranges[p.id] ?? [0, 1]
    v[p.id] = clamp7((lo + rng() * (hi - lo)) * 127)
  }
  return v
}

/** `values` moved by up to ±amount (0..1) of each range; the oscillator changes only above 0.6, now and then. */
export function mutate(values: EdValues, amount: number, rng: Rng = Math.random, locked: Set<string> = new Set()): EdValues {
  const v = { ...values }
  for (const p of ED_PARAMS) {
    if (!p.gen || locked.has(p.id)) continue
    if (p.kind === 'type') {
      if (amount > 0.6 && rng() < amount - 0.5) v[p.id] = typeToCc(1 + Math.floor(rng() * (OSC_COUNT - 1)))
      continue
    }
    const n = clamp7(v[p.id] + (rng() * 2 - 1) * amount * 127)
    // Filter amt is bipolar (64 = 0): a sound that opens the filter is not turned into one that closes it
    v[p.id] = p.id === 'env_filter' && v[p.id] >= 64 ? Math.max(64, n) : n
  }
  return v
}

// ── Mod Matrix generator ────────────────────────────────────────────────────
// The Matrix by character: a few cells that suit it (random Matrices sound bad — too many cells,
// pitch drifting), Pitch always small but in Free. Assign rows used get a destination that suits
// the character. Labels: rows = destinations (Pitch … Assign 3), columns = sources, as modMatrix.

export type Matrix = { row: string; cells: { col: string; amount: number }[] }[]
type Sign = 1 | -1 | 0           // 0: either sign
/**
 * [source, destination, min %, max %, probability (1 = always), sign, Assign target]. The target (an
 * Assign row only) fixes that Assign's destination — a parameter or a Matrix cell ("LFO › Pitch":
 * the source then scales that cell's amount; the cell is turned on if it is off).
 */
type CellRule = [string, string, number, number, number, Sign?, string?]
interface MatrixRecipe { cells: CellRule[]; max: number; assigns: string[] }

const MATRIX_RECIPES: Record<Exclude<Character, 'Free'>, MatrixRecipe> = {
  Bass: {
    max: 3, assigns: ['Resonance', 'Glide', 'Decay / Release', 'LFO Rate'],
    cells: [['Env', 'Cutoff', 20, 50, 1], ['Press', 'Cutoff', 10, 30, 0.5], ['Cyc Env', 'Timbre', 10, 35, 0.35],
      ['Key/Arp', 'Cutoff', 10, 30, 0.3], ['LFO', 'Wave', 5, 20, 0.25, 0], ['Press', 'Assign 1', 15, 40, 0.3]],
  },
  Pad: {
    // a slow LFO on Wave, the Cyc Env (Run / Loop) stacked on it; now and then the Cyc Env scales the
    // LFO's depth (Assign → "LFO › Wave"): a pulsing, polyrhythmic pad
    max: 5, assigns: ['LFO Rate', 'Resonance', 'Shape (Par 3)', 'Cutoff'],
    cells: [['LFO', 'Wave', 8, 25, 1, 0], ['LFO', 'Timbre', 10, 30, 0.6, 0], ['Cyc Env', 'Wave', 10, 30, 0.5], ['Press', 'Cutoff', 15, 40, 0.5],
      ['Cyc Env', 'Assign 1', 20, 50, 0.35, 1, 'LFO › Wave'], ['Cyc Env', 'Timbre', 10, 35, 0.3], ['Press', 'Assign 2', 10, 35, 0.3]],
  },
  Strings: {
    max: 4, assigns: ['LFO Rate', 'Cutoff', 'Resonance'],
    cells: [['Env', 'Cutoff', 10, 25, 1], ['Press', 'Cutoff', 10, 30, 0.6], ['LFO', 'Pitch', 1, 3, 0.5, 0], ['LFO', 'Timbre', 5, 20, 0.4, 0],
      ['Press', 'Assign 1', 20, 50, 0.3, 1, 'LFO › Pitch']],
  },
  Lead: {
    // pressure brings the vibrato in (Press → Assign 1 = "LFO › Pitch")
    max: 4, assigns: ['LFO Rate', 'Resonance', 'Glide', 'Shape (Par 3)'],
    cells: [['Press', 'Pitch', 3, 8, 1], ['Key/Arp', 'Cutoff', 15, 40, 0.6], ['Press', 'Assign 1', 20, 50, 0.45, 1, 'LFO › Pitch'],
      ['Env', 'Cutoff', 15, 40, 0.5], ['Press', 'Cutoff', 10, 30, 0.4], ['LFO', 'Timbre', 5, 20, 0.3, 0]],
  },
  Brass: {
    // the Cycling Env (Env mode) as the filter's own envelope: the brass "blat"
    max: 4, assigns: ['Resonance', 'Attack', 'LFO Rate'],
    cells: [['Cyc Env', 'Cutoff', 30, 60, 1], ['Press', 'Cutoff', 10, 30, 0.6], ['Env', 'Timbre', 5, 20, 0.4], ['LFO', 'Pitch', 1, 3, 0.3, 0],
      ['Press', 'Assign 1', 10, 30, 0.3]],
  },
  Keys: {
    // FM keys: the Cyc Env (Env mode) shapes the timbre, an envelope the feedback (Assign → Shape), touch the brightness
    max: 4, assigns: ['Decay / Release', 'Resonance', 'LFO Rate'],
    cells: [['Cyc Env', 'Timbre', 20, 50, 1], ['Press', 'Cutoff', 15, 40, 0.7], ['Env', 'Assign 1', 15, 40, 0.5, 1, 'Shape (Par 3)'],
      ['Key/Arp', 'Cutoff', 10, 25, 0.4], ['LFO', 'Timbre', 3, 12, 0.25, 0]],
  },
  Pluck: {
    max: 4, assigns: ['Resonance', 'Decay / Release', 'Hold / Sustain'],
    cells: [['Cyc Env', 'Cutoff', 25, 60, 1], ['Cyc Env', 'Timbre', 20, 50, 0.6], ['Env', 'Wave', 10, 35, 0.5],
      ['Key/Arp', 'Cutoff', 10, 30, 0.4], ['Press', 'Timbre', 5, 20, 0.25], ['Env', 'Assign 1', 15, 40, 0.25]],
  },
  Perc: {
    // a short Cyc Env (Env mode) sweeps the pitch — the drum "knock"; pressure scales the sweep
    max: 4, assigns: ['Decay / Release', 'Timbre (Par 2)', 'Cutoff'],
    cells: [['Cyc Env', 'Pitch', 5, 20, 1], ['Press', 'Assign 1', 20, 50, 0.5, 1, 'Cyc Env › Pitch'], ['Env', 'Cutoff', 15, 40, 0.5],
      ['Key/Arp', 'Timbre', 5, 20, 0.3]],
  },
  Texture: {
    // granular: a slow Cyc Env (Loop) and a random LFO stacked on the start point (Wave), the LFO on density (Timbre)
    max: 5, assigns: ['Cutoff', 'LFO Rate', 'Resonance'],
    cells: [['Cyc Env', 'Wave', 15, 45, 1], ['LFO', 'Wave', 10, 30, 0.7, 0], ['LFO', 'Timbre', 10, 30, 0.6, 0], ['LFO', 'Cutoff', 10, 30, 0.4, 0],
      ['Cyc Env', 'Timbre', 10, 30, 0.4], ['Press', 'Assign 1', 10, 30, 0.3]],
  },
}
/** Destinations Free picks Assign targets from (labels as assignDestinations). */
const FREE_ASSIGNS = ['Wave (Par 1)', 'Timbre (Par 2)', 'Shape (Par 3)', 'Cutoff', 'Resonance', 'Attack', 'Decay / Release', 'Sustain', 'LFO Rate', 'Glide']

const between = (rng: Rng, lo: number, hi: number) => Math.round(lo + rng() * (hi - lo))
const signed = (rng: Rng, v: number, sign: Sign = 1) => (sign === 0 ? (rng() < 0.5 ? -v : v) : sign * v)
const blankLike = (m: Matrix): Matrix => m.map(r => ({ row: r.row, cells: r.cells.map(c => ({ col: c.col, amount: 0 })) }))

/**
 * A new Matrix for `character`, shaped like `shape` (its rows / columns), every other cell 0;
 * `assigns`: Assign 1–3's destination labels for the Assign rows it uses (null: leave as stored).
 */
export function randomMatrix(character: Character, shape: Matrix, rng: Rng = Math.random): { matrix: Matrix; assigns: (string | null)[] } {
  const m = blankLike(shape)
  const cell = (src: string, dst: string) => m.find(r => r.row === dst)?.cells.find(x => x.col === src)
  const set = (src: string, dst: string, v: number) => {
    const c = cell(src, dst)
    if (c) c.amount = Math.max(-100, Math.min(100, v))
  }
  const assigns: (string | null)[] = [null, null, null]
  const used = (): string[] => m.filter(r => /^Assign/.test(r.row) && r.cells.some(c => c.amount)).map(r => r.row)
  let pool: string[]
  if (character === 'Free') {
    const cells = m.flatMap(r => r.cells.map(c => [c.col, r.row] as const))
    const n = between(rng, 3, 6)
    for (let k = 0; k < n && cells.length; k++) {
      const [src, dst] = cells.splice(Math.floor(rng() * cells.length), 1)[0]
      set(src, dst, signed(rng, dst === 'Pitch' ? between(rng, 2, 15) : between(rng, 10, 60), 0))
    }
    pool = [...FREE_ASSIGNS]
  } else {
    const r = MATRIX_RECIPES[character]
    let on = 0
    for (const [src, dst, lo, hi, p, sign, target] of r.cells) {
      if (on >= r.max) break
      if (p < 1 && rng() >= p) continue
      if (target) {
        const i = Number(dst.slice(-1)) - 1
        if (!(i >= 0 && i < 3) || assigns[i] !== null) continue
        // a Matrix cell as the target: it must be on to be scaled
        const mc = /^(.+) › (.+)$/.exec(target)
        const tc = mc ? cell(mc[1], mc[2]) : null
        if (mc && !tc) continue
        if (tc && !tc.amount) tc.amount = mc![2] === 'Pitch' ? between(rng, 2, 5) : between(rng, 10, 25)
        assigns[i] = target
      }
      set(src, dst, signed(rng, between(rng, lo, hi), sign ?? 1))
      on++
    }
    pool = r.assigns.filter(a => !assigns.includes(a))
  }
  for (const row of used()) {
    const i = Number(row.slice(-1)) - 1
    if (i >= 0 && i < 3 && assigns[i] === null && pool.length) assigns[i] = pool.splice(Math.floor(rng() * pool.length), 1)[0]
  }
  return { matrix: m, assigns }
}

// ── LEDs and Preset volume by character ─────────────────────────────────────
// Indices as SELECTORS orders them: cycMode Env / Run / Loop (order unverified), lfoShape Sine / Tri /
// Saw / Square / S&H / Slew S&H, filterType LPF / BPF / HPF, paraphonic off / on. Each list: one picked.
type SelRecipe = Partial<Record<'cycMode' | 'lfoShape' | 'filterType' | 'paraphonic', number[]>>
const SEL_RECIPES: Record<Character, SelRecipe> = {
  Bass: { cycMode: [0], lfoShape: [0, 1], filterType: [0], paraphonic: [0] },
  Pad: { cycMode: [1, 2], lfoShape: [0, 0, 1, 3], filterType: [0, 0, 1], paraphonic: [0, 1] },
  Strings: { cycMode: [0], lfoShape: [0, 1], filterType: [0], paraphonic: [1] },
  Lead: { cycMode: [0], lfoShape: [0, 1], filterType: [0], paraphonic: [0] },
  Brass: { cycMode: [0], lfoShape: [0], filterType: [0], paraphonic: [0, 1] },
  Keys: { cycMode: [0], lfoShape: [0, 1], filterType: [0], paraphonic: [0, 1] },
  Pluck: { cycMode: [0], lfoShape: [0, 1], filterType: [0, 0, 1], paraphonic: [0, 1] },
  Perc: { cycMode: [0], lfoShape: [4, 5], filterType: [0, 1, 2], paraphonic: [0] },
  Texture: { cycMode: [2], lfoShape: [4, 5], filterType: [0], paraphonic: [0, 1] },
  Free: { cycMode: [0, 1, 2], lfoShape: [0, 1, 2, 3, 4, 5], filterType: [0, 0, 1, 2], paraphonic: [0, 1] },
}
/** Preset volume's highest index (Gen.PrstVol: 0..24): factory presets often sit low, a generated one at the top. */
export const PRESET_VOL_MAX = 24

/** The LEDs (and Preset volume) for a new sound of `character`: SELECTORS keys → index. */
export function randomSelectors(character: Character, rng: Rng = Math.random): Record<string, number> {
  const out: Record<string, number> = { presetVol: PRESET_VOL_MAX }
  for (const [k, list] of Object.entries(SEL_RECIPES[character])) if (list?.length) out[k] = list[Math.floor(rng() * list.length)]
  return out
}

/**
 * `matrix` moved by up to ±amount (0..1): each cell on by up to amount × 50 % (Pitch × 10 %),
 * now and then one cell off or a new one on (small). Never above ±100.
 */
export function mutateMatrix(matrix: Matrix, amount: number, rng: Rng = Math.random): Matrix {
  const m: Matrix = matrix.map(r => ({ row: r.row, cells: r.cells.map(c => ({ ...c })) }))
  const clampPct = (v: number) => Math.max(-100, Math.min(100, Math.round(v)))
  const on = m.flatMap(r => r.cells.filter(c => c.amount).map(c => ({ r, c })))
  for (const { r, c } of on) c.amount = clampPct(c.amount + (rng() * 2 - 1) * amount * (r.row === 'Pitch' ? 10 : 50)) || (c.amount > 0 ? 1 : -1)
  if (on.length > 1 && rng() < amount * 0.3) on[Math.floor(rng() * on.length)].c.amount = 0
  if (rng() < amount * 0.3) {
    const off = m.flatMap(r => r.cells.filter(c => !c.amount).map(c => ({ r, c })))
    if (off.length) {
      const { r, c } = off[Math.floor(rng() * off.length)]
      c.amount = signed(rng, r.row === 'Pitch' ? between(rng, 2, 5) : between(rng, 5, 25), 0)
    }
  }
  return m
}

/** The CC messages that turn `prev` into `next` (all of `next` when there is no prev): the oscillator first. */
export function ccMessages(next: EdValues, ch: number, prev?: EdValues): number[][] {
  const out: number[][] = []
  const ordered = [...ED_PARAMS].sort((a, b) => (a.kind === 'type' ? -1 : 0) - (b.kind === 'type' ? -1 : 0))
  for (const p of ordered) {
    const n = next[p.id]
    if (n === undefined || (prev && prev[p.id] === n)) continue
    out.push([0xb0 | (ch & 0x0f), p.cc, clamp7(n)])
  }
  return out
}

/** The knobs that have a place in the preset (the rest — Filter amt — exist only as CC). */
export const WRITABLE_PARAMS = ED_PARAMS.filter(p => p.sysex)

/**
 * The rows with these knobs' values written in (the inverse of valuesFromPreset: CC 0..127 →
 * 0..32767; the oscillator type → its index). Only `ids`: the others keep their exact stored value.
 */
export function rowsWithValues(rows: Rows, values: EdValues, ids: Iterable<string>): Rows {
  const b = unpack7(rows)
  const p = parsePresetStream(b)
  for (const id of ids) {
    const ed = ED_PARAMS.find(x => x.id === id)
    if (!ed?.sysex || values[id] === undefined) continue
    const [sec, name] = ed.sysex
    const cur = findParam(p, sec, name)
    if (!cur) throw new Error(`${sec}.${name} not in the preset`)
    if (ed.kind === 'type') {
      if (!(cur.steps > 0 && cur.steps < 0x80)) throw new Error(`${sec}.${name} is not discrete`)
      const index = Math.min(cur.steps, ccToType(values[id]))
      if (index !== cur.index) setParamValue(b, sec, name, Math.round((index * 32767) / cur.steps))
    } else {
      const v = Math.round((clamp7(values[id]) / 127) * 32767)
      if (clamp7((Math.max(0, cur.value) / 32767) * 127) !== clamp7(values[id])) setParamValue(b, sec, name, v)
    }
  }
  return pack7(b)
}

// ── Category browsing (the editor's Category button; MIDI Learn param, the open editor acts on it) ──
export const MF_CATEGORY_PARAM = 'mf_category'
/** MIDI Learn of the editor's Preset − / + (a button / note steps). */
export const MF_PRESET_PREV = 'mf_preset_prev'
export const MF_PRESET_NEXT = 'mf_preset_next'
/** MIDI Learn of an editor knob: `mf_knob:<ED_PARAMS id>` (a controller knob turns it: the CC sent to the MicroFreak). */
export const mfKnobParam = (id: string) => `mf_knob:${id}`
export const mfKnobOf = (name: string): string | null => (name.startsWith('mf_knob:') ? name.slice(8) : null)

export interface CategoryEntry { program: number; category?: string | null }

/** The bank list's categories, alphabetical ('—' / empty left out). */
export function bankCategories(presets: CategoryEntry[]): string[] {
  return [...new Set(presets.map(p => p.category ?? '').filter(c => c && c !== '—'))].sort((a, b) => a.localeCompare(b))
}

/** The first slot of category `cat` in the bank list, null if none. */
export function firstOfCategory(presets: CategoryEntry[], cat: string): number | null {
  let best: number | null = null
  for (const p of presets) if (p.category === cat && (best === null || p.program < best)) best = p.program
  return best
}

/** A knob value (0..127) spread over n categories → index. */
export const categoryFromValue = (value: number, n: number) => Math.min(n - 1, Math.floor((value / 128) * n))
