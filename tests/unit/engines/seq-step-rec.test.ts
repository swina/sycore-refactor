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
import { nextTick } from 'vue'
import { seqActiveLane } from '@/lib/seq-lanes'
import { useSequencerEngine, _resetSequencerEngine } from '@/core/engines/sequencer'
import { useMidiStore } from '@/stores/useMidiStore'
import { midiService } from '@/core/midi/midi-service'
import { useUiStore } from '@/stores/useUiStore'
import { seqStepRec, _resetSeqStepRec, srecGateOf, tieTarget, snapNoteToScale } from '@/lib/seq-step-rec'
import { srecToggle, srecRest, srecTie, srecBack, srecClear, installSeqStepRec } from '@/core/engines/seq-step-rec'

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

  it('Step REC on: a routed keyboard starts no lane (AUTO on) — it stays a step recording', () => {
    const noteCbs: any[] = []
    vi.spyOn(midiService, 'addNoteListener').mockImplementation((cb: any) => { noteCbs.push(cb); return () => {} })
    vi.spyOn(midiService, 'getInputs').mockReturnValue([{ id: 'k', name: 'Keys' }] as any)
    const { engine } = setup()
    useUiStore().seqAutoStart = true
    const bass = useSequencerEngine('bass')
    const dev = (type: string, note: number) => noteCbs.forEach(cb => cb(type, note, type === 'on' ? 100 : 0, 0, 'k'))
    srecToggle()
    dev('on', 60); dev('off', 60)
    expect(engine.isPlaying.value).toBe(false)
    expect(bass.isPlaying.value).toBe(false)
    expect(engine.selectedStepIdx.value).toBe(1)
    srecToggle()
    dev('on', 62)
    expect(bass.isPlaying.value || engine.isPlaying.value).toBe(true) // REC off: AUTO as before
    dev('off', 62)
  })

  it('the target is the lane picked (Rig page / seqActiveLane); recording, picking another lane does not move REC', async () => {
    const { engine } = setup()
    seqActiveLane.value = 'bass'
    await nextTick()
    expect(seqStepRec.lane).toBe('bass')
    seqActiveLane.value = 'main'
    await nextTick()
    srecToggle()
    expect(seqStepRec.recording).toBe('main')
    seqActiveLane.value = 'arp'
    await nextTick()
    expect(seqStepRec.lane).toBe('main')
    expect(engine.isRecording.value).toBe(true)
    expect(useSequencerEngine('arp').isRecording.value).toBe(false)
    srecToggle()
    seqActiveLane.value = 'main'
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

  it('Scale on: the notes recorded go onto the lane key / scale; Hear plays the snapped note, its release ends it', () => {
    const { engine, on, off } = setup()
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    seqStepRec.snap = true
    srecToggle()
    key('on', 61); key('on', 66)          // C# → C, F# → F (down on a tie)
    expect(engine.steps.value[0].notes).toEqual([60, 65])
    expect(on).toEqual([60, 65])
    key('off', 61); key('off', 66)
    expect(off).toEqual([60, 65])
    seqStepRec.snap = false
    key('on', 61); key('off', 61)
    expect(engine.steps.value[1].notes).toEqual([61])
  })

  it('snapNoteToScale: nearest, down on a tie; A minor; in range', () => {
    const minor = [0, 2, 3, 5, 7, 8, 10]
    expect(snapNoteToScale(61, 9, minor)).toBe(60) // C# in A minor → C
    expect(snapNoteToScale(70, 9, minor)).toBe(69) // A# → A
    expect(snapNoteToScale(64, 0, [0, 2, 4, 5, 7, 9, 11])).toBe(64)
    expect(snapNoteToScale(127, 0, [0, 2, 4, 5, 7, 9, 11])).toBe(127)
  })

  it('tieTarget: the last active step before (wrapping)', () => {
    const st = [{ active: true, notes: [60] }, { active: false }, { active: false }]
    expect(tieTarget(st, 2)).toBe(0)
    expect(tieTarget(st, 0)).toBe(-1)
  })
})
