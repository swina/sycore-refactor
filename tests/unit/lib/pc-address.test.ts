import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { catalogPcAddress, catalogSounds, parseCatalogBankFile } from '@/lib/pc-address'

describe('catalogPcAddress', () => {
  const oneBased = { msb: false, lsb: false, program_base: -1 }
  const zeroBased = { msb: false, lsb: false, program_base: 0 }

  it('1-based catalog: 128 is the last of bank 0, 129 the first of bank 1', () => {
    expect(catalogPcAddress({ program: 1 }, oneBased)).toEqual({ msb: 0, lsb: 0, progNum: 0 })
    expect(catalogPcAddress({ program: 128 }, oneBased)).toEqual({ msb: 0, lsb: 0, progNum: 127 })
    expect(catalogPcAddress({ program: 129 }, oneBased)).toEqual({ msb: 1, lsb: 0, progNum: 0 })
    expect(catalogPcAddress({ program: 256 }, oneBased)).toEqual({ msb: 1, lsb: 0, progNum: 127 })
  })

  it('0-based catalog', () => {
    expect(catalogPcAddress({ program: 127 }, zeroBased)).toEqual({ msb: 0, lsb: 0, progNum: 127 })
    expect(catalogPcAddress({ program: 128 }, zeroBased)).toEqual({ msb: 1, lsb: 0, progNum: 0 })
  })

  it('bank from the catalog when cfg.msb / cfg.lsb', () => {
    const cfg = { msb: true, lsb: true, program_base: -1 }
    expect(catalogPcAddress({ program: 128, msb: 63, lsb: 8 }, cfg)).toEqual({ msb: 63, lsb: 8, progNum: 127 })
    expect(catalogPcAddress({ program: 1 }, cfg)).toEqual({ msb: 0, lsb: 0, progNum: 0 })
  })

  it('custom program field, never negative', () => {
    expect(catalogPcAddress({ pc: 5 }, { program_field: 'pc', program_base: 0 }).progNum).toBe(5)
    expect(catalogPcAddress({ program: 0 }, oneBased).progNum).toBe(0)
  })
})

describe('catalogSounds + RS-802 export', () => {
  it('reads a plain array or a { presets } export', () => {
    expect(catalogSounds([{ name: 'a' }])).toEqual([{ name: 'a' }])
    expect(catalogSounds({ format: 'x', presets: [{ name: 'b' }] })).toEqual([{ name: 'b' }])
    expect(catalogSounds({})).toEqual([])
  })
  it('RS-802: pc 0 → PC 0, no bank', () => {
    const cfg = { msb: false, lsb: false, program_field: 'pc', program_base: 0 }
    expect(catalogPcAddress({ pc: 0 }, cfg)).toEqual({ msb: 0, lsb: 0, progNum: 0 })
    expect(catalogPcAddress({ pc: 9 }, cfg)).toEqual({ msb: 0, lsb: 0, progNum: 9 })
  })
})

describe('parseCatalogBankFile', () => {
  const cfg = { program_field: 'pc', program_base: 0 }
  it('reads a wrapped export in the catalog format, drops presets without name or program', () => {
    const json = { format: 'x', presets: [{ name: 'A', pc: 0 }, { name: 'B', pc: 1 }, { name: '', pc: 2 }, { name: 'C' }] }
    expect(parseCatalogBankFile(json, cfg).map(s => s.name)).toEqual(['A', 'B'])
  })
  it('reads the RS-802 factory file', () => {
    const json = JSON.parse(fs.readFileSync('src/data/program_change/sycore-rs802/sycore-rs802-presets.json', 'utf8'))
    expect(parseCatalogBankFile(json, cfg).length).toBe(json.presets.length)
  })
  it('throws on another format', () => {
    expect(() => parseCatalogBankFile({ foo: [] }, cfg)).toThrow()
    expect(() => parseCatalogBankFile([{ name: 'A', program: 1 }], cfg)).toThrow(/"pc"/)
  })
})
