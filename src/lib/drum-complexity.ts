/**
 * drum-complexity.ts — the Drum Machine's Generate: Simple or Complex.
 *
 *   Simple  — the style's basic groove: its Kick, Snare, hats, Clap and Cymbal (Jazz keeps time on the
 *             ride) as written, without the ghost notes (hits under 50 %), the ratchets, the toms or
 *             the random variation.
 *   Complex — the style's full variant with its variation (ghosts, accents, ratchets), plus extra
 *             drum elements by the style's family (KIT_ADDS): Toms pickups, Cymbal, Rim Shot, Cowbell,
 *             Tambourine — only on steps the variant left empty.
 *
 * Every track is written (the rows a variant doesn't have are cleared): nothing of the pattern before
 * stays. Rows are parsed like drum-styles-extra.ts (one char per 1/16).
 */
import { parseDrumRow } from './drum-styles-extra'

export type DrumComplexity = 'simple' | 'complex'
export const DRUM_COMPLEXITIES: readonly DrumComplexity[] = ['simple', 'complex']
export const isDrumComplexity = (v: unknown): v is DrumComplexity => v === 'simple' || v === 'complex'

/** Track indices (DRUM_TRACK_LABELS). */
export const TR = { kick: 0, snare: 1, chh: 2, ohh: 3, clap: 4, tom1: 5, tom2: 6, cymbal: 7, rim: 8, cowbell: 9, tamb: 10 } as const
/** The rows Simple keeps from the style's variant. */
export const SIMPLE_ROWS: ReadonlySet<number> = new Set([TR.kick, TR.snare, TR.chh, TR.ohh, TR.clap, TR.cymbal])

type StepValue = number | 'A' | [number, number | 'A']

/** Simple: a cell of the variant as the basic groove has it — ghosts (< 50 %) off, a ratchet a plain hit. */
export function simpleCell(v: StepValue): StepValue {
  if (Array.isArray(v)) return v[0] < 0.5 ? 0 : v[1] === 'A' ? v : 1
  if (typeof v === 'number') return v > 0 && v < 0.5 ? 0 : v
  return v
}

type Family = 'four' | 'groove' | 'latin' | 'rock' | 'jazz' | 'soft'
/** Each style's family (what Complex adds); a style not listed: 'four'. */
export const STYLE_FAMILY: Record<string, Family> = {
  House: 'four', Techno: 'four', EDM: 'four', Pop: 'four', Electronic: 'four', Minimal: 'four', Acid: 'four',
  HipHop: 'groove', Urban: 'groove', Funk: 'groove', Reggae: 'groove', Trap: 'groove',
  Latin: 'latin',
  Rock: 'rock', Industrial: 'rock', 'Drum&Bass': 'rock',
  Jazz: 'jazz',
  Ambient: 'soft', Arpeggio: 'soft', 'Berlin School': 'soft',
}
export const familyOf = (style: string): Family => STYLE_FAMILY[style] ?? 'four'

// Per family, per added track: a few alternatives (one picked at random), '' = nothing there.
//   .  off   x  hit   A  accent   o  60 %   g  30 %   h  15 %   r  ratchet 2
const KIT_ADDS: Record<Family, Partial<Record<number, string[]>>> = {
  four: {
    [TR.tamb]: ['..x...x...x...x.', 'gxgxgxgxgxgxgxgx', '..o...x...o...x.'],
    [TR.rim]: ['......g.......o.', '...g......g.....', ''],
    [TR.cowbell]: ['', '..........o.....', ''],
    [TR.tom1]: ['', '.............g.o'],
    [TR.cymbal]: ['A...............', ''],
  },
  groove: {
    [TR.rim]: ['....x.......x...', '..g....o..g....o', '.......g......g.'],
    [TR.tamb]: ['x.x.x.x.x.x.x.x.', '....x.......x...', ''],
    [TR.cowbell]: ['x.....x...x.....', '', ''],
    [TR.tom1]: ['', '..............og'],
    [TR.tom2]: ['', '.............o..'],
  },
  latin: {
    [TR.cowbell]: ['x.xx.x.xx.x.x.x.', 'x..x..x...x.x...', 'x.x.xx.x.x.xx.x.'],
    [TR.rim]: ['x..x..x...x.x...', '..x.x...x..x....'],
    [TR.tamb]: ['xgxgxgxgxgxgxgxg', 'x.x.x.x.x.x.x.x.'],
    [TR.tom1]: ['...........o....', ''],
    [TR.tom2]: ['..............o.', '.............o.o'],
  },
  rock: {
    [TR.cymbal]: ['A...............', 'A.......o.......'],
    [TR.tom1]: ['............x...', '..........og....', ''],
    [TR.tom2]: ['..............xx', '.............oxr'],
    [TR.tamb]: ['....x.......x...', ''],
    [TR.rim]: ['', '.......g........'],
  },
  jazz: {
    [TR.rim]: ['............x...', '.......g....o...', '....g.......x...'],
    [TR.tom1]: ['', '.........g......'],
    [TR.tom2]: ['', '..............g.'],
  },
  soft: {
    [TR.tom1]: ['......h.........', '..........g.....', ''],
    [TR.tom2]: ['..............g.', ''],
    [TR.rim]: ['...h.......h....', ''],
    [TR.tamb]: ['', '..h...h...h...h.'],
    [TR.cymbal]: ['h...............', ''],
  },
}

/** Complex: the step values added per track for `style` (16 each), picked with `rnd` (0…1). */
export function complexAdds(style: string, rnd: () => number = Math.random): Map<number, StepValue[]> {
  const out = new Map<number, StepValue[]>()
  const adds = KIT_ADDS[familyOf(style)]
  for (const [k, alts] of Object.entries(adds)) {
    if (!alts?.length) continue
    const row = alts[Math.floor(rnd() * alts.length) % alts.length]
    if (row) out.set(Number(k), parseDrumRow(row))
  }
  return out
}
