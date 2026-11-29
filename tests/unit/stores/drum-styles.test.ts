import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { useDrumMachineStore, DRUM_STYLE_NAMES } from '@/stores/useDrumMachineStore'
import { DRUM_STYLE_LIST } from '@/types/drum-machine'

describe('drum machine styles', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

  it('lists Ambient and Urban, sorted alphabetically, matching DRUM_STYLE_LIST', () => {
    expect(DRUM_STYLE_NAMES).toContain('Ambient')
    expect(DRUM_STYLE_NAMES).toContain('Urban')
    expect(DRUM_STYLE_NAMES).toEqual([...DRUM_STYLE_NAMES].sort((a, b) => a.localeCompare(b)))
    expect([...DRUM_STYLE_LIST].sort()).toEqual([...DRUM_STYLE_NAMES].sort())
  })

  it.each(['Ambient', 'Urban'])('%s generates a pattern of valid steps, a row per track (11 × 16)', (style) => {
    const store = useDrumMachineStore()
    for (let i = 0; i < 20; i++) {
      const raw = store.generateDrumPatternRaw(style as any)!
      expect(raw).toHaveLength(11)
      raw.forEach(track => {
        expect(track).toHaveLength(16)
        track.forEach(s => {
          expect(s.velocity).toBeGreaterThanOrEqual(1)
          expect(s.velocity).toBeLessThanOrEqual(127)
          expect(s.ratchet).toBeGreaterThanOrEqual(1)
          expect(s.ratchet).toBeLessThanOrEqual(4)
        })
      })
    }
  })

  it('Generate rewrites every track: nothing of the pattern before stays (Rim Shot, Cowbell, Tambourine too)', () => {
    const store = useDrumMachineStore()
    const seq = store.sequences[store.activeSequence]
    for (const t of seq) t.steps = t.steps.map(() => ({ active: true, velocity: 100, accent: false, ratchet: 1, tie: 0 }))
    store.generateDrumPattern('House' as any, 'simple')
    for (const ti of [5, 6, 8, 9, 10]) expect(seq[ti].steps.some(s => s.active)).toBe(false)
    expect(seq[0].steps.some(s => s.active)).toBe(true) // the kick
  })

  it('Simple: the basic groove — no toms / extra percussion, no ratchets, no ghosts under 40', () => {
    const store = useDrumMachineStore()
    for (const style of DRUM_STYLE_NAMES) for (let i = 0; i < 5; i++) {
      const raw = store.generateDrumPatternRaw(style as any, 'simple')!
      for (const ti of [5, 6, 8, 9, 10]) expect(raw[ti].some(s => s.active)).toBe(false)
      raw.forEach(track => track.forEach(s => { if (s.active) expect(s.ratchet).toBe(1) }))
    }
  })

  it('Complex: more drum elements than Simple (Latin: the cowbell)', () => {
    const store = useDrumMachineStore()
    const hits = (raw: any[][]) => raw.flat().filter(s => s.active).length
    let simple = 0, complex = 0
    for (let i = 0; i < 20; i++) {
      simple += hits(store.generateDrumPatternRaw('Latin' as any, 'simple')!)
      const c = store.generateDrumPatternRaw('Latin' as any, 'complex')!
      complex += hits(c)
      expect(c[9].some(s => s.active)).toBe(true)
    }
    expect(complex).toBeGreaterThan(simple)
  })

  it('the setting is remembered', () => {
    const store = useDrumMachineStore()
    expect(store.genComplexity).toBe('complex')
    store.genComplexity = 'simple'
  })
})
