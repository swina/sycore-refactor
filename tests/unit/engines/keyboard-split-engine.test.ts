import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { midiService } from '@/core/midi/midi-service'
import { useMidiStore } from '@/stores/useMidiStore'
import { useKeyboardSplitStore } from '@/stores/useKeyboardSplitStore'
import { useKeyboardSplitEngine } from '@/core/engines/keyboard-split'
import { MidiSource } from '@/types/midi'

let noteCb: any, ccCb: any, pbCb: any
function setup(routed = true) {
  setActivePinia(createPinia())
  vi.spyOn(midiService, 'addNoteListener').mockImplementation((cb: any) => { noteCb = cb; return () => {} })
  vi.spyOn(midiService, 'addCCListener').mockImplementation((cb: any) => { ccCb = cb; return () => {} })
  vi.spyOn(midiService, 'addPitchBendListener').mockImplementation((cb: any) => { pbCb = cb; return () => {} })
  vi.spyOn(midiService, 'getInputs').mockReturnValue([{ id: 'in1', name: 'Ctrl' }] as any)
  const midiStore = useMidiStore()
  vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(routed)
  vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(routed)
  const sent: any[] = []
  vi.spyOn(midiStore, 'sendNoteOn').mockImplementation(((n: number, v: number, ch: number, src: string, _s: any, _a: any, o: any) => { sent.push(['on', n, ch, src, o]) }) as any)
  vi.spyOn(midiStore, 'sendNoteOff').mockImplementation(((n: number, _v: number, ch: number) => { sent.push(['off', n, ch]) }) as any)
  vi.spyOn(midiService, 'sendCC').mockImplementation(((cc: number, val: number, ch: number) => { sent.push(['cc', cc, val, ch]) }) as any)
  vi.spyOn(midiService, 'sendPitchBend').mockImplementation(((val: number, ch: number) => { sent.push(['pb', val, ch]) }) as any)
  const engine = useKeyboardSplitEngine()
  return { engine, sent, store: useKeyboardSplitStore() }
}

describe('Keyboard Split engine', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { useKeyboardSplitEngine().dispose(); vi.restoreAllMocks() })

  it('splits the controller: low notes on CH 1, high on CH 2, on exactly that channel', () => {
    const { sent } = setup()
    noteCb('on', 48, 100, 0, 'in1')
    noteCb('on', 72, 90, 0, 'in1')
    expect(sent).toEqual([
      ['on', 48, 1, MidiSource.KEYBOARD_SPLIT, { exactChannel: true }],
      ['on', 72, 2, MidiSource.KEYBOARD_SPLIT, { exactChannel: true }],
    ])
  })
  it('a note-off releases what was sent, even after the split changed', () => {
    const { sent, store } = setup()
    noteCb('on', 72, 100, 0, 'in1')
    store.update('s2', { channels: [9], transpose: 12 })
    noteCb('off', 72, 0, 0, 'in1')
    expect(sent.at(-1)).toEqual(['off', 72, 2])
  })
  it('Pitch / Mod wheel to their split only; sustain to every split', () => {
    const { sent, store } = setup()
    store.pitchSplit = 's1'
    pbCb(9000, 0, 'in1')
    ccCb(1, 64, 0, 'in1')
    ccCb(64, 127, 0, 'in1')
    expect(sent).toEqual([['pb', 9000, 0], ['cc', 1, 64, 1], ['cc', 64, 127, 0], ['cc', 64, 127, 1]])
  })
  it('a split on several channels: each note and its wheel on all of them; the last channel stays', () => {
    const { sent, store } = setup()
    store.toggleChannel('s2', 5)
    noteCb('on', 72, 100, 0, 'in1')
    pbCb(100, 0, 'in1')
    expect(sent).toEqual([
      ['on', 72, 2, MidiSource.KEYBOARD_SPLIT, { exactChannel: true }],
      ['on', 72, 5, MidiSource.KEYBOARD_SPLIT, { exactChannel: true }],
      ['pb', 100, 1], ['pb', 100, 4],
    ])
    store.toggleChannel('s1', 1)
    expect(store.splits[0].channels).toEqual([1])
  })
  it('nothing without a cable into it', () => {
    const { sent } = setup(false)
    noteCb('on', 60, 100, 0, 'in1')
    ccCb(1, 64, 0, 'in1')
    expect(sent).toEqual([])
  })
  it('Learn: the next two keys set the range, not played', () => {
    const { sent, store, engine } = setup()
    engine.startLearn('s1')
    noteCb('on', 64, 100, 0, 'in1')
    noteCb('on', 36, 100, 0, 'in1')
    expect(sent).toEqual([])
    expect(store.splits[0]).toMatchObject({ low: 36, high: 64 })
    expect(store.learning).toBeNull()
  })
})
