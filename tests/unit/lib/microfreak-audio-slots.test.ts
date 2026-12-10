import { describe, it, expect } from 'vitest'
import {
  audioUseFromRows, audioSlots, slotsToRead, smpIndex, audioKindOf, audioKindOfName, parseAudioScan, auditionMessages, CHUNKS_VCO,
} from '@/lib/microfreak/audio-slots'
import preset001 from '../../fixtures/microfreak-preset-001.json'
import preset468 from '../../fixtures/microfreak-preset-468.json'

describe('microfreak audio slots', () => {
  it('reads the sample slot of preset 1 (Sample) from its first rows', () => {
    const u = audioUseFromRows(1, 'Revert to Iron', (preset001 as any).rows.slice(0, CHUNKS_VCO))
    expect(u).toMatchObject({ osc: 19, kind: 'sample', raw: 1548, smp: 6 })
  })

  it('gives no slot to a preset that plays no sample', () => {
    const u = audioUseFromRows(468, 'Fat Floor', (preset468 as any).rows.slice(0, CHUNKS_VCO))
    expect(u).toMatchObject({ osc: 15, kind: null, smp: null, raw: null })
  })

  it('scales SmpIdx over 128 slots', () => {
    expect(smpIndex(0)).toBe(0)
    expect(smpIndex(32767)).toBe(127)
    expect(smpIndex(99999)).toBe(127)
  })

  it('knows the kinds', () => {
    expect(audioKindOf(19)).toBe('sample')
    expect(audioKindOf(22)).toBe('sample')
    expect(audioKindOf(18)).toBe('wavetable')
    expect(audioKindOf(3)).toBeNull()
    expect(audioKindOfName('Cloud Grains')).toBe('sample')
    expect(audioKindOfName('WaveUser')).toBe('wavetable')
    expect(audioKindOfName('Wavetable')).toBeNull()
  })

  it('reads only the slots whose oscillator uses a sample or wavetable — all of them without oscillators', () => {
    expect(slotsToRead([{ program: 5, osc: 'Sample' }, { program: 2, osc: 'WaveUser' }, { program: 3, osc: 'Bass' }])).toEqual([2, 5])
    expect(slotsToRead([{ program: 1 }, { program: 2, osc: null }])).toBeNull()
    expect(slotsToRead([])).toBeNull()
  })

  it('groups the presets by slot', () => {
    const s = audioSlots([
      { preset: 9, name: 'B', osc: 20, kind: 'sample', smp: 6, raw: 1548 },
      { preset: 1, name: 'A', osc: 19, kind: 'sample', smp: 6, raw: 1548 },
      { preset: 4, name: 'C', osc: 19, kind: 'sample', smp: 2, raw: 516 },
      { preset: 7, name: 'W', osc: 18, kind: 'wavetable', smp: 0, raw: 0 },
      { preset: 8, name: 'X', osc: 15, kind: null, smp: null, raw: null },
    ])
    expect(s.sample.map(x => x.index)).toEqual([2, 6])
    expect(s.sample[1].presets).toEqual([{ preset: 1, name: 'A', osc: 'Sample' }, { preset: 9, name: 'B', osc: 'Scan Grains' }])
    expect(s.wavetable).toEqual([{ kind: 'wavetable', index: 0, presets: [{ preset: 7, name: 'W', osc: 'WaveUser' }] }])
  })

  it('parses a saved read, null when broken', () => {
    expect(parseAudioScan('{"at":"x","uses":[]}')).toEqual({ at: 'x', uses: [] })
    expect(parseAudioScan('nope')).toBeNull()
    expect(parseAudioScan(null)).toBeNull()
  })

  it('plays middle C on the channel', () => {
    expect(auditionMessages(2)).toEqual({ on: [0x92, 60, 100], off: [0x82, 60, 0] })
  })
})

import { parseSampleHeader, parseWtHeader, pcm16, sampleHeaderSelect, wtHeaderSelect, wtDataSelect, sampleSeconds } from '@/lib/microfreak/audio-slots'
import heads from '../../fixtures/microfreak-audio-headers.json'

describe('microfreak audio slots — the unit\'s list (phase 2a)', () => {
  it('builds the select messages as MIDI Control Center sends them (counter 0)', () => {
    expect(sampleHeaderSelect(1)).toEqual([0xf0, 0x00, 0x20, 0x6b, 0x07, 0x01, 0x00, 0x03, 0x5b, 0x01, 0x00, 0x01, 0xf7])
    expect(wtHeaderSelect(6)).toEqual([0xf0, 0x00, 0x20, 0x6b, 0x07, 0x01, 0x00, 0x03, 0x57, 0x06, 0x00, 0x01, 0xf7])
    expect(wtDataSelect(3, 2)).toEqual([0xf0, 0x00, 0x20, 0x6b, 0x07, 0x01, 0x00, 0x03, 0x55, 0x03, 0x02, 0x01, 0xf7])
  })

  it('reads a sample header: name and size; an empty slot', () => {
    expect(parseSampleHeader(1, heads.sample1)).toEqual({ slot: 1, name: 'Piano Lofi', bytes: 130528, hash: 0x3519, empty: false })
    expect(parseSampleHeader(52, heads.sample52)).toMatchObject({ name: '', bytes: 0, empty: true })
    expect(sampleSeconds(130528)).toBeCloseTo(2.04, 2)
  })

  it('reads a wavetable header', () => {
    expect(parseWtHeader(6, heads.wt6)).toEqual({ slot: 6, name: 'FM Triangle', empty: false })
  })

  it('turns the audio rows into floats (16-bit LE)', () => {
    const f = pcm16(heads.wt3block0)
    expect(f.length).toBe(28)
    expect(Math.round(f[0] * 32768)).toBe(-7268)
    expect(Math.round(f[1] * 32768)).toBe(-7403)
  })
})

import { auditionRows, smpValue, smpIndex as smpIndex2, audioUseFromRows as useOf, smpHash, resolveByHash, audioSlots as slotsOf } from '@/lib/microfreak/audio-slots'
import smpHashFix from '../../fixtures/microfreak-preset-475-smphash.json'
import initTemplate from '@/lib/microfreak/init-template.json'

describe('microfreak audio slots — the audition preset', () => {
  it('maps a slot to SmpIdx and back (6 ↔ 1548, as preset 1)', () => {
    expect(smpValue(6)).toBe(1548)
    for (const s of [0, 1, 51, 100, 127]) expect(smpIndex2(smpValue(s))).toBe(s)
  })

  it('makes the Init sound play sample 6: oscillator Sample, the rest unchanged', () => {
    const rows = auditionRows(initTemplate as number[][], 6, 0xa142)
    expect(rows.length).toBe(146)
    expect(useOf(1, 'x', rows)).toMatchObject({ osc: 19, kind: 'sample', smp: 6 })
    const changed = rows.map((r, i) => r.some((b, k) => b !== (initTemplate as number[][])[i][k]) ? i : -1).filter(i => i >= 0)
    expect(changed.every(i => i < 3 || i === 22)).toBe(true)
  })

  it('names the sample by its header checksum (Gen.SmpHash): as the unit saved Cyber Pad, sample 10', async () => {
    const { decodeRows, findParam } = await import('@/lib/microfreak/sysex')
    const saved = { rows: smpHashFix.cyberPad as number[][] }, before = { rows: smpHashFix.before as number[][] }
    const d = decodeRows(saved.rows)
    expect(smpHash(findParam(d, 'Gen', 'SmpHash')!.value)).toBe(0x383c)
    expect(smpIndex2(findParam(d, 'VCO', 'SmpIdx')!.value)).toBe(10)
    // ours, from the unit's own copy before the change: the same bytes as the unit's save
    const ours = auditionRows(before.rows, 10, 0x383c)
    expect(ours).toEqual(saved.rows)
  })

})

describe('microfreak audio slots — a preset\'s sample by checksum', () => {
  it('reads Gen.SmpHash with the preset (23 chunks)', () => {
    expect(useOf(475, 'SY Audition', smpHashFix.cyberPad as number[][])).toMatchObject({ kind: 'sample', smp: 10, hash: 0x383c })
  })

  it('finds the slot by checksum; none on the unit → missing; no list or no checksum → SmpIdx', () => {
    const uses = [
      { preset: 1, name: 'A', osc: 19, kind: 'sample' as const, smp: 6, raw: 1548, hash: 0xa142 },
      { preset: 2, name: 'B', osc: 19, kind: 'sample' as const, smp: 10, raw: 2580, hash: 0x383c },
      { preset: 3, name: 'C', osc: 19, kind: 'sample' as const, smp: 4, raw: 1032 },
      { preset: 4, name: 'W', osc: 18, kind: 'wavetable' as const, smp: 0, raw: 0 },
    ]
    const list = [{ slot: 0, hash: 0x1111, empty: false }, { slot: 12, hash: 0x383c, empty: false }, { slot: 13, hash: 0xa142, empty: true }]
    const r = resolveByHash(uses, list)
    expect(r.map(u => u.smp)).toEqual([-1, 12, 4, 0])
    const s = slotsOf(r)
    expect(s.missing.map(p => p.preset)).toEqual([1])
    expect(s.sample.map(x => x.index)).toEqual([4, 12])
    expect(resolveByHash(uses, null)).toBe(uses)
  })
})
