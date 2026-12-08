/**
 * seq-gen/generate.js — Generate, as a pure function: the settings in, a new pattern out (the steps).
 * Moved from the Sequencer engine's _generateFresh (core/engines/sequencer.js), which now calls it with
 * its lane's settings; the MicroFreak Editor's Sequence view calls it with its own. No store, no lane.
 *
 * settings:
 *   style, key ('C'…'B'), scale (name), octave, octaveRange (−3…+3), numSteps,
 *   arpMode, arpNotes ('chord' | 'chord7' | 'scale')                       — style Arpeggio
 *   rhythmMode ('weighted' | 'euclid' | 'random'), euclidRotation, syncopation (0–100),
 *   density (0–100), melodyMode ('line' | 'classic'),
 *   chordsEnabled, chordAlt, maxPolyphony (1–4)
 *   genParams()   → P1–P8 of a generated step ({ param1Value, … }); default: none (DEFAULT_STEP's 64)
 *   p1Base, p1Variation — Berlin School's P1 sweep (the base value and RND%; 0 → 50)
 *   rng           — Math.random by default
 * Returns the steps (numSteps of them), or null when nothing can be generated (an Arpeggio with no note).
 */
import { DEFAULT_STEP, NOTE_NAMES, STYLES, SCALES, STYLE_PROGRESSIONS } from './styles'
import { nextArpIndex, defaultArpPatternState } from '@/lib/arp-patterns'
import { pickOnsets, euclidOnsets, randomOnsets } from './rhythm'
import { melodyLine, motifLength, repeatOnsets, arpDegrees } from './melody'
import { berlinLine, sweepShape } from './berlin'
import { chordSteps } from './chords'
import { bassLine, BASS_STYLES } from './bass'
import { paramValue } from './params'

export function generatePattern(o) {
  const rnd = o.rng ?? Math.random
  const genParams = o.genParams ?? (() => ({}))
  const numSteps = o.numSteps
  const styleCfg = STYLES[o.style] ?? STYLES.House
  const keyIdx = NOTE_NAMES.indexOf(o.key)
  const scaleIntervals = SCALES[o.scale] ?? SCALES['Major']

  const octMin = o.octaveRange >= 0 ? o.octave : o.octave + o.octaveRange
  const octMax = o.octaveRange >= 0 ? o.octave + o.octaveRange : o.octave
  const finalOctMin = Math.max(0, Math.min(8, octMin))
  const finalOctMax = Math.max(0, Math.min(8, octMax))
  const vel = () => styleCfg.velMin + Math.floor(rnd() * (styleCfg.velMax - styleCfg.velMin + 1))
  const gateOf = () => styleCfg.gateMin + Math.floor(rnd() * (styleCfg.gateMax - styleCfg.gateMin + 1))

  if (o.style === 'Arpeggio') {
    const allNotes = []
    // the tonic chord's notes (default; following the Chord Prog moves them onto each chord), or the scale
    const arpIntervals = arpDegrees(scaleIntervals, o.arpNotes).map(d => scaleIntervals[d])
    for (let oct = finalOctMin; oct <= finalOctMax; oct++) {
      const root = (oct + 1) * 12 + keyIdx
      for (const interval of arpIntervals) {
        const note = root + interval
        if (note >= 0 && note <= 127) allNotes.push(note)
      }
    }
    if (allNotes.length === 0) return null
    const patternState = defaultArpPatternState()
    const ordered = []
    for (let i = 0; i < numSteps; i++) ordered.push(allNotes[nextArpIndex(o.arpMode, patternState, allNotes.length)])
    return Array(numSteps).fill(null).map((_, i) => ({
      ...DEFAULT_STEP, active: true, notes: [ordered[i]], octave: finalOctMin, velocity: vel(), gate: 75, ...genParams(), edited: true,
    }))
  }

  if (o.style === 'Berlin School') {
    const line = berlinLine({ steps: numSteps, keyPc: Math.max(0, keyIdx), scale: scaleIntervals, octMin: finalOctMin })
    return line.map((b, i) => {
      // the downbeats a little harder, the pedal a little softer
      let velocity = vel()
      if (i % 4 === 0) velocity = Math.min(127, velocity + 14)
      if (b.pedal) velocity = Math.max(1, velocity - 6)
      const gate = gateOf()
      // P1 sweeps (the style's filter opening and closing across the pattern): RND% is how far, 0 → +50
      const p1Var = o.p1Variation || 50
      const sweep = sweepShape(i, line.length)
      return { ...DEFAULT_STEP, active: true, notes: [b.note], octave: Math.floor(b.note / 12) - 1, velocity, gate, tieSteps: 0,
        ...genParams(), param1Value: paramValue(o.p1Base ?? 64, p1Var, () => sweep), edited: true }
    })
  }

  if (BASS_STYLES.includes(o.style)) {
    const line = bassLine({ style: o.style, steps: numSteps, keyPc: Math.max(0, keyIdx), scale: scaleIntervals, oct: finalOctMin })
    return line.map(b => b.active
      ? { ...DEFAULT_STEP, active: true, notes: [b.note], octave: Math.floor(b.note / 12) - 1, velocity: b.velocity, gate: b.gate,
          tieSteps: b.tie ? 1 : 0, accent: b.accent, ...genParams(), edited: true }
      : { ...DEFAULT_STEP, active: false, notes: [b.note], octave: Math.floor(b.note / 12) - 1, ...genParams() })
  }

  // which steps play (seq-gen/rhythm.ts): Weighted — strong steps first, the style's accents, Sync —,
  // Euclid (Density = its pulses, turned by Rot), or Random (as before)
  const onsetsFor = (n, count) => o.rhythmMode === 'euclid'
    ? euclidOnsets(n, count, o.euclidRotation ?? 0)
    : o.rhythmMode === 'random'
      ? randomOnsets(n, count)
      : pickOnsets(n, count, { styleGrid: styleCfg.accentGrid, sync: o.syncopation ?? 0 })

  if (o.chordsEnabled) {
    // Chords / Alt (seq-gen/chords.ts): the style's progression over the pattern, Density = how many
    // steps play (picked by Rhythm), each the chord of its region; Alt: chord and note in turn. No ties.
    const progressions = STYLE_PROGRESSIONS[o.style] ?? [[0, 3, 4, 0]]
    const progression = progressions[Math.floor(rnd() * progressions.length)]
    const onsets = onsetsFor(numSteps, Math.round(numSteps * (o.density / 100)))
    const gen = chordSteps({
      steps: numSteps, onsets, progression, keyPc: Math.max(0, keyIdx), scale: scaleIntervals,
      octave: finalOctMin, noteOctave: Math.min(finalOctMax, finalOctMin + 1),
      voices: o.maxPolyphony, alt: o.chordAlt,
    })
    return Array(numSteps).fill(null).map((_, i) => {
      const g = gen.get(i)
      if (!g) return { ...DEFAULT_STEP, active: false, octave: o.octave }
      let velocity = vel()
      if (g.change) velocity = Math.min(127, Math.floor(velocity * 1.1))
      const gate = gateOf()
      return { ...DEFAULT_STEP, active: true, notes: g.notes, octave: Math.floor(g.notes[0] / 12) - 1, velocity, gate, tieSteps: 0, ...genParams(), edited: true }
    })
  }

  const numActive = Math.round(numSteps * (o.density / 100))
  // Line (default): a motif — its block's rhythm repeated — and a melodic walk (seq-gen/melody.ts);
  // Classic: every step its own
  const line = o.melodyMode !== 'classic'
  const motifLen = line ? motifLength(numSteps) : numSteps
  const activeIndices = motifLen < numSteps
    ? repeatOnsets(onsetsFor(motifLen, Math.round(numActive * motifLen / numSteps)), motifLen, numSteps)
    : onsetsFor(numSteps, numActive)
  const lineNotes = line
    ? melodyLine({ steps: numSteps, onsets: activeIndices, keyPc: Math.max(0, keyIdx), scale: scaleIntervals, octMin: finalOctMin, octMax: finalOctMax, motifLen })
    : null

  return Array(numSteps).fill(null).map((_, i) => {
    const active = activeIndices.has(i)
    const accentHit = styleCfg.accentGrid ? styleCfg.accentGrid[i % styleCfg.accentGrid.length] : false
    let notes = [60]
    let octave = o.octave
    if (active && lineNotes?.has(i)) {
      const n = lineNotes.get(i)
      notes = [n]
      octave = Math.floor(n / 12) - 1
    } else if (active) {
      octave = finalOctMin + Math.floor(rnd() * (finalOctMax - finalOctMin + 1))
      const rootMidi = (octave + 1) * 12 + keyIdx
      notes = [rootMidi + scaleIntervals[Math.floor(rnd() * scaleIntervals.length)]]
    }
    let velocity = active ? vel() : 0
    if (active && accentHit) velocity = Math.min(127, Math.floor(velocity * 1.15))
    const gate = active ? gateOf() : 0
    const tieSteps = active && styleCfg.slideProbability && rnd() < styleCfg.slideProbability ? 1 : 0
    return { ...DEFAULT_STEP, active, notes, octave, velocity, gate, tieSteps, ...genParams(), edited: active }
  })
}
