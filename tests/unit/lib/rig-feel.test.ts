import { describe, it, expect, afterEach } from 'vitest'
import { rigSwing, rigGate, swingFraction, swingDelay, gateFactor } from '@/lib/rig-feel'
import { rigDensity } from '@/lib/rig-density'

describe('rig-feel: Swing and Gate on the real apps', () => {
  afterEach(() => { rigDensity.active = false; rigSwing.drum = 0; rigGate.seq = 127 })
  it('nothing outside LIVE', () => {
    rigSwing.drum = 127; rigGate.seq = 0
    expect(swingFraction('drum')).toBe(0)
    expect(gateFactor('seq')).toBe(1)
  })
  it('Swing: up to half a 16th, on the off-beat 16ths only', () => {
    rigDensity.active = true
    rigSwing.drum = 127
    expect(swingFraction('drum')).toBe(0.5)
    expect(swingDelay(1, 100, 0.5)).toBe(50)
    expect(swingDelay(2, 100, 0.5)).toBe(0)
    rigSwing.drum = 0
    expect(swingDelay(3, 100, swingFraction('drum'))).toBe(0)
  })
  it('Gate: 127 as written, 0 = 10%', () => {
    rigDensity.active = true
    expect(gateFactor('seq')).toBe(1)
    rigGate.seq = 0
    expect(gateFactor('seq')).toBeCloseTo(0.1)
  })
})
