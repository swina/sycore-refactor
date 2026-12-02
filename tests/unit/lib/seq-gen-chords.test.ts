import { describe, it, expect } from 'vitest'
import { chordNotes, regionLength, chordSteps } from '@/lib/seq-gen/chords'
import { seededRng } from '@/lib/seq-gen/rhythm'

const MAJOR = [0, 2, 4, 5, 7, 9, 11]

describe('chordNotes', () => {
  it('triads and 7ths on the scale', () => {
    expect(chordNotes(0, MAJOR, 0, 3, 3)).toEqual([48, 52, 55]) // C E G
    expect(chordNotes(4, MAJOR, 0, 3, 4)).toEqual([55, 59, 62, 65]) // G B D F
    expect(chordNotes(1, MAJOR, 0, 3, 1)).toEqual([50])
  })
})

describe('regionLength', () => {
  it('the pattern split by the progression, at least a beat', () => {
    expect(regionLength(16, 4)).toBe(4)
    expect(regionLength(32, 4)).toBe(8)
    expect(regionLength(16, 8)).toBe(4)
  })
})

describe('chordSteps', () => {
  const base = { steps: 16, progression: [0, 3, 4, 0], keyPc: 0, scale: MAJOR, octave: 3, noteOctave: 4, voices: 3 }

  it('only the onsets play: Density is how many', () => {
    const onsets = new Set([0, 8])
    const m = chordSteps({ ...base, onsets, alt: false })
    expect([...m.keys()]).toEqual([0, 8])
    expect(m.get(0)!.notes).toEqual([48, 52, 55]) // I
    expect(m.get(8)!.notes).toEqual([55, 59, 62]) // V (region 3 of 4)
  })

  it('an onset plays the chord of its region', () => {
    const m = chordSteps({ ...base, onsets: new Set([0, 2, 4, 6]), alt: false })
    expect(m.get(2)!.notes).toEqual(m.get(0)!.notes)
    expect(m.get(4)!.notes).toEqual([53, 57, 60]) // IV
    expect(m.get(4)!.change).toBe(true)
    expect(m.get(6)!.change).toBe(false)
  })

  it('Alt: chord, note, chord… in each region; the notes are chord tones', () => {
    const m = chordSteps({ ...base, onsets: new Set([0, 1, 2, 4, 5]), alt: true, rng: seededRng(1) })
    expect(m.get(0)!.chord).toBe(true)
    expect(m.get(1)!.chord).toBe(false)
    expect(m.get(1)!.notes).toHaveLength(1)
    expect([60, 64, 67]).toContain(m.get(1)!.notes[0])
    expect(m.get(2)!.chord).toBe(true)
    expect(m.get(4)!.chord).toBe(true) // a new region starts on a chord
    expect([65, 69, 72]).toContain(m.get(5)!.notes[0]) // IV's tones
  })

  it('no onsets, no steps', () => {
    expect(chordSteps({ ...base, onsets: new Set(), alt: true }).size).toBe(0)
  })
})
