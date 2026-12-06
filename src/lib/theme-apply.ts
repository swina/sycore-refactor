/**
 * theme-apply.ts — a theme's extracted patterns (lib/theme-extract.ts) written into the apps, each
 * journaled as a Session take (the slot / bank it replaces can be restored).
 *   chords → the Chord Prog's active slot (up to 16 steps)
 *   melody → a Sequencer lane's (Main / Bass / Arp) banks from the active one (up to 4 bars = 64 steps each, up to the last bank), or with
 *            NEW SLOT the empty banks (no active step), the first of them made active; with more
 *            than one bar, the chain is set to them (Chain itself left as it is)
 */
import { journaled, laneTakeApp } from '@/lib/session-takes'
import { useChordProgStore, DEFAULT_CHORD_STEP, type ChordStep } from '@/stores/useChordProgStore'
import { useSeqLaneStore, BANK_COUNT, CHAIN_COUNT } from '@/stores/useStepSequencerStore'
import { laneEvent, type SeqLane } from '@/lib/seq-lanes'
import { beatsToDuration, type ThemeChord, type SeqStepOut } from '@/lib/theme-extract'

export function applyThemeChords(chords: ThemeChord[]): { steps: number; dropped: number } {
  const cp = useChordProgStore()
  const use = chords.slice(0, 16)
  if (!use.length) return { steps: 0, dropped: 0 }
  journaled('chord', cp.activeSlotIndex, () => {
    use.forEach((c, i) => {
      cp.steps[i] = {
        ...DEFAULT_CHORD_STEP, chordName: c.name || 'Rest', notes: [...c.notes],
        active: !!c.name, duration: beatsToDuration(c.beats) as ChordStep['duration'],
      }
    })
    cp.numSteps = use.length
  }, { note: 'from the theme', style: 'Theme' })
  return { steps: use.length, dropped: chords.length - use.length }
}

export type MelodyTarget = 'active' | 'new'

/** The banks a melody of `count` bars goes to: from `from` on ('active'), or the empty banks in order ('new'). */
export function melodyTargets(banks: { steps?: { active?: boolean }[] }[], from: number, count: number, target: MelodyTarget = 'active'): number[] {
  const all = target === 'new'
    ? banks.map((b, i) => (b?.steps?.some(s => s?.active) ? -1 : i)).filter(i => i >= 0)
    : Array.from({ length: Math.max(0, banks.length - from) }, (_, k) => from + k)
  return all.slice(0, Math.max(0, count))
}

export function applyThemeMelody(banks: SeqStepOut[][], target: MelodyTarget = 'active', lane: SeqLane = 'main'): { banks: number[]; dropped: number } {
  const seq = useSeqLaneStore(lane)
  const to = melodyTargets(seq.banks.slice(0, BANK_COUNT), seq.activeBankIndex, banks.length, target)
  const written: number[] = []
  to.forEach((i, k) => {
    journaled(laneTakeApp(lane), i, () => {
      seq.banks[i] = { ...seq.banks[i], steps: banks[k].map(s => ({ ...s })), numSteps: banks[k].length, basePatternLength: banks[k].length }
      seq.banks = [...seq.banks]
    }, { note: 'melody from the theme', style: 'Theme melody' })
    written.push(i)
  })
  if (written.length > 1) seq.chain = Array.from({ length: CHAIN_COUNT }, (_, k) => written[k] ?? null)
  // a new slot: it becomes the active bank (what the Sequencer shows and plays)
  if (target === 'new' && written.length) seq.setActiveBank(written[0])
  // the Sequencer plays its working copy of the active bank: reload it
  if (written.length) window.dispatchEvent(new CustomEvent(laneEvent(lane, 'banks-reloaded')))
  return { banks: written, dropped: banks.length - written.length }
}
