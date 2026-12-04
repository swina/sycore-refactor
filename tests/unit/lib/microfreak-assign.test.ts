import { describe, it, expect } from 'vitest'
import fx from '../../fixtures/microfreak-preset-001.json'
import { decodeRows, assignCodes, assignLabel, assignDestinations, assignCode, rowsWithAssigns, type Rows } from '@/lib/microfreak/sysex'

const rows = (fx as { rows: Rows }).rows
const p = decodeRows(rows)

describe('MicroFreak Matrix Assign 1–3 destinations', () => {
  it('reads preset 1 as the unit shows it (user, 2026-12-04)', () => {
    const c = assignCodes(p)
    expect(c).toEqual({ Assign1: 0x0005, Assign2: 0x0603, Assign3: 0x0f02 })
    expect(assignLabel(p, c.Assign1)).toBe('Shape (Par 3)')   // "VCO Par 3"
    expect(assignLabel(p, c.Assign2)).toBe('Sustain')         // "Sustain"
    expect(assignLabel(p, c.Assign3)).toBe('LFO › Assign 2')  // "LFO > Assign 2"
  })

  it('codes are section position × 256 + param position (VCO offset by 2)', () => {
    expect(assignCode(p, 'EG2', 'Sustain')).toBe(0x0603)
    expect(assignCode(p, 'Co6', 'LFO')).toBe(0x0f02)
    expect(assignCode(p, 'VCO', 'Param1')).toBe(0x0003)
    expect(assignCode(p, 'VCF', 'Cutoff')).toBe(0x0101)
  })

  it('offers the panel parameters and every Matrix cell, codes unique', () => {
    const d = assignDestinations(p)
    expect(d.filter(x => x.group === 'Matrix amount')).toHaveLength(35)
    expect(new Set(d.map(x => x.code)).size).toBe(d.length)
    expect(d.filter(x => x.checked).map(x => x.label).sort()).toEqual(['LFO › Assign 2', 'Shape (Par 3)', 'Sustain'])
  })

  it('writes a new destination, the rest of the preset unchanged', () => {
    const out = rowsWithAssigns(rows, { Assign1: assignCode(p, 'VCF', 'Cutoff') })
    const q = decodeRows(out)
    expect(assignCodes(q)).toEqual({ Assign1: 0x0101, Assign2: 0x0603, Assign3: 0x0f02 })
    expect(rowsWithAssigns(rows, assignCodes(p))).toEqual(rows)
  })
})
