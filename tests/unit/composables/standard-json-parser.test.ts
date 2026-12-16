import { describe, it, expect } from 'vitest'
import { standardPresetsFrom } from '@/composables/useStandardJsonParser'

describe('standardPresetsFrom', () => {
  it('reads a plain 1-based array', () => {
    const r = standardPresetsFrom([{ pc: 2, name: 'Pad', category: 'Pad' }, { pc: 1, name: 'Lead' }])
    expect(r.map(p => [p.program, p.name])).toEqual([[1, 'Lead'], [2, 'Pad']])
    expect(r[1].category).toBe('Pad')
  })

  it('reads a device export { presets } with 0-based pc', () => {
    const r = standardPresetsFrom({
      device: 'HYBRID-12',
      presets: [
        { name: '01_Kit', category: 'DRUM KIT', pc: 0 },
        { name: '02_Kit', category: 'DRUM KIT', pc: 1 },
        { name: 'Bad', pc: 128 },
      ],
    })
    expect(r.map(p => p.program)).toEqual([1, 2])
    expect(r[0].category).toBe('DRUM KIT')
  })

  it('refuses a file without valid entries', () => {
    expect(() => standardPresetsFrom({ presets: [{ name: 'x' }] })).toThrow()
    expect(() => standardPresetsFrom({ foo: 1 })).toThrow()
  })
})
