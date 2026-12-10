import { describe, it, expect } from 'vitest'
import { cyclingPath, lfoPath, shapeOf } from '@/lib/microfreak/env-shapes'

const pts = (d: string) => d.split(/[ML]/).filter(Boolean).map(p => p.trim().split(' ').map(Number))

describe('MicroFreak display shapes', () => {
  const k = { cyc_rise: 40, cyc_fall: 60, cyc_hold: 64, cyc_amount: 127 }
  it('Env: rise, fall to the sustain level, held to the end', () => {
    const p = pts(cyclingPath(k, 0, 100, 40))
    expect(p).toHaveLength(4)
    expect(p[1][1]).toBe(0)                      // the top (Amount full)
    expect(p[3]).toEqual([100, p[2][1]])         // the sustain level to the right edge
    expect(p[2][1]).toBeCloseTo(40 - (64 / 127) * 40, 0)
  })
  it('Run once, Loop three times, both back to 0', () => {
    expect(pts(cyclingPath(k, 1, 100, 40))).toHaveLength(5)
    const loop = pts(cyclingPath(k, 2, 100, 40))
    expect(loop).toHaveLength(10)
    expect(loop[9]).toEqual([100, 40])
  })
  it('Amount lowers the top', () => {
    expect(pts(cyclingPath({ ...k, cyc_amount: 64 }, 1, 100, 40))[1][1]).toBeGreaterThan(15)
  })
  it('which knob draws what', () => {
    expect(shapeOf('env_decay')).toBe('env')
    expect(shapeOf('cyc_hold')).toBe('cyc')
    expect(shapeOf('cycMode')).toBe('cyc')
    expect(shapeOf('reso')).toBe('filter')
    expect(shapeOf('lfo_sync')).toBe('lfo')
    expect(shapeOf('lfoShape')).toBe('lfo')
    expect(shapeOf('glide')).toBeNull()
  })
  it('LFO: square = steps between top and bottom, more cycles with the rate, S&H the same each time', () => {
    const sq = pts(lfoPath(3, 0, 100, 40))
    expect(sq.map(p => p[1])).toEqual([1, 1, 39, 39])
    expect(pts(lfoPath(3, 127, 100, 40)).length).toBeGreaterThan(sq.length)
    expect(lfoPath(4, 64, 100, 40)).toBe(lfoPath(4, 64, 100, 40))
    const sine = pts(lfoPath(0, 0, 100, 40))
    expect(sine[0]).toEqual([0, 20])
    expect(Math.min(...sine.map(p => p[1]))).toBeCloseTo(1, 0)
  })
})
