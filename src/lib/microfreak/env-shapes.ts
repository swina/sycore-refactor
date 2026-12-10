/**
 * MicroFreak Editor — what the display draws while a knob of the Envelope, the Cycling Envelope, the filter or
 * the LFO turns (as the unit's own screen does). The Envelope and the filter: the S-1 Sound Engine's AdsrEnvelope /
 * FilterEnvelope; the Cycling Envelope and the LFO (no such component): their paths here, from the knobs' CC values (0–127).
 * Times are relative (the knobs' curve, not seconds): the shape, not a measurement.
 */

const n = (v: number | undefined) => Math.max(0, Math.min(127, Number(v) || 0)) / 127
/** A knob's time as a share: short knobs stay visible, the end of the knob stretches (the unit's curve is exponential). */
const time = (v: number | undefined) => 0.03 + Math.pow(n(v), 1.6)
const f1 = (x: number) => Math.round(x * 10) / 10
const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join(' ')

export interface CycKnobs { cyc_rise?: number; cyc_fall?: number; cyc_hold?: number; cyc_amount?: number }
export const CYC_MODES = ['Env', 'Run', 'Loop'] as const
/**
 * The Cycling Envelope by its mode (0 Env · 1 Run · 2 Loop):
 *  - Env: rise, fall to the Hold / Sustain level while the key is held — no release;
 *  - Run: rise, hold at the top for Hold, fall — once per note;
 *  - Loop: Run again and again (three cycles drawn).
 * Amount scales the height.
 */
export function cyclingPath(k: CycKnobs, mode: number, w: number, h: number): string {
  const r = time(k.cyc_rise), f = time(k.cyc_fall), amt = Math.max(0.08, n(k.cyc_amount ?? 127))
  const y = (lvl: number) => h - lvl * amt * h
  if (mode === 0) {
    const s = n(k.cyc_hold), held = 0.6
    const total = r + f + held
    const x = (t: number) => (t / total) * w
    return path([[0, y(0)], [x(r), y(1)], [x(r + f), y(s)], [w, y(s)]])
  }
  const hd = time(k.cyc_hold) * 0.8
  const cyc = r + hd + f
  const cycles = mode === 2 ? 3 : 1
  const total = mode === 2 ? cyc * cycles : cyc * 1.25        // Run: a rest after, it doesn't repeat
  const x = (t: number) => (t / total) * w
  const pts: [number, number][] = [[0, y(0)]]
  for (let c = 0; c < cycles; c++) {
    const t0 = c * cyc
    pts.push([x(t0 + r), y(1)], [x(t0 + r + hd), y(1)], [x(t0 + cyc), y(0)])
  }
  if (mode !== 2) pts.push([w, y(0)])
  return path(pts)
}

export const LFO_SHAPES = ['Sine', 'Tri', 'Saw', 'Square', 'S&H', 'Slew S&H'] as const
/**
 * The LFO: its shape (0 Sine · 1 Tri · 2 Saw · 3 Square · 4 S&H · 5 Slew S&H), bipolar around the middle,
 * from 1 to about 8 cycles across the box as the rate (free or synced, 0–127) goes up. S&H: steps of a fixed
 * pseudo-random series (the same drawing each time); Slew S&H: the same steps, glided.
 */
export function lfoPath(shape: number, rate: number | undefined, w: number, h: number): string {
  const cycles = 1 + Math.round(n(rate) * 7 * 2) / 2
  const mid = h / 2, amp = h / 2 - 1
  const y = (v: number) => mid - v * amp                       // v: −1…+1
  const rnd = (k: number) => { const x = Math.sin(k * 12.9898 + 4.1414) * 43758.5453; return (x - Math.floor(x)) * 2 - 1 }
  const pts: [number, number][] = []
  if (shape === 3 || shape === 4) {                           // Square, S&H: steps
    const steps = shape === 3 ? cycles * 2 : Math.max(2, Math.round(cycles * 2))
    for (let k = 0; k < steps; k++) {
      const v = shape === 3 ? (k % 2 ? -1 : 1) : rnd(k)
      pts.push([(k / steps) * w, y(v)], [((k + 1) / steps) * w, y(v)])
    }
    return path(pts)
  }
  const N = 96
  for (let i = 0; i <= N; i++) {
    const t = i / N, ph = (t * cycles) % 1
    let v: number
    if (shape === 0) v = Math.sin(ph * 2 * Math.PI)
    else if (shape === 1) v = ph < 0.25 ? ph * 4 : ph < 0.75 ? 2 - ph * 4 : ph * 4 - 4
    else if (shape === 2) v = 1 - ph * 2                         // falling saw
    else {                                                      // Slew S&H: the steps, smoothed (cosine glide)
      const steps = Math.max(2, Math.round(cycles * 2)), pos = t * steps, k = Math.min(steps - 1, Math.floor(pos))
      const a = rnd(k - 1), b = rnd(k), f = pos - k
      v = a + (b - a) * (0.5 - Math.cos(Math.min(1, f) * Math.PI) / 2)
    }
    pts.push([t * w, y(v)])
  }
  return path(pts)
}

/** Which drawing a knob (or LED) calls up: the Envelope's, the Cycling Envelope's, the filter's, the LFO's — or none. */
export function shapeOf(id: string): 'env' | 'cyc' | 'filter' | 'lfo' | null {
  if (id === 'lfo_rate' || id === 'lfo_sync' || id === 'lfoShape' || id === 'lfoSync') return 'lfo'
  if (id === 'env_attack' || id === 'env_decay' || id === 'env_sustain' || id === 'ampMod') return 'env'
  if (id.startsWith('cyc_') || id === 'cycMode') return 'cyc'
  if (id === 'cutoff' || id === 'reso' || id === 'env_filter' || id === 'filterType') return 'filter'
  return null
}
