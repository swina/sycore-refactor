import { describe, it, expect } from 'vitest'
import { lpSwap, lpKeyId, isLpLayout, type LpKey } from '@/lib/rig-lp-layout'

describe('rig-lp-layout', () => {
  it('Default: every key stays where it is', () => {
    expect(lpSwap({ kind: 'pad', row: 2, col: 5 }, false)).toEqual({ kind: 'pad', row: 2, col: 5 })
    expect(lpSwap({ kind: 'top', index: 3 }, false)).toEqual({ kind: 'top', index: 3 })
    expect(lpSwap({ kind: 'side', index: 6 }, false)).toEqual({ kind: 'side', index: 6 })
  })

  it('Live: the grid transposed (lanes as columns), top ⇄ side', () => {
    // physical row 3, col 0 = lane 0 (Drum), slot D
    expect(lpSwap({ kind: 'pad', row: 3, col: 0 }, true)).toEqual({ kind: 'pad', row: 0, col: 3 })
    expect(lpSwap({ kind: 'side', index: 7 }, true)).toEqual({ kind: 'top', index: 7 })
    expect(lpSwap({ kind: 'top', index: 0 }, true)).toEqual({ kind: 'side', index: 0 })
  })

  it('Live is its own inverse', () => {
    const keys: LpKey[] = [{ kind: 'pad', row: 1, col: 6 }, { kind: 'top', index: 4 }, { kind: 'side', index: 2 }]
    for (const k of keys) expect(lpSwap(lpSwap(k, true), true)).toEqual(k)
  })

  it('ids and layout names', () => {
    expect(lpKeyId({ kind: 'pad', row: 1, col: 2 })).toBe('p10')
    expect(lpKeyId({ kind: 'side', index: 3 })).toBe('s3')
    expect(lpKeyId({ kind: 'top', index: 3 })).toBe('t3')
    expect(isLpLayout('live')).toBe(true)
    expect(isLpLayout('vertical')).toBe(false)
  })
  it('pads false (the Step page): the round buttons swap, the grid stays', () => {
    expect(lpSwap({ kind: 'pad', row: 0, col: 5 }, true, false)).toEqual({ kind: 'pad', row: 0, col: 5 })
    expect(lpSwap({ kind: 'side', index: 2 }, true, false)).toEqual({ kind: 'top', index: 2 })
    expect(lpSwap({ kind: 'top', index: 6 }, true, false)).toEqual({ kind: 'side', index: 6 })
    expect(lpSwap({ kind: 'pad', row: 0, col: 5 }, false, true)).toEqual({ kind: 'pad', row: 0, col: 5 })
  })
})
