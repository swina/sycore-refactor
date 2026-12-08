import { describe, it, expect } from 'vitest'
import { stepAction, stepPad, stepPageShown, stepPages, type StepPageModel } from '@/lib/rig-lp-step'
import { nextLpPage, isLpPage } from '@/lib/rig-lp-studio'

const M = (o: Partial<StepPageModel> = {}): StepPageModel => ({
  lane: 'main', recording: null, playing: false, cursor: 0, current: null, numSteps: 16,
  filled: Array.from({ length: 16 }, (_, i) => i % 4 === 0), page: 0, hear: true, gate: 50, slots: { main: 'A', bass: 'F', arp: 'C' }, lanePlaying: { main: false, bass: false, arp: false }, snap: false, scaleLabel: 'C Major', ...o,
})

describe('Launchpad Step page', () => {
  it('pages: Rig → Studio → Step → Looper → Rig', () => {
    expect(nextLpPage('rig')).toBe('studio')
    expect(nextLpPage('studio')).toBe('step')
    expect(nextLpPage('step')).toBe('looper')
    expect(nextLpPage('looper')).toBe('rig')
    expect(isLpPage('step')).toBe(true)
  })
  it('rows 1–2: the steps — filled amber, empty off, the cursor red blinking, the playhead green', () => {
    expect(stepPad(M(), 0, 0).color).toBe('amber')
    expect(stepPad(M(), 0, 1).color).toBe('off')
    expect(stepPad(M({ recording: 'main', cursor: 9 }), 1, 1).color).toBe('redFlash')
    expect(stepPad(M({ playing: true, current: 4 }), 0, 4).color).toBe('green')
    expect(stepAction(M(), 1, 7)).toEqual({ kind: 'step', index: 15 })
    expect(stepAction(M({ numSteps: 8 }), 1, 0)).toBeNull()
  })
  it('row 3: lanes, page ◀ ▶ (only with more than 16 steps), Hear, REC', () => {
    // each lane with its slot: the target red (no action), the others Play / Stop (amber / green)
    expect(stepPad(M({ lane: 'bass' }), 2, 0)).toMatchObject({ short: 'MAIN A', color: 'amber' })
    expect(stepPad(M({ lane: 'bass' }), 2, 1)).toMatchObject({ short: 'BAS F', color: 'red' })
    expect(stepPad(M({ lane: 'bass', lanePlaying: { main: false, bass: false, arp: true } }), 2, 2)).toMatchObject({ short: 'ARP C', color: 'green' })
    expect(stepPad(M({ lane: 'bass', recording: 'bass' }), 2, 1).color).toBe('redFlash')
    expect(stepAction(M({ lane: 'bass' }), 2, 1)).toBeNull()
    expect(stepAction(M({ lane: 'bass', recording: 'bass' }), 2, 2)).toEqual({ kind: 'lanePlay', lane: 'arp' })
    expect(stepAction(M(), 2, 4)).toBeNull()
    expect(stepAction(M({ numSteps: 32 }), 2, 5)).toEqual({ kind: 'page', dir: 1 })
    expect(stepPad(M(), 2, 7).color).toBe('redDim')
    expect(stepPad(M({ recording: 'main' }), 2, 7).color).toBe('redFlash')
  })
  it('row 4: Rest / Tie / Back only while stepping, Clear while recording, Gate − + always', () => {
    expect(stepAction(M(), 3, 0)).toBeNull()
    expect(stepAction(M({ recording: 'main' }), 3, 0)).toEqual({ kind: 'rest' })
    expect(stepAction(M({ recording: 'main', playing: true }), 3, 1)).toBeNull()
    expect(stepAction(M({ recording: 'main', playing: true }), 3, 3)).toEqual({ kind: 'clear' })
    expect(stepAction(M(), 3, 5)).toEqual({ kind: 'gate', dir: 1 })
    expect(stepAction(M(), 3, 6)).toEqual({ kind: 'snap' })
    expect(stepPad(M({ snap: true }), 3, 6)).toMatchObject({ short: 'SCL', color: 'green' })
    expect(stepAction(M(), 4, 0)).toBeNull()
  })
  it('the page shown follows the cursor while stepping, the playhead while playing, else the one picked', () => {
    const base = { ...M({ numSteps: 40 }) }
    expect(stepPages(40)).toBe(3)
    expect(stepPageShown({ ...base, recording: 'main', cursor: 20 }, 0)).toBe(1)
    expect(stepPageShown({ ...base, playing: true, current: 35 }, 0)).toBe(2)
    expect(stepPageShown(base, 9)).toBe(2)
  })
})
