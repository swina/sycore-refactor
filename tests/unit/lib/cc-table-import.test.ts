import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { parseCcTableFile, applyCcImport } from '@/lib/cc-table-import'

describe('parseCcTableFile', () => {
  it('reads the RS-802 export: controllers in order, no channel mode CCs', () => {
    const data = JSON.parse(fs.readFileSync('src/data/midi-cc/sycore-rs802-midi-cc.json', 'utf8'))
    const rows = parseCcTableFile(data)
    expect(rows[0]).toEqual({ cc: 1, name: 'MOD WHEEL' })
    expect(rows[1]).toEqual({ cc: 13, name: 'DETUNE' })
    expect(rows.some(r => r.cc === 120 || r.cc === 123)).toBe(false)
    expect(rows).toHaveLength(23)
  })
  it('reads ccMap, ccTable and plain arrays; skips bad and duplicate rows', () => {
    expect(parseCcTableFile({ ccMap: { cutoff: 74 } })).toEqual([{ cc: 74, name: 'cutoff' }])
    expect(parseCcTableFile({ ccTable: [{ cc: 7, name: 'Vol' }] })).toEqual([{ cc: 7, name: 'Vol' }])
    expect(parseCcTableFile([{ cc: 5, name: 'A' }, { cc: 5, name: 'B' }, { cc: 200, name: 'x' }, { cc: '9' }]))
      .toEqual([{ cc: 5, name: 'A' }, { cc: 9, name: 'CC 9' }])
    expect(() => parseCcTableFile({ foo: 1 })).toThrow()
    expect(() => parseCcTableFile([])).toThrow()
  })
})

describe('applyCcImport', () => {
  it('file rows first with their names, other rows kept after', () => {
    const table = [{ cc: 74, name: 'Old' }, { cc: 20, name: 'Mine' }]
    expect(applyCcImport(table, [{ cc: 74, name: 'CUTOFF' }, { cc: 71, name: 'RES' }]))
      .toEqual([{ cc: 74, name: 'CUTOFF' }, { cc: 71, name: 'RES' }, { cc: 20, name: 'Mine' }])
  })
})
