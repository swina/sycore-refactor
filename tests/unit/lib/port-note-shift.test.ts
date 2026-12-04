import { describe, it, expect } from 'vitest'
import { PortNoteShift } from '@/lib/port-note-shift'

describe('PortNoteShift', () => {
  it('moves the notes leaving one port, not the others', () => {
    const s = new PortNoteShift()
    s.set('MicroFreak', 12)
    expect(s.apply('MicroFreak', [0x90, 60, 100])).toEqual([0x90, 72, 100])
    expect(s.apply('Other', [0x90, 60, 100])).toEqual([0x90, 60, 100])
  })

  it('a note-off goes out on its note-on\'s pitch, even after the shift changed', () => {
    const s = new PortNoteShift()
    s.set('MF', 12)
    s.apply('MF', [0x92, 60, 100])
    s.set('MF', -24)
    expect(s.apply('MF', [0x82, 60, 0])).toEqual([0x82, 72, 0])
    // note-on at velocity 0 is a note-off too
    s.apply('MF', [0x92, 64, 100])
    expect(s.apply('MF', [0x92, 64, 0])).toEqual([0x92, 40, 0])
  })

  it('back to 0: the sounding notes still end on their pitch, new ones go out as played', () => {
    const s = new PortNoteShift()
    s.set('MF', 12)
    s.apply('MF', [0x90, 60, 100])
    s.set('MF', 0)
    expect(s.get('MF')).toBe(0)
    expect(s.apply('MF', [0x90, 62, 100])).toEqual([0x90, 62, 100])
    expect(s.apply('MF', [0x80, 60, 0])).toEqual([0x80, 72, 0])
  })

  it('leaves CCs, SysEx and longer messages alone; clamps to 0..127', () => {
    const s = new PortNoteShift()
    s.set('MF', 36)
    const cc = [0xb0, 74, 10]
    expect(s.apply('MF', cc)).toBe(cc)
    const sx = [0xf0, 0x00, 0x20, 0x6b, 0xf7]
    expect(s.apply('MF', sx)).toBe(sx)
    expect(s.apply('MF', [0x90, 120, 90])).toEqual([0x90, 127, 90])
  })
})
