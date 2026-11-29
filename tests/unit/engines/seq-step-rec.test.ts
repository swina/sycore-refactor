import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('tone', () => {
  const transport = {
    bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', ticks: 0, position: '0:0:0',
    scheduleRepeat: () => 1, clear: () => {}, toTicks: () => 48, nextSubdivision: () => 0, start: () => {}, stop: () => {}, pause: () => {}, cancel: () => {}, state: 'stopped',
  }
  return { getTransport: () => transport, start: () => Promise.resolve(), getContext: () => ({ currentTime: 0 }) }
})
vi.mock('@/core/midi/step-scheduler', async (orig) => {
  const m: any = await orig()
  return { ...m, createWorkerTicker: () => () => {} }
})

import { createPinia, setActivePinia } from 'pinia'
import { useSequencerEngine, _resetSequencerEngine } from '@/core/engines/sequencer'
import { useMidiStore } from '@/stores/useMidiStore'
import { useUiStore } from '@/stores/useUiStore'
import { seqStepRec, _resetSeqStepRec, srecGateOf, tieTarget } from '@/lib/seq-step-rec'
import { srecToggle, srecLane, srecRest, srecTie, srecBack, srecClear, installSeqStepRec } from '@/core/engines/seq-step-rec'

function setup() {
  setActivePinia(createPinia())
  const midiStore = useMidiStore()
  const on: number[] = []
  const off: number[] = []
  vi.spyOn(midiStore, 'sendNoteOn').mockImplementation(((n: number) => { on.push(n) }) as any)
  vi.spyOn(midiStore, 'sendNoteOff').mockImplementation(((n: number) => { off.push(n) }) as any)
  vi.spyOn(midiStore, 'sendCC').mockImplementation((() => {}) as any)
  vi.spyOn(midiStore, 'allNotesOff').mockImplementation((() => {}) as any)
  vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
  vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
  const engine = useSequencerEngine()
  engine.numSteps.value = 8
  engine.steps.value = Array.from({ length: 8 }, () => ({ active: true, notes: [48], velocity: 100, gate: 80, probability: 100 }))
  return { engine, on, off }
}
const key = (type: 'on' | 'off', note: number, velocity = 100) =>
  window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type, note, velocity, chan: 1 } }))

describe('Sequencer Step REC (controllers only, panel closed)', () => {
  beforeEach(() => { localStorage.clear(); _resetSeqStepRec() })
  afterEach(() => { srecToggle(false); _resetSequencerEngine(); vi.restoreAllMocks() })

  it('REC arms the target lane on step 1; a chord held is one step, released → the next; Hear plays it', () => {
    const { engine, on, off } = setup()
    expect(useUiStore().isSequencer2Open).toBe(false)
    engine.selectedStepIdx.value = 5
    srecToggle()
    expect(engine.isRecording.value).toBe(true)
    expect(seqStepRec.recording).toBe('main')
    expect(engine.selectedStepIdx.value).toBe(0)
    seqStepRec.gate = 30
    key('on', 60, 90); key('on', 64, 90); key('on', 67, 90)
    expect(engine.steps.value[0]).toMatchObject({ active: true, notes: [60, 64, 67], velocity: 90, gate: 30 })
    expect(on).toEqual([60, 64, 67])
    key('off', 60); key('off', 64)
    expect(engine.selectedStepIdx.value).toBe(0)
    key('off', 67)
    expect(engine.selectedStepIdx.value).toBe(1)
    expect(off).toEqual([60, 64, 67])
    key('on', 62); key('off', 62)
    expect(engine.steps.value[1]).toMatchObject({ active: true, notes: [62] })
    expect(engine.selectedStepIdx.value).toBe(2)
  })

  it('Rest, Tie, Back, Clear; the pattern keeps its length (the cursor wraps)', () => {
    const { engine } = setup()
    srecToggle()
    seqStepRec.gate = 50
    key('on', 60); key('off', 60)        // step 1: C
    srecTie()                            // step 2 tied: C lasts 2 steps
    expect(engine.steps.value[0].gate).toBe(150)
    expect(engine.steps.value[1].active).toBe(false)
    srecRest()                           // step 3 empty
    expect(engine.steps.value[2].active).toBe(false)
    expect(engine.selectedStepIdx.value).toBe(3)
    srecBack()                           // back on step 3, emptied
    expect(engine.selectedStepIdx.value).toBe(2)
    for (let i = 0; i < 6; i++) srecRest()
    expect(engine.selectedStepIdx.value).toBe(0) // wrapped: 8 steps
    expect(engine.numSteps.value).toBe(8)
    srecClear()
    expect(engine.steps.value.every((s: any) => !s.active)).toBe(true)
    srecToggle()
    expect(engine.isRecording.value).toBe(false)
    expect(seqStepRec.recording).toBeNull()
  })

  it('one lane records at a time: Lane hands REC to the next lane', () => {
    const { engine } = setup()
    srecToggle()
    srecLane()
    expect(seqStepRec.lane).toBe('bass')
    expect(seqStepRec.recording).toBe('bass')
    expect(engine.isRecording.value).toBe(false)
    expect(useSequencerEngine('bass').isRecording.value).toBe(true)
    srecLane('main')
  })

  it('MIDI Learn reaches it as a window event; the Gate knob 0–127 → 5–100 %', () => {
    const { engine } = setup()
    installSeqStepRec()
    window.dispatchEvent(new CustomEvent('seq-srec', { detail: { action: 'rec' } }))
    expect(engine.isRecording.value).toBe(true)
    window.dispatchEvent(new CustomEvent('seq-srec', { detail: { action: 'gate', value: 127 } }))
    expect(seqStepRec.gate).toBe(100)
    expect(srecGateOf(0)).toBe(5)
    window.dispatchEvent(new CustomEvent('seq-srec', { detail: { action: 'rest' } }))
    expect(engine.selectedStepIdx.value).toBe(1)
  })

  it('tieTarget: the last active step before (wrapping)', () => {
    const st = [{ active: true, notes: [60] }, { active: false }, { active: false }]
    expect(tieTarget(st, 2)).toBe(0)
    expect(tieTarget(st, 0)).toBe(-1)
  })
})
