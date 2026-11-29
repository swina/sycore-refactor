/**
 * rig-lp-step.ts — the Launchpad's Step page (top pad 6 "Page": Rig → Studio → Step): Step REC on the
 * Sequencer without a screen (core/engines/seq-step-rec.js). Rows 1–5 (the apps' rows) are the page;
 * rows 6–8, the side and the top buttons stay as on the Rig page.
 *
 *   rows 1–2  the 16 steps of the target lane (a page of 16 of a longer pattern): empty off · a note amber ·
 *             the REC cursor red blinking · the step playing green. A pad: recording stopped → the cursor
 *             there; else the step on / off.
 *   row 3     MAIN · BAS · ARP with each lane's slot (MAIN A · BAS F · ARP C): the target lane red (recording:
 *             red blinking; its pad does nothing); the others Play / Stop on their slot (playing green, stopped
 *             amber) — they never record · — · Page ◀ · Page ▶ · Hear · REC.
 *             The target lane / slot is the one picked on the Rig page (a lane's slot pad): only there.
 *   row 4     Rest · Tie · Back · Clear · Gate − · Gate + · Scale (the notes recorded onto the key / scale) · —
 *   row 5     —
 */
import type { LpColor } from './rig-controller'

export const STEP_PAGE_STEPS = 16
export const STEP_LANES = ['main', 'bass', 'arp'] as const
export type StepLane = typeof STEP_LANES[number]
const LANE_LABEL: Record<StepLane, string> = { main: 'MAIN', bass: 'BAS', arp: 'ARP' }
/** Gate − / + : the step of a press. */
export const STEP_GATE_STEP = 10

export interface StepPageModel {
  lane: StepLane                 // the target lane
  recording: StepLane | null     // the lane recording
  playing: boolean               // the target lane plays
  cursor: number                 // its REC cursor (a step index)
  current: number | null         // the step playing (null: stopped)
  numSteps: number
  filled: boolean[]              // per step: a note on it
  page: number                   // the page of 16 shown
  hear: boolean
  gate: number                   // %
  slots: Record<StepLane, string> // each lane's slot (bank A–H)
  lanePlaying: Record<StepLane, boolean>
  snap: boolean                  // Scale: the notes recorded snapped onto the key / scale
  scaleLabel: string             // the target lane's key / scale, e.g. 'C Major'
}

/** A lane's slot letter from its bank index. */
export const slotLetter = (i: number | null | undefined) => (i != null && i >= 0 && i < 8 ? 'ABCDEFGH'[i] : '–')

export type StepAction =
  | { kind: 'step'; index: number }
  | { kind: 'lanePlay'; lane: StepLane }
  | { kind: 'page'; dir: -1 | 1 }
  | { kind: 'hear' } | { kind: 'rec' }
  | { kind: 'rest' } | { kind: 'tie' } | { kind: 'back' } | { kind: 'clear' }
  | { kind: 'gate'; dir: -1 | 1 }
  | { kind: 'snap' }

export const stepPages = (numSteps: number) => Math.max(1, Math.ceil(numSteps / STEP_PAGE_STEPS))
/** The page shown: the cursor's while stepping, the playhead's while playing, else the one picked. */
export function stepPageShown(m: Omit<StepPageModel, 'page'>, picked: number): number {
  const recHere = m.recording === m.lane
  const at = recHere && !m.playing ? m.cursor : m.playing && m.current != null ? m.current : null
  const p = at != null ? Math.floor(at / STEP_PAGE_STEPS) : picked
  return Math.max(0, Math.min(stepPages(m.numSteps) - 1, p))
}

/** The action of a pad on rows 1–5 (null: nothing). */
export function stepAction(m: StepPageModel, row: number, col: number): StepAction | null {
  if (row === 0 || row === 1) {
    const index = m.page * STEP_PAGE_STEPS + row * 8 + col
    return index < m.numSteps ? { kind: 'step', index } : null
  }
  if (row === 2) {
    if (col <= 2) return STEP_LANES[col] === m.lane ? null : { kind: 'lanePlay', lane: STEP_LANES[col] }
    if (col === 4 || col === 5) return stepPages(m.numSteps) > 1 ? { kind: 'page', dir: col === 4 ? -1 : 1 } : null
    if (col === 6) return { kind: 'hear' }
    if (col === 7) return { kind: 'rec' }
    return null
  }
  if (row === 3) {
    const rec = m.recording === m.lane
    if (col === 3) return rec ? { kind: 'clear' } : null
    if (col <= 2) return rec && !m.playing ? ({ kind: (['rest', 'tie', 'back'] as const)[col] }) : null
    if (col === 4 || col === 5) return { kind: 'gate', dir: col === 4 ? -1 : 1 }
    if (col === 6) return { kind: 'snap' }
  }
  return null
}

/** The pad drawn: its title, its short label, its colour. */
export function stepPad(m: StepPageModel, row: number, col: number): { label: string; short: string; color: LpColor } {
  const a = stepAction(m, row, col)
  const lane = LANE_LABEL[m.lane]
  const rec = m.recording === m.lane
  if (row === 2 && col <= 2 && STEP_LANES[col] === m.lane) {
    const l = `${lane} ${m.slots[m.lane]}`
    return rec
      ? { label: `${l}: recording`, short: l, color: 'redFlash' }
      : { label: `${l}: the lane and slot REC records on (picked on the Rig page)`, short: l, color: 'red' }
  }
  if (!a) return { label: '—', short: '', color: 'off' }
  switch (a.kind) {
    case 'step': {
      const n = a.index + 1
      if (rec && !m.playing && m.cursor === a.index) return { label: `${lane} ${m.slots[m.lane]} step ${n}: the REC cursor`, short: `${n}`, color: 'redFlash' }
      if (m.playing && m.current === a.index) return { label: `${lane} step ${n}: playing`, short: `${n}`, color: 'green' }
      const how = rec && !m.playing ? 'press: the cursor here' : 'press: on / off'
      return m.filled[a.index]
        ? { label: `${lane} step ${n}: a note — ${how}`, short: `${n}`, color: 'amber' }
        : { label: `${lane} step ${n}: empty — ${how}`, short: `${n}`, color: 'off' }
    }
    case 'lanePlay': {
      const l = `${LANE_LABEL[a.lane]} ${m.slots[a.lane]}`
      return m.lanePlaying[a.lane]
        ? { label: `${l} playing — press: stop`, short: l, color: 'green' }
        : { label: `${l} — press: play (it doesn't record)`, short: l, color: 'amber' }
    }
    case 'page': return { label: `Steps page ${m.page + 1} / ${stepPages(m.numSteps)} — press: the ${a.dir < 0 ? 'previous' : 'next'}`, short: a.dir < 0 ? '◀' : '▶', color: 'amber' }
    case 'hear': return m.hear
      ? { label: 'Hear on: the notes recorded sound — press: off', short: 'HEAR', color: 'green' }
      : { label: 'Hear off — press: on', short: 'HEAR', color: 'amber' }
    case 'rec': return rec
      ? { label: `REC on ${lane} ${m.slots[m.lane]} — press: off`, short: 'REC', color: 'redFlash' }
      : { label: `REC off — press: record on ${lane} ${m.slots[m.lane]} from step 1`, short: 'REC', color: 'redDim' }
    case 'rest': return { label: 'Rest: the step empty, next', short: 'REST', color: 'amber' }
    case 'tie': return { label: 'Tie: the note before lasts one step more, next', short: 'TIE', color: 'amber' }
    case 'back': return { label: 'Back: one step back, emptied', short: 'BACK', color: 'amber' }
    case 'clear': return { label: `Clear: every step of ${lane} emptied`, short: 'CLR', color: 'red' }
    case 'snap': return m.snap
      ? { label: `Scale on: the notes recorded go onto ${m.scaleLabel} — press: off`, short: 'SCL', color: 'green' }
      : { label: `Scale off: the notes recorded as played — press: onto ${m.scaleLabel}`, short: 'SCL', color: 'amber' }
    default: return { label: `Gate ${m.gate}% — press: ${a.dir < 0 ? '−' : '+'}${STEP_GATE_STEP}%`, short: a.dir < 0 ? `G${m.gate}−` : 'G+', color: 'amber' }
  }
}
