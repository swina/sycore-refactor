import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { midiService } from '@/core/midi/midi-service'
import { useMidiStore } from '@/stores/useMidiStore'
import { useChordRootStore } from '@/stores/useChordRootStore'
import { useChordRootEngine } from '@/core/engines/chord-root'
import { chordRoot, bassNote, SETTLE_MS } from '@/lib/chord-root'
import { MidiSource } from '@/types/midi'

describe('chord-root lib', () => {
  it('Cm → C, any inversion; G7 → G', () => {
    expect(chordRoot([60, 63, 67])).toEqual({ chord: 'Cm', rootPc: 0 })
    expect(chordRoot([55, 60, 63])).toEqual({ chord: 'Cm', rootPc: 0 })
    expect(chordRoot([55, 59, 62, 65])).toEqual({ chord: 'G7', rootPc: 7 })
  })
  it('not a chord: the lowest note', () => {
    expect(chordRoot([64])).toEqual({ chord: null, rootPc: 4 })
    expect(chordRoot([62, 69])).toEqual({ chord: null, rootPc: 2 })
    expect(chordRoot([])).toBeNull()
  })
  it('the bass at an octave (C2 = 36)', () => {
    expect(bassNote(0, 2)).toBe(36)
    expect(bassNote(7, 1)).toBe(31)
  })
})

let noteCb: any
function setup() {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  vi.spyOn(midiService, 'addNoteListener').mockImplementation((cb: any) => { noteCb = cb; return () => {} })
  vi.spyOn(midiService, 'getInputs').mockReturnValue([{ id: 'in1', name: 'Ctrl' }] as any)
  const midiStore = useMidiStore()
  vi.spyOn(midiStore, 'addAppNoteListener').mockReturnValue(() => {})
  vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true)
  vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true)
  const sent: any[] = []
  vi.spyOn(midiStore, 'sendNoteOn').mockImplementation(((n: number, v: number, ch: number, src: string) => { sent.push(['on', n, v, ch, src]) }) as any)
  vi.spyOn(midiStore, 'sendNoteOff').mockImplementation(((n: number, _v: number, ch: number) => { sent.push(['off', n, ch]) }) as any)
  const engine = useChordRootEngine()
  return { engine, sent, store: useChordRootStore() }
}
const chord = (notes: number[], vel = 90, ch = 0) => notes.forEach(n => noteCb('on', n, vel, ch, 'in1'))
const release = (notes: number[]) => notes.forEach(n => noteCb('off', n, 0, 0, 'in1'))

describe('Chord Root engine', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { useChordRootEngine().dispose(); vi.useRealTimers(); vi.restoreAllMocks() })

  it('a chord → its root as one bass note, once it settles', () => {
    const { sent, store } = setup()
    chord([67, 63, 60])                       // strummed from the top: G alone first
    vi.advanceTimersByTime(SETTLE_MS)
    expect(sent).toEqual([['on', 36, 90, 1, MidiSource.CHORD_ROOT]])
    expect(store.chord).toBe('Cm')
    release([60, 63, 67]); vi.advanceTimersByTime(SETTLE_MS)
    expect(sent.at(-1)).toEqual(['off', 36, 1])
  })
  it('a new root: the old bass off, the new one on; same root kept', () => {
    const { sent } = setup()
    chord([60, 64, 67]); vi.advanceTimersByTime(SETTLE_MS)
    noteCb('on', 72, 90, 0, 'in1'); vi.advanceTimersByTime(SETTLE_MS)    // C + C: still C
    release([60, 64, 67, 72])
    chord([65, 69, 72]); vi.advanceTimersByTime(SETTLE_MS)               // legato to F before the release settled
    expect(sent).toEqual([['on', 36, 90, 1, MidiSource.CHORD_ROOT], ['off', 36, 1], ['on', 41, 90, 1, MidiSource.CHORD_ROOT]])
  })
  it('Hold: the bass sounds on after the release, until the next chord', () => {
    const { sent, store } = setup()
    store.update({ hold: true })
    chord([57, 60, 64]); vi.advanceTimersByTime(SETTLE_MS)
    release([57, 60, 64]); vi.advanceTimersByTime(SETTLE_MS)
    expect(sent).toEqual([['on', 45, 90, 1, MidiSource.CHORD_ROOT]])
    chord([57, 60, 64], 70); vi.advanceTimersByTime(SETTLE_MS)          // same chord again: retriggered
    expect(sent.slice(1)).toEqual([['off', 45, 1], ['on', 45, 70, 1, MidiSource.CHORD_ROOT]])
  })
  it('Off: shows the chord, sends nothing', () => {
    const { sent, store } = setup()
    store.update({ on: false })
    chord([62, 65, 69]); vi.advanceTimersByTime(SETTLE_MS)
    expect(sent).toEqual([])
    expect(store.chord).toBe('Dm')
  })
})

describe('chordRootInFlow', () => {
  it('in MIDI Flow when cabled in, out, or into another app', async () => {
    const { chordRootInFlow } = await import('@/lib/chord-root')
    expect(chordRootInFlow({}, {})).toBe(false)
    expect(chordRootInFlow({ CHORD_ROOT: ['Bass'] }, {})).toBe(true)
    expect(chordRootInFlow({}, { Keys: [{ app: 'CHORD_ROOT' }] })).toBe(true)
    expect(chordRootInFlow({ CHORD_ROOT: [] }, { Keys: [{ app: 'ARP' }] })).toBe(false)
  })
})
