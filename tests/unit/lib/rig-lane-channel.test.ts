import { describe, it, expect } from 'vitest'
import { lanesOnChannel } from '@/lib/rig-lane-channel'

const rows = [
  { id: 'chord', source: 'CHORD_PROG' }, { id: 'drum', source: 'DRUM_MACHINE' },
  { id: 'seq', source: 'SEQUENCER2' }, { id: 'bass', source: 'SEQ_BASS' }, { id: 'arp', source: 'SEQ_ARP' },
]
const filters = {
  'CHORD_PROG→X3': { outChannels: [0] },
  'SEQUENCER2→X3': { outChannels: [1, 4] },
  'SEQ_BASS→X3': { outChannels: [2] },
  'SEQ_ARP→Other': { outChannels: [3] },
  'DRUM_MACHINE→X3': {},
}

describe('lanesOnChannel', () => {
  it('finds the lane cabled to the device on that channel', () => {
    expect(lanesOnChannel(rows, 'X3', 0, filters)).toEqual(['chord'])
    expect(lanesOnChannel(rows, 'x3 ', 4, filters)).toEqual(['seq'])
    expect(lanesOnChannel(rows, 'X3', 2, filters)).toEqual(['bass'])
  })
  it('nothing on another device, a channel not cabled, a cable without its own channels', () => {
    expect(lanesOnChannel(rows, 'X3', 3, filters)).toEqual([])
    expect(lanesOnChannel(rows, 'X3', 9, filters)).toEqual([])
  })
  it('layered: every lane on it, in the rows order', () => {
    expect(lanesOnChannel(rows, 'X3', 1, { ...filters, 'SEQ_ARP→X3': { outChannels: [1] } })).toEqual(['seq', 'arp'])
  })
})
