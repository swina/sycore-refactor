/**
 * seq-step-rec.js — Step REC from the controllers only (no screen needed): one Sequencer lane at a time
 * (Main / Bass / Arp) records the notes played into it, with its panel closed too.
 *
 *  - REC (srec_rec): arms the target lane (the cursor on step 1) / disarms it. Only one lane records:
 *    arming one disarms the others. Stopped: Step REC (below). Playing: overdub on the step playing (as
 *    the panel's REC).
 *  - The target lane / slot: the one picked on the Rig page (a lane's slot pad — lib/seq-step-rec.ts
 *    follows seqActiveLane), only there; while one records, the other lanes only Play / Stop.
 *  - A note or chord played: on the cursor's step (velocity as played, Gate = the Step REC Gate); all
 *    keys released → the next step. Hear (srec_hear, on by default): the notes sound on the lane's OUT
 *    while recording stopped (off when the keyboard reaches the synth by itself).
 *  - Rest (srec_rest): the step left empty, next · Tie (srec_tie): the last note before it lasts one
 *    step more (its gate +100 %), the step empty, next · Back (srec_back): one step back, emptied ·
 *    Clear (srec_clear): every step of the pattern emptied, the cursor on step 1.
 *  - Scale (srec_snap, off by default): the notes recorded — step and overdub — snapped onto the lane's
 *    key / scale (the nearest note, down on a tie); Hear plays the note it became.
 *  - Gate (srec_gate, a knob): the length of the notes recorded next, 5–100 % of a step.
 *  The pattern keeps its length (Steps): the cursor wraps from the last step to the first.
 *
 * State: lib/seq-step-rec.ts (saved per browser: the target lane, Hear, Gate). The step editing itself is
 * the lane engine's (core/engines/sequencer.js: srecArm / srecRest / srecTie / srecBack / srecClear).
 */
import { SEQ_LANES } from '@/lib/seq-lanes'
import { seqStepRec, srecClampGate, srecGateOf } from '@/lib/seq-step-rec'
import { useSequencerEngine } from '@/core/engines/sequencer'

export { seqStepRec }

function arm(lane) {
  for (const l of SEQ_LANES) if (l !== lane && seqStepRec.recording === l) useSequencerEngine(l).srecArm(false)
  useSequencerEngine(lane).srecArm(true)
  seqStepRec.recording = lane
}
function disarm() {
  if (seqStepRec.recording) useSequencerEngine(seqStepRec.recording).srecArm(false)
  seqStepRec.recording = null
}

/** REC on / off on the target lane (`on` omitted: toggles). */
export function srecToggle(on) {
  const want = on ?? seqStepRec.recording === null
  if (want) arm(seqStepRec.lane); else disarm()
}
const onLane = (fn) => { if (seqStepRec.recording) fn(useSequencerEngine(seqStepRec.recording)) }
export const srecRest = () => onLane(e => e.srecRest())
export const srecTie = () => onLane(e => e.srecTie())
export const srecBack = () => onLane(e => e.srecBack())
export const srecClear = () => onLane(e => e.srecClear())
export function srecSetGate(v) { seqStepRec.gate = srecClampGate(v) }
export function srecToggleHear() { seqStepRec.hear = !seqStepRec.hear }
export function srecToggleSnap() { seqStepRec.snap = !seqStepRec.snap }

// MIDI Learn (composables/useMidiCCListener.js: srec_<action>) reaches these as a window event, so the
// listener doesn't import the engines: 'seq-srec' { action, value? }.
const ACTIONS = {
  rec: () => srecToggle(), rest: srecRest, tie: srecTie, back: srecBack,
  clear: srecClear, hear: srecToggleHear, snap: srecToggleSnap,
}
let _installed = false
/** Started once by SynthApp. */
export function installSeqStepRec() {
  if (_installed) return
  _installed = true
  window.addEventListener('seq-srec', (e) => {
    const { action, value } = e.detail ?? {}
    if (action === 'gate') { if (typeof value === 'number') srecSetGate(srecGateOf(value)); return }
    ACTIONS[action]?.()
  })
}
