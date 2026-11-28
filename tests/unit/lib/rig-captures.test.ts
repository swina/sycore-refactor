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

import { detectClipKey, followPitch, followOfHeld, clipFollows } from '@/lib/rig-captures'
describe('rig captures: Follow', () => {
  const note = (step: number, pitch: number, len = 2, channel = 1) => ({ step, pitch, len, velocity: 100, channel })
  it('the key of a clip: the lowest note on its first step, Major or Minor by its notes', () => {
    expect(detectClipKey({ notes: [note(0, 57), note(0, 60), note(0, 64), note(4, 62)] })).toEqual({ root: 9, scale: 'Minor' })
    expect(detectClipKey({ notes: [note(0, 60), note(4, 64), note(8, 67)] })).toEqual({ root: 0, scale: 'Major' })
    expect(detectClipKey({ notes: [] })).toBeNull()
  })
  it('moved by degree in its key, then fitted to the chord when known', () => {
    const c = { root: 0, scale: 'Major' }
    expect([60, 64, 67].map(p => followPitch(p, c, { rootPc: 9, pcs: null }, true))).toEqual([57, 60, 64]) // Am: 2 degrees down
    expect(followPitch(65, c, { rootPc: 2, pcs: [2, 6, 9] }, true)).toBe(66) // F on D major: F#
  })
  it('a keyboard chord: the lowest note the root, its notes from three up; a drum clip does not follow', () => {
    expect(followOfHeld([62, 57])).toEqual({ rootPc: 9, pcs: null })
    expect(followOfHeld([57, 60, 64])).toEqual({ rootPc: 9, pcs: [0, 4, 9] })
    expect(clipFollows({ steps: 16, notes: [note(0, 36, 1, 10)] })).toBe(false)
    expect(clipFollows({ steps: 16, notes: [note(0, 36, 1, 10)], follow: true })).toBe(true)
  })
})

import { clipsToMidi } from '@/lib/rig-captures'
import { parseMidiFile } from '@/lib/midi-file'
import { parseMidi } from 'midi-file'
describe('rig captures: MIDI export', () => {
  it('one track per pad with a clip, notes on their 1/16 (120 ticks), the tempo kept', () => {
    const c = (pitch: number) => ({ steps: 32, notes: [{ step: 0, len: 2, pitch, velocity: 90, channel: 1 }, { step: 4, len: 1, pitch: pitch + 2, velocity: 80, channel: 1 }] })
    const bytes = clipsToMidi([c(60), null, c(48)], 100)!
    const f = parseMidiFile(bytes)
    expect(Math.round(f.bpm)).toBe(100)
    expect(f.tracks.filter((t: any) => t.notes.length).map((t: any) => t.name)).toEqual(['C1', 'C3'])
    // the raw events: on / off ticks, and each track as long as its loop (2 bars = 3840)
    const raw = parseMidi(bytes).tracks.slice(1).map(evs => {
      let t = 0
      return evs.map((e: any) => { t += e.deltaTime; return [t, e.type, e.noteNumber] })
    })
    expect(raw[0].filter(e => e[1] === 'noteOn' || e[1] === 'noteOff')).toEqual([[0, 'noteOn', 60], [240, 'noteOff', 60], [480, 'noteOn', 62], [600, 'noteOff', 62]])
    expect(raw[0].at(-1)).toEqual([3840, 'endOfTrack', undefined])
    expect(raw[1][1][2]).toBe(48)
    expect(clipsToMidi([null, null], 120)).toBeNull()
  })
})
