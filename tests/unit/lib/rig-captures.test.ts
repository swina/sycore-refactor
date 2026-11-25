import { describe, it, expect } from 'vitest'
import { buildClip, clipEventsAt, targetSlot, clipSummary, type RecordedNote } from '@/lib/rig-captures'

const n = (s: number, pitch: number, len = 2, velocity = 100, channel = 1): RecordedNote => ({ s, pitch, len, velocity, channel })

describe('rig captures: buildClip', () => {
  it('from the bar line of the first note, quantized to 1/16, stop rounded to a bar', () => {
    // first note on bar 3 (song sixteenth 32.3), stop just after bar 5's line
    const clip = buildClip([n(32.3, 60), n(35.6, 64), n(47.9, 67)], 64.4)!
    expect(clip.steps).toBe(32) // 2 bars
    expect(clip.notes.map(x => [x.step, x.pitch])).toEqual([[0, 60], [4, 64], [16, 67]])
  })
  it('a first note just ahead of the bar line belongs to that bar', () => {
    const clip = buildClip([n(15.4, 60)], 31.8)!
    expect(clip.steps).toBe(16)
    expect(clip.notes[0].step).toBe(0) // 15.4 − 16 → −0.6 → clamped to 0
  })
  it('stopped early: at least one bar; notes after the loop dropped', () => {
    expect(buildClip([n(3, 60)], 5)!.steps).toBe(16)
    const clip = buildClip([n(0, 60), n(20, 62)], 14)!
    expect(clip.notes.map(x => x.pitch)).toEqual([60])
  })
  it('the same pitch on a step from several channels: once, the loudest', () => {
    const clip = buildClip([n(0, 69, 2, 100, 4), n(0.1, 69, 2, 110, 5), n(0, 69, 2, 90, 6), n(0, 64, 2, 100, 4)], 16)!
    expect(clip.notes.map(x => [x.pitch, x.velocity])).toEqual([[64, 100], [69, 110]])
  })
  it('no notes: no clip', () => {
    expect(buildClip([], 16)).toBeNull()
  })
  it('events per step', () => {
    const clip = buildClip([n(0, 60), n(0.1, 64), n(4, 67)], 16)!
    expect(clipEventsAt(clip, 0).map(x => x.pitch)).toEqual([60, 64])
    expect(clipEventsAt(clip, 1)).toEqual([])
    expect(clipSummary(clip)).toBe('1 bar · 3 notes')
  })
})

describe('rig captures: target slot', () => {
  it('the slot picked, else the first empty, null when full', () => {
    const c = { steps: 16, notes: [] }
    expect(targetSlot([c, null, null], 2)).toBe(2)
    expect(targetSlot([c, null, null], null)).toBe(1)
    expect(targetSlot([c, c], null)).toBeNull()
  })
})

describe('rig captures: the Piano Roll round trip', () => {
  it('buildClip keeps the notes as played (from the bar line, unquantized)', async () => {
    const clip = buildClip([n(32.3, 60), n(35.6, 64)], 48)!
    expect(clip.src!.map(x => [Number(x.s.toFixed(1)), x.pitch])).toEqual([[0.3, 60], [3.6, 64]])
  })
  it('opens the notes as played in ms from the clip\'s 1, and saves them back on 1/16', async () => {
    const { clipToEditNotes, editNotesToClip } = await import('@/lib/rig-captures')
    const clip = buildClip([n(32.3, 60, 2), n(35.6, 64, 1)], 64)!
    const ed = clipToEditNotes(clip, 125, 0)
    expect(ed.map(x => [Math.round(x.startTime), x.duration, x.pitch])).toEqual([[37, 250, 60], [450, 125, 64]])
    const back = editNotesToClip(ed, 125, 0, clip.steps)!
    expect(back.steps).toBe(32)
    expect(back.notes.map(x => [x.step, x.pitch])).toEqual([[0, 60], [4, 64]])
  })
  it('an old clip without src opens its quantized notes; a note past the end adds whole bars; none: null', async () => {
    const { clipToEditNotes, editNotesToClip } = await import('@/lib/rig-captures')
    const ed = clipToEditNotes({ steps: 16, notes: [{ step: 2, len: 1, pitch: 60, velocity: 90, channel: 1 }] }, 100, 0)
    expect(ed).toEqual([{ pitch: 60, velocity: 90, channel: 1, startTime: 200, duration: 100 }])
    const longer = editNotesToClip([...ed, { pitch: 62, velocity: 90, channel: 1, startTime: 2000, duration: 100 }], 100, 0, 16)!
    expect(longer.steps).toBe(32)
    expect(editNotesToClip([], 100, 0, 16)).toBeNull()
  })
  it('quantize: note-ons on the grid; with ends, the lengths too (at least one step)', async () => {
    const { quantizeEditNotes } = await import('@/lib/rig-captures')
    const notes = [{ startTime: 130, duration: 40 }, { startTime: 260, duration: 330 }]
    expect(quantizeEditNotes(notes, 200, 0).map(x => x.startTime)).toEqual([200, 200])
    expect(quantizeEditNotes(notes, 200, 0, true)).toEqual([{ startTime: 200, duration: 200 }, { startTime: 200, duration: 400 }])
  })
})
