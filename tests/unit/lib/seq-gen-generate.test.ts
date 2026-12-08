import { describe, it, expect } from 'vitest'
import { generatePattern } from '@/lib/seq-gen/generate'
import { SCALES, NOTE_NAMES } from '@/lib/seq-gen/styles'
import { seededRng } from '@/lib/seq-gen/rhythm'

// Generate as a pure function (moved from the Sequencer engine): the settings in, the steps out.
const base = {
  style: 'House', key: 'A', scale: 'Minor', octave: 3, octaveRange: 1, numSteps: 16,
  arpMode: 'up', arpNotes: 'chord', rhythmMode: 'weighted', euclidRotation: 0, syncopation: 0,
  density: 50, melodyMode: 'line', chordsEnabled: false, chordAlt: false, maxPolyphony: 3,
}
const inScale = (n: number, key: string, scale: string) =>
  SCALES[scale].includes(((n - NOTE_NAMES.indexOf(key)) % 12 + 12) % 12)

describe('generatePattern', () => {
  it('melodic: numSteps steps, Density of them on, every note in the key', () => {
    const out = generatePattern({ ...base, rng: seededRng(1) })!
    expect(out).toHaveLength(16)
    expect(out.filter(s => s.active)).toHaveLength(8)
    for (const s of out.filter(s => s.active)) expect(inScale(s.notes[0], 'A', 'Minor')).toBe(true)
  })

  it('chords: up to Poly notes per step', () => {
    const out = generatePattern({ ...base, chordsEnabled: true, maxPolyphony: 4 })!
    const on = out.filter(s => s.active)
    expect(on.length).toBeGreaterThan(0)
    expect(Math.max(...on.map(s => s.notes.length))).toBeLessThanOrEqual(4)
  })

  it('own styles: Arpeggio fills every step; a bass style stays in its octave', () => {
    const arp = generatePattern({ ...base, style: 'Arpeggio' })!
    expect(arp.every(s => s.active)).toBe(true)
    const bass = generatePattern({ ...base, style: 'Root-5-Oct', octave: 2 })!
    for (const s of bass.filter(s => s.active)) expect(s.notes[0]).toBeLessThan(72)
  })

  it("genParams fills P1–P8; none given: the default step's", () => {
    const withP = generatePattern({ ...base, genParams: () => ({ param1Value: 99 }) })!
    expect(withP[0].param1Value).toBe(99)
    expect(generatePattern(base)![0].param1Value).toBe(64)
  })
})
