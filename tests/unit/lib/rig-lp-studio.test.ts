import { describe, it, expect } from 'vitest'
import { studioAction, studioPad, isLpPage } from '@/lib/rig-lp-studio'
import { stepList } from '@/lib/midi-pick'

const SEQ = { octave: 3, scaleSeq: true, key: 'C', scale: 'Minor', time: '1/16', direction: 'up-down' }

describe('Launchpad Studio page', () => {
  it('the pads of each row', () => {
    expect(studioAction('drum', 0, true)).toEqual({ kind: 'style', dir: -1 })
    expect(studioAction('drum', 2, true)).toBeNull()
    expect(studioAction('chord', 7, true)).toEqual({ kind: 'transpose' })
    expect(studioAction('chord', 4, true)).toBeNull()
    expect(studioAction('seq', 2, true)).toEqual({ kind: 'octave', dir: -1 })
    expect(studioAction('seq', 3, true)).toEqual({ kind: 'octave', dir: 1 })
    expect(studioAction('bass', 4, true)).toEqual({ kind: 'scale' })
    expect(studioAction('arp', 5, true)).toEqual({ kind: 'time', dir: -1 })
    expect(studioAction('arp', 6, true)).toEqual({ kind: 'time', dir: 1 })
    expect(studioAction('seq', 7, true)).toEqual({ kind: 'direction' })
    expect(studioAction('bass', 0, false)).toBeNull() // not on its Seq lane
  })
  it('draws the state', () => {
    const r = { id: 'seq', label: 'Seq', style: 'Acid', seq: SEQ }
    expect(studioPad(r, 0)).toMatchObject({ short: 'Acid', color: 'amber' })
    expect(studioPad(r, 2)).toMatchObject({ short: 'O3−', color: 'amber' })
    expect(studioPad(r, 4)).toMatchObject({ short: 'SEQ', color: 'green' })
    expect(studioPad({ ...r, seq: { ...SEQ, scaleSeq: false } }, 4)).toMatchObject({ short: 'OWN', color: 'amber' })
    expect(studioPad(r, 5).short).toBe('1/16')
    expect(studioPad(r, 7)).toMatchObject({ short: 'UP/DN', color: 'green' })
    expect(studioPad({ ...r, seq: { ...SEQ, octave: 8 } }, 3).color).toBe('redDim') // at the top
    expect(studioPad({ id: 'bass', label: 'Bass', style: null, seq: null }, 2).color).toBe('off')
    expect(studioPad({ id: 'chord', label: 'Chord', style: 'House', transpose: 12 }, 7)).toMatchObject({ short: '+12', color: 'green' })
  })
  it('pages; stepList wraps', () => {
    expect(isLpPage('studio')).toBe(true)
    expect(isLpPage('x')).toBe(false)
    expect(stepList(['a', 'b', 'c'], 'a', -1)).toBe('c')
    expect(stepList(['a', 'b', 'c'], 'c', 1)).toBe('a')
    expect(stepList(['a', 'b'], 'z', 1)).toBe('a')
  })
})

import { seqViewPage } from '@/lib/seq-play-view'
describe('Sequencer View pages', () => {
  it('a page of View steps: the playhead\'s, else the one picked; clamped', () => {
    expect(seqViewPage(32, 8, 27, 0)).toEqual({ page: 3, pages: 4, start: 24, end: 32 })
    expect(seqViewPage(32, 8, null, 1)).toEqual({ page: 1, pages: 4, start: 8, end: 16 })
    expect(seqViewPage(20, 16, null, 5)).toEqual({ page: 1, pages: 2, start: 16, end: 20 })
    expect(seqViewPage(6, 16, 3, 0)).toEqual({ page: 0, pages: 1, start: 0, end: 6 })
  })
})

import { laneScaleSource } from '@/lib/seq-key-mode'
describe('lane Key / Scale priorities', () => {
  it('Chord Prog ON + CP › Seq › Own', () => {
    expect(laneScaleSource('cp', true, true)).toBe('cp')
    expect(laneScaleSource('cp', false, true)).toBe('seq')
    expect(laneScaleSource('cp', false, false)).toBe('own')
    expect(laneScaleSource('own', true, true)).toBe('seq')
    expect(laneScaleSource('key', true, false)).toBe('own')
    expect(laneScaleSource('stay', true, true)).toBe('seq')
  })
})
