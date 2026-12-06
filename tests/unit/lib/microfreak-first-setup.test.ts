import { describe, it, expect } from 'vitest'
import { withDeviceNode } from '@/lib/microfreak/first-setup'

describe('the MicroFreak on the canvas of its setup (onboarding M2)', () => {
  it('added once, as an instrument, with the next free id', () => {
    const reg = { name: 'Arturia MicroFreak', inEnabled: true, outEnabled: true }
    const nodes = withDeviceNode([{ id: 3, name: 'Sequencer', sourceId: 'seq' }], [{ id: 7 }], reg)
    expect(nodes).toHaveLength(2)
    expect(nodes[1]).toMatchObject({ id: 8, name: 'Arturia MicroFreak', sourceId: null, type: 'instrument-single', hasOut: true })
    expect(withDeviceNode(nodes, [], reg)).toBe(nodes)
  })
})
