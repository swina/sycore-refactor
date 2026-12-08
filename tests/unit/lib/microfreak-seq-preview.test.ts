import { describe, it, expect, vi, afterEach } from 'vitest'
import { createSeqPreview, CUTOFF_CC } from '@/lib/microfreak/seq-preview'

// The Sequence view's preview: the draft in a loop to the MicroFreak, nothing written.
describe('microfreak seq preview', () => {
  afterEach(() => vi.useRealTimers())

  it('plays the steps at the Time and tempo (1/16 at 120 = 125 ms), Cutoff from P1, all notes off on stop', () => {
    vi.useFakeTimers()
    let t = 1000
    const sent: { msg: number[]; at: number }[] = []
    const steps = [
      { active: true, notes: [60, 64], velocity: 100, gate: 50, param1Value: 10 },
      { active: false, notes: [60], velocity: 0, param1Value: 20 },
      { active: true, notes: [67], velocity: 90, tieSteps: 1, param1Value: 30 },
      { active: false, notes: [60], velocity: 0, param1Value: 40 },
    ]
    const p = createSeqPreview({
      send: (msg, at) => sent.push({ msg, at }), channel: () => 2, bpm: () => 120, now: () => t,
      draft: () => ({ steps: steps as any, numSteps: 4, time: '1/16', cutoff: true }),
    })
    p.start()
    const ons = sent.filter(s => (s.msg[0] & 0xf0) === 0x90)
    expect(ons[0].msg).toEqual([0x92, 60, 100])
    expect(ons[1].msg).toEqual([0x92, 64, 100])
    // 120 ms ahead: steps 0 (at 1030) and 1 (1155) are scheduled, step 2 not yet
    expect(sent.filter(s => s.msg[1] === CUTOFF_CC && (s.msg[0] & 0xf0) === 0xb0).map(s => s.msg[2])).toEqual([10])
    const off60 = sent.find(s => s.msg[0] === 0x82 && s.msg[1] === 60)!
    expect(off60.at - ons[0].at).toBeCloseTo(62.5)       // gate 50 % of 125 ms
    t = 1200
    p.stop()
    expect(p.playing).toBe(false)
    const last = sent.slice(-2).map(s => s.msg)
    expect(last).toEqual([[0x82, 60, 0], [0x82, 64, 0]])
  })
})
