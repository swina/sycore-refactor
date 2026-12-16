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
    store.setWheel('pitch', 's1')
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
    expect(store.state().splits[0].channels).toEqual([1])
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
    expect(store.state().splits[0]).toMatchObject({ low: 36, high: 64 })
    expect(store.learning).toBeNull()
  })
  it('several instances: each its own splits, only from its own cable', () => {
    const { sent, store } = setup()
    const midiStore = useMidiStore()
    store.ensureInstance('KEYBOARD_SPLIT:1')
    store.update('s1', { channels: [7], transpose: 12 }, 'KEYBOARD_SPLIT:1')
    // Ctrl cabled into KEYBOARD_SPLIT:1 only
    vi.mocked(midiStore.isDeviceRoutedToApp).mockImplementation(((_f: string, app: string) => app === 'KEYBOARD_SPLIT:1') as any)
    noteCb('on', 48, 100, 0, 'in1')
    expect(sent).toEqual([['on', 60, 7, 'KEYBOARD_SPLIT:1', { exactChannel: true }]])
    noteCb('off', 48, 0, 0, 'in1')
    expect(sent.at(-1)).toEqual(['off', 60, 7])
    // into both: each plays its own split
    vi.mocked(midiStore.isDeviceRoutedToApp).mockReturnValue(true)
    sent.length = 0
    noteCb('on', 48, 100, 0, 'in1')
    expect(sent).toEqual([
      ['on', 48, 1, MidiSource.KEYBOARD_SPLIT, { exactChannel: true }],
      ['on', 60, 7, 'KEYBOARD_SPLIT:1', { exactChannel: true }],
    ])
  })
  it('instances are saved apart; the base keeps its old storage key; removing one forgets it', () => {
    const { store } = setup()
    store.ensureInstance('KEYBOARD_SPLIT:2')
    store.addSplit('KEYBOARD_SPLIT:2')
    expect(store.state('KEYBOARD_SPLIT:2').splits).toHaveLength(3)
    expect(store.state().splits).toHaveLength(2)
    expect(store.removeInstance('KEYBOARD_SPLIT')).toBe(false)
    expect(store.removeInstance('KEYBOARD_SPLIT:2')).toBe(true)
    expect(store.keys).toEqual(['KEYBOARD_SPLIT'])
  })
  it('its split channels become the parts of the devices cabled from its OUT (Virtual Device / Multi Sound)', async () => {
    setActivePinia(createPinia())
    const midiStore = useMidiStore()
    midiStore.routingMatrix = { KEYBOARD_SPLIT: ['EMU X3'] } as any
    const engine = useKeyboardSplitEngine()
    const store = useKeyboardSplitStore()
    expect(midiStore.partChannels('EMU X3')).toEqual([0, 1])
    store.toggleChannel('s2', 5)
    await Promise.resolve()
    expect(midiStore.partChannels('EMU X3')).toEqual([0, 1, 4])
    store.update('s1', { on: false })
    await Promise.resolve()
    expect(midiStore.partChannels('EMU X3')).toEqual([1, 4])
    engine.dispose()
  })
  it('Learn on one instance: the keys into another one still play', () => {
    const { sent, store, engine } = setup()
    store.ensureInstance('KEYBOARD_SPLIT:1')
    engine.startLearn('s2', 'KEYBOARD_SPLIT:1')
    noteCb('on', 50, 100, 0, 'in1')
    noteCb('on', 70, 100, 0, 'in1')
    expect(store.state('KEYBOARD_SPLIT:1').splits[1]).toMatchObject({ low: 50, high: 70 })
    expect(sent.filter(e => e[3] === 'KEYBOARD_SPLIT:1')).toEqual([])
    expect(sent.filter(e => e[3] === MidiSource.KEYBOARD_SPLIT)).toHaveLength(2)
  })

  describe('Latch on one split', () => {
    it('only the latched split holds: its key-off swallowed, the other split released', async () => {
      const { sent, store } = setup()
      store.update('s2', { latch: true })
      noteCb('on', 48, 100, 0, 'in1'); noteCb('on', 72, 100, 0, 'in1')
      noteCb('off', 48, 0, 0, 'in1'); noteCb('off', 72, 0, 0, 'in1')
      expect(sent.filter(x => x[0] === 'off')).toEqual([['off', 48, 1]])
      expect(store.latchHeld['KEYBOARD_SPLIT|s2']).toBe(1)
      // Latch off: what it held ends
      store.update('s2', { latch: false })
      await Promise.resolve()
      expect(sent.at(-1)).toEqual(['off', 72, 2])
    })
    it('FIFO pushes out the oldest key; BLOCK refuses a new one', () => {
      const { sent, store } = setup()
      store.update('s2', { latch: true, latchMax: 1 })
      noteCb('on', 72, 100, 0, 'in1'); noteCb('on', 74, 100, 0, 'in1')
      expect(sent.slice(1)).toEqual([['off', 72, 2], ['on', 74, 2, MidiSource.KEYBOARD_SPLIT, { exactChannel: true }]])
      store.update('s2', { latchMode: 'block' })
      sent.length = 0
      noteCb('on', 76, 100, 0, 'in1')
      expect(sent).toEqual([])
    })
    it('a learned control is not played into the splits', () => {
      const { sent } = setup()
      vi.spyOn(midiService, 'isThruExcluded').mockReturnValue(true)
      noteCb('on', 48, 100, 0, 'in1'); ccCb(20, 127, 0, 'in1')
      expect(sent).toEqual([])
    })
  })
})
