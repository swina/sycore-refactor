/**
 * microfreak/seq-preview.ts — the Sequence view's preview: a draft played in a loop to the MicroFreak
 * over MIDI (plan docs/plans/microfreak-sequence.md, S2), the preset loaded on the unit sounding. Nothing
 * is written. Notes at the draft's Time and SY.CORE's tempo (read every step: a tempo change follows),
 * each held for its gate (a tie over the next steps), chords as they are; with P1 → Cutoff, each step's
 * P1 sent as the Cutoff CC (as the MicroFreak's mod lane would move it).
 *
 * A look-ahead scheduler (a Worker tick every 25 ms, messages timestamped up to 120 ms ahead), so the
 * timing holds with the UI busy. The steps are read at each step: a GEN while playing is heard at once.
 */
import { createWorkerTicker } from '@/core/midi/step-scheduler'
import { beatsPerStep } from './seq-draft'
import { decayValue, MOD_MAX, type SyStep } from './sequence'

export const CUTOFF_CC = 23
/** Envelope Decay / Rel (lib/microfreak/editor.ts env_decay): Gate → Decay heard in the preview */
export const DECAY_CC = 106
const AHEAD_MS = 120
const TICK_MS = 25

export interface PreviewIO {
  /** a MIDI message to the MicroFreak, at a performance.now() time */
  send: (msg: number[], at: number) => void
  /** 0-based MIDI channel */
  channel: () => number
  bpm: () => number
  /** the draft now: its steps, how many play, its Time, P1 → Cutoff */
  draft: () => { steps: SyStep[]; numSteps: number; time: string; cutoff: boolean; decay?: number | null } | null
  /** the step sounding (-1: stopped), when it sounds */
  onStep?: (i: number) => void
  now?: () => number
}

export function createSeqPreview(io: PreviewIO) {
  const now = io.now ?? (() => performance.now())
  let stopTicker: (() => void) | null = null
  let nextAt = 0
  let step = 0
  const timers = new Set<ReturnType<typeof setTimeout>>()
  // notes on (note → their off time), to end them all on stop
  const held = new Map<number, number>()

  const later = (fn: () => void, at: number) => {
    const t = setTimeout(() => { timers.delete(t); fn() }, Math.max(0, at - now()))
    timers.add(t)
  }

  function tick() {
    const d = io.draft()
    if (!d || !d.numSteps) return
    const ch = io.channel() & 0x0f
    const horizon = now() + AHEAD_MS
    while (nextAt < horizon) {
      const stepMs = (60000 / Math.max(20, io.bpm())) * beatsPerStep(d.time)
      const i = step % Math.max(1, Math.min(d.numSteps, d.steps.length))
      const s = d.steps[i]
      const at = nextAt
      if (d.cutoff && typeof s?.param1Value === 'number') io.send([0xb0 | ch, CUTOFF_CC, Math.max(0, Math.min(127, Math.round(s.param1Value)))], at)
      // Gate → Decay: the step's gate as the Decay knob (as the Decay lane written moves it)
      if (d.decay != null && s?.active && s.notes?.length) io.send([0xb0 | ch, DECAY_CC, Math.round((decayValue(s.gate, d.decay) * 127) / MOD_MAX)], at - 1)
      if (s?.active && s.notes?.length) {
        const gate = Math.max(5, Math.min(100, (s as any).gate ?? 75)) / 100
        const len = (Math.max(0, s.tieSteps ?? 0) + gate) * stepMs
        const vel = Math.max(1, Math.min(127, Math.round(s.velocity ?? 100)))
        for (const n of s.notes.slice(0, 4)) {
          if (held.has(n)) { io.send([0x80 | ch, n, 0], at - 1); held.delete(n) }   // the same note again: end it first
          io.send([0x90 | ch, n, vel], at)
          held.set(n, at + len)
          io.send([0x80 | ch, n, 0], at + len)
          later(() => { if ((held.get(n) ?? 0) <= now() + 1) held.delete(n) }, at + len)
        }
      }
      if (io.onStep) { const cb = io.onStep; later(() => cb(i), at) }
      nextAt += stepMs
      step++
    }
  }

  function start() {
    if (stopTicker) return
    step = 0
    nextAt = now() + 30
    tick()
    stopTicker = createWorkerTicker(tick, TICK_MS)
  }

  function stop() {
    stopTicker?.()
    stopTicker = null
    for (const t of timers) clearTimeout(t)
    timers.clear()
    const ch = io.channel() & 0x0f
    const t = now()
    for (const n of held.keys()) io.send([0x80 | ch, n, 0], t)
    held.clear()
    io.onStep?.(-1)
  }

  return { start, stop, get playing() { return !!stopTicker } }
}
