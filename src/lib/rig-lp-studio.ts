/**
 * rig-lp-studio.ts — the Launchpad's Studio page (top pad 6 "Page": Rig ⇄ Studio). Rows 1–5 (the apps'
 * rows) show creative settings instead of the slots (Key, Mod, Transpose are on Rig Controls ›
 * Performance); rows 6–8, the side and top buttons stay as on the Rig page.
 *
 *   Drum        pads 1 / 2  Style ◀ / ▶
 *   Chord       pads 1 / 2  Style ◀ / ▶ (Generate's) · pad 8 Transpose (the next step)
 *   Seq, Bass, Arp (a Seq lane; Bass / Arp only on their lane):
 *               pads 1 / 2  Style ◀ / ▶ · 3 / 4 Oct − / + · 5 Scale Own / Seq (lib/seq-scale.ts)
 *               6 / 7 Time − / + · 8 Direction (the next)
 */
import type { LpColor } from './rig-controller'

/** The Launchpad's pages (top pad 6 steps through them): the slots · the settings · Step REC (lib/rig-lp-step.ts)
 *  · the MIDI Looper (8 tracks × parts A–H, the side buttons its bar meter; core/engines/midi-looper.js). */
export type LpPage = 'rig' | 'studio' | 'step' | 'looper'
export const LP_PAGES: readonly LpPage[] = ['rig', 'studio', 'step', 'looper']
export const isLpPage = (v: unknown): v is LpPage => (LP_PAGES as readonly unknown[]).includes(v)
export const nextLpPage = (p: LpPage): LpPage => LP_PAGES[(LP_PAGES.indexOf(p) + 1) % LP_PAGES.length]

export type StudioAction =
  | { kind: 'style'; dir: -1 | 1 }
  | { kind: 'octave'; dir: -1 | 1 }
  | { kind: 'scale' }
  | { kind: 'time'; dir: -1 | 1 }
  | { kind: 'direction' }
  | { kind: 'transpose' }

const SEQ_ROWS = ['seq', 'bass', 'arp']

/** A Seq lane's settings shown (null: the row isn't on a Seq lane). */
export interface StudioSeq { octave: number; scaleSeq: boolean; key: string; scale: string; time: string; direction: string }
/** A row's state on the Studio page. `style` null: no style here. */
export interface StudioRow { id: string; label: string; style: string | null; transpose?: number; seq?: StudioSeq | null }

/** The action of the pad `col` of the row `id` (null: nothing there). `on`: the row has its app here
 *  (a style; for Seq / Bass / Arp: on a Seq lane). */
export function studioAction(id: string, col: number, on: boolean): StudioAction | null {
  if (!on) return null
  if (col === 0 || col === 1) return { kind: 'style', dir: col === 0 ? -1 : 1 }
  if (SEQ_ROWS.includes(id)) {
    if (col === 2 || col === 3) return { kind: 'octave', dir: col === 2 ? -1 : 1 }
    if (col === 4) return { kind: 'scale' }
    if (col === 5 || col === 6) return { kind: 'time', dir: col === 5 ? -1 : 1 }
    if (col === 7) return { kind: 'direction' }
    return null
  }
  if (id === 'chord' && col === 7) return { kind: 'transpose' }
  return null
}

const stepText = (n: number) => (n > 0 ? `+${n}` : String(n))
const DIR_SHORT: Record<string, string> = { up: 'UP', down: 'DOWN', 'up-down': 'UP/DN', random: 'RND' }

/** The pad drawn: its title, its short label (on screen / the device), its colour. */
export function studioPad(r: StudioRow, col: number): { label: string; short: string; color: LpColor } {
  const on = r.style != null && (!SEQ_ROWS.includes(r.id) || !!r.seq)
  const a = studioAction(r.id, col, on)
  if (!a) return { label: !on && col <= 1 ? `${r.label}: not on its Seq lane` : '—', short: col === 0 ? r.label : '', color: 'off' }
  const q = r.seq
  switch (a.kind) {
    case 'style': return col === 0
      ? { label: `${r.label} Style: ${r.style} — press: the previous`, short: (r.style ?? '').slice(0, 6), color: 'amber' }
      : { label: `${r.label} Style: ${r.style} — press: the next`, short: '▶', color: 'amber' }
    case 'octave': return { label: `${r.label} Octave ${q!.octave} — press: the pattern an octave ${a.dir < 0 ? 'down' : 'up'}`, short: a.dir < 0 ? `O${q!.octave}−` : `O${q!.octave}+`, color: (a.dir < 0 ? q!.octave <= 0 : q!.octave >= 8) ? 'redDim' : 'amber' }
    case 'scale': return q!.scaleSeq
      ? { label: `${r.label} Scale: Seq — the Sequencer Scale (${q!.key} ${q!.scale}) · press: Own`, short: 'SEQ', color: 'green' }
      : { label: `${r.label} Scale: Own — its own (${q!.key} ${q!.scale}) · press: the Sequencer Scale`, short: 'OWN', color: 'amber' }
    case 'time': return { label: `${r.label} Time ${q!.time} — press: ${a.dir < 0 ? 'the previous (shorter steps)' : 'the next (longer steps)'}`, short: a.dir < 0 ? q!.time : 'T+', color: 'amber' }
    case 'direction': return { label: `${r.label} Direction: ${q!.direction} — press: the next`, short: DIR_SHORT[q!.direction] ?? q!.direction, color: q!.direction === 'up' ? 'amber' : 'green' }
    default: {
      const t = r.transpose ?? 0
      return { label: `${r.label} Transpose ${stepText(t)} — press: the next step`, short: stepText(t), color: t ? 'green' : 'amber' }
    }
  }
}
