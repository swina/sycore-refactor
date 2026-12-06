import { describe, it, expect } from 'vitest'
import { createBgScan, type ScanReader } from '@/lib/microfreak/bg-scan'
import { PRESET_SLOTS, type ScanRow } from '@/lib/microfreak/sysex'

const row = (i: number): ScanRow => ({ preset: i + 1, name: i >= 448 ? 'Init' : `P${i + 1}`, category: 0, osc: 0 })

/** A fake MicroFreak: `perCall` slots per scan call before it is stopped (null: to the end). */
function fakeReaders(log: string[], perCall: (number | null)[]) {
  let call = 0
  return async (): Promise<ScanReader> => {
    const n = perCall[call++] ?? null
    let stopped = false
    return {
      async scan(onProgress, from) {
        log.push(`scan from ${from}`)
        const out: ScanRow[] = []
        for (let i = from; i < PRESET_SLOTS; i++) {
          if (n !== null && out.length >= n) { stopped = true; break }
          out.push(row(i)); onProgress(from + out.length, PRESET_SLOTS)
        }
        return out
      },
      stop() { stopped = true },
      get stopped() { return stopped },
      dispose() {},
    }
  }
}

const now = (fn: () => void) => { fn(); return 0 }

describe('the MicroFreak bank read in the background (onboarding M4)', () => {
  it('reads every slot, then onDone with all of them', async () => {
    const log: string[] = []
    let done: ScanRow[] | null = null
    const bg = createBgScan({ makeReader: fakeReaders(log, [null]), isBusy: () => false, onProgress() {}, onDone: r => { done = r }, later: now, cancelLater() {} })
    bg.start()
    await new Promise(r => setTimeout(r, 0))
    expect(done!.length).toBe(PRESET_SLOTS)
    expect(bg.finished).toBe(true)
  })

  it('paused by a read of the editor: resumes from the slot it reached', async () => {
    const log: string[] = []
    let done: ScanRow[] | null = null
    const bg = createBgScan({ makeReader: fakeReaders(log, [100, null]), isBusy: () => false, onProgress() {}, onDone: r => { done = r }, later: now, cancelLater() {} })
    bg.start()                                    // stops itself after 100 (as a pause would)
    await bg.pause()
    expect(bg.done).toBe(100)
    bg.start()
    await new Promise(r => setTimeout(r, 0))
    expect(log).toEqual(['scan from 0', 'scan from 100'])
    expect(done!.map(r => r.preset)).toEqual(Array.from({ length: PRESET_SLOTS }, (_, i) => i + 1))
  })

  it('waits while the editor is busy', async () => {
    const log: string[] = []
    let busy = true
    const timers: (() => void)[] = []
    const bg = createBgScan({ makeReader: fakeReaders(log, [null]), isBusy: () => busy, onProgress() {}, onDone() {}, later: fn => { timers.push(fn); return 0 }, cancelLater() {} })
    bg.start()
    timers.shift()!()                             // idle check: busy → scheduled again
    await new Promise(r => setTimeout(r, 0))
    expect(log).toEqual([])
    busy = false
    timers.shift()!()
    await new Promise(r => setTimeout(r, 0))
    expect(log).toEqual(['scan from 0'])
  })
})
