import { describe, it, expect } from 'vitest'
import { generateSongPlan, degSymbol, varyDegrees, drumRowsToGrids, drumsForEnergy, formOf } from '@/lib/song-gen'
import { validateSongPlan } from '@/lib/song-plan'
import { parseChordSymbol as parse } from '@/lib/music-theory'
import { songToModules } from '@/lib/song-composer'
import { planToSong } from '@/lib/songs'

const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length] }
const DRUMS = { main: { Kick: 'x...x...x...x...', Snare: '....x.......x...', 'Closed HH': '..x...x...x...x.', Cymbal: 'x...............' } }

describe('song-gen', () => {
  it('chord symbols from degrees: C major I ii V7, A minor i, the harmonic V, a borrowed ♭VII', () => {
    expect(degSymbol({ d: 0 }, 0, 'major')).toBe('C')
    expect(degSymbol({ d: 1 }, 0, 'major')).toBe('Dm')
    expect(degSymbol({ d: 4 }, 0, 'major', true)).toBe('G7')
    expect(degSymbol({ d: 0 }, 0, 'major', true)).toBe('Cmaj7')
    expect(degSymbol({ d: 6 }, 0, 'major')).toBe('Bdim')
    expect(degSymbol({ d: 0 }, 9, 'minor')).toBe('Am')
    expect(degSymbol({ d: 4, pc: 7, q: '' }, 9, 'minor')).toBe('E')
    expect(degSymbol({ d: 6, pc: 10, q: '' }, 0, 'major')).toBe('A#')
  })

  it('varyDegrees: never the first chord; the cadence a V (minor: major V)', () => {
    const out = varyDegrees([{ d: 0 }, { d: 5 }, { d: 3 }, { d: 6 }], { subs: 1, cadence: true, mode: 'minor', rnd: () => 0 })
    expect(out[0]).toEqual({ d: 0 })
    expect(out[3]).toEqual({ d: 4, pc: 7, q: '' })
    expect(out.slice(1, 3)).not.toEqual([{ d: 5 }, { d: 3 }])
  })

  it('drums: rows to grids; thinned by energy (a break: hats only), never empty', () => {
    const row = (on: number[], accent = -1) => Array.from({ length: 16 }, (_, i) => ({ active: on.includes(i), accent: i === accent, velocity: 100, ratchet: 1, tie: 0 }))
    const g = drumRowsToGrids([row([0, 4, 8, 12], 0), row([4, 12])])
    expect(g).toEqual({ Kick: 'X...x...x...x...', Snare: '....x.......x...' })
    expect(Object.keys(drumsForEnergy(DRUMS.main, 1))).toEqual(['Closed HH'])
    expect(Object.keys(drumsForEnergy(DRUMS.main, 2))).toEqual(['Kick', 'Closed HH'])
    expect(Object.keys(drumsForEnergy(DRUMS.main, 5))).toContain('Cymbal')
    expect(drumsForEnergy({ Kick: 'x...' }, 1)).toEqual({ 'Closed HH': 'o.o.o.o.o.o.o.o.' })
  })

  it('a Song form in A minor, Pop: valid plan, every chord parses, sections in the form', () => {
    const plan = generateSongPlan({ rootPc: 9, mode: 'minor', style: 'Pop', bpm: 100, form: 'song', drums: DRUMS, rnd: seq([0.1, 0.7, 0.3, 0.9, 0.5]) })
    expect(plan.sections.map(s => s.name)).toEqual(['Intro', 'Verse', 'Pre', 'Chorus', 'Bridge', 'Outro'])
    expect(plan.form).toEqual(['A', 'B', 'C', 'D', 'B', 'C', 'D', 'E', 'D', 'F'])
    for (const s of plan.sections) {
      expect(s.chords.length).toBeGreaterThan(0)
      expect(s.chords.length).toBeLessThanOrEqual(16)
      for (const c of s.chords) expect(parse(c.symbol), c.symbol).not.toBeNull()
    }
    const v = validateSongPlan(JSON.parse(JSON.stringify(plan)))
    expect(v.plan).not.toBeNull()
    expect(v.issues.filter(i => i.level === 'error')).toEqual([])
    // the Pre leads to the Chorus: it ends on V (E in A minor) or VII (G)
    expect(['E', 'G']).toContain(plan.sections[2].chords.at(-1)!.symbol)
    // the Chorus starts on VI (F) or III (C)
    expect(['F', 'C']).toContain(plan.sections[3].chords[0].symbol)
    expect(plan.sections[0].drums).not.toHaveProperty('Snare') // the Intro: energy 2
    expect(plan.sections[3].bass).toBeTruthy()
  })

  it('the Verse repeats varied (Light): its second pass differs, and closes on V', () => {
    const plan = generateSongPlan({ rootPc: 0, mode: 'major', style: 'Pop', bpm: 120, form: 'short', rnd: seq([0.2, 0.4, 0.6, 0.8]) })
    const verse = plan.sections[1].chords.map(c => c.symbol)
    expect(verse.length).toBe(8)
    expect(verse.slice(4)).not.toEqual(verse.slice(0, 4))
    expect(verse[4]).toBe(verse[0])
    expect(verse[7]).toBe('G')
  })

  it('parts off: no drums, no bass; Club for House by Auto; loads as modules and as a song', () => {
    expect(formOf('auto', 'House')).toBe('club')
    expect(formOf('auto', 'Jazz')).toBe('song')
    const plan = generateSongPlan({ rootPc: 2, mode: 'dorian', style: 'House', bpm: 124, parts: { drums: false, seq: false }, drums: DRUMS, rnd: seq([0.3, 0.6]) })
    expect(plan.sections.map(s => s.name)).toEqual(['Intro', 'Build', 'Drop', 'Break', 'Drop 2', 'Outro'])
    expect(plan.sections.every(s => !Object.keys(s.drums).length && !s.bass)).toBe(true)
    const m = songToModules(plan, { chordsMode: 'chord' })
    expect(m.chordSlots).toHaveLength(6)
    expect(m.chain.filter(i => i >= 0)).toEqual([0, 1, 2, 3, 1, 4, 5])
    expect(Object.values(m.drums).every(d => d === null)).toBe(true)
    const song = planToSong(plan)
    expect(song.sections.map(s => [s.name, s.lanes.chord, s.lanes.drum, s.lanes.seq])).toEqual([
      ['Intro', 0, null, null], ['Build', 1, null, null], ['Drop', 2, null, null], ['Break', 3, null, null],
      ['Build', 1, null, null], ['Drop 2', 4, null, null], ['Outro', 5, null, null],
    ])
    // with the parts: drum and seq lanes on the same slots
    const full = planToSong(generateSongPlan({ rootPc: 2, mode: 'dorian', style: 'House', bpm: 124, drums: DRUMS, rnd: seq([0.3, 0.6]) }))
    expect(full.sections[2].lanes).toMatchObject({ chord: 2, drum: 2, seq: 2 })
    expect(full.sections[0].lanes.seq).toBe(0) // the Intro: a sparse bass
  })

  it('Ambient: the long chords fit the section (halved), within 16 chords', () => {
    const plan = generateSongPlan({ rootPc: 4, mode: 'minor', style: 'Ambient', bpm: 80, form: 'song', rnd: () => 0.99 })
    for (const s of plan.sections) expect(s.bars).toBeLessThanOrEqual(16)
  })
})
