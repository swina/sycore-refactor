import { describe, it, expect } from 'vitest'
import { slotLayoutFromScan, isWritableSlot, firstWritableSlot, writableLabel, bankFromScan, bankWithPreset, bankEntry, PRESET_SLOTS, type ScanRow } from '@/lib/microfreak/sysex'

/** A 512-slot scan: `presets` named presets, then Init; `extraInits`: Init slots among the presets. */
function scan(presets: number, extraInits: number[] = []): ScanRow[] {
  return Array.from({ length: PRESET_SLOTS }, (_, i) => {
    const preset = i + 1
    const name = preset > presets || extraInits.includes(preset) ? 'Init' : `Sound ${preset}`
    return { preset, name, category: 0, osc: 1 }
  })
}

describe('MicroFreak slot layout from a bank Sync', () => {
  it('factory bank: 448 presets, Init from 449', () => {
    const l = slotLayoutFromScan(scan(448))!
    expect(l.presets).toBe(448)
    expect(l.firstFree).toBe(449)
    expect(firstWritableSlot(l)).toBe(449)
    expect(isWritableSlot(448, l)).toBe(false)
    expect(isWritableSlot(449, l)).toBe(true)
    expect(writableLabel(l)).toBe('449..512')
  })

  it('a bank of 128 loaded with MCC: Init from 129', () => {
    const l = slotLayoutFromScan(scan(128), '2026-12-04T10:00:00Z')!
    expect(l.presets).toBe(128)
    expect(firstWritableSlot(l)).toBe(129)
    expect(isWritableSlot(129, l)).toBe(true)
    expect(isWritableSlot(300, l)).toBe(true)
    expect(isWritableSlot(128, l)).toBe(false)
    expect(l.at).toBe('2026-12-04T10:00:00Z')
  })

  it('Init slots among the presets are writable, the first one comes first', () => {
    const l = slotLayoutFromScan(scan(100, [40, 70]))!
    expect(l.presets).toBe(100)
    expect(l.inits.slice(0, 3)).toEqual([40, 70, 101])
    expect(firstWritableSlot(l)).toBe(40)
    expect(isWritableSlot(40, l)).toBe(true)
    expect(isWritableSlot(41, l)).toBe(false)
    expect(writableLabel(l)).toBe('Init slots 40, 70; 101..512')
  })

  it('a full bank: nothing free', () => {
    const l = slotLayoutFromScan(scan(512))!
    expect(firstWritableSlot(l)).toBeNull()
    expect(isWritableSlot(512, l)).toBe(false)
    expect(writableLabel(l)).toBe('none (no Init slot)')
  })

  it('an incomplete scan gives no layout; without one, 449..512', () => {
    expect(slotLayoutFromScan(scan(128).slice(0, 300))).toBeNull()
    expect(isWritableSlot(449)).toBe(true)
    expect(isWritableSlot(200)).toBe(false)
    expect(firstWritableSlot(null)).toBe(449)
  })
})

describe('MicroFreak bank list: a written preset added', () => {
  it('appends a new slot after the bank, in slot order, numbered as the scan', () => {
    const out = bankWithPreset(bankFromScan(scan(448)), bankEntry(450, 'My Pad', 3, 1))
    expect(out).toHaveLength(449)
    expect(out.at(-1)).toMatchObject({ no: 450, name: 'My Pad', program: 450, msb: 3, bank: 3, lsb: 0 })
    const out2 = bankWithPreset(out, bankEntry(449, 'Bass 1', 0, 1))
    expect(out2.slice(-2).map(p => p.program)).toEqual([449, 450])
  })

  it('replaces the entry already on that slot, keeping its position', () => {
    const out = bankWithPreset([{ no: 1, program: 1, name: 'A' }, { no: 2, program: 450, name: 'Old' }], bankEntry(450, 'New', 0, null))
    expect(out).toHaveLength(2)
    expect(out[1]).toMatchObject({ no: 2, program: 450, name: 'New' })
  })
})
