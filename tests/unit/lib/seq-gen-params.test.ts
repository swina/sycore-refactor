import { describe, it, expect } from 'vitest'
import { paramValue } from '@/lib/seq-gen/params'

describe('seq-gen paramValue (P1 / P2)', () => {
  it('RND 0: the preset value as is', () => {
    expect(paramValue(80, 0, () => 0.9)).toBe(80)
  })
  it('positive: up toward 127, by at most that share of the way', () => {
    expect(paramValue(27, 50, () => 1)).toBe(77)   // 27 + 100 · 0.5
    expect(paramValue(27, 50, () => 0)).toBe(27)
    expect(paramValue(127, 100, () => 1)).toBe(127)
    expect(paramValue(0, 100, () => 0.5)).toBe(64) // a value at 0 can still vary
  })
  it('negative: down toward 0', () => {
    expect(paramValue(100, -50, () => 1)).toBe(50)
    expect(paramValue(0, -100, () => 1)).toBe(0)
  })
  it('always in 0–127, whatever comes in', () => {
    for (const b of [-20, 0, 64, 127, 300]) for (const v of [-200, -100, 0, 100, 200]) for (const r of [0, 0.5, 1]) {
      const x = paramValue(b, v, () => r)
      expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(127)
    }
  })
})

import { linPhase, linCycleSteps, paramLinear, normParamShape } from '@/lib/seq-gen/params'

describe('P1–P8 LIN: the knob turned in time', () => {
  it('a movement lasts its bars at the lane\'s Time, or the pattern', () => {
    expect(linCycleSteps(1, 0.25, 32)).toBe(16)      // 1 bar of 1/16
    expect(linCycleSteps(2, 0.25, 32)).toBe(32)
    expect(linCycleSteps(1, 0.5, 32)).toBe(8)        // 1/8
    expect(linCycleSteps(0, 0.25, 24)).toBe(24)      // the pattern
    expect(linCycleSteps(0.25, 0.25, 32)).toBe(4)    // ¼ bar of 1/16: one beat
    expect(linCycleSteps(0.5, 0.25, 32)).toBe(8)
    expect(linCycleSteps(0.25, 0.5, 32)).toBe(2)     // ¼ bar of 1/8: at least 2 steps
  })

  it('rising: min at the start, max at the movement\'s last step, then again', () => {
    const v = Array.from({ length: 8 }, (_, i) => paramLinear(20, 100, i, 4, 'up'))
    expect(v).toEqual([20, 56, 91, 127, 20, 56, 91, 127])
  })

  it('falling and up-down', () => {
    expect(Array.from({ length: 4 }, (_, i) => paramLinear(0, 100, i, 4, 'down'))).toEqual([127, 85, 42, 0])
    expect(Array.from({ length: 8 }, (_, i) => linPhase(i, 8, 'updown'))).toEqual([0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25])
  })

  it('a negative RND% goes down from the base', () => {
    expect(paramLinear(100, -50, 0, 3, 'up')).toBe(100)
    expect(paramLinear(100, -50, 2, 3, 'up')).toBe(50)
  })

  it('older banks (no shape) read as RND', () => {
    expect(normParamShape(undefined)).toEqual({ mode: 'rnd', shape: 'up', bars: 1 })
    expect(normParamShape({ mode: 'lin', shape: 'updown', bars: 4 })).toEqual({ mode: 'lin', shape: 'updown', bars: 4 })
    expect(normParamShape({ mode: 'lin', shape: 'down', bars: 0.25 })).toEqual({ mode: 'lin', shape: 'down', bars: 0.25 })
    expect(normParamShape({ mode: 'lin', shape: 'x', bars: 3 })).toEqual({ mode: 'lin', shape: 'up', bars: 1 })
  })
})
