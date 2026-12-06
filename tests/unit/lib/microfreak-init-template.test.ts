import { describe, it, expect } from 'vitest'
import { validTemplate, BUNDLED_INIT_TEMPLATE } from '@/lib/microfreak/init-template'
import { unpack7, parsePresetStream, decodeRows, isEmptyDump } from '@/lib/microfreak/sysex'
import { sequencesSummary } from '@/lib/microfreak/sequence'

describe('the Init template shipped with SY.CORE (onboarding M3)', () => {
  it('146 rows of bytes, else not used', () => {
    expect(validTemplate(Array.from({ length: 146 }, () => [0, 1, 255]))).toBe(true)
    expect(validTemplate(Array.from({ length: 145 }, () => [0]))).toBe(false)
    expect(validTemplate(Array.from({ length: 146 }, () => [256]))).toBe(false)
    expect(validTemplate(null)).toBe(false)
  })
  it('the bundled one: present, a whole preset that decodes, no sequence', () => {
    expect(BUNDLED_INIT_TEMPLATE).not.toBeNull()
    const rows = BUNDLED_INIT_TEMPLATE!
    expect(isEmptyDump(rows)).toBe(false)
    const p = parsePresetStream(unpack7(rows))
    expect(p.error ?? null).toBeNull()
    expect(p.sections.length).toBeGreaterThan(0)
    expect(decodeRows(rows)).toBeTruthy()
    const q = sequencesSummary(rows)
    expect(q).not.toBeNull()
    expect(q!.A.notes + q!.B.notes).toBe(0)
  })
})
