/**
 * song-gen.ts — Generate Song (built-in, no AI): key + mode + style + form → a song plan
 * (lib/song-plan.ts), loaded as the AI Song Composer's is (applySongPlan: Chord Prog slots A–H + chain,
 * Drum Machine sequences, Sequencer banks; planToSong: the song in the Arranger).
 *
 * The sections belong together — they come from one progression P, in scale degrees:
 * - Verse = P · Chorus = another progression starting on IV / vi (minor: VI / III), more energy ·
 *   Pre / Build = rising to V (minor: the harmonic V, or VII) · Bridge = degrees not heard yet, or
 *   borrowed chords (♭VI ♭VII; minor iv VI III V) · Intro = P's first two chords · Outro = the Chorus
 *   closing on the tonic · Break = P held long, sparse · Drop 2 / Groove 2 = a Strong variation.
 * - Inside a section its repeats vary (chord-vary's rules on degrees: a chord moved two degrees,
 *   never the first; the last a V back to the start).
 * - The style (CHORD_GEN_STYLES) gives the chords' lengths (one rhythm for the song), the 7ths, Arp.
 * Parts (selectable): drums — the style's pattern (the Drum Machine's, given) thinned by the
 * section's energy, the Chorus / Drop on a second variant; Sequencer — a bass line per style family.
 * Pure: `rnd` for tests, the drum patterns given by the caller.
 */
import { MODES, NOTE_NAMES, type ModeName } from './music-theory'
import { CHORD_GEN_STYLES, DEFAULT_CHORD_GEN_STYLE, durSixteenths } from './chord-gen-style'
import { MAJOR_PROGRESSIONS } from './chord-key'
import type { ChordVariation } from './chord-vary'
import { SECTION_IDS, SONG_MAX_CHORDS, type SongPlan, type SongSection, type SongChord, type BassTone, type SectionId } from './song-plan'
import { DRUM_TRACK_LABELS, type DrumStep, type DrumTrackLabel } from '@/types/drum-machine'

export type SongForm = 'auto' | 'song' | 'short' | 'club' | 'loop'
export const SONG_FORMS: { value: SongForm; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'from the style: Club for the electronic ones, Song for the others' },
  { value: 'song', label: 'Song', hint: 'Intro · Verse · Pre · Chorus · Verse · Pre · Chorus · Bridge · Chorus · Outro' },
  { value: 'short', label: 'Short', hint: 'Intro · Verse · Chorus · Verse · Chorus · Outro' },
  { value: 'club', label: 'Club', hint: 'Intro · Build · Drop · Break · Build · Drop 2 · Outro' },
  { value: 'loop', label: 'Loop', hint: 'Intro · Groove · Groove 2 · Break · Groove · Groove 2 · Outro' },
]
const CLUB_STYLES = ['House', 'Techno', 'Acid', 'Drum&Bass', 'Minimal', 'Industrial', 'Electronic', 'Trap', 'EDM', 'Arpeggio', 'Berlin School']

type Role = 'intro' | 'verse' | 'pre' | 'chorus' | 'bridge' | 'outro' | 'build' | 'drop' | 'drop2' | 'break' | 'groove' | 'groove2'
const ROLE: Record<Role, { name: string; energy: number; bars: number }> = {
  intro: { name: 'Intro', energy: 2, bars: 8 },
  verse: { name: 'Verse', energy: 3, bars: 8 },
  pre: { name: 'Pre', energy: 4, bars: 4 },
  chorus: { name: 'Chorus', energy: 5, bars: 8 },
  bridge: { name: 'Bridge', energy: 3, bars: 8 },
  outro: { name: 'Outro', energy: 2, bars: 8 },
  build: { name: 'Build', energy: 4, bars: 8 },
  drop: { name: 'Drop', energy: 5, bars: 16 },
  drop2: { name: 'Drop 2', energy: 5, bars: 16 },
  break: { name: 'Break', energy: 1, bars: 8 },
  groove: { name: 'Groove', energy: 4, bars: 16 },
  groove2: { name: 'Groove 2', energy: 4, bars: 16 },
}
/** Each form: its sections (one slot each, A…) and the play order (indices). */
const FORMS: Record<Exclude<SongForm, 'auto'>, { roles: Role[]; order: number[] }> = {
  song: { roles: ['intro', 'verse', 'pre', 'chorus', 'bridge', 'outro'], order: [0, 1, 2, 3, 1, 2, 3, 4, 3, 5] },
  short: { roles: ['intro', 'verse', 'chorus', 'outro'], order: [0, 1, 2, 1, 2, 3] },
  club: { roles: ['intro', 'build', 'drop', 'break', 'drop2', 'outro'], order: [0, 1, 2, 3, 1, 4, 5] },
  loop: { roles: ['intro', 'groove', 'groove2', 'break', 'outro'], order: [0, 1, 2, 3, 1, 2, 4] },
}

export const formOf = (form: SongForm, style: string): Exclude<SongForm, 'auto'> =>
  form !== 'auto' ? form : CLUB_STYLES.includes(style) ? 'club' : 'song'

// ── Chords, as degrees of the mode ────────────────────────────────────────
/** A chord: a degree of the mode (0 = I) — or, borrowed, a root (semitones from the tonic) and its quality. */
export interface DegChord { d: number; pc?: number; q?: '' | 'm' }

const MINOR_PROGRESSIONS: number[][] = [
  [0, 5, 2, 6],   // i VI III VII
  [0, 6, 5, 6],   // i VII VI VII
  [0, 3, 6, 2],   // i iv VII III
  [0, 5, 3, 4],   // i VI iv v
  [0, 3, 5, 4],   // i iv VI v
  [0, 2, 6, 5],   // i III VII VI
  [0, 6, 5, 4],   // i VII VI v (Andalusian)
  [5, 6, 0, 0],   // VI VII i i
]
const isMinorMode = (mode: ModeName) => (MODES[mode] as readonly number[])[2] === 3
const degs = (ds: number[]): DegChord[] => ds.map(d => ({ d }))

const m12 = (n: number) => ((n % 12) + 12) % 12
/** The chord's symbol in the key (`Am`, `Fmaj7`, `G7`…); `sevenths`: with its 7th. */
export function degSymbol(c: DegChord, rootPc: number, mode: ModeName, sevenths = false): string {
  const sc = MODES[mode] as readonly number[]
  if (c.pc != null) {
    const r = m12(rootPc + c.pc)
    const q = c.q ?? ''
    return NOTE_NAMES[r] + (sevenths ? (q === 'm' ? 'm7' : '7') : q)
  }
  const d = ((c.d % 7) + 7) % 7
  const r = sc[d]
  const third = m12(sc[(d + 2) % 7] - r)
  const fifth = m12(sc[(d + 4) % 7] - r)
  const sev = m12(sc[(d + 6) % 7] - r)
  const name = NOTE_NAMES[m12(rootPc + r)]
  if (third === 4 && fifth === 8) return name + 'aug'
  if (third === 3 && fifth === 6) return name + (sevenths ? (sev === 10 ? 'm7b5' : 'dim7') : 'dim')
  if (third === 3) return name + (sevenths ? (sev === 11 ? 'mMaj7' : 'm7') : 'm')
  return name + (sevenths ? (sev === 11 ? 'maj7' : '7') : '')
}

/** V as a major chord (minor modes: the harmonic V), as a borrowed root. */
const majorV = (mode: ModeName): DegChord => (isMinorMode(mode) ? { d: 4, pc: 7, q: '' } : { d: 4 })
const degreeOf = (c: DegChord) => ((c.d % 7) + 7) % 7

/**
 * The chords varied (chord-vary's rules, on degrees): `subs` of them — never the first, nor borrowed
 * ones — moved two degrees (not onto a neighbour's), and with `cadence` the last one a V.
 */
export function varyDegrees(chords: readonly DegChord[], o: { subs: number; cadence?: boolean; mode: ModeName; rnd: () => number }): DegChord[] {
  const out = chords.map(c => ({ ...c }))
  const last = out.length - 1
  const pool = out.map((_, i) => i).filter(i => i > 0 && out[i].pc == null && !(o.cadence && i === last))
  for (let k = 0; k < o.subs && pool.length; k++) {
    const i = pool.splice(Math.floor(o.rnd() * pool.length), 1)[0]
    const dirs = o.rnd() < 0.5 ? [-2, 2] : [2, -2]
    const s = dirs.find(dd => {
      const nd = (((degreeOf(out[i]) + dd) % 7) + 7) % 7
      return nd !== degreeOf(out[i - 1]) && (!out[i + 1] || nd !== degreeOf(out[i + 1]))
    }) ?? dirs[0]
    out[i] = { d: (((degreeOf(out[i]) + s) % 7) + 7) % 7 }
  }
  if (o.cadence && last > 0 && degreeOf(out[last]) !== 4) out[last] = majorV(o.mode)
  return out
}

/** The progressions of the song: P, the Chorus, Pre, Bridge — in the mode's family. */
export function songProgressions(mode: ModeName, rnd: () => number) {
  const minor = isMinorMode(mode)
  const pool = minor ? MINOR_PROGRESSIONS : MAJOR_PROGRESSIONS
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]
  const p = pick(pool)
  // the Chorus: another progression starting on IV / vi (minor: VI / III), else P from its IV
  const starts = minor ? [5, 2] : [3, 5]
  const chorusPool = pool.filter(t => t !== p && starts.includes(t[0]))
  const c = chorusPool.length ? pick(chorusPool) : [3, ...p.filter(d => d !== 3)].slice(0, 4)
  const pre = minor
    ? pick([[3, 4], [5, 6], [3, 5, 6]]).map(d => (d === 4 ? majorV(mode) : { d }))
    : pick([[1, 3, 4], [3, 4], [5, 3, 4]]).map(d => ({ d }))
  // the Bridge: degrees P and the Chorus don't start on, or borrowed (major: ♭VI ♭VII)
  const bridge: DegChord[] = minor
    ? pick([[{ d: 3 }, { d: 5 }, { d: 2 }, majorV(mode)], [{ d: 5 }, { d: 6 }, { d: 3 }, majorV(mode)]])
    : rnd() < 0.5
      ? [{ d: 5, pc: 8, q: '' }, { d: 6, pc: 10, q: '' }, { d: 3 }, { d: 4 }]
      : [{ d: 5 }, { d: 2 }, { d: 3 }, { d: 4 }]
  return { p: degs(p), chorus: degs(c), pre, bridge }
}

// ── Drums: the style's pattern, thinned by the energy ─────────────────────
export type DrumGrids = Partial<Record<DrumTrackLabel, string>>

/** The Drum Machine's rows (DRUM_TRACK_LABELS order) as grids: accent 'X', hit 'x', a ratchet its count. */
export function drumRowsToGrids(rows: readonly (readonly DrumStep[])[] | null | undefined): DrumGrids {
  const out: DrumGrids = {}
  ;(rows ?? []).forEach((row, ti) => {
    const label = DRUM_TRACK_LABELS[ti]
    if (!label || !row?.some(s => s?.active)) return
    out[label] = Array.from({ length: 16 }, (_, i) => {
      const s = row[i % row.length]
      if (!s?.active) return '.'
      if (s.ratchet >= 2 && s.ratchet <= 4) return String(s.ratchet)
      return s.accent ? 'X' : 'x'
    }).join('')
  })
  return out
}

const KEEP_BY_ENERGY: Record<number, DrumTrackLabel[] | null> = {
  1: ['Closed HH', 'Open HH', 'Tambourine'],
  2: ['Kick', 'Closed HH', 'Open HH', 'Rim Shot', 'Tambourine', 'Cowbell'],
  3: ['Kick', 'Snare', 'Closed HH', 'Open HH', 'Clap', 'Rim Shot', 'Cowbell', 'Tambourine'],
  4: ['Kick', 'Snare', 'Closed HH', 'Open HH', 'Clap', 'Tom 1', 'Tom 2', 'Rim Shot', 'Cowbell', 'Tambourine'],
  5: null,
}
/** The grids a section of that energy plays (never none: at the least soft 8th hats). */
export function drumsForEnergy(grids: DrumGrids, energy: number): DrumGrids {
  const keep = KEEP_BY_ENERGY[Math.max(1, Math.min(5, energy))]
  const out: DrumGrids = {}
  for (const [k, v] of Object.entries(grids) as [DrumTrackLabel, string][]) if (!keep || keep.includes(k)) out[k] = v
  if (!Object.keys(out).length) out['Closed HH'] = 'o.o.o.o.o.o.o.o.'
  return out
}

// ── Bass: a line per style family ─────────────────────────────────────────
const BASS: { styles: string[]; pattern: string; tones: BassTone[] }[] = [
  { styles: ['House', 'EDM', 'Electronic', 'Trap'], pattern: '..x...x...x...x.', tones: ['root'] },
  { styles: ['Techno', 'Acid', 'Minimal', 'Industrial', 'Berlin School', 'Arpeggio'], pattern: '.xxx.xxx.xxx.xxx', tones: ['root', 'root', 'octave', 'root'] },
  { styles: ['Funk', 'Latin', 'Reggae', 'HipHop', 'Urban', 'Jazz'], pattern: 'x..x..x...x.x...', tones: ['root', 'fifth', 'octave', 'root'] },
  { styles: ['Drum&Bass'], pattern: 'x.....x...x.....', tones: ['root', 'root', 'fifth'] },
  { styles: ['Ambient'], pattern: 'x...............', tones: ['root'] },
]
const POP_BASS = { pattern: 'x.x.x.x.x.x.x.x.', tones: ['root', 'root', 'fifth', 'root'] as BassTone[] }
export function bassFor(style: string, energy: number): SongSection['bass'] | undefined {
  if (energy <= 1) return undefined
  if (energy === 2) return { pattern: 'x.......x.......', tones: ['root'] }
  const b = BASS.find(x => x.styles.includes(style)) ?? POP_BASS
  return { pattern: b.pattern, tones: [...b.tones] }
}

// ── The plan ──────────────────────────────────────────────────────────────
export interface SongGenInput {
  rootPc: number
  mode: ModeName
  /** a Chord Prog Generate style (CHORD_GEN_STYLES) */
  style: string
  bpm: number
  form?: SongForm
  /** the repeats inside a section (default 'light') */
  variation?: ChordVariation
  parts?: { drums?: boolean; seq?: boolean }
  /** the Drum Machine's pattern of the style (rows), and a second variant for the Chorus / Drop */
  drums?: { main: DrumGrids; alt?: DrumGrids }
  rnd?: () => number
}

/** A section's chords: the cycle, its lengths from the style, repeated over its bars (repeats varied). */
function sectionChords(cycle: DegChord[], bars: number, rhythmBeats: number[], o: { mode: ModeName; rootPc: number; sevenths: boolean; variation: ChordVariation; held?: boolean; rnd: () => number }): { chords: SongChord[]; bars: number } {
  let beats = cycle.map((_, i) => (o.held ? 8 : rhythmBeats[i % rhythmBeats.length]))
  const target = bars * 4
  const sum = () => beats.reduce((a, b) => a + b, 0)
  // a cycle longer than the section (Ambient's 8 bars): halved down to a bar a chord
  while (sum() > target && beats.some(b => b > 4)) beats = beats.map(b => (b > 4 ? b / 2 : b))
  const reps = Math.max(1, Math.min(Math.floor(SONG_MAX_CHORDS / cycle.length), Math.round(target / sum())))
  const out: SongChord[] = []
  for (let r = 0; r < reps; r++) {
    const varied = o.variation !== 'off' && r > 0 && (o.variation === 'strong' || r % 2 === 1)
    const last = r === reps - 1 && reps > 1 && o.variation !== 'off'
    const cyc = varied || last
      ? varyDegrees(cycle, { subs: varied ? (o.variation === 'strong' ? 2 : 1) : 0, cadence: last, mode: o.mode, rnd: o.rnd })
      : cycle
    cyc.forEach((c, i) => out.push({ symbol: degSymbol(c, o.rootPc, o.mode, o.sevenths), beats: beats[i] }))
  }
  return { chords: out, bars: Math.max(1, Math.round((reps * sum()) / 4)) }
}

/** A song plan, ready for applySongPlan / planToSong. */
export function generateSongPlan(input: SongGenInput): SongPlan {
  const rnd = input.rnd ?? Math.random
  const style = CHORD_GEN_STYLES[input.style] ? input.style : DEFAULT_CHORD_GEN_STYLE
  const st = CHORD_GEN_STYLES[style]
  const form = FORMS[formOf(input.form ?? 'auto', style)]
  const variation = input.variation ?? 'light'
  const sevenths = st.voicing === 'seventh'
  const rhythm = st.rhythms[Math.floor(rnd() * st.rhythms.length)].map(d => durSixteenths(d) / 4)
  const prog = songProgressions(input.mode, rnd)
  const outroChords = prog.chorus.slice(0, -1).concat([{ d: 0 }])
  const cycles: Record<Role, DegChord[]> = {
    intro: prog.p.slice(0, 2), verse: prog.p, pre: prog.pre, chorus: prog.chorus, bridge: prog.bridge, outro: outroChords,
    build: prog.pre, drop: prog.chorus, drop2: varyDegrees(prog.chorus, { subs: 2, cadence: true, mode: input.mode, rnd }),
    break: prog.p, groove: prog.p, groove2: varyDegrees(prog.p, { subs: 2, cadence: true, mode: input.mode, rnd }),
  }
  const drumsOn = input.parts?.drums !== false && !!input.drums && Object.keys(input.drums.main).length > 0
  const seqOn = input.parts?.seq !== false
  const sections: SongSection[] = form.roles.map((role, i) => {
    const r = ROLE[role]
    const { chords, bars } = sectionChords(cycles[role], r.bars, rhythm, {
      mode: input.mode, rootPc: input.rootPc, sevenths, variation, held: role === 'break', rnd,
    })
    const hot = role === 'chorus' || role === 'drop' || role === 'drop2'
    const grids = drumsOn ? drumsForEnergy(hot && input.drums!.alt && Object.keys(input.drums!.alt).length ? input.drums!.alt : input.drums!.main, r.energy) : {}
    const bass = seqOn ? bassFor(style, r.energy) : undefined
    return {
      id: SECTION_IDS[i] as SectionId, name: r.name, bars, energy: r.energy, chords, drums: grids,
      ...(bass ? { bass } : {}),
      playMode: st.arp ? 'arp' : 'chord',
    }
  })
  const modeLabel = input.mode === 'harmonicMinor' ? 'harmonic minor' : input.mode
  return {
    title: `${style} in ${NOTE_NAMES[input.rootPc]} ${modeLabel}`,
    key: { root: NOTE_NAMES[input.rootPc], rootPc: input.rootPc, mode: input.mode },
    bpm: input.bpm,
    style: { summary: `Built-in · ${SONG_FORMS.find(f => f.value === formOf(input.form ?? 'auto', style))!.label} form · variation ${variation}` },
    sections,
    form: form.order.map(i => SECTION_IDS[i] as SectionId),
    sounds: {},
  }
}
