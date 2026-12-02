import { describe, it, expect } from 'vitest'
import { normalizeTables, stepSends, firstCcOf, tableActive, rowsFromDeviceRoutes, paramKey, PARAM_COUNT } from '@/lib/seq-param-targets'
import { PARAM_OFF } from '@/lib/seq-device-params'

const step = Object.fromEntries(Array.from({ length: PARAM_COUNT }, (_, i) => [paramKey(i + 1), 10 + i]))

describe('seq-param-targets', () => {
  it('normalizes: 8 CCs per row, channel 1–16, bad entries dropped', () => {
    const t = normalizeTables({ main: [{ device: 'EMU X3', ch: 3, ccs: [21, 22, 999] }, null], bass: 'x' })
    expect(t.main).toEqual([{ device: 'EMU X3', ch: 3, ccs: [21, 22, 127, 0, 0, 0, 0, 0] }])
    expect(t.bass).toEqual([])
    expect(t.arp).toEqual([])
    expect(normalizeTables({ arp: [{ device: 'A', ch: 40 }] }).arp[0].ch).toBe(16)
  })
  it('a step goes to every target on its CH, a CC of 0 not sent', () => {
    const rows = [
      { device: 'EMU X3', ch: 3, ccs: [21, 22, 0, 0, 0, 0, 0, 71] },
      { device: 'MicroFreak', ch: 1, ccs: [24, 22, 0, 0, 0, 0, 0, 0] },
      { device: '', ch: 5, ccs: [1, 1, 1, 1, 1, 1, 1, 1] },
    ]
    expect(stepSends(rows, step)).toEqual([
      { device: 'EMU X3', ch: 3, cc: 21, value: 10 },
      { device: 'EMU X3', ch: 3, cc: 22, value: 11 },
      { device: 'EMU X3', ch: 3, cc: 71, value: 17 },
      { device: 'MicroFreak', ch: 1, cc: 24, value: 10 },
      { device: 'MicroFreak', ch: 1, cc: 22, value: 11 },
    ])
  })
  it('a step without P3–P8 (an older bank) sends 64', () => {
    expect(stepSends([{ device: 'A', ch: 1, ccs: [0, 0, 30, 0, 0, 0, 0, 0] }], { param1Value: 5 })).toEqual([{ device: 'A', ch: 1, cc: 30, value: 64 }])
  })
  it('active only with a row that has a device; the first CC of a parameter', () => {
    expect(tableActive([])).toBe(false)
    expect(tableActive([{ device: '', ch: 1, ccs: [] }])).toBe(false)
    const rows = [{ device: 'A', ch: 1, ccs: [0, 0, 0, 0, 0, 0, 0, 0] }, { device: 'B', ch: 2, ccs: [0, 0, 33, 0, 0, 0, 0, 0] }]
    expect(tableActive(rows)).toBe(true)
    expect(firstCcOf(rows, 3)).toBe(33)
    expect(firstCcOf(rows, 1)).toBe(null)
  })
  it('the old device routes become rows that send the same CCs', () => {
    const rows = rowsFromDeviceRoutes(['Synth A', 'Synth C'], { 'Synth A': { p1: 74, p2: null }, 'Synth B': { p1: PARAM_OFF, p2: 71 } }, 10, 11, d => (d === 'Synth B' ? 4 : 2))
    expect(rows).toEqual([
      { device: 'Synth A', ch: 2, ccs: [74, 11, 0, 0, 0, 0, 0, 0] },
      { device: 'Synth C', ch: 2, ccs: [10, 11, 0, 0, 0, 0, 0, 0] },
    ])
    const withB = rowsFromDeviceRoutes(['Synth B'], { 'Synth B': { p1: PARAM_OFF, p2: 71 } }, 10, 11, () => 4)
    expect(withB).toEqual([{ device: 'Synth B', ch: 4, ccs: [0, 71, 0, 0, 0, 0, 0, 0] }])
  })
})
