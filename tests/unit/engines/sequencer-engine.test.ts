import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// Tone.js without an AudioContext: a transport whose repeat we fire by hand.
const repeats: Array<(time: number) => void> = []
vi.mock('tone', () => {
  const transport = {
    bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', ticks: 0, position: '0:0:0',
    scheduleRepeat: (cb: (t: number) => void) => { repeats.push(cb); return repeats.length },
    clear: () => {}, toTicks: () => 48, nextSubdivision: () => 0, start: () => {}, stop: () => {}, pause: () => {}, cancel: () => {}, state: 'stopped',
  }
  return { getTransport: () => transport, start: () => Promise.resolve(), getContext: () => ({ currentTime: 0 }) }
})

// CLK SYS: the Worker ticker replaced by a function the test calls.
let ticker: (() => void) | null = null
vi.mock('@/core/midi/step-scheduler', async (orig) => {
  const m: any = await orig()
  return { ...m, createWorkerTicker: (fn: () => void) => { ticker = fn; return () => { ticker = null } } }
})

import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useSequencerEngine, _resetSequencerEngine } from '@/core/engines/sequencer'
import { useMidiStore } from '@/stores/useMidiStore'
import { useStepSequencerStore } from '@/stores/useStepSequencerStore'
import { useUiStore } from '@/stores/useUiStore'
import { useChordProgStore } from '@/stores/useChordProgStore'
import { MidiSource } from '@/types/midi'
import { rigReports } from '@/lib/rig-live'

// The Sequencer's playback without its panel (Scenario Workspaces, Phase 1).
function setup() {
  setActivePinia(createPinia())
  const midiStore = useMidiStore()
  const on: number[] = []
  const off: number[] = []
  vi.spyOn(midiStore, 'sendNoteOn').mockImplementation(((n: number) => { on.push(n) }) as any)
  vi.spyOn(midiStore, 'sendNoteOff').mockImplementation(((n: number) => { off.push(n) }) as any)
  vi.spyOn(midiStore, 'sendCC').mockImplementation((() => {}) as any)
  vi.spyOn(midiStore, 'allNotesOff').mockImplementation((() => {}) as any)
  const engine = useSequencerEngine()
  engine.systemClock.value = false // the Tone.js repeat (mocked above)
  engine.steps.value = engine.steps.value.map((s: any, i: number) => ({ ...s, active: i === 0, notes: [60, 64], gate: 400, probability: 100 }))
  return { engine, on, off }
}
const flush = async () => { await nextTick(); await Promise.resolve(); await Promise.resolve() }

describe('Sequencer engine — no panel mounted', () => {
  beforeEach(() => { localStorage.clear(); repeats.length = 0; vi.useFakeTimers() })
  afterEach(() => { _resetSequencerEngine(); vi.useRealTimers(); vi.restoreAllMocks() })

  it('plays from a Play All / Rig event with its panel closed, and a stop ends every note it started', async () => {
    const { engine, on, off } = setup()
    expect(useUiStore().isSequencer2Open).toBe(false)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    expect(engine.isPlaying.value).toBe(true)
    expect(repeats.length).toBe(1)
    repeats[0](0) // step 1: C + E, held (gate 400%)
    expect(on.sort()).toEqual([60, 64])
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: false } }))
    await flush()
    expect(engine.isPlaying.value).toBe(false)
    expect(off.sort()).toEqual([60, 64])
  })

  it('Generate, Rhythm Weighted at Sync 0: the bar\'s 1 and the beats; Euclid: evenly spread; the style sets Density and octaves', async () => {
    const { engine } = setup()
    engine.chordsEnabled.value = false
    engine.selectedStyle.value = 'Techno'
    await flush()
    expect(engine.genDensity.value).toBe(65)          // Techno's density
    expect(engine.selectedOctave.value).toBe(2)       // Techno's octaves [2, 3]
    expect(engine.octaveRange.value).toBe(1)
    engine.numSteps.value = 16
    engine.genDensity.value = 25
    engine.rhythmMode.value = 'weighted'
    engine.syncopation.value = 0
    let onBeats = 0
    for (let i = 0; i < 20; i++) {
      engine.generateSequence()
      const act = engine.steps.value.map((st: any, j: number) => (st.active ? j : -1)).filter((j: number) => j >= 0)
      expect(act).toHaveLength(4)
      expect(act).toContain(0)
      onBeats += act.filter((j: number) => j % 4 === 0).length
    }
    expect(onBeats / 80).toBeGreaterThan(0.75)
    engine.rhythmMode.value = 'euclid'
    engine.euclidRotation.value = 0
    engine.generateSequence()
    expect(engine.steps.value.map((st: any) => (st.active ? 1 : 0))).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])
  })
  it('Generate with Vary 25 keeps most of the pattern; the Rig\'s Mutate too; Vary 100 replaces it', async () => {
    const { engine } = setup()
    engine.chordsEnabled.value = false
    engine.numSteps.value = 16
    engine.genDensity.value = 75
    engine.varyAmount.value = 100
    engine.generateSequence()
    const sig = () => engine.steps.value.map((st: any) => `${st.active ? 1 : 0}:${st.notes.join('.')}:${st.velocity}`)
    let kept = 0
    for (let i = 0; i < 10; i++) {
      const before = sig()
      engine.varyAmount.value = 25
      engine.generateSequence()
      kept += sig().filter((x: string, j: number) => x === before[j]).length
    }
    expect(kept / 160).toBeGreaterThan(0.6)
    // the Rig's Shift + GEN (Mutate) at Vary 100: a quarter
    // (averaged: one Mutate takes each of the motif's 8 positions at 1/4, both repeats with it — a
    // single draw can change half the steps)
    engine.varyAmount.value = 100
    let keptMut = 0
    for (let i = 0; i < 10; i++) {
      const before = sig()
      window.dispatchEvent(new CustomEvent('seq-generate', { detail: { mutate: true } }))
      await flush()
      keptMut += sig().filter((x: string, j: number) => x === before[j]).length
    }
    expect(keptMut / 160).toBeGreaterThan(0.6)
    // MIDI Learn seq_vary: 0–127 → 0–100
    window.dispatchEvent(new CustomEvent('seq-vary-set', { detail: { value: 127 } }))
    expect(engine.varyAmount.value).toBe(100)
  })
  it('regenerates P1 / P2 alone: the notes, rhythm and the other parameter stay', async () => {
    const { engine } = setup()
    engine.chordsEnabled.value = false
    engine.numSteps.value = 16
    engine.genDensity.value = 75
    engine.varyAmount.value = 100
    engine.param1Variation.value = 100
    engine.param2Variation.value = 100
    engine.generateSequence()
    const pattern = () => engine.steps.value.map((st: any) => `${st.active ? 1 : 0}:${st.notes.join('.')}:${st.velocity}:${st.gate}`)
    const p = (k: string) => engine.steps.value.map((st: any) => st[k])
    const before = pattern()
    const p1 = p('param1Value'), p2 = p('param2Value')
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    engine.regenerateParams('p1')
    expect(pattern()).toEqual(before)
    expect(p('param2Value')).toEqual(p2)
    expect(p('param1Value')).not.toEqual(p1)
    const p1b = p('param1Value')
    engine.regenerateParams('p2')
    expect(p('param1Value')).toEqual(p1b)
    expect(p('param2Value').every((v: number) => v >= 126)).toBe(true) // +100 % at ~1: to 127
    engine.param1Variation.value = 0
    engine.regenerateParams('both')
    expect(new Set(p('param1Value')).size).toBe(1)                     // RND 0: the preset's value
    expect(pattern()).toEqual(before)
  })
  it('P1 LIN: the knob turned in time — a ramp per bar, kept by Generate, notes untouched', async () => {
    const { engine } = setup()
    engine.chordsEnabled.value = false
    engine.numSteps.value = 32
    engine.varyAmount.value = 100
    engine.param1Variation.value = 100
    engine.generateSequence()
    const pattern = () => engine.steps.value.map((st: any) => `${st.active ? 1 : 0}:${st.notes.join('.')}`)
    const before = pattern()
    engine.setParamShape(1, { mode: 'lin', shape: 'up', bars: 1 })       // 1 bar at 1/16 = 16 steps
    const p1 = engine.steps.value.map((st: any) => st.param1Value)
    expect(pattern()).toEqual(before)
    expect(p1[15]).toBe(127)
    expect(p1[16]).toBe(p1[0])                                           // the next bar starts again
    for (let i = 1; i < 16; i++) expect(p1[i]).toBeGreaterThanOrEqual(p1[i - 1])
    engine.generateSequence()                                            // Generate keeps the movement
    expect(engine.steps.value.map((st: any) => st.param1Value)).toEqual(p1)
    engine.setParamShape(1, { shape: 'down', bars: 0 })                  // the whole pattern, falling
    const d = engine.steps.value.map((st: any) => st.param1Value)
    expect(d[0]).toBe(127)
    expect(d[31]).toBe(p1[0])
    expect(engine.paramShapes.value[0]).toEqual({ mode: 'lin', shape: 'down', bars: 0 })
  })
  it('Arpeggio: the tonic chord by default (C major: C E G only), the scale as an option', async () => {
    const { engine } = setup()
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    engine.selectedStyle.value = 'Arpeggio'
    engine.numSteps.value = 16
    engine.varyAmount.value = 100
    engine.arpNotes.value = 'chord'
    engine.generateSequence()
    const pcs = new Set(engine.steps.value.flatMap((st: any) => st.notes.map((n: number) => n % 12)))
    expect([...pcs].every(pc => [0, 4, 7].includes(pc as number))).toBe(true)
    engine.arpNotes.value = 'scale'
    engine.generateSequence()
    const pcs2 = new Set(engine.steps.value.flatMap((st: any) => st.notes.map((n: number) => n % 12)))
    expect(pcs2.size).toBeGreaterThan(3)
  })
  it('selects a bank and generates from the Rig with its panel closed', async () => {
    const { engine } = setup()
    const seqStore = useStepSequencerStore()
    window.dispatchEvent(new CustomEvent('seq-bank-select', { detail: { idx: 2 } }))
    expect(seqStore.activeBankIndex).toBe(2)
    const ui = useUiStore()
    engine.selectedKey.value = 'C'
    // Own: the Rig's key (the Chord Prog's) is not taken — it generates in its own
    ui.seqKeyMode.main = 'own'
    window.dispatchEvent(new CustomEvent('seq-generate', { detail: { root: 9, mode: 'minor' } }))
    expect(engine.selectedKey.value).toBe('C')
    expect(engine.steps.value.some((s: any) => s.active)).toBe(true)
    // CP with the Chord Prog OFF (Seq Free): as on Own
    ui.seqKeyMode.main = 'cp'; ui.seqDecoupled = true
    window.dispatchEvent(new CustomEvent('seq-generate', { detail: { root: 9, mode: 'minor' } }))
    expect(engine.selectedKey.value).toBe('C')
    // CP, the Chord Prog ON: its key
    ui.seqDecoupled = false
    window.dispatchEvent(new CustomEvent('seq-generate', { detail: { root: 9, mode: 'minor' } }))
    expect(engine.selectedKey.value).toBe('A')
  })

  it('a note from a routed input transposes the playing pattern with its panel closed (Follow: Chromatic)', async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'chromatic'
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type: 'on', note: 62, velocity: 100, chan: 1 } }))
    // virtual notes carry no input / app: allowed (no device gate)
    expect(engine.dynamicMidiTranspose.value).toBe(2) // root 60 → 62
  })
  it('Follow: Degree (default) — a note moves the pattern by scale degrees, the semitone transpose stays 0', async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'degree'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type: 'on', note: 62, velocity: 100, chan: 1 } }))
    expect(engine.dynamicMidiTranspose.value).toBe(0)
    expect(engine.dynamicDegreeShift.value).toBe(1) // D: one degree up
    window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type: 'on', note: 57, velocity: 100, chan: 1 } }))
    expect(engine.dynamicDegreeShift.value).toBe(-2) // A: two degrees down (the nearest way)
  })
  it("Follow: Degree — the Chord Prog's chord moves it by its root from the name, not by each note of the voicing", async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'degree'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    ;(midiStore.sendNoteOn as any).mockRestore()
    // Dm in first inversion (F A D): the root is D, whatever note comes last
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 2, name: 'Dm' } }))
    for (const n of [65, 69, 74]) midiStore.sendNoteOn(n, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.dynamicDegreeShift.value).toBe(1)
    expect(engine.dynamicMidiTranspose.value).toBe(0)
  })
  it('Key: Stay — neither the Chord Prog nor a note played moves the pattern', async () => {
    const { engine } = setup()
    const ui = useUiStore()
    ui.seqFollowMode = 'degree'
    ui.seqKeyMode.main = 'stay'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    ;(midiStore.sendNoteOn as any).mockRestore()
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 2, name: 'Dm', pcs: [2, 5, 9] } }))
    for (const n of [62, 65, 69]) midiStore.sendNoteOn(n, 100, 1, MidiSource.CHORD_PROG)
    window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type: 'on', note: 57, velocity: 100, chan: 1 } }))
    await flush()
    expect(engine.dynamicDegreeShift.value).toBe(0)
    expect(engine.dynamicChordPcs.value).toBeNull()
    ui.seqKeyMode.main = 'own'
  })
  it('Key: Key — the Chord Prog is ignored; a chord played moves it by its lowest note and is the one it fits to', async () => {
    const { engine } = setup()
    const ui = useUiStore()
    ui.seqFollowMode = 'degree'
    ui.seqKeyMode.main = 'key'
    engine.fitMode.value = 'chord'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    ;(midiStore.sendNoteOn as any).mockRestore()
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 2, name: 'Dm', pcs: [2, 5, 9] } }))
    for (const n of [62, 65, 69]) midiStore.sendNoteOn(n, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.dynamicDegreeShift.value).toBe(0) // the Chord Prog: ignored
    // A minor played (E A C, the lowest first, then the others): the root A — the lowest held
    for (const n of [57, 60, 64]) window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type: 'on', note: n, velocity: 100, chan: 1 } }))
    expect(engine.dynamicDegreeShift.value).toBe(-2)
    expect(engine.dynamicChordPcs.value).toEqual([0, 4, 9])
    ui.seqKeyMode.main = 'own'
  })
  it('Key: Own — a chord played moves it by its lowest note (not the last to arrive) and, with Fit CHD, is the chord it fits to', async () => {
    const { engine } = setup()
    const ui = useUiStore()
    ui.seqFollowMode = 'degree'
    ui.seqKeyMode.main = 'own'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    const vnote = (type: string, note: number) => window.dispatchEvent(new CustomEvent('virtual-midi-note', { detail: { type, note, velocity: 100, chan: 1 } }))
    // Fit SCL: A minor played with the A last-but-one, the E last — the root is A (the lowest), no chord
    engine.fitMode.value = 'scale'
    for (const n of [60, 57, 64]) vnote('on', n)
    expect(engine.dynamicDegreeShift.value).toBe(-2)
    expect(engine.dynamicChordPcs.value).toBeNull()
    for (const n of [60, 57, 64]) vnote('off', n)
    // Fit CHD: the chord it fits to
    engine.fitMode.value = 'chord'
    for (const n of [64, 57, 60]) vnote('on', n)
    expect(engine.dynamicDegreeShift.value).toBe(-2)
    expect(engine.dynamicChordPcs.value).toEqual([0, 4, 9])
    for (const n of [64, 57, 60]) vnote('off', n)
    engine.fitMode.value = 'scale'
  })
  it("a bank coming in while following the Chord Prog: moved onto the chord held at once, by its own key", async () => {
    const { engine } = setup()
    const ui = useUiStore()
    ui.seqFollowMode = 'degree'
    ui.seqGenKeyFromProg = false
    const seqStore = useStepSequencerStore()
    seqStore.banks[1].selectedKey = 'D'
    seqStore.banks[1].selectedScale = 'Major'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    ;(midiStore.sendNoteOn as any).mockRestore()
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 2, name: 'D', pcs: [2, 6, 9] } }))
    midiStore.sendNoteOn(62, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.dynamicDegreeShift.value).toBe(1) // D in C major
    engine.selectBank(1)
    expect(engine.selectedKey.value).toBe('D')
    expect(engine.dynamicDegreeShift.value).toBe(0) // D in D major: the tonic, not the last bank's shift
  })
  it("Key: CP — a bank in another key than the progression's plays aligned into it (the nearest way)", async () => {
    const { engine } = setup()
    const ui = useUiStore()
    ui.seqFollowMode = 'degree'
    ui.seqGenKeyFromProg = true
    const cp = useChordProgStore()
    cp.selectedKey = 12 // Modal Chords: the key detected from the chords
    cp.steps = [
      { active: true, chordName: 'D', notes: [62, 66, 69] },
      { active: true, chordName: 'G', notes: [55, 59, 62] },
      { active: true, chordName: 'A', notes: [57, 61, 64] },
      { active: true, chordName: 'D', notes: [62, 66, 69] },
    ].map(st => ({ ...cp.steps[0], ...st }))
    cp.numSteps = 4
    cp.isPlaying = true
    await flush()
    expect(cp.detectedKey?.root).toBe(2)
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    expect(engine.alignOffset.value).toBe(0) // not following the Chord Prog yet
    ;(midiStore.sendNoteOn as any).mockRestore()
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 2, name: 'D', pcs: [2, 6, 9] } }))
    midiStore.sendNoteOn(62, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.alignOffset.value).toBe(2) // C → D
    expect(engine.dynamicDegreeShift.value).toBe(0) // the chord D is the progression's tonic
    engine.selectedKey.value = 'A'
    // C / E written "in A" (A minor): into D major the way that keeps them in it (+2, B minor), not onto D minor
    expect(engine.alignOffset.value).toBe(2)
    engine.steps.value = engine.steps.value.map((st: any, i: number) => ({ ...st, notes: i === 0 ? [57, 61, 64] : st.notes })) // A C# E
    expect(engine.alignOffset.value).toBe(5) // A major → D major: up a 4th
    ui.seqGenKeyFromProg = false
    expect(engine.alignOffset.value).toBe(0)
  })
  it("a chord announced ahead (CLK SYS: its time): pending, taken by its time — not by the steps before it", async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'degree'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    ;(midiStore.sendNoteOn as any).mockRestore()
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 7, name: 'G', pcs: [2, 7, 11], note: 55, at: performance.now() + 200 } }))
    expect(engine.dynamicDegreeShift.value).toBe(0) // not yet: it sounds in 200 ms
    midiStore.sendNoteOn(55, 100, 1, MidiSource.CHORD_PROG) // its notes at its time
    await flush()
    expect(engine.dynamicDegreeShift.value).toBe(-3) // G: three degrees down (the nearest way)
    // a chord now (at: its tick's time, no lead): at once, before its notes
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 2, name: 'Dm', pcs: [2, 5, 9], note: 62, at: performance.now() } }))
    expect(engine.dynamicDegreeShift.value).toBe(1)
  })
  it("a lane started while the Chord Prog plays: on its chord from the first step", async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'degree'
    engine.selectedKey.value = 'C'
    engine.selectedScale.value = 'Major'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    useChordProgStore().isPlaying = true
    window.dispatchEvent(new CustomEvent('cp-chord-on', { detail: { rootPc: 9, name: 'Am', pcs: [0, 4, 9], note: 57, at: performance.now() } }))
    expect(engine.dynamicDegreeShift.value).toBe(0) // stopped: nothing moves
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    expect(engine.dynamicDegreeShift.value).toBe(-2) // Am in C major
  })
  it("Play / Stop independent of the Chord Prog: its chords don't start it, its stop doesn't stop it; playing, they transpose it", async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'chromatic'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    useUiStore().seqAutoStart = true
    ;(midiStore.sendNoteOn as any).mockRestore() // the Chord Prog's real note: it reaches the app listeners
    midiStore.sendNoteOn(57, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.isPlaying.value).toBe(false)
    window.dispatchEvent(new CustomEvent('seq-bank-cue', { detail: { idx: 3, fromChordProg: true } }))
    await flush()
    expect(useStepSequencerStore().activeBankIndex).toBe(0) // the Chord Prog's section cue: not while stopped
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    midiStore.sendNoteOn(57, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.dynamicMidiTranspose.value).toBe(-3) // root 60 → A 57
    window.dispatchEvent(new CustomEvent('cp-chord-release'))
    await flush()
    expect(engine.isPlaying.value).toBe(true)
  })

  it('a routed keyboard still auto-starts it; stopped by the user it is held off until started again', async () => {
    const { engine } = setup()
    useUiStore().seqFollowMode = 'chromatic'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    useUiStore().seqAutoStart = true
    ;(midiStore.sendNoteOn as any).mockRestore()
    const key = (note: number) => midiStore.sendNoteOn(note, 100, 1, MidiSource.KEYBOARD)
    key(57)
    await flush()
    expect(engine.isPlaying.value).toBe(true)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: false, sync: 0, user: true } }))
    await flush()
    key(60)
    await flush()
    expect(engine.isPlaying.value).toBe(false) // held off
  })

  it("Seq Free (decoupled): the Chord Prog's chords, stop and section cues are ignored; coupled again, it moves to the held chord", async () => {
    const { engine } = setup()
    const ui = useUiStore()
    ui.seqFollowMode = 'chromatic'
    const midiStore = useMidiStore()
    vi.spyOn(midiStore, 'hasExplicitInputRouting').mockReturnValue(true as any)
    vi.spyOn(midiStore, 'isDeviceRoutedToApp').mockReturnValue(true as any)
    ui.seqAutoStart = true
    ;(midiStore.sendNoteOn as any).mockRestore()
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    await flush()
    midiStore.sendNoteOn(57, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.dynamicMidiTranspose.value).toBe(-3)
    ui.seqDecoupled = true
    await flush()
    midiStore.sendNoteOn(62, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.dynamicMidiTranspose.value).toBe(-3) // not moved
    window.dispatchEvent(new CustomEvent('seq-bank-cue', { detail: { idx: 3, fromChordProg: true } }))
    await flush()
    expect(rigReports.queued.seq ?? null).toBe(null) // the Chord Prog's section cue: ignored
    window.dispatchEvent(new CustomEvent('seq-bank-cue', { detail: { idx: 3 } }))
    await flush()
    expect(rigReports.queued.seq).toBe(3) // a cue of the user's own (Rig pad, Control Map): taken
    // coupled again: at once onto the chord the Chord Prog holds (D)
    ui.seqDecoupled = false
    await flush()
    expect(engine.dynamicMidiTranspose.value).toBe(2)
    window.dispatchEvent(new CustomEvent('cp-chord-release'))
    await flush()
    expect(engine.isPlaying.value).toBe(true)
    // decoupled and stopped: the chords don't start it
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: false } }))
    ui.seqDecoupled = true
    await flush()
    midiStore.sendNoteOn(60, 100, 1, MidiSource.CHORD_PROG)
    await flush()
    expect(engine.isPlaying.value).toBe(false)
  })

  it('CLK SYS: plays on the system clock (a step falls due → its notes go out)', async () => {
    const { engine, on } = setup()
    engine.systemClock.value = true
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    await flush() // the clock switch's own restart logic settles (not playing: nothing)
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: true } }))
    for (let i = 0; i < 5; i++) await flush()
    expect(ticker).not.toBeNull()
    now = 1100 // past the start (now + 20 ms)
    ticker!()
    expect(on.sort()).toEqual([60, 64])
  })

  it('Sequencer Scale: lanes on Seq share it (changed from any of them), Own gives the lane its own back', async () => {
    const { engine } = setup()
    const ui = useUiStore()
    const bass = useSequencerEngine('bass')
    engine.selectedKey.value = 'D'; engine.selectedScale.value = 'Dorian'
    bass.selectedKey.value = 'A'; bass.selectedScale.value = 'Minor'
    await flush()
    Object.assign(ui.seqScale, { key: 'E', scale: 'Minor' })
    engine.setScaleFollow(true); bass.setScaleFollow(true)
    await flush()
    expect([engine.selectedKey.value, engine.selectedScale.value]).toEqual(['E', 'Minor'])
    expect([bass.selectedKey.value, bass.selectedScale.value]).toEqual(['E', 'Minor'])
    // changed in the Main lane: the shared scale and the Bass lane follow
    engine.selectedKey.value = 'G'
    await flush()
    expect(ui.seqScale.key).toBe('G')
    expect(bass.selectedKey.value).toBe('G')
    // Own: the Main's own key / scale back; the Bass stays on the shared one
    engine.setScaleFollow(false)
    await flush()
    expect([engine.selectedKey.value, engine.selectedScale.value]).toEqual(['D', 'Dorian'])
    expect(bass.selectedKey.value).toBe('G')
  })

  it("Studio page: Oct moves the pattern and its octave; Time / Direction step", async () => {
    const { engine } = setup()
    const oct = engine.selectedOctave.value
    expect(engine.shiftOctave(1)).toBe(true)
    expect(engine.selectedOctave.value).toBe(oct + 1)
    expect(engine.steps.value[0].notes).toEqual([72, 76])
    engine.selectedOctave.value = 8
    expect(engine.shiftOctave(1)).toBe(false)
    engine.tempoMultiplier.value = engine.TEMPO_MULTIPLIERS.find((t: any) => t.label === '1/16')
    engine.stepTime(1)
    expect(engine.tempoMultiplier.value.label).toBe('1/16T')
    engine.stepTime(-1); engine.stepTime(-1)
    expect(engine.tempoMultiplier.value.label).toBe('1/32.')
    engine.sequenceDirection.value = 'random'
    engine.nextDirection()
    expect(engine.sequenceDirection.value).toBe('up')
  })

  it('MIDI Learn Density: 0–127 → Generate Density 0–100 %', () => {
    const { engine } = setup()
    window.dispatchEvent(new CustomEvent('seq-density-set', { detail: { value: 127 } }))
    expect(engine.genDensity.value).toBe(100)
    window.dispatchEvent(new CustomEvent('seq-density-set', { detail: { value: 64 } }))
    expect(engine.genDensity.value).toBe(50)
  })

  it('priorities: the Seq flag counts only when the Chord Prog does not lead the lane', async () => {
    const { engine } = setup()
    const ui = useUiStore()
    Object.assign(ui.seqScale, { key: 'E', scale: 'Minor' })
    ui.seqKeyMode.main = 'cp'; ui.seqDecoupled = false
    engine.selectedKey.value = 'D'
    engine.setScaleFollow(true)
    await flush()
    expect(engine.scaleSource.value).toBe('cp')
    expect(engine.selectedKey.value).toBe('D') // CP leads: the Sequencer Scale not applied
    engine.selectedKey.value = 'F' // (a CP Generate) — not written into the Sequencer Scale
    await flush()
    expect(ui.seqScale.key).toBe('E')
    ui.seqDecoupled = true // the Chord Prog OFF: the Sequencer Scale
    await flush()
    expect(engine.scaleSource.value).toBe('seq')
    expect([engine.selectedKey.value, engine.selectedScale.value]).toEqual(['E', 'Minor'])
  })
})
