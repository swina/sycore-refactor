import { describe, it, expect } from 'vitest'
import {
  splitTargets, wheelChannels, allSplitChannels, sanitizeKeyboardSplitState, defaultKeyboardSplitState,
  makeSplit, SplitNoteTracker, splitNoteName, MAX_SPLITS,
} from '@/lib/keyboard-split'

const S = (id: string, low: number, high: number, channel: number | number[], extra = {}) => ({ id, low, high, channels: Array.isArray(channel) ? channel : [channel], transpose: 0, on: true, ...extra })

describe('keyboard-split', () => {
  it('a note goes to the splits holding it, on their channel (0-based), transposed; overlaps layer', () => {
    const splits = [S('a', 0, 59, 1), S('b', 60, 127, 2, { transpose: 12 }), S('c', 55, 64, 3)]
    expect(splitTargets(splits, 40)).toEqual([{ channel: 0, note: 40 }])
    expect(splitTargets(splits, 62)).toEqual([{ channel: 1, note: 74 }, { channel: 2, note: 62 }])
    expect(splitTargets(splits, 57)).toEqual([{ channel: 0, note: 57 }, { channel: 2, note: 57 }])
  })
  it('a split off plays nothing; a transpose out of 0–127 drops the note', () => {
    expect(splitTargets([S('a', 0, 127, 1, { on: false })], 60)).toEqual([])
    expect(splitTargets([S('a', 0, 127, 1, { transpose: 12 })], 120)).toEqual([])
  })
  it('wheels go to their split only; the other CCs to every split channel once', () => {
    const st = { splits: [S('a', 0, 59, 1), S('b', 60, 127, 5), S('c', 0, 127, 5)], pitchSplit: 'a', modSplit: 'b' }
    expect(wheelChannels(st, 'pitch')).toEqual([0])
    expect(wheelChannels(st, 'mod')).toEqual([4])
    expect(wheelChannels({ ...st, modSplit: null }, 'mod')).toEqual([])
    expect(allSplitChannels(st.splits)).toEqual([0, 4])
  })
  it('sanitizes saved state: ranges ordered, channels clamped, wheel ids checked, max splits', () => {
    const st = sanitizeKeyboardSplitState({ splits: [{ id: 'x', low: 80, high: 20, channel: 40, transpose: 99 }], pitchSplit: 'x', modSplit: 'gone' })
    expect(st.splits[0]).toMatchObject({ low: 20, high: 80, channels: [16], transpose: 48, on: true })
    expect(st.pitchSplit).toBe('x')
    expect(st.modSplit).toBeNull()
    expect(sanitizeKeyboardSplitState(null)).toEqual(defaultKeyboardSplitState())
    expect(sanitizeKeyboardSplitState({ splits: Array.from({ length: 12 }, (_, i) => S('s' + i, 0, 127, 1)) }).splits).toHaveLength(MAX_SPLITS)
  })
  it('a split on several channels plays each; its wheels too; an old single channel is read as one', () => {
    const splits = [S('a', 0, 127, [3, 1, 3])]
    const st = sanitizeKeyboardSplitState({ splits, pitchSplit: 'a', modSplit: null })
    expect(st.splits[0].channels).toEqual([1, 3])
    expect(splitTargets(st.splits, 60)).toEqual([{ channel: 0, note: 60 }, { channel: 2, note: 60 }])
    expect(wheelChannels(st, 'pitch')).toEqual([0, 2])
    expect(sanitizeKeyboardSplitState({ splits: [{ id: 'x', low: 0, high: 127, channel: 5 }] }).splits[0].channels).toEqual([5])
    expect(sanitizeKeyboardSplitState({ splits: [{ id: 'x', channels: [] }] }).splits[0].channels).toEqual([1])
  })
  it('a new split takes the next free channel', () => {
    expect(makeSplit([S('a', 0, 59, 1), S('b', 60, 127, 2)]).channels).toEqual([3])
  })
  it('the tracker releases what the note-on sent', () => {
    const t = new SplitNoteTracker()
    t.on(0, 60, [{ channel: 1, note: 72 }])
    expect(t.off(0, 60)).toEqual([{ channel: 1, note: 72 }])
    expect(t.off(0, 60)).toEqual([])
    t.on(0, 61, [{ channel: 0, note: 61 }])
    expect(t.drain()).toEqual([{ channel: 0, note: 61 }])
    expect(t.size).toBe(0)
  })
  it('note names: C4 = 60', () => { expect(splitNoteName(60)).toBe('C4'); expect(splitNoteName(0)).toBe('C-1') })
})

describe('split Latch', async () => {
  const { SplitLatch, splitLatchParam, parseSplitLatchParam, sanitizeSplit } = await import('@/lib/keyboard-split')
  it('MIDI Learn name round-trip, per instance', () => {
    expect(parseSplitLatchParam(splitLatchParam('KEYBOARD_SPLIT:2', 's1'))).toEqual({ key: 'KEYBOARD_SPLIT:2', id: 's1' })
    expect(parseSplitLatchParam('note_latch_enabled')).toBeNull()
  })
  it('a key played again: its old notes off first', () => {
    const l = new SplitLatch()
    l.on(60, [{ channel: 1, note: 60 }], 4, 'fifo')
    expect(l.on(60, [{ channel: 1, note: 60 }], 4, 'fifo')).toEqual({ off: [{ channel: 1, note: 60 }], send: true })
    expect(l.size).toBe(1)
    expect(l.release()).toEqual([{ channel: 1, note: 60 }])
  })
  it('old saves: latch off, Max 8, FIFO', () => {
    expect(sanitizeSplit({ low: 0, high: 10, channels: [1] }, 0)).toMatchObject({ latch: false, latchMax: 8, latchMode: 'fifo' })
  })
})
