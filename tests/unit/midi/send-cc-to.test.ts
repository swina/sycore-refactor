import { describe, it, expect, beforeEach } from 'vitest'
import { MidiService } from '@/core/midi/midi-service'

// Sequencer P1–P8 → Targets: a CC to one device by name on its channel — not to the devices the
// name's own Thru cables go to (sendRawToDeviceByName followed those first: the MicroFreak got no CC).
describe('midiService.sendCCTo', () => {
  beforeEach(() => localStorage.clear())

  function setup() {
    const svc = new MidiService() as any
    const mf: number[][] = []
    const x3: number[][] = []
    svc.midiAccess = {
      inputs: new Map(),
      outputs: new Map([
        ['o1', { id: 'o1', name: 'Arturia MicroFreak', send: (b: number[]) => mf.push(Array.from(b)) }],
        ['o2', { id: 'o2', name: 'EMU X3', send: (b: number[]) => x3.push(Array.from(b)) }],
      ]),
    }
    svc.routingConfig = { registrations: { 'Arturia MicroFreak': { outEnabled: true, inEnabled: true }, 'EMU X3': { outEnabled: true } } }
    // the MicroFreak's keyboard is Thru-cabled to the X3
    svc.router.matrix.set('Arturia MicroFreak', new Set(['EMU X3']))
    return { svc, mf, x3 }
  }

  it('reaches the named port on exactly its channel, not its Thru targets', () => {
    const { svc, mf, x3 } = setup()
    expect(svc.sendCCTo('Arturia MicroFreak', 23, 90, 0)).toBe(true)
    expect(mf).toEqual([[0xB0, 23, 90]])
    expect(x3).toEqual([])
    svc.sendCCTo('emu x3 ', 21, 5, 3)
    expect(x3).toEqual([[0xB3, 21, 5]])
  })

  it('a virtual instrument by name; unknown device → false', () => {
    const { svc } = setup()
    const virt: number[][] = []
    svc.registerVirtualOutput('MicroFreak', (d: number[]) => virt.push(d))
    svc.sendCCTo('MicroFreak', 83, 40, 0)
    expect(virt).toEqual([[0xB0, 83, 40]])
    expect(svc.sendCCTo('Nope', 1, 1, 0)).toBe(false)
  })
})
