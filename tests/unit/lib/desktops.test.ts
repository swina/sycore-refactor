import { describe, it, expect } from 'vitest'
import { toFraction, toPx, uniqueName, captureDesktop, parseDesktops, cleanName } from '@/lib/desktops'

const area = { w: 2000, h: 1000 }

describe('desktops', () => {
  it('a place as fractions of the area, back to px on another size, kept inside', () => {
    const f = toFraction({ x: 500, y: 250, w: 1000, h: 500 }, area)
    expect(f).toEqual({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 })
    expect(toPx(f, { w: 1000, h: 800 })).toEqual({ x: 250, y: 200, w: 500, h: 400 })
    // off the right edge / too small: inside, at least 120 × 36
    expect(toPx({ x: 0.95, y: 0, w: 0.01, h: 0.001 }, area)).toEqual({ x: 1880, y: 0, w: 120, h: 36 })
  })

  it('names: cleaned, unique', () => {
    expect(cleanName('  my   live  set ')).toBe('my live set')
    expect(cleanName('')).toBe('Desktop')
    expect(uniqueName('Live', ['live', 'Live 2'])).toBe('Live 3')
    expect(uniqueName('Studio', ['Live'])).toBe('Studio')
  })

  it('capture: the open panels with a known place, their storage key', () => {
    const geo: Record<string, any> = { a: { x: 0, y: 0, w: 1000, h: 1000 }, b: null }
    const out = captureDesktop(['a', 'b'], id => geo[id], area, id => (id === 'a' ? 'KEY_A' : undefined))
    expect(out).toEqual([{ id: 'a', rect: { x: 0, y: 0, w: 0.5, h: 1 }, storageKey: 'KEY_A' }])
  })

  it('parse: bad entries left out', () => {
    const list = parseDesktops([
      { id: 'x', name: 'Live', panels: [{ id: 'rig-controller', rect: { x: 0, y: 0, w: 1, h: 1 } }, { id: 'bad', rect: { x: 'a' } }], play: { 'rig-controller': true, other: 1 }, savedAt: 5 },
      { name: 'no id' }, null,
    ])
    expect(list).toEqual([{ id: 'x', name: 'Live', panels: [{ id: 'rig-controller', rect: { x: 0, y: 0, w: 1, h: 1 } }], play: { 'rig-controller': true }, savedAt: 5 }])
    expect(parseDesktops('nope')).toEqual([])
  })
})
