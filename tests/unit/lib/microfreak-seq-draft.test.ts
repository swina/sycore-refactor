import { describe, it, expect, beforeEach } from 'vitest'
import { ref } from 'vue'
import {
  settingsFromEngine, generateDraftSteps, draftToSeq, beatsPerStep, loadDraft, saveDraft, DEFAULT_DRAFT_SETTINGS,
} from '@/lib/microfreak/seq-draft'

// The MicroFreak Editor's Sequence view: a draft apart from the Sequencer.
describe('microfreak seq draft', () => {
  beforeEach(() => localStorage.clear())

  it("copies a lane's settings (its refs); a Time the MicroFreak hasn't becomes 1/16, Poly at most 4", () => {
    const e = {
      selectedStyle: ref('Acid'), selectedKey: ref('D'), selectedScale: ref('Dorian'), selectedOctave: ref(2), octaveRange: ref(0),
      numSteps: ref(80), genDensity: ref(70), chordMode: ref('alt'), chordsEnabled: ref(true), maxPolyphony: ref(6),
      tempoMultiplier: ref({ label: '1/16.' }),
    }
    const s = settingsFromEngine(e)
    expect(s).toMatchObject({ style: 'Acid', key: 'D', scale: 'Dorian', octave: 2, numSteps: 64, density: 70, chordAlt: true, maxPolyphony: 4, time: '1/16' })
    expect(settingsFromEngine({ tempoMultiplier: ref({ label: '1/8T' }) }).time).toBe('1/8T')
  })

  it('GEN makes numSteps steps with P1 moving; as a MicroFreak sequence: synced at its Time, P1 → Cutoff', () => {
    const steps = generateDraftSteps({ ...DEFAULT_DRAFT_SETTINGS, numSteps: 16, density: 75, p1Variation: 80 })
    expect(steps).toHaveLength(16)
    const seq = draftToSeq({ from: 'main', settings: { ...DEFAULT_DRAFT_SETTINGS, time: '1/8' }, steps }, 'B')
    expect(seq.id).toBe('B')
    expect(seq.length).toBe(16)
    expect(seq.div).toBe(5)              // SYNC_DIVS index of 1/8
    expect(seq.lanes[0]).not.toBeNull()  // Cutoff on lane 1
    expect(seq.notes).toBeGreaterThan(0)
  })

  it('beats per step: 1/16 = ¼, 1/8T = ⅓, 1/1 = 4', () => {
    expect(beatsPerStep('1/16')).toBe(0.25)
    expect(beatsPerStep('1/8T')).toBeCloseTo(1 / 3)
    expect(beatsPerStep('1/1')).toBe(4)
  })

  it('kept per browser', () => {
    expect(loadDraft()).toBeNull()
    saveDraft({ from: 'bass', settings: { ...DEFAULT_DRAFT_SETTINGS, style: 'Walking' }, steps: [{ active: true, notes: [36], velocity: 100 }] })
    expect(loadDraft()).toMatchObject({ from: 'bass', settings: { style: 'Walking' } })
  })
})

import 'fake-indexeddb/auto'
import { setActivePinia, createPinia } from 'pinia'
import { copyDraftToLane } from '@/lib/microfreak/seq-draft-apply'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'

describe('microfreak seq draft → Sequencer', () => {
  it("into the lane's first empty bank, with its settings, made active; the other lanes untouched", () => {
    localStorage.clear()
    setActivePinia(createPinia())
    const main = useSeqLaneStore('main')
    const before = JSON.stringify(main.banks)
    const steps = Array.from({ length: 8 }, (_, i) => ({ active: i % 2 === 0, notes: [48 + i], velocity: 100 }))
    const i = copyDraftToLane({ from: 'bass', settings: { ...DEFAULT_DRAFT_SETTINGS, style: 'Walking', numSteps: 8 }, steps }, 'bass')!
    const bass = useSeqLaneStore('bass')
    expect(bass.activeBankIndex).toBe(i)
    expect(bass.banks[i].numSteps).toBe(8)
    expect(bass.banks[i].steps[0].notes).toEqual([48])
    expect(bass.banks[i].selectedStyle).toBe('Walking')
    expect(JSON.stringify(main.banks)).toBe(before)
    // the next copy: the next empty bank
    expect(copyDraftToLane({ from: 'bass', settings: { ...DEFAULT_DRAFT_SETTINGS, numSteps: 8 }, steps }, 'bass')).not.toBe(i)
  })
})

import { applyDensity } from '@/lib/microfreak/seq-draft'

describe('microfreak seq draft: live Density', () => {
  const st = (active: boolean, note: number, velocity = 100) => ({ active, notes: [note], velocity })
  // 8 steps, 4 playing (0, 3, 4, 6)
  const base = [st(true, 60), st(false, 61), st(false, 62), st(true, 63, 70), st(true, 64), st(false, 65), st(true, 66, 90), st(false, 67)]
  const fill = base.map((_, i) => st(true, 72 + i))
  const count = (x: any[]) => x.filter(s => s.active).length

  it('at GEN\'s Density: the pattern as it was', () => {
    expect(applyDensity(base, fill, 50, 50)).toEqual(base)
  })
  it('lower: the weakest go first (off the beat, softest); higher: strong empty steps come in with fill\'s note', () => {
    const lo = applyDensity(base, fill, 25, 50)                  // 4 − 2 = 2
    expect(count(lo)).toBe(2)
    expect(lo[0].active && lo[4].active).toBe(true)              // the downbeat and beat 2 stay
    const hi = applyDensity(base, fill, 75, 50)                  // 4 + 2 = 6
    expect(count(hi)).toBe(6)
    expect(hi[2]).toMatchObject({ active: true, notes: [74] })   // an even step, fill's note
    expect(hi[3].notes).toEqual([63])                            // the playing ones untouched
    expect(applyDensity(base, fill, 0, 50).every(s => !s.active)).toBe(true)
  })
})

import { slotName } from '@/lib/slot-names'
describe('microfreak seq draft → Sequencer: the name', () => {
  it('the bank is named by the style (as a GEN there)', () => {
    localStorage.clear()
    setActivePinia(createPinia())
    const steps = [{ active: true, notes: [48], velocity: 100 }]
    const i = copyDraftToLane({ from: 'main', settings: { ...DEFAULT_DRAFT_SETTINGS, style: 'Acid', numSteps: 1 }, steps }, 'arp')!
    expect(slotName('arp', i)).toBe('Acid')
  })
})

import { readFileSync } from 'node:fs'
import { presetSeqsForDraft, draftStepsFromMf } from '@/lib/microfreak/seq-draft'
import { sequenceFromRows, stepsFromSequencer } from '@/lib/microfreak/sequence'
describe("microfreak seq draft: the preset's own sequences", () => {
  it('a recorded sequence (454: chords, ties, rests) → the generator → back: the same steps', () => {
    for (const [f, id] of [['tests/fixtures/microfreak-seq-454a.json', 'A'], ['tests/fixtures/microfreak-seq-454b.json', 'B']] as const) {
      const rows = JSON.parse(readFileSync(f, 'utf8')).rows
      const q = sequenceFromRows(rows, id)
      const last = q.steps.reduce((m, st, k) => (st.gate !== 'empty' ? k + 1 : m), 0)
      const back = stepsFromSequencer(draftStepsFromMf(q, last), last).steps
      expect(back.map(x => [x.gate === 'rest' ? 'rest' : x.gate, x.notes])).toEqual(q.steps.slice(0, last).map(x => [x.gate === 'empty' ? 'rest' : x.gate, x.notes]))
    }
  })
  it('the sequences with notes, their length and Time (factory 1: both recorded)', () => {
    const rows = JSON.parse(readFileSync('tests/fixtures/microfreak-preset-468.json', 'utf8')).rows
    const ps = presetSeqsForDraft(rows)
    expect(ps.map(x => x.id)).toEqual(['A'])
    expect(ps[0]).toMatchObject({ length: 16, time: '1/16', cutoff: true })
    expect(presetSeqsForDraft(JSON.parse(readFileSync('tests/fixtures/microfreak-preset-001.json', 'utf8')).rows).map(x => x.id)).toEqual(['A', 'B'])
  })
})

import { cutoffValues, withCutoff } from '@/lib/microfreak/seq-draft'
describe('Cutoff GEN', () => {
  it('makes only the Cutoff again, by RND%', () => {
    const steps = [{ notes: [60], velocity: 90, active: true, param1Value: 64 }, { notes: [], velocity: 100, active: false, param1Value: 64 }]
    const v = cutoffValues(2, { style: 'Techno', p1Variation: 100 }, () => 1)
    expect(v).toEqual([127, 127])
    const out = withCutoff(steps, v)
    expect(out.map(x => [x.notes, x.velocity, x.active, x.param1Value])).toEqual([[[60], 90, true, 127], [[], 100, false, 127]])
    expect(cutoffValues(3, { style: 'Techno', p1Variation: -100 }, () => 1)).toEqual([0, 0, 0])
  })
  it('Berlin School: its sweep, from another point each time', () => {
    const a = cutoffValues(16, { style: 'Berlin School', p1Variation: 60 }, () => 0)
    const b = cutoffValues(16, { style: 'Berlin School', p1Variation: 60 }, () => 0.5)
    expect(a).toHaveLength(16)
    expect(b).toEqual([...a.slice(8), ...a.slice(0, 8)])
  })
})

import d451 from '../../fixtures/microfreak-preset-451-decay.json'

import { MOD_MAX as MAX } from '@/lib/microfreak/sequence'
describe('a preset Seq with a Decay lane into the generator', () => {
  it('its Decay as each step\'s gate, the longest a 100 % gate; written back the same', () => {
    const [a, b] = presetSeqsForDraft((d451 as any).rows)
    expect(a.decay).toBeNull()
    expect(b.decay).toBe(Math.round((0x49 / MAX) * 100))
    expect(b.steps[11].gate).toBe(100)                                  // 0x49, the longest
    expect(b.steps[0].gate).toBe(1)                                     // 00 (at least 1 %)
    const out = draftToSeq({ from: 'main', settings: { ...DEFAULT_DRAFT_SETTINGS, numSteps: b.length }, steps: b.steps }, 'B', true, b.decay)
    expect(out.lanes.slice(0, 2)).toEqual([0x0101, 0x0206])
    expect(Math.abs((out.steps[11].mod[1] ?? 0) - 0x49)).toBeLessThanOrEqual(1)
  })
})
