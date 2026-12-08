import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { markRows, checkMarks, nameReplyFields } from '@/lib/microfreak/mark-probe'
import { decodeRows, unpack7 } from '@/lib/microfreak/sysex'
import { sequenceFromRows } from '@/lib/microfreak/sequence'

const dump = JSON.parse(readFileSync('tests/fixtures/microfreak-preset-468.json', 'utf8'))

// The mark probe: a mark in the zones no dump uses, then read back after the unit's own save.
describe('microfreak mark probe', () => {
  it('a dump as the unit gives it: every zone clear', () => {
    expect(checkMarks(dump.rows).map(z => z.state)).toEqual(['cleared', 'cleared', 'cleared', 'cleared'])
  })
  it('marked: every zone kept; the sound and the sequences unchanged; nothing else moved', () => {
    const m = markRows(dump.rows)
    expect(m).toHaveLength(146)
    expect(checkMarks(m).every(z => z.state === 'kept')).toBe(true)
    expect(decodeRows(m).sections).toEqual(decodeRows(dump.rows).sections)
    expect(sequenceFromRows(m, 'A')).toEqual(sequenceFromRows(dump.rows, 'A'))
    expect(sequenceFromRows(m, 'B')).toEqual(sequenceFromRows(dump.rows, 'B'))
    const a = unpack7(dump.rows), b = unpack7(m)
    expect(a.filter((x, i) => x !== b[i]).length).toBe(8 + 8 + 2 + 2)
  })
  it("the name reply's bytes 9..20", () => {
    const raw = dump.replies[0].split(' ').map((h: string) => parseInt(h, 16))
    expect(nameReplyFields(raw)).toBe('03 53 00 10 00 00 00 00 53 01 00 33')
  })
})
