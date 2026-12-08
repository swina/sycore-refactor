/**
 * microfreak/seq-draft.ts — the MicroFreak Editor's Sequence view: a pattern drafted for the MicroFreak,
 * apart from the Sequencer (plan docs/plans/microfreak-sequence.md, S1–S5).
 *
 * Its settings start as a copy of a Sequencer lane's (SEQ / BAS / ARP) and are its own afterwards:
 * changing them never touches the lane. GEN makes the steps with the Sequencer's own generator
 * (lib/seq-gen/generate.js). The draft becomes a MicroFreak sequence (stepsFromSequencer: 64 steps,
 * chords of 4, P1 → Cutoff), plays as a preview over MIDI, is written as Seq A / B or copied into a lane.
 * Kept per browser (localStorage).
 */
import { generatePattern } from '@/lib/seq-gen/generate'
import { sweepShape } from '@/lib/seq-gen/berlin'
import { paramValue } from '@/lib/seq-gen/params'
import { stepsFromSequencer, syncDivIndex, sequenceFromRows, SYNC_DIVS, MOD_MAX, MOD_TARGETS, type SyStep, type MfSequence, type MfStep } from './sequence'
import { decodeRows, findParam, type Rows } from './sysex'
import type { SeqLane } from '@/lib/seq-lanes'

export type DraftLane = SeqLane            // 'main' | 'bass' | 'arp' — SEQ / BAS / ARP
export const DRAFT_LANES: { lane: DraftLane; label: string }[] = [
  { lane: 'main', label: 'SEQ' }, { lane: 'bass', label: 'BAS' }, { lane: 'arp', label: 'ARP' },
]
/** The MicroFreak's Sync divisions: the Times a draft can have (written synced, previewed at that rate). */
export const DRAFT_TIMES = SYNC_DIVS
export const DRAFT_MAX_STEPS = 64

export interface DraftSettings {
  style: string; key: string; scale: string; octave: number; octaveRange: number; numSteps: number
  arpMode: string; arpNotes: 'chord' | 'chord7' | 'scale'
  rhythmMode: 'weighted' | 'euclid' | 'random'; euclidRotation: number; syncopation: number
  density: number; melodyMode: 'line' | 'classic'
  chordsEnabled: boolean; chordAlt: boolean; maxPolyphony: number
  /** P1's RND% around the middle: the Cutoff's movement (P1 → Cutoff) */
  p1Variation: number
  /** a Sync division (1/16, 1/8T…) */
  time: string
}

export interface Draft {
  from: DraftLane; settings: DraftSettings; steps: SyStep[]
  /** live Density (applyDensity): the pattern GEN made, the same at full density, the Density GEN used, steps clicked on / off */
  base?: SyStep[]; fill?: SyStep[]; genDensity?: number; pins?: Record<number, boolean>
}

export const DEFAULT_DRAFT_SETTINGS: DraftSettings = {
  style: 'Techno', key: 'C', scale: 'Minor', octave: 3, octaveRange: 1, numSteps: 16,
  arpMode: 'up', arpNotes: 'chord', rhythmMode: 'weighted', euclidRotation: 0, syncopation: 0,
  density: 60, melodyMode: 'line', chordsEnabled: false, chordAlt: false, maxPolyphony: 3,
  p1Variation: 40, time: '1/16',
}

/** A lane engine's settings (useSequencerEngine(lane): its refs), copied. */
export function settingsFromEngine(e: Record<string, any>): DraftSettings {
  const v = (k: string, d: any) => (e?.[k]?.value ?? d)
  const time = v('tempoMultiplier', null)?.label
  return {
    style: v('selectedStyle', DEFAULT_DRAFT_SETTINGS.style), key: v('selectedKey', 'C'), scale: v('selectedScale', 'Minor'),
    octave: v('selectedOctave', 3), octaveRange: v('octaveRange', 1),
    numSteps: Math.min(DRAFT_MAX_STEPS, v('numSteps', 16)),
    arpMode: v('arpModeForGen', 'up'), arpNotes: v('arpNotes', 'chord'),
    rhythmMode: v('rhythmMode', 'weighted'), euclidRotation: v('euclidRotation', 0), syncopation: v('syncopation', 0),
    density: v('genDensity', 60), melodyMode: v('melodyMode', 'line'),
    chordsEnabled: !!v('chordsEnabled', false), chordAlt: v('chordMode', 'off') === 'alt', maxPolyphony: Math.min(4, v('maxPolyphony', 3)),
    p1Variation: v('param1Variation', 40),
    time: syncDivIndex(time) != null ? time : '1/16',
  }
}

/** GEN: new steps by the settings (P1 around the middle, moved by its RND%); [] when none can be made. */
export function generateDraftSteps(s: DraftSettings, rng: () => number = Math.random): SyStep[] {
  const out = generatePattern({
    ...s, numSteps: Math.max(1, Math.min(DRAFT_MAX_STEPS, s.numSteps)), maxPolyphony: Math.max(1, Math.min(4, s.maxPolyphony)),
    genParams: () => ({ param1Value: paramValue(64, s.p1Variation, rng) }),
    p1Base: 64, p1Variation: s.p1Variation, rng,
  })
  return (out ?? []) as SyStep[]
}

/**
 * Cutoff GEN: the steps' Cutoff (P1) values made again (cutoffValues, then withCutoff) by the settings, nothing else changed (notes, velocity, gate, mute):
 * as GEN makes it — Berlin School its sweep across the pattern, the others around the middle by RND%.
 */
export function cutoffValues(n: number, s: Pick<DraftSettings, 'style' | 'p1Variation'>, rng: () => number = Math.random): number[] {
  if (s.style === 'Berlin School') {
    // its sweep, from another point of the pattern each time
    const v = s.p1Variation || 50, at = Math.floor(rng() * n)
    return Array.from({ length: n }, (_, i) => paramValue(64, v, () => sweepShape((i + at) % n, n)))
  }
  return Array.from({ length: n }, () => paramValue(64, s.p1Variation, rng))
}

/** The steps with the Cutoff values given (by index), nothing else changed. */
export const withCutoff = <T extends { param1Value?: number }>(steps: readonly T[], values: readonly number[]): T[] =>
  steps.map((x, i) => (values[i] == null ? x : { ...x, param1Value: values[i] }))

// how strong a step is in the bar: the downbeat, the half, the beats, the 8ths, the rest
const weight = (i: number) => (i % 16 === 0 ? 4 : i % 8 === 0 ? 3 : i % 4 === 0 ? 2 : i % 2 === 0 ? 1 : 0)

/**
 * Density applied live (while it plays too): the pattern GEN made (`base`), moved from the Density it was made
 * with (`genDensity`) — lower: its weakest steps go first (off the beat, softest); higher: the strongest empty
 * steps come in, with the note of `fill` (the same settings at full density) there. Back at `genDensity`: `base`
 * as it was. Deterministic: the same Density, the same steps.
 */
export function applyDensity(base: SyStep[], fill: SyStep[] | undefined, density: number, genDensity: number, numSteps = base.length): SyStep[] {
  const n = Math.min(numSteps, base.length)
  if (!n) return base.map(x => ({ ...x }))
  const on = (x?: SyStep) => !!(x?.active && x.notes?.length)
  const playing = Array.from({ length: n }, (_, i) => i).filter(i => on(base[i]))
  const target = Math.max(0, Math.min(n, Math.round(playing.length + ((density - genDensity) / 100) * n)))
  const keep = new Set<number>()
  if (target <= playing.length) {
    playing
      .sort((a, b) => weight(b) - weight(a) || (base[b].velocity ?? 0) - (base[a].velocity ?? 0) || a - b)
      .slice(0, target).forEach(i => keep.add(i))
  } else {
    playing.forEach(i => keep.add(i))
    // a stable spread among steps of the same weight (not always left to right)
    const empty = Array.from({ length: n }, (_, i) => i).filter(i => !keep.has(i))
      .sort((a, b) => weight(b) - weight(a) || ((a * 7919) % 31) - ((b * 7919) % 31) || a - b)
    empty.slice(0, target - playing.length).forEach(i => keep.add(i))
  }
  // a note for a step that comes in: fill's, else the nearest playing step's
  const nearest = (i: number) => {
    for (let d = 1; d < n; d++) for (const j of [i - d, i + d]) if (j >= 0 && j < n && on(base[j])) return base[j]
    return null
  }
  return base.map((x, i) => {
    if (i >= n) return { ...x }
    if (!keep.has(i)) return { ...x, active: false }
    if (on(x)) return { ...x }
    const src = on(fill?.[i]) ? fill![i] : nearest(i)
    if (!src) return { ...x, active: false }
    return { ...x, active: true, notes: [...src.notes], velocity: src.velocity ?? 100, gate: (src as any).gate ?? 75, tieSteps: 0, param1Value: src.param1Value ?? x.param1Value }
  })
}

/** The draft as a MicroFreak sequence for Write (the editor's `seq`): steps, length, lanes, Sync division. */
export function draftToSeq(d: Draft, id: 'A' | 'B', p1ToCutoff = true, gateToDecay: number | null = null) {
  const r = stepsFromSequencer(d.steps, d.settings.numSteps, { p1ToCutoff, gateToDecay })
  return {
    ...r, id, time: d.settings.time, div: syncDivIndex(d.settings.time), bank: 'draft',
    notes: r.steps.filter(x => x.notes.length && x.gate !== 'rest').length,
  }
}

/** A Sync division in beats per step (1/16 = ¼ beat; triplets ⅔ of it). */
export function beatsPerStep(time: string): number {
  const m = /^1\/(\d+)(T?)$/.exec(time)
  if (!m) return 0.25
  return (4 / Number(m[1])) * (m[2] ? 2 / 3 : 1)
}

// ── kept per browser ────────────────────────────────────────────────────────
const LS = 'SYCORE_MF_SEQ_DRAFT'

export function loadDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(LS) ?? 'null')
    if (!d || !Array.isArray(d.steps) || !d.settings) return null
    return {
      from: d.from ?? 'main', settings: { ...DEFAULT_DRAFT_SETTINGS, ...d.settings }, steps: d.steps,
      base: Array.isArray(d.base) ? d.base : undefined, fill: Array.isArray(d.fill) ? d.fill : undefined,
      genDensity: typeof d.genDensity === 'number' ? d.genDensity : undefined, pins: d.pins && typeof d.pins === 'object' ? d.pins : undefined,
    }
  } catch { return null }
}

export function saveDraft(d: Draft | null) {
  try { if (d) localStorage.setItem(LS, JSON.stringify(d)); else localStorage.removeItem(LS) } catch { /* full / private */ }
}

// ── A preset's own Seq A / B into the generator (to edit it, preview it, write it back) ──

/** A MicroFreak sequence as the generator's steps: a note held over the next steps (tied, the same notes) is one
 *  step with its tie; a tie into other notes a legato (tie 1); the Cutoff lane as P1; the Decay lane as the gate %,
 *  `decayTop` (0..MOD_MAX) the Decay of a 100 % gate. The inverse of stepsFromSequencer. */
export function draftStepsFromMf(q: MfSequence, length: number, decayTop: number | null = null): SyStep[] {
  const cutLane = q.lanes.indexOf(MOD_TARGETS.Cutoff)
  const decLane = decayTop ? q.lanes.indexOf(MOD_TARGETS.Decay) : -1
  const gateOf = (st: MfStep | undefined) => {
    const v = decLane >= 0 ? st?.mod?.[decLane] : null
    return v != null && decayTop ? { gate: Math.max(1, Math.min(100, Math.round((v / decayTop) * 100))) } : {}
  }
  const out: SyStep[] = []
  let owner: SyStep | null = null      // the step a tie holds
  let prevTie = false
  let prevNotes = ''
  for (let k = 0; k < length; k++) {
    const st = q.steps[k]
    const m = cutLane >= 0 ? st?.mod?.[cutLane] : null
    const p1 = m != null ? { param1Value: Math.round((m * 127) / MOD_MAX) } : {}
    const sounding = !!st && (st.gate === 'note' || st.gate === 'tie') && st.notes.length > 0
    const key = sounding ? [...st.notes].sort((a, b) => a - b).join(',') : ''
    if (sounding && prevTie && owner && key === prevNotes) {
      // held from the step before
      owner.tieSteps = (owner.tieSteps ?? 0) + 1
      out.push({ active: false, notes: [...st.notes], velocity: st.velocities[0] ?? 100, ...p1 })
    } else if (sounding) {
      if (prevTie && owner) owner.tieSteps = Math.max(1, owner.tieSteps ?? 0)    // legato into new notes
      owner = { active: true, notes: [...st.notes], velocity: st.velocities[0] ?? 100, ...p1, ...gateOf(st) }
      out.push(owner)
    } else {
      if (prevTie && owner) owner.tieSteps = owner.tieSteps ?? 0
      owner = null
      out.push({ active: false, notes: [], velocity: 0, ...p1 })
    }
    prevTie = sounding && st.gate === 'tie'
    prevNotes = key
  }
  return out
}

export interface PresetSeq {
  id: 'A' | 'B'
  steps: SyStep[]
  /** Seq.Length (the unit plays that many: both sequences share it) */
  length: number
  /** the Sync division, when synced (else null: the Time stays) */
  time: string | null
  /** it has a Cutoff lane */
  cutoff: boolean
  /** it has a Decay lane: the Gate → Decay amount (%) that reads it back — its longest Decay as a 100 % gate; null: none */
  decay: number | null
  /** steps with a note */
  notes: number
}

/** The preset's sequences that hold notes (a whole preset, 146 rows), for the generator. */
export function presetSeqsForDraft(rows: Rows): PresetSeq[] {
  try {
    const p = decodeRows(rows)
    const len = findParam(p, 'Seq', 'Length')
    const length = Math.max(1, Math.min(DRAFT_MAX_STEPS, len?.index != null ? len.index + 4 : 16))
    const sync = findParam(p, 'Arp', 'Sync')
    const div = findParam(p, 'Arp', 'Div')
    const time = sync?.index === 1 && div?.index != null ? SYNC_DIVS[div.index] ?? null : null
    return (['A', 'B'] as const).map(id => {
      const q = sequenceFromRows(rows, id)
      const dl = q.lanes.indexOf(MOD_TARGETS.Decay)
      const top = dl >= 0 ? Math.max(0, ...q.steps.slice(0, length).filter(x => x.gate !== 'rest' && x.gate !== 'empty').map(x => x.mod[dl] ?? 0)) : 0
      const steps = draftStepsFromMf(q, length, top || null)
      return {
        id, steps, length, time, cutoff: q.lanes.includes(MOD_TARGETS.Cutoff),
        decay: top ? Math.max(1, Math.round((top / MOD_MAX) * 100)) : null, notes: steps.filter(x => x.active).length,
      }
    }).filter(x => x.notes > 0)
  } catch { return [] }
}
