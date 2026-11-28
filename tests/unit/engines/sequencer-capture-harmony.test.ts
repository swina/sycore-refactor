import { describe, it, expect, vi, afterEach } from 'vitest'
vi.mock('tone', () => {
  const transport = { bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', ticks: 0, position: '0:0:0',
    scheduleRepeat: () => 1, clear: () => {}, toTicks: () => 48, nextSubdivision: () => 0,
    start: () => {}, stop: () => {}, pause: () => {}, cancel: () => {}, state: 'stopped', toSeconds: () => 2 }
  return { getTransport: () => transport, start: () => Promise.resolve(), getContext: () => ({ currentTime: 0 }) }
})
import { createPinia, setActivePinia } from 'pinia'
import { useSequencerEngine, _resetSequencerEngine } from '@/core/engines/sequencer'
import { useUiStore } from '@/stores/useUiStore'
import { emitCaptureHarmony } from '@/lib/capture-harmony'

describe('Sequencer lane: Harmony from a capture slot', () => {
  afterEach(() => { _resetSequencerEngine(); vi.restoreAllMocks() })

  function lane() {
    setActivePinia(createPinia())
    const ui = useUiStore()
    ui.seqFollowMode = 'degree'
    ui.seqKeyMode.arp = 'stay'
    const arp = useSequencerEngine('arp')
    arp.selectedKey.value = 'C'; arp.selectedScale.value = 'Major'
    arp.fitMode.value = 'chord'
    return { arp, ui }
  }

  it('the notes sounding move it as Key mode does (lowest the root, 3+ the chord), even on Stay; released: back', () => {
    const { arp } = lane()
    emitCaptureHarmony('arp', [50, 53, 57]) // D minor
    expect(arp.dynamicDegreeShift.value).toBe(1)
    expect(arp.dynamicChordPcs.value).toEqual([2, 5, 9])
    emitCaptureHarmony('arp', [55]) // G alone: the root, no chord
    expect(arp.dynamicDegreeShift.value).toBe(-3) // the nearest way: down to G
    expect(arp.dynamicChordPcs.value).toBeNull()
    emitCaptureHarmony('arp', null)
    expect(arp.dynamicDegreeShift.value).toBe(0)
  })

  it('only the lane picked; another lane stays as it is', () => {
    const { arp } = lane()
    const bass = useSequencerEngine('bass')
    emitCaptureHarmony('bass', [52])
    expect(arp.dynamicDegreeShift.value).toBe(0)
    expect(bass.dynamicDegreeShift.value).not.toBe(0)
  })
})
