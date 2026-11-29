import { describe, it, expect, vi, afterEach } from 'vitest'
import { applyParamValue } from '@/composables/useMidiCCListener'

// Only the seq_time / seq_direction branches run: they dispatch an event before any store is read.
const stubs = () => ({
  lfoStore: {}, mappingStore: {}, uiStore: {}, presetStore: { lastPreset: {}, updateFieldValue: vi.fn() },
  midiStore: {}, arpStore: {}, noteLatchStore: {}, drumStore: {}, cpStore: {}, mixerStore: {}, configStore: { midiConfig: [] },
})

describe('MIDI Learn → Sequencer Time / Direction', () => {
  const seen: { type: string; detail: any }[] = []
  const listen = (e: Event) => seen.push({ type: e.type, detail: (e as CustomEvent).detail })
  window.addEventListener('seq-time-set', listen)
  window.addEventListener('seq-direction-set', listen)
  window.addEventListener('seq-style-set', listen)
  window.addEventListener('seq-bass-style-set', listen)
  window.addEventListener('dm-style-set', listen)
  window.addEventListener('seq-density-set', listen)
  window.addEventListener('seq-arp-density-set', listen)
  afterEach(() => { seen.length = 0 })

  it('a CC sends its value to the Sequencer', () => {
    applyParamValue('seq_time', 90, false, stubs())
    expect(seen).toEqual([{ type: 'seq-time-set', detail: { value: 90, fromNote: false } }])
  })

  it('a note steps the Direction', () => {
    applyParamValue('seq_direction', 100, true, stubs())
    expect(seen).toEqual([{ type: 'seq-direction-set', detail: { value: 100, fromNote: true } }])
  })

  it('Style: the Main, a lane, the Drum Machine', () => {
    applyParamValue('seq_style', 64, false, stubs())
    applyParamValue('seqbass_style', 127, true, stubs())
    applyParamValue('dm_style', 10, false, stubs())
    expect(seen).toEqual([
      { type: 'seq-style-set', detail: { value: 64, fromNote: false } },
      { type: 'seq-bass-style-set', detail: { value: 127, fromNote: true } },
      { type: 'dm-style-set', detail: { value: 10, fromNote: false } },
    ])
  })

  it('Density: the Main and a lane', () => {
    applyParamValue('seq_density', 64, false, stubs())
    applyParamValue('seqarp_density', 127, false, stubs())
    expect(seen).toEqual([
      { type: 'seq-density-set', detail: { value: 64 } },
      { type: 'seq-arp-density-set', detail: { value: 127 } },
    ])
  })
})
