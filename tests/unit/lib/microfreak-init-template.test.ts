import { describe, it, expect } from 'vitest'
import { validTemplate, BUNDLED_INIT_TEMPLATE } from '@/lib/microfreak/init-template'

describe('the Init template shipped with SY.CORE (onboarding M3)', () => {
  it('146 rows of bytes, else not used', () => {
    expect(validTemplate(Array.from({ length: 146 }, () => [0, 1, 255]))).toBe(true)
    expect(validTemplate(Array.from({ length: 145 }, () => [0]))).toBe(false)
    expect(validTemplate(Array.from({ length: 146 }, () => [256]))).toBe(false)
    expect(validTemplate(null)).toBe(false)
  })
  it('the bundled one, when present, is valid', () => {
    if (BUNDLED_INIT_TEMPLATE) expect(validTemplate(BUNDLED_INIT_TEMPLATE)).toBe(true)
  })
})
