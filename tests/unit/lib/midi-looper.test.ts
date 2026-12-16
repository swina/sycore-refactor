import { describe, it, expect } from 'vitest'
import { loopFromPattern, quantizeLoop, normalizePart, quantLabel, presetLabel, partChannel, normalizeParts, barMeter, PARTS, trackLabel, barBeatSix, loopStartOf, freeSteps, buildLoop, eventsInStep, loopPos, loopSummary, normalizeConfig, isLoop,
  syncSteps, syncNext, nextLpBars, normalizeSettings, LP_BARS_COLOR } from '@/lib/midi-looper'

describe('MIDI Looper — loops', () => {
  it('starts on the bar of the first note (a note just ahead of a bar belongs to it)', () => {
    expect(loopStartOf(0)).toBe(0)
    expect(loopStartOf(5.2)).toBe(0)
    expect(loopStartOf(15.3)).toBe(16)   // 0.7 of a sixteenth early: bar 2
    expect(loopStartOf(33)).toBe(32)
  })
  it('free length: whole bars, at least one', () => {
    expect(freeSteps(0, 3)).toBe(16)
    expect(freeSteps(16, 16 + 30)).toBe(32)
    expect(freeSteps(16, 16 + 41)).toBe(48)
  })
  it('builds a loop from its bar: timing kept, the rest cut', () => {
    const loop = buildLoop([
      { s: 16.3, len: 2, pitch: 60, velocity: 90 },
      { s: 30, len: 8, pitch: 64, velocity: 80 },    // past the loop's end: cut
      { s: 31, len: null, pitch: 67, velocity: 70 }, // still held: to the end
      { s: 33, len: 1, pitch: 72, velocity: 70 },    // after the end: left out
    ], [], 16, 16)!
    expect(loop.steps).toBe(16)
    expect(loop.notes.map(n => [n.pitch, +n.s.toFixed(2), +n.len.toFixed(2)])).toEqual([[60, 0.3, 2], [64, 14, 2], [67, 15, 1]])
  })
  it('a note a hair ahead of the bar plays at its start', () => {
    const loop = buildLoop([{ s: 15.8, len: 1, pitch: 60, velocity: 100 }], [], 16, 16)!
    expect(loop.notes[0].s).toBe(0)
  })
  it('no note: no loop', () => {
    expect(buildLoop([], [{ s: 1, value: 127 }], 0, 16)).toBeNull()
  })
  it('sustain: down before the loop starts it down; down at the end lifts it', () => {
    const loop = buildLoop([{ s: 2, len: 1, pitch: 60, velocity: 100 }], [{ s: -1, value: 127 }, { s: 6, value: 0 }, { s: 10, value: 127 }], 0, 16)!
    expect(loop.sustain).toEqual([{ s: 0, value: 127 }, { s: 6, value: 0 }, { s: 10, value: 127 }, { s: 15.95, value: 0 }])
  })
  it('events of a step, with their offset', () => {
    const loop = buildLoop([{ s: 4.25, len: 1, pitch: 60, velocity: 100 }, { s: 5, len: 1, pitch: 62, velocity: 100 }], [{ s: 4.5, value: 127 }], 0, 16)!
    const ev = eventsInStep(loop, 4)
    expect(ev.notes.map(n => [n.pitch, n.off])).toEqual([[60, 0.25]])
    expect(ev.sustain.map(e => e.off)).toEqual([0.5])
  })
  it('loop position, before the origin too', () => {
    expect(loopPos(16, 16, 32)).toBe(0)
    expect(loopPos(50, 16, 32)).toBe(2)
    expect(loopPos(10, 16, 32)).toBe(26)
  })
  it('bar.beat.sixteenth', () => {
    expect(barBeatSix(0)).toBe('1.1.1')
    expect(barBeatSix(21.6)).toBe('2.2.2')
    expect(barBeatSix(63)).toBe('4.4.4')
  })
  it('summary and saved configs', () => {
    expect(loopSummary(null)).toBe('empty')
    expect(loopSummary({ steps: 32, notes: [{ s: 0, len: 1, pitch: 60, velocity: 1 }], sustain: [] })).toBe('2 bars · 1 note')
    expect(normalizeConfig({ mode: 'free', bars: 3, source: { device: 'KB', channel: 20 }, target: { channel: 4 }, thru: false }, 2))
      .toEqual({ name: '', link: '', source: { device: 'KB', channel: -1 }, target: { device: '', channel: 4 } })
    expect(normalizeConfig(null, 3).target.channel).toBe(3)
    expect(normalizeConfig({ name: 'Pad chords — a very long name here' }, 0).name).toBe('Pad chords — a very long')
    expect(trackLabel({ name: '  ' }, 4)).toBe('Track 5')
    expect(trackLabel({ name: 'Bass' }, 0)).toBe('Bass')
    expect(trackLabel({ name: '', link: 'drum' }, 7)).toBe('Drum Machine')
    expect(normalizeConfig({ link: 'drum' }, 7).link).toBe('drum')
    expect(normalizeConfig({ link: 'nope' }, 7).link).toBe('')
    expect(isLoop({ steps: 16, notes: [], sustain: [] })).toBe(true)
    expect(isLoop({ steps: 0, notes: [] })).toBe(false)
  })
  it('parts: older data (one loop per track) becomes part A', () => {
    const loop = { steps: 16, notes: [{ s: 0, len: 1, pitch: 60, velocity: 90 }], sustain: [] }
    const parts = normalizeParts({ config: { mode: 'free', bars: 2 }, loop })
    expect(parts).toHaveLength(PARTS)
    expect(parts[0]).toEqual({ mode: 'free', bars: 2, loop, channel: null, preset: null, pc: true, quant: 0 })
    expect(parts[1]).toEqual({ mode: 'free', bars: 2, loop: null, channel: null, preset: null, pc: true, quant: 0 })
    expect(normalizeParts({ parts: [{ mode: 'beats', bars: 8, loop: null }] })[0].bars).toBe(8)
    expect(normalizeParts(null)[3]).toEqual({ mode: 'beats', bars: 4, loop: null, channel: null, preset: null, pc: true, quant: 0 })
    const kept = normalizeParts({ parts: [{ channel: 5, pc: false, preset: { program: 29, msb: 2, lsb: 0, soundName: 'Strings', bank: null, category: null } }] })[0]
    expect([kept.channel, kept.pc, presetLabel(kept.preset)]).toEqual([5, false, 'Strings · 002:029'])
    expect(partChannel({ channel: null }, { target: { device: '', channel: 3 } })).toBe(3)
    expect(partChannel({ channel: 7 }, { target: { device: '', channel: 3 } })).toBe(7)
  })
  it('bar meter: played bars lit, the bar now blinking, amber on the last', () => {
    const L = (pos: number, steps: number | null) => barMeter(pos, steps).join(' ')
    expect(L(0, 64)).toBe('greenFlash off off off off off off off')
    expect(L(17, 64)).toBe('green greenFlash off off off off off off')
    expect(L(50, 64)).toBe('green green green amberFlash off off off off')
    expect(L(64, 64)).toBe('greenFlash off off off off off off off')   // the loop again: all off
    expect(L(0, 16)).toBe('amberFlash off off off off off off off')
    expect(L(16 * 15, 256)).toBe('green green green green green green green amberFlash')  // 16 bars: 2 per LED
    // 8 bars on 4 LEDs: 2 per LED — bar 6 on the 3rd, bar 7 on the last (amber)
    expect(barMeter(16 * 5, 128, 4).join(' ')).toBe('green green greenFlash off')
    expect(barMeter(16 * 6, 128, 4).join(' ')).toBe('green green green amberFlash')
    expect(L(16 * 8, null)).toBe('greenFlash off off off off off off off')   // Free: the 9th bar starts over
    expect(L(16 * 9, null)).toBe('green greenFlash off off off off off off')
  })
})

describe('looper settings', () => {
  it('sync steps: beat 4, bar 16, 4 bars 64; unknown → bar', () => {
    expect(syncSteps('beat')).toBe(4)
    expect(syncSteps('bar')).toBe(16)
    expect(syncSteps('phrase')).toBe(64)
    expect(syncSteps('x')).toBe(16)
    expect(syncNext('phrase')).toBe('the next 4 bars')
  })
  it('Launchpad bars cycle 4 → 8 → 16 → 4, colours green / amber / red', () => {
    expect(nextLpBars(4)).toBe(8)
    expect(nextLpBars(8)).toBe(16)
    expect(nextLpBars(16)).toBe(4)
    expect(nextLpBars(3)).toBe(8)
    expect([LP_BARS_COLOR[4], LP_BARS_COLOR[8], LP_BARS_COLOR[16]]).toEqual(['green', 'amber', 'red'])
  })
  it('normalizeSettings: defaults for missing / bad values', () => {
    expect(normalizeSettings(null)).toEqual({ sync: 'bar', lpBars: 4 })
    expect(normalizeSettings({ sync: 'beat', lpBars: 16 })).toEqual({ sync: 'beat', lpBars: 16 })
    expect(normalizeSettings({ sync: 'nope', lpBars: 5 })).toEqual({ sync: 'bar', lpBars: 4 })
  })
})

describe('looper quantize on playback', () => {
  const loop = { steps: 16, notes: [{ s: 0.3, len: 0.9, pitch: 60, velocity: 100 }, { s: 3.6, len: 2, pitch: 62, velocity: 90 }, { s: 15.7, len: 1, pitch: 64, velocity: 80 }], sustain: [{ s: 4.4, value: 127 }, { s: 15.95, value: 0 }] }
  it('moves notes to the nearest 1/16, wraps the end to the start, keeps lengths', () => {
    const q = quantizeLoop(loop, 1)
    expect(q.notes.map(n => [n.s, n.pitch, n.len])).toEqual([[0, 60, 0.9], [0, 64, 1], [4, 62, 2]])
    expect(q.sustain).toEqual([{ s: 4, value: 127 }, { s: 15.95, value: 0 }])
    expect(loop.notes[0].s).toBe(0.3)   // the recording is not changed
  })
  it('1/8 and off', () => {
    expect(quantizeLoop(loop, 2).notes.map(n => n.s)).toEqual([0, 0, 4])
    expect(quantizeLoop(loop, 0)).toBe(loop)
  })
  it('a part: off by default, 1/16 kept, other values dropped', () => {
    expect(normalizePart({}).quant).toBe(0)
    expect(normalizePart({ quant: 1 }).quant).toBe(1)
    expect(normalizePart({ quant: 3 }).quant).toBe(0)
    expect(quantLabel(1)).toBe('1/16')
    expect(quantLabel(0)).toBe('off')
  })
})

describe('loopFromPattern (a Sequencer lane copied into a part)', () => {
  const step = (o: any = {}) => ({ active: true, notes: [60], gate: 50, velocity: 100, ...o })
  it('16 steps of 1/16: one bar, notes at their step, gate as length, accent and shift', () => {
    const steps = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? step({ accent: i === 4 }) : { active: false, notes: [] }))
    const l = loopFromPattern(steps, 1, 12)!
    expect(l.steps).toBe(16)
    expect(l.notes.map(n => n.s)).toEqual([0, 4, 8, 12])
    expect(l.notes[0]).toEqual({ s: 0, len: 0.5, pitch: 72, velocity: 100 })
    expect(l.notes[1].velocity).toBe(114) // floor(100 × 1.15), as the Sequencer plays it
  })
  it('ties lengthen; chords give a note per pitch', () => {
    const l = loopFromPattern([step({ tieSteps: 2, gate: 100, notes: [60, 64] }), ...Array(15).fill({ active: false })], 1)!
    expect(l.notes).toHaveLength(2)
    expect(l.notes[0].len).toBe(3)
  })
  it('a pattern not on a bar line is repeated until it is (12 steps → 3 bars)', () => {
    const l = loopFromPattern(Array.from({ length: 12 }, () => step()), 1)!
    expect(l.steps).toBe(48)
    expect(l.notes).toHaveLength(48) // the 12 steps 4 times
  })
  it('1/8 steps: 2 sixteenths each; no note → null', () => {
    expect(loopFromPattern(Array.from({ length: 8 }, () => step()), 2)!.notes.map(n => n.s)).toEqual([0, 2, 4, 6, 8, 10, 12, 14])
    expect(loopFromPattern([{ active: false }], 1)).toBeNull()
  })
})

describe('Looper part in the Piano Roll', () => {
  it('loopToEditNotes / editNotesToLoop round-trip, pedal kept', async () => {
    const { loopToEditNotes, editNotesToLoop } = await import('@/lib/midi-looper')
    const loop = { steps: 32, notes: [{ s: 4, len: 2, pitch: 64, velocity: 90 }, { s: 0, len: 1, pitch: 60, velocity: 100 }], sustain: [{ s: 0, value: 127 }, { s: 31.95, value: 0 }] }
    const ed = loopToEditNotes(loop, 125, 3)
    expect(ed[0]).toEqual({ pitch: 60, velocity: 100, channel: 3, startTime: 0, duration: 125 })
    const back = editNotesToLoop(ed, 125, 32, loop.sustain)
    expect(back).toEqual({ steps: 32, notes: [{ s: 0, len: 1, pitch: 60, velocity: 100 }, { s: 4, len: 2, pitch: 64, velocity: 90 }], sustain: loop.sustain })
  })
  it('a note past the end adds whole bars; before the 1 goes on it; none: null', async () => {
    const { editNotesToLoop } = await import('@/lib/midi-looper')
    const l = editNotesToLoop([{ pitch: 60, velocity: 100, channel: 1, startTime: 17 * 100, duration: 100 }, { pitch: 62, velocity: 100, channel: 1, startTime: -50, duration: 100 }], 100, 16)
    expect(l.steps).toBe(32)
    expect(l.notes[0].s).toBe(0)
    expect(editNotesToLoop([], 100, 16)).toBeNull()
  })
})
