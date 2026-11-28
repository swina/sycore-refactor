import { describe, it, expect } from 'vitest'
import { shiftChord, cadenceChord, varyChords, fillWithVariations, varyKeyOf } from '@/lib/chord-vary'
import { generateStyled } from '@/lib/chord-gen-style'

const pcs = (notes: number[]) => [...new Set(notes.map(n => ((n % 12) + 12) % 12))].sort((a, b) => a - b)
const C_MAJOR = { root: 0, scale: [0, 2, 4, 5, 7, 9, 11] }
const A_MINOR = { root: 9, scale: [0, 2, 3, 5, 7, 8, 10] }
const C = { chordName: 'C', notes: [36, 60, 64, 67] }
const F = { chordName: 'F', notes: [41, 60, 65, 69] }
const G = { chordName: 'G', notes: [43, 62, 67, 71] }
const Am = { chordName: 'Am', notes: [45, 60, 64, 69] }
const Dm = { chordName: 'Dm', notes: [38, 62, 65, 69] }
// I V vi IV, constant rnd
const POP = [C, G, Am, F]

describe('chord-vary', () => {
  it('a substitution: two degrees in the scale, the voicing moved with it (C → Am, C → Em)', () => {
    expect(pcs(shiftChord(C, -2, C_MAJOR).notes)).toEqual([0, 4, 9])
    expect(shiftChord(C, -2, C_MAJOR).notes).toEqual([33, 57, 60, 64])
    expect(pcs(shiftChord(C, 2, C_MAJOR).notes)).toEqual([4, 7, 11])
  })

  it('cadences: V in major, the harmonic V in minor, ♭VII and iv borrowed in major', () => {
    expect(pcs(cadenceChord(F, C_MAJOR, 'V').notes)).toEqual([2, 7, 11])        // G
    expect(pcs(cadenceChord(Dm, A_MINOR, 'V').notes)).toEqual([4, 8, 11])       // E (G# raised)
    expect(pcs(cadenceChord(C, C_MAJOR, 'bVII').notes)).toEqual([2, 5, 10])     // Bb
    expect(pcs(cadenceChord(F, C_MAJOR, 'iv').notes)).toEqual([0, 5, 8])        // Fm
  })

  it('varyChords: never the first chord; the cadence on the last; no key → unchanged', () => {
    const out = varyChords(POP, { subs: 1, cadence: 'V', key: C_MAJOR, rnd: () => 0 })
    expect(out[0]).toEqual(C)
    expect(pcs(out[3].notes)).toEqual([2, 7, 11])
    expect(out.slice(1, 3).some((c, i) => pcs(c.notes).join() !== pcs(POP[i + 1].notes).join())).toBe(true)
    expect(varyChords([], { subs: 1 })).toEqual([])
  })

  it('the key of the chords: C major for I V vi IV', () => {
    expect(varyKeyOf(POP)?.root).toBe(0)
  })

  it('fill: Off repeats as before; Light A A′ with the cadence at the end', () => {
    const off = fillWithVariations([POP], 8, 'off')
    expect(off.map(c => c.chordName)).toEqual(['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F'])
    const light = fillWithVariations([POP], 8, 'light', () => 0.3)
    expect(light.slice(0, 4)).toEqual(POP)
    expect(light[4]).toEqual(C)                             // the repeat starts as the progression
    expect(pcs(light[7].notes)).toEqual([2, 7, 11])         // ends on V, back to the start
    expect(light.slice(4).map(c => pcs(c.notes).join())).not.toEqual(POP.map(c => pcs(c.notes).join()))
  })

  it('fill: Light on 16 steps varies every other repeat (A A′ A A″); Strong every repeat', () => {
    const light = fillWithVariations([POP], 16, 'light', () => 0.3)
    expect(light.slice(8, 12)).toEqual(POP)
    const strong = fillWithVariations([POP], 16, 'strong', () => 0.3)
    for (const c of [1, 2]) expect(strong.slice(c * 4, c * 4 + 4).map(x => pcs(x.notes).join())).not.toEqual(POP.map(x => pcs(x.notes).join()))
  })

  it('fill: two progressions A B, no repeat → as they are (no cadence)', () => {
    const B = [Am, F, C, G]
    expect(fillWithVariations([POP, B], 8, 'strong', () => 0.3)).toEqual([...POP, ...B])
  })

  it('generateStyled: Off as before (the 4 chords twice); Light varies the second half', () => {
    const data = { 'C Hopeful · I V vi IV': POP }
    const base = { data, selectedKey: 0, keyMode: null, root: null, style: 'Pop', numSteps: 8, rnd: () => 0.3 }
    const off = generateStyled({ ...base })!
    expect(off.steps.slice(4).map(s => s.notes)).toEqual(off.steps.slice(0, 4).map(s => s.notes))
    const light = generateStyled({ ...base, variation: 'light' })!
    expect(light.steps).toHaveLength(8)
    expect(light.steps.slice(4).map(s => s.notes)).not.toEqual(light.steps.slice(0, 4).map(s => s.notes))
  })

  it('generateStyled Strong: a second progression of the file in between (A B)', () => {
    const B = [Am, F, C, G]
    const data = { 'C Hopeful · I V vi IV': POP, 'C Dark · vi IV I V': B }
    const g = generateStyled({ data, selectedKey: 0, keyMode: null, root: null, style: 'Pop', numSteps: 8, rnd: () => 0.3, variation: 'strong' })!
    const first = g.steps.slice(0, 4).map(s => pcs(s.notes).join())
    const second = g.steps.slice(4).map(s => pcs(s.notes).join())
    expect(second).not.toEqual(first)
    expect([POP, B].map(p => p.map(c => pcs(c.notes).join()))).toContainEqual(second)
  })
})

import { createPinia, setActivePinia } from 'pinia'
import { useChordProgStore } from '@/stores/useChordProgStore'
import { slotName } from '@/lib/slot-names'

describe('Chord Prog: Vary', () => {
  it('the active slot varied into the next empty one: same steps, a cadence at the end, named ′; the active stays', () => {
    localStorage.clear()
    setActivePinia(createPinia())
    const cp = useChordProgStore()
    expect(cp.varyTarget()).toBe(-1) // no chords
    cp.numSteps = 4
    POP.forEach((c, i) => cp.setStep(i, { chordName: c.chordName, notes: [...c.notes], active: true, duration: '1m' }))
    expect(cp.varyTarget()).toBe(1)
    expect(cp.varyToSlot(1, () => 0)).toBe(true)
    const b = cp.slots[1]
    expect(b.numSteps).toBe(4)
    expect(b.steps[0].notes).toEqual(C.notes)
    expect(pcs(b.steps[3].notes)).toEqual([2, 7, 11])
    expect(b.steps.slice(0, 4).every(s => s.active && s.duration === '1m')).toBe(true)
    expect(cp.activeSlotIndex).toBe(0)
    expect(slotName('chord', 1)).toBe('A′')
    expect(cp.varyTarget()).toBe(2) // B taken now
  })
})
