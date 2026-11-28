import { describe, it, expect } from 'vitest'
import { NoteTransposer } from '@/lib/note-transpose'
import { parseRigAction, isContinuousRigAction, transposeParam, rigActionCatalog, TRANSPOSE_CYCLE, nextTransposeIndex } from '@/lib/rig-actions'

describe('NoteTransposer', () => {
  it('moves the notes of a source, not the others', () => {
    const t = new NoteTransposer()
    t.set('CHORD_PROG', 12)
    expect(t.on('CHORD_PROG', 0, 60).note).toBe(72)
    expect(t.on('DRUM_MACHINE', 9, 36).note).toBe(36)
    expect(t.get('SEQ_BASS')).toBe(0)
  })
  it('a note-off goes out on its note-on pitch after the transpose is released', () => {
    const t = new NoteTransposer()
    t.set('SEQUENCER2', -24)
    expect(t.on('SEQUENCER2', 1, 64).note).toBe(40)
    t.set('SEQUENCER2', 0)
    expect(t.off('SEQUENCER2', 1, 64)).toBe(40)
    expect(t.off('SEQUENCER2', 1, 64)).toBe(64)
  })
  it('keeps channels and devices apart and clamps to 0–127', () => {
    const t = new NoteTransposer()
    t.set('CHORD_PROG', 24)
    t.on('CHORD_PROG', 0, 120, 'Bass Synth')
    t.set('CHORD_PROG', 0)
    expect(t.off('CHORD_PROG', 0, 120)).toBe(120)
    expect(t.off('CHORD_PROG', 0, 120, 'Bass Synth')).toBe(127)
  })
  it('a note-on on a note still sounding on another pitch ends that one first', () => {
    const t = new NoteTransposer()
    t.set('ARP', 12)
    t.on('ARP', 0, 60)
    t.set('ARP', 0)
    expect(t.on('ARP', 0, 60)).toEqual({ note: 60, endFirst: 72 })
    expect(t.off('ARP', 0, 60)).toBe(60)
    t.set('ARP', 12)
    expect(t.on('ARP', 0, 60)).toEqual({ note: 72, endFirst: null })
    expect(t.on('ARP', 0, 60)).toEqual({ note: 72, endFirst: null })
  })
})

describe('rig actions: lane Key and Transpose', () => {
  it('parses them', () => {
    expect(parseRigAction('rig_seq_key_bass')).toEqual({ kind: 'seq_key', app: 'bass' })
    expect(parseRigAction('rig_seq_key')).toBeNull()
    expect(parseRigAction('rig_seq_key_chord')).toBeNull()
    expect(parseRigAction('rig_seq_mod_arp')).toEqual({ kind: 'seq_mod', app: 'arp' })
    expect(parseRigAction('rig_seq_mod_drum')).toBeNull()
    expect(isContinuousRigAction({ kind: 'seq_mod', app: 'seq' })).toBe(false)
    expect(parseRigAction(transposeParam('chord'))).toEqual({ kind: 'transpose', app: 'chord' })
    expect(parseRigAction('rig_transpose_arp')).toEqual({ kind: 'transpose', app: 'arp' })
    expect(parseRigAction('rig_transpose_drum')).toBeNull()
    expect(isContinuousRigAction({ kind: 'transpose', app: 'seq' })).toBe(false)
  })
  it('Transpose cycles 0 +12 +24 +12 0 −12 −24 −12 0', () => {
    const seen: number[] = []
    let i = 0
    for (let k = 0; k < 9; k++) { seen.push(TRANSPOSE_CYCLE[i]); i = nextTransposeIndex(i) }
    expect(seen).toEqual([0, 12, 24, 12, 0, -12, -24, -12, 0])
  })
  it('the catalog has them, every name parses', () => {
    const names = rigActionCatalog().map(c => c.paramName)
    expect(names).toEqual(expect.arrayContaining(['rig_seq_key_seq', 'rig_seq_key_bass', 'rig_seq_key_arp', 'rig_seq_mod_seq', 'rig_seq_mod_bass', 'rig_seq_mod_arp']))
    expect(names.filter(n => n.startsWith('rig_transpose_'))).toEqual(['rig_transpose_chord', 'rig_transpose_seq', 'rig_transpose_bass', 'rig_transpose_arp'])
    for (const n of names) expect(parseRigAction(n)).not.toBeNull()
  })
})

describe('rig actions: lane focus', () => {
  it('parses them', () => {
    expect(parseRigAction('rig_focus_drum')).toEqual({ kind: 'focus', app: 'drum' })
    expect(parseRigAction('rig_focus_arp')).toEqual({ kind: 'focus', app: 'arp' })
    expect(parseRigAction('rig_focus_prev')).toEqual({ kind: 'focus_prev' })
    expect(parseRigAction('rig_focus_next')).toEqual({ kind: 'focus_next' })
    expect(parseRigAction('rig_focus_x')).toBeNull()
  })
})
