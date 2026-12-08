import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { withOwnMark, hasOwnMark, OWN_MARK_AT } from '@/lib/microfreak/own-mark'
import { unpack7, pack7, decodeRows, CHUNKS_PARAMS } from '@/lib/microfreak/sysex'
import { sequenceFromRows } from '@/lib/microfreak/sequence'

const rows: number[][] = JSON.parse(readFileSync('tests/fixtures/microfreak-preset-468.json', 'utf8')).rows

// SY.CORE's mark in its presets (kept by the unit's own Save: Probe › Mark test, 2026-12-07)
describe('microfreak own mark', () => {
  it('a preset as the unit gives it: no mark; marked: 8 bytes at 1188, nothing else moved', () => {
    expect(hasOwnMark(rows)).toBe(false)
    const m = withOwnMark(rows)
    expect(hasOwnMark(m)).toBe(true)
    const a = unpack7(rows), b = unpack7(m)
    expect(a.map((x, i) => (x !== b[i] ? i : -1)).filter(i => i >= 0)).toEqual([...Array(8)].map((_, i) => OWN_MARK_AT + i))
    expect(decodeRows(m).sections).toEqual(decodeRows(rows).sections)
    expect(sequenceFromRows(m, 'A')).toEqual(sequenceFromRows(rows, 'A'))
    expect(withOwnMark(m)).toBe(m)                                  // once
  })
  it('seen in the 48 chunks the editor reads', () => {
    expect(hasOwnMark(withOwnMark(rows).slice(0, CHUNKS_PARAMS))).toBe(true)
    expect(hasOwnMark(withOwnMark(rows).slice(0, 40))).toBe(false)
  })
  it('the zone not as expected (another firmware): no mark, the rows untouched', () => {
    const b = unpack7(rows)
    b[OWN_MARK_AT + 3] = 0x12
    const other = pack7(b)
    expect(withOwnMark(other)).toBe(other)
  })
})
