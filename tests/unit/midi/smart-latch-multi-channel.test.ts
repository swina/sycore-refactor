import { describe, it, expect, beforeEach } from 'vitest'
import { SmartLatch } from '@/core/midi/midi-smart-latch'

// A device with several OUT channels gets each note once per channel: the latch holds it on every
// channel, Max notes counts the note once, and a FIFO replace releases it on all of them.
describe('SmartLatch — several OUT channels', () => {
  let sent: number[][]
  let virtualSent: Array<[string, number[]]>
  const out = { id: 'out-1', name: 'Synth', send: (m: number[] | Uint8Array) => sent.push(Array.from(m)) }
  const cfg = (maxNotes: number, replace = true) => ({ latchEnabled: true, latchMaxNotes: maxNotes, latchReplace: replace })
  let latch: SmartLatch

  beforeEach(() => {
    sent = []
    virtualSent = []
    latch = new SmartLatch({
      getMidiAccess: () => ({ outputs: new Map([[out.id, out]]) }),
      getRoutingConfig: () => ({ registrations: { Synth: {} } }),
      getGlobalChannel: () => 0,
      sendToVirtualOutput: (name, data) => virtualSent.push([name, data]),
    })
  })

  const on = (note: number, chs: number[], c = cfg(1)) => chs.map(ch => latch.handleNoteOn(out, c, note, 100, ch, '', 0))

  it('Max 1: a note on CH 1 + 2 stays latched on both', () => {
    expect(on(60, [0, 1])).toEqual([true, true])
    expect(sent).toEqual([]) // nothing released
    expect(latch.handleNoteOff(out, 60, 0)).toBe(false)
    expect(latch.handleNoteOff(out, 60, 1)).toBe(false)
  })

  it('Max 1 FIFO: the next note releases the one before on every channel', () => {
    on(60, [0, 1, 3])
    on(64, [0, 1, 3])
    expect(sent).toEqual([[0x80, 60, 0], [0x81, 60, 0], [0x83, 60, 0]])
    expect(latch.getLatchedNotes(out.id).map(n => `${n.note}:${n.channel}`)).toEqual(['64:0', '64:1', '64:3'])
  })

  it('Max 2 counts notes, not channel copies', () => {
    on(60, [0, 1], cfg(2))
    on(64, [0, 1], cfg(2))
    expect(sent).toEqual([])
    on(67, [0, 1], cfg(2))
    expect(sent).toEqual([[0x80, 60, 0], [0x81, 60, 0]])
  })

  it('BLOCK: a new note over the limit is refused on every channel, the held one is kept', () => {
    on(60, [0, 1], cfg(1, false))
    expect(on(64, [0, 1], cfg(1, false))).toEqual([false, false])
    expect(latch.getLatchedNotes(out.id)).toHaveLength(2)
  })

  it('release all: note offs and All Notes Off on each channel used', () => {
    on(60, [2, 5])
    latch.clearLatchedNotes()
    expect(sent).toEqual([[0x82, 60, 0], [0x85, 60, 0], [0xb2, 123, 0], [0xb2, 64, 0], [0xb5, 123, 0], [0xb5, 64, 0]])
  })

  it('a virtual instrument: the FIFO release reaches it too', () => {
    const virt = { id: 'MicroFreak', name: 'MicroFreak' }
    latch.handleNoteOn(virt, cfg(1), 60, 100, 0, '', 0)
    latch.handleNoteOn(virt, cfg(1), 62, 100, 0, '', 0)
    expect(virtualSent).toEqual([['MicroFreak', [0x80, 60, 0]]])
  })
})
