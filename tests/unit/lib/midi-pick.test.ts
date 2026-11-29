import { describe, it, expect } from 'vitest'
import { pickFromMidi } from '@/lib/midi-pick'

describe('pickFromMidi', () => {
  const L = ['House', 'Techno', 'Acid', 'Trance']
  it('a CC sweeps the list 0 → 127', () => {
    expect(pickFromMidi(L, 'Acid', { value: 0 })).toBe('House')
    expect(pickFromMidi(L, 'Acid', { value: 127 })).toBe('Trance')
    expect(pickFromMidi(L, 'House', { value: 43 })).toBe('Techno')
    expect(pickFromMidi(L, 'House', { value: 300 })).toBe('Trance')
  })
  it('a note steps to the next, wrapping', () => {
    expect(pickFromMidi(L, 'Acid', { value: 100, fromNote: true })).toBe('Trance')
    expect(pickFromMidi(L, 'Trance', { fromNote: true })).toBe('House')
  })
  it('an empty list keeps the value', () => {
    expect(pickFromMidi([], 'x', { value: 64 })).toBe('x')
  })
})
