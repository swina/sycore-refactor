/**
 * microfreak/sample-gen.ts — Generate with the MicroFreak's samples (branch feat/microfreak-samples-wavetables).
 *
 * A generated sound can play one of the unit's samples: a sample engine (Sample, Scan / Cloud / Hit Grains) and a
 * sample whose kind suits the character (Pad → pads, Vocal → voices…). The sample is named in the preset by
 * VCO.SmpIdx + Gen.SmpHash (the header checksum, audio-slots.ts) — no CC: heard once the preset is written.
 *
 * Kinds: Choir (sung vowels: Voice Aah, SQ Choir — the user's ear 2026-12-10) apart from Vocal (speech-like); the factory samples by name (Arturia's 51, read from a unit 2026-12-10), any other by words in its name.
 * Wave / Timbre / Shape: in the Sample engine Start / Length / Loop — some values are silent (Start 0 ·
 * Length max, tried on the unit), so they come from a preset of the bank that uses the same engine (it sounds),
 * else from the Init sound (it sounds, checked on the unit); never random.
 */
import type { Character } from './editor'

export const SAMPLE_KINDS = ['Pad', 'Choir', 'Vocal', 'Keys', 'Pluck', 'Strings', 'Lead', 'Bass', 'Perc', 'Loop', 'Texture'] as const
export type SampleKind = typeof SAMPLE_KINDS[number]

/** The factory samples (names as the unit lists them) → kinds. */
const FACTORY: Record<string, SampleKind[]> = {
  'Piano Lofi': ['Keys'], 'Piano Clean': ['Keys'], 'Piano Pop': ['Keys'], 'E Piano': ['Keys'], 'PGTS Keys': ['Keys'],
  Shamisen: ['Pluck'], 'Acc Guitar': ['Pluck'], Harp: ['Pluck'], Pluck: ['Pluck'], 'Harp Arp': ['Pluck', 'Loop'],
  'String Stacc': ['Strings'], 'Acc Strings': ['Strings', 'Pad'],
  Braam: ['Bass', 'Texture'], '808 Drive': ['Bass', 'Perc'], Neuro: ['Bass', 'Lead'],
  'Cyber Pad': ['Pad'], 'Unison Pad': ['Pad'], 'Wind Pad': ['Pad', 'Texture'], 'Bird Pad': ['Pad', 'Texture'], 'Synth Layer': ['Pad', 'Lead'],
  'SQ Choir': ['Choir', 'Pad'], 'Voice Aah': ['Choir', 'Pad'], Vocal: ['Vocal'], 'Voice Riff': ['Vocal', 'Loop'],
  'Digital Voic': ['Vocal', 'Texture'], 'Three Words': ['Vocal'], Formant: ['Vocal', 'Lead'],
  'Morph Lead': ['Lead'], Harmonic: ['Lead', 'Pad'], Spector: ['Lead', 'Texture'], Spectral: ['Pad', 'Texture'], 'Harsh FM': ['Lead', 'Texture'],
  'Blue Jingle': ['Loop'], 'Chord Jingle': ['Loop', 'Keys'], 'Major Jingle': ['Loop'], 'Dub Jingle': ['Loop'],
  'Synth Arp': ['Loop', 'Pluck'], 'Lofi Chords': ['Keys', 'Loop'], Emotion: ['Pad'], 'Eth Bells': ['Pluck', 'Keys'],
  'Old FX': ['Texture'], 'Water Drop': ['Texture', 'Perc'], Zap: ['Perc', 'Texture'], 'Future Drums': ['Perc', 'Loop'],
  'Drum Break': ['Perc', 'Loop'], Furniture: ['Texture', 'Perc'], 'Water Stream': ['Texture'], Aliasing: ['Texture'],
  Birds: ['Texture'], 'ProVS Noise': ['Texture'], Vinyl: ['Texture'], 'Disco Loop': ['Loop', 'Perc'],
}

/** Words in a user sample's name → kinds. */
const WORDS: [RegExp, SampleKind][] = [
  [/pad|drone|ambi|atmo|swell/i, 'Pad'], [/choir|aah|ooh|chorus/i, 'Choir'], [/vo[ci]|vocal|sing|word|speech|talk/i, 'Vocal'],
  [/piano|keys?\b|rhodes|organ|epiano|chord/i, 'Keys'], [/pluck|harp|guitar|gtr|pizz|kalimba|bell/i, 'Pluck'],
  [/string|violin|cello|viola|orch/i, 'Strings'], [/lead|saw|sync/i, 'Lead'], [/bass|sub|808/i, 'Bass'],
  [/drum|kick|snare|hat|perc|clap|tom|hit|break/i, 'Perc'], [/loop|arp|groove|riff|beat/i, 'Loop'],
  [/noise|fx|texture|water|wind|vinyl|field|rain|bird|glitch/i, 'Texture'],
]

export function kindsOf(name: string): SampleKind[] {
  const n = (name ?? '').trim()
  if (FACTORY[n]) return FACTORY[n]
  return [...new Set(WORDS.filter(([re]) => re.test(n)).map(([, k]) => k))]
}

/** The character's sample kind (Brass / Free: any). */
export const KIND_FOR_CHARACTER: Record<Character, SampleKind | null> = {
  Bass: 'Bass', Pad: 'Pad', Strings: 'Strings', Lead: 'Lead', Brass: null, Keys: 'Keys', Pluck: 'Pluck', Perc: 'Perc', Texture: 'Texture', Free: null,
}

/** Sample engines (oscillator indexes) that suit each character. */
export const SAMPLE_ENGINES = { sample: 19, scan: 20, cloud: 21, hit: 22 } as const
const ENGINES_FOR: Record<Character, number[]> = {
  Pad: [19, 20, 21, 21], Texture: [20, 21, 21, 22], Strings: [19, 19, 20], Keys: [19, 19, 20], Pluck: [19, 22],
  Perc: [19, 22, 22], Bass: [19, 19, 20], Lead: [19, 20], Brass: [19, 20], Free: [19, 20, 21, 22],
}

export interface SampleChoice { slot: number; name: string; hash: number }
export type Rng = () => number

/**
 * A sample for a sound: from the unit's list (non-empty, its checksum read), of `kind` (null: any). null when the
 * list has none of that kind.
 */
export function pickSample(list: { slot: number; name: string; hash?: number | null; empty: boolean }[] | null | undefined, kind: SampleKind | null, rng: Rng = Math.random): SampleChoice | null {
  const ok = (list ?? []).filter(h => !h.empty && h.hash != null && h.name && (!kind || kindsOf(h.name).includes(kind)))
  if (!ok.length) return null
  const h = ok[Math.floor(rng() * ok.length)]
  return { slot: h.slot, name: h.name, hash: h.hash as number }
}

/** Wave / Timbre / Shape (CC 0..127) known to sound: the Init sound in the Sample engine (checked on the unit). */
export const INIT_SAMPLE_KNOBS: [number, number, number] = [32, 0, 0]

/**
 * The engine and Wave / Timbre / Shape for a sampled sound of `character`: an engine that suits it, with the
 * knobs of a bank preset using that engine (`examples`: engine → CC triples, from Read the presets); an engine
 * with no example is used only if it is Sample (the Init sound's knobs).
 */
export function pickEngine(character: Character, examples: Record<number, [number, number, number][]>, rng: Rng = Math.random): { osc: number; knobs: [number, number, number] } {
  const wanted = ENGINES_FOR[character] ?? [19]
  const usable = wanted.filter(e => examples[e]?.length || e === SAMPLE_ENGINES.sample)
  const osc = usable.length ? usable[Math.floor(rng() * usable.length)] : SAMPLE_ENGINES.sample
  const ex = examples[osc] ?? []
  const knobs = ex.length ? ex[Math.floor(rng() * ex.length)] : INIT_SAMPLE_KNOBS
  return { osc, knobs: [...knobs] as [number, number, number] }
}
