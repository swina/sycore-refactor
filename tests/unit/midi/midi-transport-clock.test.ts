import { describe, it, expect, vi, afterEach } from 'vitest'
import { MidiTransport } from '@/core/midi/midi-transport'

// The clock on a Worker ticker (setInterval here: no Worker in the tests), and no burst after a stall.
function setup() {
  const o = { name: 'MicroFreak', sent: [] as number[], send(_d: number[], ts?: number) { this.sent.push(ts ?? -1) }, clear() {} }
  const virtual: number[] = []
  const t = new MidiTransport({
    getMidiAccess: () => ({ outputs: new Map([[o.name, o]]) }),
    getRoutingConfig: () => ({ registrations: { MicroFreak: { outEnabled: true, clock: true, transport: true } } }) as any,
    getVirtualClockTargets: () => ['VI'],
    getVirtualTransportTargets: () => [],
    sendToVirtualOutput: () => { virtual.push(performance.now()) },
  })
  return { t, o, virtual }
}

describe('MidiTransport — own clock', () => {
  afterEach(() => vi.useRealTimers())

  it('sends 24 clocks per beat, scheduled ahead', () => {
    vi.useFakeTimers()
    const { t, o } = setup()
    t.setBpm(120)                      // 48 clocks/s
    t.startClock()
    vi.advanceTimersByTime(1000)
    t.stopClock()
    // a second's worth plus the 100 ms scheduled ahead
    expect(o.sent.length).toBeGreaterThanOrEqual(48)
    expect(o.sent.length).toBeLessThanOrEqual(48 + 6)
    const gaps = o.sent.slice(1).map((x, i) => x - o.sent[i])
    for (const g of gaps) expect(g).toBeCloseTo(500 / 24, 5)
  })

  it('after a stall goes on from now: no burst of the missed clocks', () => {
    vi.useFakeTimers()
    const { t, o, virtual } = setup()
    t.setBpm(120)
    t.startClock()
    vi.advanceTimersByTime(200)
    const before = o.sent.length
    const vBefore = virtual.length
    // the timers stall for 2 s (the clock's time moves on, its ticks don't come)
    vi.setSystemTime(Date.now() + 2000)
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 2000)
    vi.advanceTimersByTime(30)
    t.stopClock()
    expect(o.sent.length - before).toBeLessThanOrEqual(8)       // ~100 ms ahead, not 96 missed ticks
    expect(virtual.length - vBefore).toBeLessThanOrEqual(2)
  })
})
