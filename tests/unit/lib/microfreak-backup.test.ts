import { describe, it, expect } from 'vitest'
import { candidateSlots, ownPresets, makeBackup, parseBackup, BACKUP_FORMAT } from '@/lib/microfreak/backup'

const rows = () => Array.from({ length: 146 }, () => [1, 2, 3])

describe('My presets: export / restore (no MCC)', () => {
  it('candidates: the slots SY.CORE wrote and the bank\'s free area; never the bank before it', () => {
    const layout = { presets: 500, firstFree: 501, inits: [12, 501, 502] }
    const c = candidateSlots(layout, { 300: 'Mine' })
    expect(c).toContain(300)
    expect(c).toContain(12)
    expect(c).toContain(512)
    expect(c).not.toContain(499)
  })
  it('own presets: not Init, not empty', () => {
    expect(ownPresets([{ slot: 1, name: 'Init' }, { slot: 2, name: 'Pad 2' }, { slot: 3, name: null }])).toEqual([{ slot: 2, name: 'Pad 2' }])
  })
  it('a file back: whole presets only, names cut to 14', () => {
    const f = JSON.stringify(makeBackup([
      { slot: 455, name: 'A very long preset name', category: 5, rows: rows() },
      { slot: 456, name: 'Broken', category: 5, rows: rows().slice(1) },
    ]))
    const r = parseBackup(f)
    expect('presets' in r && r.presets.map(p => p.name)).toEqual(['A very long pr'])
    expect(parseBackup('{"format":"x"}')).toEqual({ error: 'Not a SY.CORE MicroFreak presets file.' })
    expect(parseBackup('nope')).toEqual({ error: 'Not a JSON file.' })
    expect(JSON.parse(f).format).toBe(BACKUP_FORMAT)
  })
})

import { forgetMySlot, layoutWithInit, rememberMySlot as remember, mySlots as mine } from '@/lib/microfreak/backup'
describe('My presets: Delete', () => {
  it('the slot is forgotten; inside the bank it becomes one of its Init slots', () => {
    remember(120, 'Fat Floor')
    forgetMySlot(120)
    expect(mine.value[120]).toBeUndefined()
    const l = { presets: 300, firstFree: 301, inits: [60] }
    expect(layoutWithInit(l, 120)!.inits).toEqual([60, 120])
    expect(layoutWithInit(l, 400)).toBe(l)            // after the bank: free already
    expect(layoutWithInit(null, 120)).toBeNull()
  })
})
