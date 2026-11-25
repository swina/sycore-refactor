/**
 * rig-feel.ts — the Rig Controller's Swing and Gate on the real apps (LIVE), as Density (rig-density.ts).
 *
 * Swing (0–127): 0 plays as written; higher delays the off-beat 16ths, up to half a 16th at 127
 * (a hard shuffle). With the app's own swing (Drum Machine, Sequencer) the larger of the two.
 * Gate (0–127): 127 plays the notes as long as written; lower shortens them, down to 10% at 0
 * (staccato). Never longer than written.
 *
 * Set by the Rig's row knobs (Rig Controls) or a MIDI-learned knob (`rig_swing_<app>`, `rig_gate_<app>`);
 * read by the Drum Machine (drums, its bassline), the Sequencer (Main, Bass / Arp lanes) and the
 * Chord Prog (Gate only: its steps are chords, not 16ths). Only while the Rig is in LIVE (`rigDensity.active`).
 */
import { reactive } from 'vue'
import { rigDensity } from '@/lib/rig-density'

export type FeelApp = 'chord' | 'drum' | 'seq' | 'bass' | 'arp'
export const FEEL_APPS: readonly FeelApp[] = ['chord', 'drum', 'seq', 'bass', 'arp']

export const GATE_FULL = 127
export const rigSwing = reactive<Record<FeelApp, number>>({ chord: 0, drum: 0, seq: 0, bass: 0, arp: 0 })
export const rigGate = reactive<Record<FeelApp, number>>({ chord: GATE_FULL, drum: GATE_FULL, seq: GATE_FULL, bass: GATE_FULL, arp: GATE_FULL })

/** The Rig's Swing on an app now, as a fraction of a 16th (0 … 0.5); 0 unless the Rig is in LIVE. */
export function swingFraction(id: FeelApp): number {
  if (!rigDensity.active) return 0
  return (Math.max(0, Math.min(127, rigSwing[id])) / 127) * 0.5
}

/** The delay of a 16th (index `pos16` in the bar, 16ths of `stepMs`) with swing `fraction`: odd 16ths only. */
export function swingDelay(pos16: number, stepMs: number, fraction: number): number {
  return (Math.round(pos16) % 2 !== 0) && fraction > 0 ? stepMs * fraction : 0
}

/** The Rig's Gate on an app now, as a length factor (0.1 … 1); 1 unless the Rig is in LIVE. */
export function gateFactor(id: FeelApp): number {
  if (!rigDensity.active) return 1
  const g = Math.max(0, Math.min(127, rigGate[id]))
  return 0.1 + (g / 127) * 0.9
}
