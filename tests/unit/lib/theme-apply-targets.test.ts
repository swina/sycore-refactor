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
