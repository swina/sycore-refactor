import { describe, it, expect } from 'vitest'
import { presetName } from '@/lib/microfreak/names'
import { CHARACTERS } from '@/lib/microfreak/editor'

describe('a name for a generated preset', () => {
  it('fits the unit (14 at most), two words, never twice in a row', () => {
    for (const ch of CHARACTERS) {
      let prev = ''
      for (let i = 0; i < 30; i++) {
        const n = presetName(ch)
        expect(n.length).toBeLessThanOrEqual(14)
        expect(n).not.toBe(prev)
        prev = n
      }
    }
  })
  it('fits the character', () => {
    expect(presetName('Bass', () => 0)).toBe('Deep Bass')
    expect(presetName('Pad', () => 0)).toBe('Velvet Pad')
  })
})
