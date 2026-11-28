import { describe, it, expect } from 'vitest'
import { SlotPerfFollow, parseSlotPerf, type SlotPerf } from '@/lib/rig-slot-perf'

const P = (o: Partial<SlotPerf> = {}): SlotPerf => ({ density: 64, swing: 0, gate: 127, intensity: 127, transpose: 0, ...o })

describe('rig-slot-perf', () => {
  it('a slot never set takes the row as it is (nothing changes)', () => {
    const f = new SlotPerfFollow({})
    expect(f.step('seq', 0, P({ swing: 30 }))).toBeNull()
    expect(f.map.seq[0]).toEqual(P({ swing: 30 }))
  })
  it('changes go to the slot playing; another slot brings its own back', () => {
    const f = new SlotPerfFollow({})
    f.step('chord', 0, P())
    f.step('chord', 0, P({ intensity: 90, transpose: 1 }))       // edited on A
    expect(f.step('chord', 1, P({ intensity: 90, transpose: 1 }))).toBeNull() // B new: a copy
    f.step('chord', 1, P({ intensity: 50 }))                       // edited on B
    expect(f.step('chord', 0, P({ intensity: 50 }))).toEqual(P({ intensity: 90, transpose: 1 })) // A back
    expect(f.map.chord[1]).toEqual(P({ intensity: 50 }))
  })
  it('stopped: the last slot that played keeps the changes', () => {
    const f = new SlotPerfFollow({})
    f.step('bass', 2, P())
    expect(f.step('bass', null, P({ gate: 40 }))).toBeNull()
    expect(f.map.bass[2]).toEqual(P({ gate: 40 }))
    // stopped before anything played: nothing kept
    expect(f.step('arp', null, P({ gate: 10 }))).toBeNull()
    expect(f.map.arp).toBeUndefined()
  })
  it('rows apart; keyMode kept on the Sequencer rows', () => {
    const f = new SlotPerfFollow({})
    f.step('seq', 0, P({ keyMode: 'cp' }))
    f.step('seq', 1, P({ keyMode: 'cp' }))
    f.step('seq', 1, P({ keyMode: 'stay' }))
    f.step('drum', 1, P({ density: 10 }))
    expect(f.step('seq', 0, P({ keyMode: 'stay' }))).toEqual(P({ keyMode: 'cp' }))
    expect(f.map.drum[1]).toEqual(P({ density: 10 }))
  })
  it('a map loaded: reset puts each row slot settings on it', () => {
    const map = parseSlotPerf({ seq: [P({ swing: 99 })] })
    const f = new SlotPerfFollow({})
    f.step('seq', 0, P())
    f.reset(map)
    expect(f.step('seq', 0, P())).toEqual(P({ swing: 99 }))
  })
  it('parses a saved map, clamping and dropping junk', () => {
    const m = parseSlotPerf({ chord: [{ density: 300, swing: -5, gate: 'x', intensity: 100, transpose: 9, keyMode: 'x' }, 'junk', { keyCp: true }], bad: 3 })
    expect(m.chord).toHaveLength(8)
    expect(m.chord[0]).toEqual({ density: 127, swing: 0, gate: 127, intensity: 100, transpose: 7 })
    expect(m.chord[1]).toBeNull()
    expect(m.chord[2]?.keyMode).toBe('cp') // keyCp saved before
    expect(m.bad).toBeUndefined()
    expect(parseSlotPerf(null)).toEqual({})
  })
})
