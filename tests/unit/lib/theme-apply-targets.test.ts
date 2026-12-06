import { describe, it, expect } from 'vitest'
import { melodyTargets } from '@/lib/theme-apply'

const bank = (on: boolean) => ({ steps: Array.from({ length: 16 }, (_, i) => ({ active: on && i === 0 })) })

describe('Tema → Melody: where the bars go', () => {
  const banks = [bank(true), bank(false), bank(true), bank(false), bank(false), bank(true), bank(false), bank(true)]
  it('Active bank: from the active one on, up to H', () => {
    expect(melodyTargets(banks, 2, 3, 'active')).toEqual([2, 3, 4])
    expect(melodyTargets(banks, 6, 4, 'active')).toEqual([6, 7])
  })
  it('NEW SLOT: only the empty banks, in order; none left → nothing', () => {
    expect(melodyTargets(banks, 2, 1, 'new')).toEqual([1])
    expect(melodyTargets(banks, 0, 6, 'new')).toEqual([1, 3, 4, 6])
    expect(melodyTargets(banks.map(() => bank(true)), 0, 2, 'new')).toEqual([])
  })
})

import 'fake-indexeddb/auto'
import { setActivePinia, createPinia } from 'pinia'
import { applyThemeMelody } from '@/lib/theme-apply'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'

describe('Tema → Melody: the lane chosen', () => {
  it('Seq Bass: written into the Bass lane\'s banks, Main untouched', () => {
    localStorage.clear()
    setActivePinia(createPinia())
    const step = (n: number) => ({ active: true, notes: [n], velocity: 100, gate: 75, tieSteps: 0, param1Value: 64, param2Value: 64, edited: false })
    const bar = Array.from({ length: 16 }, (_, i) => step(40 + i))
    const main = useSeqLaneStore('main')
    const before = JSON.stringify(main.banks)
    const r = applyThemeMelody([bar], 'new', 'bass')
    const bass = useSeqLaneStore('bass')
    expect(r.banks.length).toBe(1)
    expect(bass.banks[r.banks[0]].steps[0].notes).toEqual([40])
    expect(bass.activeBankIndex).toBe(r.banks[0])
    expect(JSON.stringify(main.banks)).toBe(before)
  })

  it('a 32-step melody: one bank of 32 steps', () => {
    localStorage.clear()
    setActivePinia(createPinia())
    const step = { active: true, notes: [60], velocity: 100, gate: 75, tieSteps: 0, param1Value: 64, param2Value: 64, edited: false }
    const r = applyThemeMelody([Array.from({ length: 32 }, () => ({ ...step }))], 'active', 'main')
    const b = useSeqLaneStore('main').banks[r.banks[0]]
    expect(b.numSteps).toBe(32)
    expect(b.steps.length).toBe(32)
  })
})
