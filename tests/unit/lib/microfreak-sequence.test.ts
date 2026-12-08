import { describe, it, expect } from 'vitest'
import { unpack7, parsePresetStream, findParam } from '@/lib/microfreak/sysex'
import {
  readSequence, writeSequence, rowsWithSequence, sequenceFromRows, stepsFromSequencer, MOD_TARGETS, syncDivIndex, sequencesSummary, type SyStep,
} from '@/lib/microfreak/sequence'
import p1 from '../../fixtures/microfreak-preset-001.json'
import a454 from '../../fixtures/microfreak-seq-454a.json'
import b454 from '../../fixtures/microfreak-seq-454b.json'

const notesOf = (s: { notes: number[] }[]) => s.map(x => x.notes.join('+') || '-')

describe('MicroFreak sequences', () => {
  it('reads a recording: notes, rests, a chord (454, Seq A)', () => {
    const a = sequenceFromRows((b454 as any).rows, 'A')
    expect(notesOf(a.steps.slice(0, 16))).toEqual(['48', '-', '48', '-', '52', '55', '59', '55', '48+52', '48', '52', '55', '59', '55', '-', '48'])
    expect(a.steps[1].gate).toBe('rest')
    expect(a.steps[16].gate).toBe('empty')
    expect(a.steps[8].velocities).toEqual([1, 0x30])
    expect(a.selected).toBe(false)
  })

  it('reads ties and the Cutoff lane (454, Seq B)', () => {
    const b = sequenceFromRows((b454 as any).rows, 'B')
    expect(b.steps.slice(0, 3).map(s => s.gate)).toEqual(['tie', 'tie', 'note'])
    expect(b.steps.slice(5, 11).map(s => s.gate)).toEqual(['tie', 'tie', 'tie', 'tie', 'tie', 'note'])
    expect(b.steps.slice(7, 11).map(s => s.mod[0])).toEqual([null, 0xa6, 0x6a, 0x86])
    expect(b.lanes).toEqual([MOD_TARGETS.Cutoff, null, null, null])
    expect(b.selected).toBe(true)
  })

  it('writes back byte for byte what it read', () => {
    for (const f of [p1, a454, b454] as any[]) {
      const orig = unpack7(f.rows)
      const b = new Uint8Array(orig)
      for (const id of ['A', 'B'] as const) {
        const s = readSequence(orig, id)
        writeSequence(b, id, s.steps, s.lanes, false)
      }
      expect(Array.from(b)).toEqual(Array.from(orig))
    }
  })

  it('a Sequencer bank → steps: chords at 4, ties over rests, legato into a note, P1 → Cutoff', () => {
    const src: SyStep[] = [
      { active: true, notes: [48], velocity: 100, tieSteps: 2, param1Value: 127 },
      { active: false, notes: [60], velocity: 100 },
      { active: false, notes: [60], velocity: 100 },
      { active: true, notes: [60, 64, 67, 71, 74], velocity: 200, tieSteps: 1, param1Value: 0 },
      { active: true, notes: [62], velocity: 90 },
      { active: false, notes: [60], velocity: 100 },
    ]
    const { steps, length, lanes } = stepsFromSequencer(src, 6, { p1ToCutoff: true })
    expect(length).toBe(6)
    expect(steps.map(s => s.gate)).toEqual(['tie', 'tie', 'note', 'tie', 'note', 'rest'])
    expect(steps[1].notes).toEqual([48])
    expect(steps[3].notes).toEqual([60, 64, 67, 71])
    expect(steps[3].velocities).toEqual([127, 127, 127, 127])
    expect(steps[0].mod[0]).toBe(254)                // P1 127: the top, never FF (the unit's "none")
    expect(steps[3].mod[0]).toBe(0)
    expect(lanes[0]).toBe(MOD_TARGETS.Cutoff)
  })

  it('rowsWithSequence writes the steps, the length and turns the sequencer on', () => {
    const { steps, length, lanes } = stepsFromSequencer([{ active: true, notes: [60], velocity: 80 }, { active: false, notes: [], velocity: 0 }], 8)
    const rows = rowsWithSequence((a454 as any).rows, 'B', steps, { length: 8, lanes })
    expect(length).toBe(2)
    const b = unpack7(rows)
    const s = readSequence(b, 'B')
    expect(notesOf(s.steps.slice(0, 3))).toEqual(['60', '-', '-'])
    expect(s.steps[2].gate).toBe('empty')
    expect(s.selected).toBe(true)
    expect(readSequence(b, 'A').selected).toBe(false)
    const p = parsePresetStream(b)
    expect(findParam(p, 'Seq', 'Length')!.index).toBe(4)
    expect(findParam(p, 'Arp', 'SeqOn')!.index).toBe(1)
    // the parameter sections are otherwise untouched
    const before = parsePresetStream(unpack7((a454 as any).rows))
    expect(findParam(p, 'VCF', 'Cutoff')!.value).toBe(findParam(before, 'VCF', 'Cutoff')!.value)
    expect(rows.length).toBe((a454 as any).rows.length)
  })

  it('syncDivIndex: the Sequencer Time as the unit\'s Sync division', () => {
    expect(syncDivIndex('1/16')).toBe(7)          // the factory position (Div 22937 = 7/10)
    expect(syncDivIndex('1/1')).toBe(0)
    expect(syncDivIndex('1/32T')).toBe(10)
    expect(syncDivIndex('1/8T')).toBe(6)
    expect(syncDivIndex('1/16.')).toBeNull()
    expect(syncDivIndex('1/64')).toBeNull()
    expect(syncDivIndex(undefined)).toBeNull()
  })

  it('rowsWithSequence with a div syncs the sequence (Sync on, Div set); without, both stay', () => {
    const { steps } = stepsFromSequencer([{ active: true, notes: [60], velocity: 100 }], 4)
    const before = parsePresetStream(unpack7((a454 as any).rows))
    expect(findParam(before, 'Arp', 'Sync')!.index).toBe(0)
    const p = parsePresetStream(unpack7(rowsWithSequence((a454 as any).rows, 'A', steps, { length: 4, div: syncDivIndex('1/8') })))
    expect(findParam(p, 'Arp', 'Sync')!.index).toBe(1)
    expect(findParam(p, 'Arp', 'Div')!.index).toBe(5)
    const q = parsePresetStream(unpack7(rowsWithSequence((a454 as any).rows, 'A', steps, { length: 4 })))
    expect(findParam(q, 'Arp', 'Sync')!.value).toBe(findParam(before, 'Arp', 'Sync')!.value)
    expect(findParam(q, 'Arp', 'Div')!.value).toBe(findParam(before, 'Arp', 'Div')!.value)
  })

  it('never writes FF on a mod lane (P1 127 → 254; a value over it clamped)', () => {
    const b = unpack7((a454 as any).rows)
    const steps = [{ notes: [60], velocities: [100], gate: 'note' as const, mod: [300, null, null, null] }]
    writeSequence(b, 'A', steps, [MOD_TARGETS.Cutoff, null, null, null])
    expect(readSequence(b, 'A').steps[0].mod[0]).toBe(254)
    const { steps: s2 } = stepsFromSequencer([{ active: true, notes: [60], velocity: 100, param1Value: 127 }], 1, { p1ToCutoff: true })
    expect(s2[0].mod[0]).toBe(254)
  })
})

describe('the sequences of a preset, for the editor display', () => {
  it('A and B with notes, the selected one (454b: B selected)', () => {
    const q = sequencesSummary((b454 as any).rows)!
    expect(q.A.notes).toBeGreaterThan(0)
    expect(q.B.notes).toBeGreaterThan(0)
    expect(q.B.selected).toBe(true)
    expect(q.A.last).toBeGreaterThanOrEqual(16)
  })
  it('not a full preset: null', () => {
    expect(sequencesSummary((b454 as any).rows.slice(0, 48))).toBeNull()
  })
})

import p468 from '../../fixtures/microfreak-preset-468.json'
describe('MicroFreak sequences: the recorded mark', () => {
  it('a written sequence is marked recorded (trailer byte 16 = A5, as the unit\'s own) — 468 had FF and did not play', () => {
    const before = unpack7((p468 as any).rows)
    expect(before[3004 + 16]).toBe(0xff)
    const steps = sequenceFromRows((p468 as any).rows, 'A').steps
    const b = unpack7(rowsWithSequence((p468 as any).rows, 'A', steps, { length: 16 }))
    expect(b[3004 + 16]).toBe(0xa5)
    expect(b[4046 + 16]).toBe(0xff)              // Seq B: not written, left as it was
  })
})

// Decay recorded on the unit as lane 2 (451, Seq B, 2026-12-08): byte 13 a bit per lane, lane code 02 06
import d451 from '../../fixtures/microfreak-preset-451-decay.json'
import { decayValue, MOD_MAX } from '@/lib/microfreak/sequence'
describe('MicroFreak sequences: the Decay lane', () => {
  it('reads lane 2 (Decay) where its bit is set', () => {
    const b = sequenceFromRows((d451 as any).rows, 'B')
    expect(b.lanes).toEqual([MOD_TARGETS.Cutoff, MOD_TARGETS.Decay, null, null])
    expect(b.steps.slice(0, 5).map(s => s.mod[1])).toEqual([0, null, 0x03, 0x15, 0x24])   // step 2: bit off, no value
    expect(b.steps[0].mod[0]).toBe(0x6a)
    expect(sequenceFromRows((d451 as any).rows, 'A').lanes).toEqual([MOD_TARGETS.Cutoff, null, null, null])
  })
  it('writes it back byte for byte', () => {
    const orig = unpack7((d451 as any).rows)
    const b = new Uint8Array(orig)
    for (const id of ['A', 'B'] as const) { const s = readSequence(orig, id); writeSequence(b, id, s.steps, s.lanes, false) }
    expect(Array.from(b)).toEqual(Array.from(orig))
  })
  it('Gate → Decay: each note its gate as the Decay, on the lane after Cutoff (lane 1 without it)', () => {
    const src: SyStep[] = [
      { active: true, notes: [48], velocity: 100, gate: 100, tieSteps: 1, param1Value: 64 },
      { active: false, notes: [], velocity: 0 },
      { active: true, notes: [50], velocity: 100, gate: 25 },
      { active: false, notes: [], velocity: 0 },
    ]
    const r = stepsFromSequencer(src, 4, { p1ToCutoff: true, gateToDecay: 40 })
    expect(r.lanes).toEqual([MOD_TARGETS.Cutoff, MOD_TARGETS.Decay, null, null])
    expect(r.steps.map(s => s.mod[1])).toEqual([decayValue(100, 40), decayValue(100, 40), decayValue(25, 40), null])  // the tie keeps the note's
    expect(decayValue(100, 40)).toBe(Math.round(0.4 * MOD_MAX))
    const only = stepsFromSequencer(src, 4, { gateToDecay: 40 })
    expect(only.lanes).toEqual([MOD_TARGETS.Decay, null, null, null])
    expect(only.steps[2].mod[0]).toBe(decayValue(25, 40))
  })
})
