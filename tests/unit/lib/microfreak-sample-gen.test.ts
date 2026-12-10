import { describe, it, expect } from 'vitest'
import { kindsOf, pickSample, pickEngine, INIT_SAMPLE_KNOBS, KIND_FOR_CHARACTER } from '@/lib/microfreak/sample-gen'
import { rowsWithSample, presetSample, engineKnobs, audioUseFromRows, auditionRows } from '@/lib/microfreak/audio-slots'
import { decodeRows } from '@/lib/microfreak/sysex'
import fix from '../../fixtures/microfreak-preset-475-smphash.json'
import initTemplate from '@/lib/microfreak/init-template.json'

const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }

describe('microfreak sample-gen — kinds', () => {
  it('factory names by table, others by words', () => {
    expect(kindsOf('Voice Aah')).toEqual(['Choir', 'Pad'])
    expect(kindsOf('Vocal')).toEqual(['Vocal'])
    expect(kindsOf('Cyber Pad')).toEqual(['Pad'])
    expect(kindsOf('My Choir 2')).toEqual(['Choir'])
    expect(kindsOf('kick hard')).toEqual(['Perc'])
    expect(kindsOf('xyz')).toEqual([])
    expect(KIND_FOR_CHARACTER.Pad).toBe('Pad')
  })

  it('picks a sample of the kind: non-empty, with a checksum', () => {
    const list = [
      { slot: 10, name: 'Cyber Pad', hash: 0x383c, empty: false },
      { slot: 14, name: 'Voice Aah', hash: 0xf5e7, empty: false },
      { slot: 25, name: 'Vocal', hash: null, empty: false },
      { slot: 60, name: '', hash: 0, empty: true },
    ]
    expect(pickSample(list, 'Choir', seq(0))).toEqual({ slot: 14, name: 'Voice Aah', hash: 0xf5e7 })
    expect(pickSample(list, 'Vocal')).toBeNull()             // Vocal (25) has no checksum read
    expect(pickSample(list, 'Pad', seq(0.99))).toEqual({ slot: 14, name: 'Voice Aah', hash: 0xf5e7 })
    expect(pickSample(list, 'Perc')).toBeNull()
    expect(pickSample(null, null)).toBeNull()
  })

  it('engine: one that suits the character, knobs from a bank preset with it, else Sample with the Init knobs', () => {
    expect(pickEngine('Pad', {}, seq(0.9))).toEqual({ osc: 19, knobs: INIT_SAMPLE_KNOBS })
    const ex = { 21: [[64, 30, 90]] as [number, number, number][] }
    expect(pickEngine('Pad', ex, seq(0.99, 0))).toEqual({ osc: 21, knobs: [64, 30, 90] })
    expect(pickEngine('Bass', ex, seq(0.99, 0)).osc).toBe(19)
  })
})

describe('microfreak sample in a preset', () => {
  it('rowsWithSample writes SmpIdx + SmpHash as the unit saves them', () => {
    const before = fix.before as number[][]
    const withType = auditionRows(before, 4, 0)            // the oscillator as in the unit's save: Sample
    expect(rowsWithSample(withType, 10, 0x383c)).toEqual(fix.cyberPad)
    expect(presetSample(decodeRows(fix.cyberPad as number[][]))).toEqual({ smp: 10, hash: 0x383c })
    expect(presetSample(decodeRows(initTemplate as number[][]))).toBeNull()
  })

  it('keeps Wave / Timbre / Shape of the sampled presets read, by engine', () => {
    const u = audioUseFromRows(475, 'x', fix.cyberPad as number[][])
    expect(u.knobs).toEqual([0, 127, 0])                 // slot 475 then: the Start 0 · Length max tried (silent)
    expect(engineKnobs([u])).toEqual({ 19: [[0, 127, 0]] })
    expect(engineKnobs([{ ...u, name: 'SY Audition' }])).toEqual({})
  })
})
