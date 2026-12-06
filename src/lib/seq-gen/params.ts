// Generate's P1 / P2 per step (the two CCs a step sends): the instrument preset's value for that CC,
// moved at random by RND% (−100…+100). Positive: up to that share of the way to 127; negative: down
// to that share of the way to 0 — so a value at 0 or 127 can still vary, and the result stays in range.

export function paramValue(base: number, variation: number, rng: () => number = Math.random): number {
  const b = Math.max(0, Math.min(127, Number(base) || 0))
  const f = Math.max(-100, Math.min(100, Number(variation) || 0)) / 100
  const room = f >= 0 ? 127 - b : b
  return Math.max(0, Math.min(127, Math.round(b + room * f * rng())))
}

// ── RND / LIN per parameter ─────────────────────────────────────────────────
// RND: paramValue at random (as above). LIN: as if the knob were turned by hand in time — from the
// base (min) to the base moved by RND% (max), over `bars` bars (¼, ½, 1, 2, 4; 0: the whole pattern), in a shape:
// up (min → max, again), down (max → min), updown (min → max → min).

export type ParamMode = 'rnd' | 'lin'
export type ParamShapeKind = 'up' | 'down' | 'updown'
export interface ParamShape { mode: ParamMode; shape: ParamShapeKind; bars: number }
export const PARAM_SHAPE_BARS = [0.25, 0.5, 1, 2, 4, 0] as const
export const DEFAULT_PARAM_SHAPE: ParamShape = { mode: 'rnd', shape: 'up', bars: 1 }

/** A stored shape made safe (older banks: none → RND). */
export function normParamShape(x: any): ParamShape {
  return {
    mode: x?.mode === 'lin' ? 'lin' : 'rnd',
    shape: x?.shape === 'down' || x?.shape === 'updown' ? x.shape : 'up',
    bars: (PARAM_SHAPE_BARS as readonly number[]).includes(Number(x?.bars)) ? Number(x.bars) : 1,
  }
}

/** Steps of one movement: `bars` bars at `beatsPerStep` (the lane's Time: 1/16 = 0.25), 0 = the pattern. */
export function linCycleSteps(bars: number, beatsPerStep: number, numSteps: number): number {
  if (!bars || !(beatsPerStep > 0)) return Math.max(1, numSteps)
  return Math.max(2, Math.round((bars * 4) / beatsPerStep))
}

/** Where step `i` is in its movement, 0 (min) … 1 (max). */
export function linPhase(i: number, cycle: number, shape: ParamShapeKind): number {
  if (cycle < 2) return 0
  const pos = ((i % cycle) + cycle) % cycle
  if (shape === 'updown') { const t = pos / cycle; return t <= 0.5 ? t * 2 : (1 - t) * 2 }
  const up = pos / (cycle - 1)
  return shape === 'down' ? 1 - up : up
}

/** P of step `i` in LIN: the base moved by RND% × the phase (min at the base, max at base + RND%). */
export function paramLinear(base: number, variation: number, i: number, cycle: number, shape: ParamShapeKind): number {
  return paramValue(base, variation, () => linPhase(i, cycle, shape))
}
