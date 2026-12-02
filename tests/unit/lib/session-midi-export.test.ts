import { describe, it, expect } from 'vitest'
import { parseMidi } from 'midi-file'
import { notesToMidi, seqBankNotes, chordSlotNotes, clipNotes, sessionMidiFiles, TPB } from '@/lib/session-midi-export'

const ons = (bytes: Uint8Array) => {
  let t = 0
  const out: { t: number; note: number; ch: number }[] = []
  for (const e of parseMidi(bytes).tracks[0] as any[]) {
    t += e.deltaTime
    if (e.type === 'noteOn' && e.velocity > 0) out.push({ t, note: e.noteNumber, ch: e.channel })
  }
  return out
}
const endTick = (bytes: Uint8Array) => (parseMidi(bytes).tracks[0] as any[]).reduce((a, e) => a + e.deltaTime, 0)

const drumTrack = (note: number, hits: number[]) => ({
  midiNote: note, length: 16, muted: false, solo: false,
  steps: Array.from({ length: 16 }, (_, i) => ({ active: hits.includes(i), velocity: 100, accent: false, tie: 0, ratchet: 1 })),
}) as any

describe('session-midi-export', () => {
  it('notesToMidi: a valid file, its notes, ends at endTick', () => {
    const b = notesToMidi([{ tick: 0, len: 120, pitch: 60, velocity: 100, channel: 3 }], 120, 'x', TPB * 4)
    expect(ons(b)).toEqual([{ t: 0, note: 60, ch: 2 }])
    expect(endTick(b)).toBe(TPB * 4)
  })

  it('seqBankNotes: 16ths, ties lengthen, empty bank → null', () => {
    const steps = Array.from({ length: 16 }, () => ({ active: false, notes: [60] }))
    expect(seqBankNotes({ numSteps: 16, steps }, 1)).toBeNull()
    steps[2] = { active: true, notes: [62, 65], gate: 50, tieSteps: 1 } as any
    const r = seqBankNotes({ numSteps: 16, steps }, 2)!
    expect(r.notes.map(n => [n.tick, n.pitch, n.len])).toEqual([[240, 62, 60 + 120], [240, 65, 180]])
    expect(r.endTick).toBe(16 * 120)
  })

  it('chordSlotNotes: each step its duration, inactive steps a rest, transpose', () => {
    const r = chordSlotNotes({ numSteps: 3, steps: [
      { active: true, notes: [60, 64, 67], duration: '1m', gate: 100 },
      { active: false, notes: [], duration: '2n' },
      { active: true, notes: [62], duration: '4n', transpose: 2 },
    ] }, 1)!
    expect(r.notes.map(n => [n.tick, n.pitch])).toEqual([[0, 60], [0, 64], [0, 67], [TPB * 6, 64]])
    expect(r.endTick).toBe(TPB * 7)
  })

  it('clipNotes: sixteenths, its loop length', () => {
    const r = clipNotes({ steps: 32, notes: [{ step: 4, len: 2, pitch: 48, velocity: 90, channel: 5 }] })!
    expect(r.notes[0]).toMatchObject({ tick: 480, len: 240, channel: 5 })
    expect(r.endTick).toBe(32 * 120)
  })

  it('sessionMidiFiles: a folder per kind, empty slots left out, names', () => {
    const seqSteps = Array.from({ length: 16 }, (_, i) => ({ active: i === 0, notes: [60] }))
    const files = sessionMidiFiles({
      bpm: 100,
      chord: { slots: [{ numSteps: 1, steps: [{ active: true, notes: [60], duration: '1m' }] }, { numSteps: 8, steps: [] }], channel: 1 },
      drum: { sequences: { A: [drumTrack(36, [0, 8]), drumTrack(38, [4, 12])], B: [drumTrack(36, [])] } },
      seq: { banks: [null, { numSteps: 16, steps: seqSteps }], channel: 1 },
      bass: { banks: [{ numSteps: 16, steps: seqSteps }], channel: 2 },
      arp: { banks: [], channel: 3 },
      captures: [null, null, { steps: 16, notes: [{ step: 0, len: 1, pitch: 72, velocity: 100, channel: 1 }] }],
      nameOf: (k, i) => (k === 'chord' && i === 0 ? 'Verse' : ''),
    })
    expect(Object.keys(files).sort()).toEqual([
      'Bass/Bass_A.mid', 'Capt/Capt_C3.mid', 'Chord/Chord_A_Verse.mid', 'Drum/Drum_A.mid', 'Seq/Seq_B.mid',
    ])
    expect(ons(files['Drum/Drum_A.mid']).map(e => [e.t, e.note, e.ch])).toEqual([[0, 36, 9], [480, 38, 9], [960, 36, 9], [1440, 38, 9]])
  })

  it('sessionMidiFiles: the Drum Machine bassline goes to DM_Bass/DM_Bass_*, not into the drums', () => {
    const bassVoice = { length: 16, muted: false, solo: false, steps: Array.from({ length: 16 }, (_, i) => ({ active: i === 0, note: 40, velocity: 100, tie: 0 })) } as any
    const files = sessionMidiFiles({
      bpm: 120,
      drum: { sequences: { A: [drumTrack(36, [0]), drumTrack(37, [0])] }, basslineSequences: { A: [bassVoice] }, basslineSourceSlots: [1], bassChannel: 3 },
    })
    expect(ons(files['Drum/Drum_A.mid']).map(e => e.note)).toEqual([36])
    expect(ons(files['DM_Bass/DM_Bass_A.mid'])).toEqual([{ t: 0, note: 40, ch: 2 }])
  })
})
