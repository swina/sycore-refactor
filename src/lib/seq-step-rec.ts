/**
 * seq-step-rec.ts — the Sequencer's Step REC state (the commands: core/engines/seq-step-rec.js; the step
 * editing: the lane engine, core/engines/sequencer.js). Saved per browser: the target lane, Hear, Gate.
 */
import { reactive, watch } from 'vue'
import { SEQ_LANES, type SeqLane } from './seq-lanes'

const KEY = 'SYCORE_SEQ_STEP_REC'
export const SREC_GATE_MIN = 5
export const SREC_GATE_MAX = 100
/** A tie lengthens a note up to this gate (16 steps). */
export const SREC_GATE_TIE_MAX = 1600

export interface SeqStepRecState {
  /** the lane REC arms (Lane steps through them) */
  lane: SeqLane
  /** the notes recorded sound on the lane's OUT while stopped */
  hear: boolean
  /** the gate of the notes recorded next, % of a step */
  gate: number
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
    return { lane: (SEQ_LANES as readonly string[]).includes(v.lane) ? v.lane : 'main', hear: v.hear !== false, gate: clampGate(v.gate) }
  } catch { return { lane: 'main', hear: true, gate: 50 } }
}

export const seqStepRec = reactive<SeqStepRecState>({ ...read(), recording: null })
watch(() => [seqStepRec.lane, seqStepRec.hear, seqStepRec.gate], () => {
  try { localStorage.setItem(KEY, JSON.stringify({ lane: seqStepRec.lane, hear: seqStepRec.hear, gate: seqStepRec.gate })) } catch {}
})
/** Tests: back to the saved state, nothing recording. */
export function _resetSeqStepRec() { Object.assign(seqStepRec, read(), { recording: null }) }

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
