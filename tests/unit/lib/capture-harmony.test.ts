import { describe, it, expect } from 'vitest'
import { harmonyOf, toggleHarmonyLane, soundingAt, onCaptureHarmony, emitCaptureHarmony } from '@/lib/capture-harmony'
import { clipFollows } from '@/lib/rig-captures'

describe('capture-harmony', () => {
  it('harmonyOf: known lanes, once, in order', () => {
    expect(harmonyOf(null)).toEqual([])
    expect(harmonyOf({ harmony: ['arp', 'x', 'seq', 'arp'] })).toEqual(['seq', 'arp'])
  })
  it('toggleHarmonyLane: on / off, any together', () => {
    expect(toggleHarmonyLane([], 'bass')).toEqual(['bass'])
    expect(toggleHarmonyLane(['bass'], 'seq')).toEqual(['seq', 'bass'])
    expect(toggleHarmonyLane(['seq', 'bass', 'arp'], 'bass')).toEqual(['seq', 'arp'])
  })
  it('soundingAt: the notes from their step to their end, lowest first', () => {
    const notes = [{ step: 0, len: 4, pitch: 64 }, { step: 0, len: 8, pitch: 60 }, { step: 4, len: 0.5, pitch: 67 }]
    expect(soundingAt(notes, 0)).toEqual([60, 64])
    expect(soundingAt(notes, 4)).toEqual([60, 67]) // a short note: its step at least
    expect(soundingAt(notes, 8)).toEqual([])
  })
  it('the bus: a target to its Sequencer lane', () => {
    const got: any[] = []
    const off = onCaptureHarmony((lane, notes, at) => got.push([lane, notes, at]))
    emitCaptureHarmony('seq', [60], 5)
    off()
    emitCaptureHarmony('arp', null)
    expect(got).toEqual([['main', [60], 5]])
  })
  it('a clip with Harmony targets plays as recorded (no Follow)', () => {
    const clip = { steps: 16, notes: [{ step: 0, len: 1, pitch: 60, velocity: 100, channel: 1 }] }
    expect(clipFollows(clip)).toBe(true)
    expect(clipFollows({ ...clip, harmony: ['seq'] })).toBe(false)
  })
})
