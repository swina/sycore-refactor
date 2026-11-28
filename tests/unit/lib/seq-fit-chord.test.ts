import { describe, it, expect } from 'vitest'
import { chordPcs, fitToChord, seqFitOf } from '@/lib/seq-gen/harmony'

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const DORIAN = [0, 2, 3, 5, 7, 9, 10]

describe('chordPcs', () => {
  it('pitch classes of any voicing, sorted, no repeats', () => {
    expect(chordPcs([65, 69, 72, 41])).toEqual([0, 5, 9]) // F major with its bass
    expect(chordPcs([])).toEqual([])
    expect(chordPcs(null)).toEqual([])
  })
})

describe('fitToChord', () => {
  const F = chordPcs([65, 69, 72]) // F A C
  it('a chord tone stays', () => {
    expect(fitToChord(69, F, true, 9, DORIAN)).toBe(69)
    expect(fitToChord(72, F, false, 9, DORIAN)).toBe(72)
  })
  it('strong step: the nearest chord tone (the lower on a tie)', () => {
    expect(fitToChord(67, F, true, 9, DORIAN)).toBe(65) // G between F and A → F
    expect(fitToChord(71, F, true, 9, DORIAN)).toBe(72) // B → C
  })
  it('weak step: a b9 against a chord tone moves down onto it — the borrowed F in A Dorian (F#)', () => {
    expect(fitToChord(66, F, false, 9, DORIAN)).toBe(65)
  })
  it('weak step: a scale tone that does not clash stays; outside the scale → a chord tone', () => {
    expect(fitToChord(67, F, false, 9, DORIAN)).toBe(67) // G: in A Dorian, a step from F and A
    expect(fitToChord(63, F, false, 0, MAJOR)).toBe(65) // Eb in C major: out of the scale → F
  })
  it('no chord: the note as it is', () => {
    expect(fitToChord(66, [], true, 9, DORIAN)).toBe(66)
  })
})

describe('seqFitOf', () => {
  it('chord or scale', () => {
    expect(seqFitOf('chord')).toBe('chord')
    expect(seqFitOf('x')).toBe('scale')
  })
})

import { chordScale, alignShift } from '@/lib/seq-gen/harmony'

describe('chordScale', () => {
  it('a borrowed chord bends the scale: Bb in C major → Mixolydian, D → Lydian, Eb → minor 3rd', () => {
    expect(chordScale(MAJOR, 0, [2, 5, 10])).toEqual([0, 2, 4, 5, 7, 9, 10])
    expect(chordScale(MAJOR, 0, [2, 6, 9])).toEqual([0, 2, 4, 6, 7, 9, 11])
    expect(chordScale(MAJOR, 0, [3, 7, 10])).toEqual([0, 2, 3, 5, 7, 9, 10])
  })
  it('a chord in the scale: as it is', () => {
    expect(chordScale(MAJOR, 0, [2, 5, 9])).toEqual(MAJOR)
  })
})

describe('fitToChord over a borrowed chord', () => {
  it('weak step: F over a D chord in C major (in C major, not with F#) → a chord tone', () => {
    const D = chordPcs([62, 66, 69]) // D F# A
    expect(fitToChord(65, D, false, 0, MAJOR)).toBe(66)
    expect(fitToChord(64, D, false, 0, MAJOR)).toBe(64) // E: in C Lydian, kept
  })
  it('weak step: E over Bb in C major stays (C Mixolydian has it)', () => {
    expect(fitToChord(64, chordPcs([70, 74, 77]), false, 0, MAJOR)).toBe(64)
  })
})

describe('alignShift', () => {
  const Am = [57, 60, 64, 67, 69, 72] // A C E G — A minor
  it('the relative key stays put (A minor on C major: 0, not +3 onto C minor)', () => {
    expect(alignShift(Am, 9, 0, MAJOR)).toBe(0)
  })
  it('another key: the nearest way tonic to tonic when it keeps the notes in the scale', () => {
    expect(alignShift([60, 62, 64, 65, 67], 0, 2, [0, 2, 4, 5, 7, 9, 11])).toBe(2) // C major → D major
  })
  it('no notes: tonic to tonic', () => {
    expect(alignShift([], 9, 0, MAJOR)).toBe(3)
  })
})
