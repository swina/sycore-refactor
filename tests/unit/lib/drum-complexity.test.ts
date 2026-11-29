import { describe, it, expect } from 'vitest'
import { simpleCell, complexAdds, familyOf, TR, isDrumComplexity } from '@/lib/drum-complexity'

describe('drum complexity', () => {
  it('Simple drops ghosts and ratchets, keeps hits and accents', () => {
    expect(simpleCell(1)).toBe(1)
    expect(simpleCell(0.3)).toBe(0)
    expect(simpleCell(0.7)).toBe(0.7)
    expect(simpleCell('A')).toBe('A')
    expect(simpleCell([1, 3])).toBe(1)
    expect(simpleCell([0.3, 'A'])).toBe(0)
    expect(simpleCell([0.8, 'A'])).toEqual([0.8, 'A'])
  })
  it('Complex adds by the style family', () => {
    expect(familyOf('Latin')).toBe('latin')
    expect(familyOf('Unknown')).toBe('four')
    const latin = complexAdds('Latin', () => 0)
    expect(latin.get(TR.cowbell)).toHaveLength(16)
    expect(complexAdds('Jazz', () => 0).has(TR.cowbell)).toBe(false)
    for (const rows of complexAdds('Rock', () => 0.99).values()) expect(rows).toHaveLength(16)
  })
  it('the setting', () => {
    expect(isDrumComplexity('simple')).toBe(true)
    expect(isDrumComplexity('x')).toBe(false)
  })
})
