import { describe, it, expect } from 'vitest'
import { notesInBox, snapDelta, clampMove, moveNotes, removeNotes } from '@/lib/piano-roll-select'

const n = (pitch: number, startTime: number, duration = 100) => ({ pitch, startTime, duration, velocity: 100 })
const notes = [n(60, 0), n(64, 250), n(67, 500), n(72, 1000, 10)]

describe('piano roll: several notes', () => {
  it('a box takes the notes it touches, drawn either way', () => {
    expect(notesInBox(notes, { t0: 50, t1: 600, p0: 60, p1: 67 })).toEqual([0, 1, 2])
    expect(notesInBox(notes, { t0: 600, t1: 50, p0: 67, p1: 64 })).toEqual([1, 2])
    expect(notesInBox(notes, { t0: 1040, t1: 1100, p0: 70, p1: 75 })).toEqual([3])   // a short note is 50 ms wide
  })
  it('the step snaps to the grid, the group keeps its spacing', () => {
    expect(snapDelta(140, 125)).toBe(125)
    expect(snapDelta(40, 125)).toBe(0)
    expect(snapDelta(40, 0)).toBe(40)
    const moved = moveNotes(notes, [0, 2], 125, 2)
    expect(moved.map(x => [x.pitch, x.startTime])).toEqual([[62, 125], [64, 250], [69, 625], [72, 1000]])
    expect(moved[1]).toBe(notes[1])
  })
  it('the group stops at the edges instead of squashing', () => {
    expect(clampMove(notes, [0, 3], -500, 100, 0)).toEqual({ dMs: 0, dPitch: 55 })
    expect(clampMove(notes, [1, 2], -100, -70, 0)).toEqual({ dMs: -100, dPitch: -64 })
    expect(clampMove(notes, [], 10, 1, 0)).toEqual({ dMs: 0, dPitch: 0 })
  })
  it('removes the selected', () => {
    expect(removeNotes(notes, new Set([1, 3])).map(x => x.pitch)).toEqual([60, 67])
  })
})
