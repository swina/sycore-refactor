/**
 * microfreak/seq-draft-apply.ts — the Sequence view's draft copied into a Sequencer lane (plan S5): on its
 * first empty bank (no active step, as Tema → Melody › NEW SLOT), with the draft's generation settings, made
 * the lane's active bank; journaled (History: the empty bank comes back with Undo there).
 */
import { journaled, laneTakeApp } from '@/lib/session-takes'
import { useSeqLaneStore, BANK_COUNT } from '@/stores/useStepSequencerStore'
import { laneEvent, type SeqLane } from '@/lib/seq-lanes'
import { melodyTargets } from '@/lib/theme-apply'
import { DEFAULT_STEP } from '@/lib/seq-gen/styles'
import { autoName } from '@/lib/slot-names'
import type { Draft } from './seq-draft'

/** The bank index written, or null when the lane has no empty bank. */
export function copyDraftToLane(d: Draft, lane: SeqLane): number | null {
  const seq = useSeqLaneStore(lane)
  const [i] = melodyTargets(seq.banks.slice(0, BANK_COUNT), seq.activeBankIndex, 1, 'new')
  if (i == null) return null
  const s = d.settings
  const n = Math.max(1, Math.min(d.steps.length, s.numSteps))
  journaled(laneTakeApp(lane), i, () => {
    seq.banks[i] = {
      ...seq.banks[i],
      steps: d.steps.slice(0, n).map(x => ({ ...DEFAULT_STEP, ...x, notes: [...(x.notes ?? [])] })),
      numSteps: n, basePatternLength: n,
      selectedStyle: s.style, selectedKey: s.key, selectedScale: s.scale, selectedOctave: s.octave, octaveRange: s.octaveRange,
      genDensity: s.density, rhythmMode: s.rhythmMode, syncopation: s.syncopation, euclidRotation: s.euclidRotation,
      melodyMode: s.melodyMode, arpNotes: s.arpNotes, arpMode: s.arpMode,
      chordsEnabled: s.chordsEnabled, chordAlt: s.chordAlt, maxPolyphony: s.maxPolyphony, param1Variation: s.p1Variation,
    }
    seq.banks = [...seq.banks]
  }, { note: 'from the MicroFreak Editor', style: s.style })
  // the bank's name: the style (as a GEN there names it) — on the pads, the Rig, the song (Techno-C)
  autoName(lane === 'main' ? 'seq' : lane, i, s.style, true)
  seq.setActiveBank(i)
  // the Sequencer plays its working copy of the active bank: reload it
  window.dispatchEvent(new CustomEvent(laneEvent(lane, 'banks-reloaded')))
  return i
}
