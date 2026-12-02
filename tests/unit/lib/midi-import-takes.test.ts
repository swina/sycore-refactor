import { describe, it, expect } from 'vitest'
import { notesToMidi, takesMidiFiles, sessionMidiFiles } from '@/lib/session-midi-export'
import { readMidiNotes, appOfPath, targetOfName, midiToTake, seqTakeData, chordTakeData, styleOfName } from '@/lib/midi-import-takes'

const ctx = { drumPadNotes: () => [36, 38, 42], drumTranspose: 0, bassVoices: () => 1 }
const seqBank = (on: number[]) => ({
  numSteps: 16,
  steps: Array.from({ length: 16 }, (_, i) => ({ active: on.includes(i), notes: [60 + i], velocity: 90, gate: 50, tieSteps: 0 })),
})

describe('History export', () => {
  it('one file per take, empty takes left out, folder + date + slot + kind', () => {
    const at = new Date(2026, 11, 2, 15, 42, 58).getTime()
    const files = takesMidiFiles({
      bpm: 120,
      takes: [
        { id: '1', app: 'seq', target: 3, kind: 'gen', at, data: seqBank([0, 4]) },
        { id: '2', app: 'seq', target: 3, kind: 'before', at, data: seqBank([]) },
        { id: '3', app: 'chord', target: 4, kind: 'start', at, data: { numSteps: 8, steps: [] } },
        { id: '4', app: 'capt', target: 0, kind: 'gen', at, data: null },
        { id: '5', app: 'drum', target: 'G', kind: 'gen', source: 'ai', at, data: [Array.from({ length: 16 }, (_, i) => ({ active: i % 4 === 0, velocity: 100, accent: false, ratchet: 1, tie: 0 }))] },
      ],
      drumTracks: { G: [{ midiNote: 36, length: 16 } as any] },
    })
    expect(Object.keys(files).sort()).toEqual(['Drum/2026-12-02_15-42-58_G_AI.mid', 'Seq/2026-12-02_15-42-58_Bank4_GEN.mid'])
  })
})

describe('History: the style', () => {
  it('in the exported name, read back on import', () => {
    const at = new Date(2026, 11, 2, 15, 42, 58).getTime()
    const files = takesMidiFiles({ bpm: 120, takes: [{ id: '1', app: 'seq', target: 3, kind: 'gen', at, data: seqBank([0]), style: 'Berlin School · A Minor' }] })
    const path = Object.keys(files)[0]
    expect(path).toBe('Seq/2026-12-02_15-42-58_Bank4_GEN_Berlin-School_A-Minor.mid')
    expect(styleOfName(path)).toBe('Berlin School · A Minor')
    expect(midiToTake(path, files[path], ctx)!.style).toBe('Berlin School · A Minor')
    expect(styleOfName('Seq/Seq_A.mid')).toBeUndefined()
    expect(styleOfName('Seq/2026-12-02_15-42-58_Bank4_GEN.mid')).toBeUndefined()
  })
})

describe('History import', () => {
  it('kind and slot from the folder / the name', () => {
    expect(appOfPath('Seq/2026-12-02_15-42-58_Bank4_GEN.mid')).toBe('seq')
    expect(appOfPath('Arp/Arp_C.mid')).toBe('arp')
    expect(appOfPath('Bass/Bass_A.mid')).toBe('seqbass')
    expect(appOfPath('DM_Bass/DM_Bass_B.mid')).toBe('bass')
    expect(appOfPath('DM_Bass_B.mid')).toBe('bass')
    expect(appOfPath('Bass_A.mid')).toBe('seqbass')
    expect(targetOfName('Arp/2026-12-02_15-42-58_Arp3_GEN.mid', 'arp')).toBe(2)
    expect(targetOfName('Bass/2026-12-02_15-42-58_Bass2_GEN.mid', 'seqbass')).toBe(1)
    expect(appOfPath('Drum_A.mid')).toBe('drum')
    expect(appOfPath('whatever.mid')).toBe('seq')
    expect(targetOfName('Seq/2026-12-02_15-42-58_Bank4_GEN.mid', 'seq')).toBe(3)
    expect(targetOfName('Chord/Chord_C_Verse.mid', 'chord')).toBe(2)
    expect(targetOfName('Drum/2026-12-02_15-41-10_G_BEFORE.mid', 'drum')).toBe('G')
    expect(targetOfName('Capt/Capt_C3.mid', 'capt')).toBe(2)
    expect(targetOfName('Capt/2026-12-02_23-21-30_S1_GEN.mid', 'capt')).toBe(0)
  })

  it('a file without notes is not a take', () => {
    expect(midiToTake('Seq/x.mid', notesToMidi([], 120, 'x', 1920), ctx)).toBeNull()
  })

  it('Seq round trip: steps, notes, velocity, length', () => {
    const files = sessionMidiFiles({ bpm: 120, seq: { banks: [seqBank([0, 5, 10])], channel: 1 } })
    const t = midiToTake('Seq/Seq_A.mid', files['Seq/Seq_A.mid'], ctx)!
    expect(t.app).toBe('seq')
    const d = t.data as ReturnType<typeof seqTakeData>
    expect(d.numSteps).toBe(16)
    expect(d.steps.map((s, i) => (s.active ? [i, s.notes[0], s.velocity, s.gate] : null)).filter(Boolean)).toEqual([[0, 60, 90, 50], [5, 65, 90, 50], [10, 70, 90, 50]])
  })

  it('Chord round trip: a step per chord, its duration', () => {
    const slot = { numSteps: 2, steps: [
      { active: true, notes: [57, 60, 64], duration: '1m', gate: 90, velocity: 100 },
      { active: true, notes: [55, 59, 62], duration: '2n', gate: 90, velocity: 100 },
    ] }
    const files = sessionMidiFiles({ bpm: 120, chord: { slots: [slot], channel: 1 } })
    const d = midiToTake('Chord/Chord_A.mid', files['Chord/Chord_A.mid'], ctx)!.data as ReturnType<typeof chordTakeData>
    expect(d.numSteps).toBe(2)
    expect(d.steps.slice(0, 2).map(s => [s.notes, s.duration])).toEqual([[[57, 60, 64], '1m'], [[55, 59, 62], '2n']])
  })

  it('Drum: the notes onto the pads playing them, others left out', () => {
    const b = notesToMidi([
      { tick: 0, len: 120, pitch: 36, velocity: 100, channel: 10 },
      { tick: 480, len: 120, pitch: 38, velocity: 90, channel: 10 },
      { tick: 480, len: 120, pitch: 99, velocity: 90, channel: 10 },
    ], 120, 'd', 1920)
    const d = midiToTake('Drum/Drum_B.mid', b, ctx)!
    expect(d.target).toBe('B')
    const steps = d.data as any[][]
    expect(steps[0][0].active && steps[1][4].active).toBe(true)
    expect(steps.flat().filter(s => s.active).length).toBe(2)
  })

  it('reads every track and channel', () => {
    const m = readMidiNotes(notesToMidi([{ tick: 240, len: 60, pitch: 50, velocity: 80, channel: 4 }], 100, 'x'))
    expect(m.notes).toEqual([{ tick: 240, len: 60, pitch: 50, velocity: 80, channel: 4 }])
  })
})
