/**
 * rig-lp-layout.ts — the Launchpad's layout: Default (lanes as rows) or Live (lanes as
 * columns, as Live's Session view).
 *
 * Live is only a repositioning, the functions stay the same: the 8×8 grid is transposed (logical row
 * r, col c at the physical row c, col r), the top round buttons become the side column (top i → side
 * i) and the side buttons the top row (side i → top i). The mapping is its own inverse, so the same
 * function turns a physical key into the logical one and a logical one into where it sits.
 * The round buttons (top ⇄ side) on every page, so they keep their functions across Rig / Studio / Step.
 * The grid: Rig and Studio (the apps as columns); the Step page keeps its pads as in Default (the steps
 * in rows, as a step sequencer reads), its rows 6–8 at the bottom as in Default.
 */

export type LpLayout = 'default' | 'live'
export const LP_LAYOUTS: LpLayout[] = ['default', 'live']
export const LP_LAYOUT_LABEL: Record<LpLayout, string> = { default: 'Default', live: 'Live (vertical lanes)' }
export const isLpLayout = (v: unknown): v is LpLayout => v === 'default' || v === 'live'

export type LpKey =
  | { kind: 'pad'; row: number; col: number }
  | { kind: 'side'; index: number }
  | { kind: 'top'; index: number }

/** A key's other position: physical → logical, or logical → physical (an involution). `pads` false: only
 *  the round buttons swap, the grid as it is (the Step page). */
export function lpSwap(key: LpKey, vertical: boolean, pads = vertical): LpKey {
  if (key.kind === 'pad') return vertical && pads ? { kind: 'pad', row: key.col, col: key.row } : key
  if (!vertical) return key
  if (key.kind === 'side') return { kind: 'top', index: key.index }
  return { kind: 'side', index: key.index }
}

/** A stable id for a physical key (its press held across a page / layout switch). */
export const lpKeyId = (k: LpKey) => (k.kind === 'pad' ? `p${k.row * 8 + k.col}` : `${k.kind[0]}${k.index}`)
