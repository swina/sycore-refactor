/**
 * seq-gen/styles.js — the Sequencer's generation constants: the default step, note names, the styles
 * (density, octaves, velocity / gate ranges, accents), the scales and each style's progressions. Moved
 * out of core/engines/sequencer.js (which re-exports them) so the pure generator (generate.js) and the
 * MicroFreak Editor's Sequence view use them without the engine.
 */
import { BASS_STYLES } from './bass'

export const DEFAULT_STEP = {
  active: false,
  notes: [60],
  velocity: 100,
  gate: 75,
  tieSteps: 0,
  param1Value: 64,
  param2Value: 64,
  // P3–P8 (lib/seq-param-targets.ts: sent only to the lane's targets table)
  param3Value: 64,
  param4Value: 64,
  param5Value: 64,
  param6Value: 64,
  param7Value: 64,
  param8Value: 64,
  edited: false,
  octave: 4,
  accent: false,
  probability: 100,
}

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

// Row order for the 12-note-bar grid — B at top down to C at bottom, per
// docs/plans/modular/new-step-sequencer.md's layout. Semitone index into
// NOTE_NAMES for each row, top to bottom.
export const GRID_SEMITONES = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]

export const STYLES = {
  House: { steps: 16, density: 0.50, octaves: [3, 4], velMin: 80, velMax: 110, gateMin: 40, gateMax: 70 },
  Techno: { steps: 16, density: 0.65, octaves: [2, 3], velMin: 95, velMax: 127, gateMin: 35, gateMax: 70, accentGrid: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false] },
  HipHop: { steps: 16, density: 0.40, octaves: [2, 4], velMin: 65, velMax: 105, gateMin: 40, gateMax: 80 },
  Acid: { steps: 16, density: 0.75, octaves: [2, 3], velMin: 80, velMax: 127, gateMin: 30, gateMax: 65, slideProbability: 0.25 },
  Funk: { steps: 16, density: 0.50, octaves: [3, 4], velMin: 75, velMax: 120, gateMin: 35, gateMax: 55, accentGrid: [true, false, false, true, false, false, true, false, false, true, false, false, true, false, false, false] },
  Jazz: { steps: 16, density: 0.45, octaves: [3, 5], velMin: 55, velMax: 100, gateMin: 35, gateMax: 90 },
  Ambient: { steps: 16, density: 0.22, octaves: [4, 5], velMin: 35, velMax: 75, gateMin: 75, gateMax: 100 },
  'Drum&Bass': { steps: 32, density: 0.55, octaves: [2, 4], velMin: 85, velMax: 127, gateMin: 30, gateMax: 50 },
  Minimal: { steps: 16, density: 0.28, octaves: [3, 4], velMin: 70, velMax: 95, gateMin: 30, gateMax: 50 },
  Latin: { steps: 16, density: 0.55, octaves: [3, 4], velMin: 75, velMax: 115, gateMin: 30, gateMax: 60, accentGrid: [true, false, false, true, false, true, false, false, true, false, false, true, false, true, false, false] },
  Industrial: { steps: 16, density: 0.65, octaves: [1, 3], velMin: 100, velMax: 127, gateMin: 38, gateMax: 55 },
  Reggae: { steps: 16, density: 0.40, octaves: [3, 4], velMin: 70, velMax: 105, gateMin: 35, gateMax: 65, accentGrid: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false] },
  Pop: { steps: 16, density: 0.55, octaves: [3, 4], velMin: 80, velMax: 115, gateMin: 45, gateMax: 75, accentGrid: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false] },
  Rock: { steps: 16, density: 0.60, octaves: [2, 4], velMin: 90, velMax: 127, gateMin: 35, gateMax: 65, accentGrid: [true, false, false, true, true, false, false, true, true, false, false, true, true, false, false, false] },
  Electronic: { steps: 16, density: 0.50, octaves: [3, 4], velMin: 85, velMax: 115, gateMin: 30, gateMax: 60, accentGrid: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false] },
  // aligned with the Drum Machine's and the Chord Prog's styles (gen-styles.ts)
  Trap: { steps: 16, density: 0.35, octaves: [3, 5], velMin: 80, velMax: 120, gateMin: 30, gateMax: 85, accentGrid: [true, false, false, false, false, false, false, false, false, false, true, false, false, false, false, false] },
  EDM: { steps: 16, density: 0.60, octaves: [3, 5], velMin: 90, velMax: 122, gateMin: 40, gateMax: 70, accentGrid: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false] },
  Urban: { steps: 16, density: 0.45, octaves: [3, 4], velMin: 70, velMax: 110, gateMin: 45, gateMax: 85, accentGrid: [true, false, false, false, false, false, true, false, false, false, false, false, true, false, false, false] },
  Arpeggio: { steps: 16, density: 1, octaves: [4, 5], velMin: 90, velMax: 110, gateMin: 60, gateMax: 80 },
  // every step, short notes, a root pedal under a repeated cell (seq-gen/berlin.ts)
  'Berlin School': { steps: 16, density: 1, octaves: [2, 3], velMin: 88, velMax: 102, gateMin: 35, gateMax: 50 },
  // bass lines (seq-gen/bass.ts; the Bass lane's styles): chord tones on the strong steps
  'Root-5-Oct': { steps: 16, density: 1, octaves: [2, 2], velMin: 90, velMax: 116, gateMin: 50, gateMax: 70 },
  Offbeat: { steps: 16, density: 1, octaves: [2, 2], velMin: 90, velMax: 116, gateMin: 35, gateMax: 45 },
  'Acid Slide': { steps: 16, density: 1, octaves: [2, 2], velMin: 78, velMax: 127, gateMin: 50, gateMax: 60 },
  Walking: { steps: 16, density: 1, octaves: [2, 2], velMin: 84, velMax: 112, gateMin: 80, gateMax: 90 },
}
export { BASS_STYLES }
/** Styles with their own generator: Density, Melody, Rhythm and chords don't apply. */
export const OWN_GEN_STYLES = ['Arpeggio', 'Berlin School', ...BASS_STYLES]

export const SCALES = {
  'Major': [0, 2, 4, 5, 7, 9, 11],
  'Minor': [0, 2, 3, 5, 7, 8, 10],
  'Harmonic Min': [0, 2, 3, 5, 7, 8, 11],
  'Pentatonic Maj': [0, 2, 4, 7, 9],
  'Pentatonic Min': [0, 3, 5, 7, 10],
  'Blues': [0, 3, 5, 6, 7, 10],
  'Dorian': [0, 2, 3, 5, 7, 9, 10],
  'Phrygian': [0, 1, 3, 5, 7, 8, 10],
  'Lydian': [0, 2, 4, 6, 7, 9, 11],
  'Mixolydian': [0, 2, 4, 5, 7, 9, 10],
  'Locrian': [0, 1, 3, 5, 6, 8, 10],
  'Whole Tone': [0, 2, 4, 6, 8, 10],
  'Hungarian Min': [0, 2, 3, 6, 7, 8, 11],
  'Chromatic': [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
}

export const STYLE_PROGRESSIONS = {
  House: [[0, 4, 7, 4, 0, 4, 7, 4],
    [0, 2, 4, 5, 7, 5, 4, 2],
    [0, 4, 5, 7, 5, 4, 0],[0, 3, 4, 3], [0, 5, 3, 4]],
  Techno: [[0, 2, 4, 5, 7, 5, 4, 2],
    [0, 7, 0, 7, 0, 7, 0, 7],
    [0, 3, 7, 10, 7, 3, 0],[0, 6, 5, 6], [0, 3, 0, 3]],
  HipHop: [ [0, 3, 5, 6, 5, 3, 0],
    [0, 2, 3, 5, 7, 5, 3, 2],
    [0, 3, 5, 7, 8, 7, 5, 3],[0, 3, 4, 0], [1, 4, 0, 4]],
  Acid: [[0, 1, 3, 4, 6, 4, 3, 1],
    [0, 2, 3, 5, 7, 5, 3, 2],
    [0, 1, 2, 3, 4, 3, 2, 1],[0, 6, 0, 6], [0, 3, 5, 3]],
  Funk: [[0, 3, 0, 4], [1, 4, 0, 0]],
  Jazz: [[1, 4, 0, 5], [0, 5, 1, 4]],
  Ambient: [[0, 2, 3, 2], [0, 1, 3, 0]],
  'Drum&Bass': [ [0, 2, 4, 5, 7, 9, 5, 4],
    [0, 3, 5, 7, 8, 5, 3, 0],
    [0, 2, 3, 5, 7, 5, 3, 2],[0, 6, 5, 6], [0, 3, 0, 5]],
  Minimal: [[0, 3, 0, 6], [0, 6, 0, 3]],
  Latin: [[0, 3, 4, 0], [0, 4, 3, 4]],
  Industrial: [[0, 1, 6, 8, 6, 1, 0],
    [0, 2, 6, 8, 6, 2, 0],
    [0, 1, 4, 6, 8, 6, 4, 1],[0, 1, 0, 6], [0, 6, 5, 0]],
  Reggae: [[0, 3, 4, 3], [0, 4, 3, 0]],
  Pop: [[0, 4, 5, 3], [0, 5, 3, 4]],
  Rock: [[0, 6, 3, 0], [0, 3, 4, 0]],
  Electronic: [[0, 2, 3, 5, 7, 5, 3, 2], [0, 3, 5, 4], [0, 5, 3, 4]],
  Trap: [[0, 5, 3, 0], [0, 6, 5, 6], [0, 0, 5, 3]],
  EDM: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4]],
  Urban: [[0, 3, 4, 3], [1, 4, 0, 5], [0, 5, 1, 4]],
}

