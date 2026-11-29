/**
 * seq-step-rec.ts — the Sequencer's Step REC state (the commands: core/engines/seq-step-rec.js; the step
 * editing: the lane engine, core/engines/sequencer.js). Saved per browser: the target lane, Hear, Gate, Scale.
 */
import { reactive, watch } from 'vue'
import { SEQ_LANES, seqActiveLane, type SeqLane } from './seq-lanes'

const KEY = 'SYCORE_SEQ_STEP_REC'
export const SREC_GATE_MIN = 5
export const SREC_GATE_MAX = 100
/** A tie lengthens a note up to this gate (16 steps). */
export const SREC_GATE_TIE_MAX = 1600

export interface SeqStepRecState {
  /** the lane REC arms: the one picked on the Rig page */
  lane: SeqLane
  /** the notes recorded sound on the lane's OUT while stopped */
  hear: boolean
  /** the gate of the notes recorded next, % of a step */
  gate: number
  /** Scale: the notes recorded (step and overdub) snapped onto the lane's key / scale (off by default) */
  snap: boolean
  /** the lane recording now, null: none */
  recording: SeqLane | null
}

const clampGate = (v: unknown, d = 50) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(SREC_GATE_MIN, Math.min(SREC_GATE_MAX, n)) : d
}
function read(): Omit<SeqStepRecState, 'recording'> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {}
    return { lane: (SEQ_LANES as readonly string[]).includes(v.lane) ? v.lane : 'main', hear: v.hear !== false, gate: clampGate(v.gate), snap: v.snap === true }
  } catch { return { lane: 'main', hear: true, gate: 50, snap: false } }
}

export const seqStepRec = reactive<SeqStepRecState>({ ...read(), recording: null })
// The target lane is the lane picked — a lane's slot on the Rig page (seqActiveLane) — while nothing
// records; recording, it stays (the other lanes only Play / Stop)
seqStepRec.lane = seqActiveLane.value
watch(seqActiveLane, v => { if (!seqStepRec.recording) seqStepRec.lane = v })
watch(() => [seqStepRec.lane, seqStepRec.hear, seqStepRec.gate, seqStepRec.snap], () => {
  try { localStorage.setItem(KEY, JSON.stringify({ lane: seqStepRec.lane, hear: seqStepRec.hear, gate: seqStepRec.gate, snap: seqStepRec.snap })) } catch {}
})
/** Tests: back to the saved state, nothing recording. */
export function _resetSeqStepRec() { Object.assign(seqStepRec, read(), { recording: null, lane: seqActiveLane.value }) }

/** The gate a knob value (0–127) sets. */
export const srecGateOf = (v: number) => Math.round(SREC_GATE_MIN + (Math.max(0, Math.min(127, v)) / 127) * (SREC_GATE_MAX - SREC_GATE_MIN))
export const srecClampGate = (v: number) => clampGate(v, seqStepRec.gate)

/** Steps editing (pure): the step a Tie lengthens — the last active one before `idx` (wrapping), or -1. */
export function tieTarget(steps: { active?: boolean; notes?: number[] }[], idx: number): number {
  const n = steps.length
  for (let k = 1; k < n; k++) {
    const j = (idx - k + n) % n
    if (steps[j]?.active && steps[j]?.notes?.length) return j
  }
  return -1
}

/** `midi` onto the nearest note of the scale (key pitch class + its intervals), down on a tie; 0–127. */
export function snapNoteToScale(midi: number, keyPc: number, intervals: readonly number[]): number {
  if (!intervals?.length) return midi
  const pcs = new Set(intervals.map(i => (((keyPc + i) % 12) + 12) % 12))
  const ok = (n: number) => n >= 0 && n <= 127 && pcs.has(((n % 12) + 12) % 12)
  for (let d = 0; d <= 6; d++) {
    if (ok(midi - d)) return midi - d
    if (ok(midi + d)) return midi + d
  }
  return midi
}
