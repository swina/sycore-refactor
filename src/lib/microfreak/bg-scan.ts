/**
 * bg-scan.ts — the MicroFreak's bank read in the background (docs/plans/microfreak-onboarding.md, M4).
 *
 * Before, the editor sent the user to Multi Sound › Scan synth (about a minute, another panel). Now the editor
 * reads every slot's name itself, slot by slot, while the user plays: it **yields** to every read / write of
 * the editor (the two would share the MicroFreak's replies) — `pause()` stops it after the slot in flight and
 * waits for that — and **resumes from where it stopped** when the editor is idle again. Complete (all 512
 * slots): `onDone(rows)` (the slot layout and the bank list are saved there). A scan cut short by no reply is
 * tried again later, a few times at most.
 */
import type { ScanRow } from './sysex'
import { PRESET_SLOTS } from './sysex'

export interface ScanReader {
  scan(onProgress: (done: number, total: number) => void, from: number): Promise<ScanRow[]>
  stop(): void
  readonly stopped: boolean
  dispose(): void
}

export interface BgScanDeps {
  /** a reader on the MicroFreak, null when it is not there */
  makeReader(): Promise<ScanReader | null>
  /** the editor reading / writing / looking for a slot: wait */
  isBusy(): boolean
  onProgress(done: number, total: number): void
  onDone(rows: ScanRow[]): void
  /** gave up (no reply, again and again) */
  onFail?(rows: ScanRow[]): void
  /** a setTimeout (tests pass their own) */
  later?(fn: () => void, ms: number): unknown
  cancelLater?(t: unknown): void
}

export const BG_SCAN_IDLE_MS = 1500
export const BG_SCAN_MAX_TRIES = 3

export function createBgScan(d: BgScanDeps) {
  let rows: ScanRow[] = []
  let reader: ScanReader | null = null
  let running: Promise<void> | null = null
  let timer: unknown = null
  let tries = 0
  let finished = false
  let held = false               // paused by the caller until resume()
  const later = d.later ?? ((fn, ms) => setTimeout(fn, ms))
  const cancel = d.cancelLater ?? (t => clearTimeout(t as any))

  function schedule(ms = BG_SCAN_IDLE_MS) {
    if (finished || held) return
    if (timer) cancel(timer)
    timer = later(() => { timer = null; void run() }, ms)
  }

  async function run(): Promise<void> {
    if (finished || held || running) return
    if (d.isBusy()) { schedule(); return }
    running = (async () => {
      const r = await d.makeReader()
      if (!r) return
      reader = r
      try {
        const got = await r.scan((done, total) => d.onProgress(done, total), rows.length)
        rows = [...rows, ...got]
        if (rows.length >= PRESET_SLOTS) { finished = true; d.onDone(rows); return }
        if (r.stopped) return                     // paused: resumes from rows.length
        // cut short by no reply: again later, a few times
        if (++tries >= BG_SCAN_MAX_TRIES) { finished = true; d.onFail?.(rows) }
      } finally {
        r.dispose()
        reader = null
      }
    })()
    try { await running } finally { running = null }
    if (!finished && !held) schedule(tries ? 5000 : BG_SCAN_IDLE_MS)
  }

  return {
    /** start (or go on) when the editor is idle */
    start: (ms = BG_SCAN_IDLE_MS) => { held = false; schedule(ms) },
    /** before a read / write of the editor: the slot in flight finished, nothing more until start() */
    async pause(): Promise<void> {
      held = true
      if (timer) { cancel(timer); timer = null }
      reader?.stop()
      if (running) await running.catch(() => {})
    },
    /** closed: never again in this session */
    dispose() { finished = true; held = true; if (timer) cancel(timer); reader?.stop() },
    get done() { return rows.length },
    get finished() { return finished },
    get running() { return !!running },
  }
}
