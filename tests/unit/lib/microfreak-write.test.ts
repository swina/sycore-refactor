import { withOwnMark, hasOwnMark } from '@/lib/microfreak/own-mark'
import { describe, it, expect, vi } from 'vitest'

const inputs: any[] = []
vi.mock('@/core/midi/midi-service', () => ({
  midiService: { getInputs: () => inputs, addRawListener: () => () => {} },
}))

import {
  unpack7, pack7, setParamValue, findParam, parsePresetStream, decodeRows, modMatrix, rowsWithMatrix, fromPercent,
  rowsWithSelectors, selectorIndices, isEmptyDump,
  nameWriteMessage, writeBeginMessage, writeStartMessage, dataWriteMessage, isWritableSlot, cleanName, parseReply, isAck,
} from '@/lib/microfreak/sysex'
import { createMicroFreakReader } from '@/lib/microfreak/reader'
import preset001 from '../../fixtures/microfreak-preset-001.json'
import capture from '../../fixtures/microfreak-write-449.json'

const rows = preset001.rows as number[][]

describe('MicroFreak preset write', () => {
  it('pack7 is the inverse of unpack7', () => {
    expect(pack7(unpack7(rows))).toEqual(rows)
  })

  it('sets a parameter in the stream (Pitch ← Cyc Env +50 = 16384, as stored by the unit)', () => {
    const b = unpack7(rows)
    expect(setParamValue(b, 'Co1', 'EG1', fromPercent(50))).toBe(true)
    expect(findParam(parsePresetStream(b), 'Co1', 'EG1')?.value).toBe(16384)
    expect(setParamValue(b, 'Co1', 'Nope', 1)).toBe(false)
  })

  it('builds the same messages as MIDI Control Center (captured write of slot 449)', () => {
    const m = modMatrix(decodeRows(rows))
    m.find(r => r.row === 'Pitch')!.cells.find(c => c.col === 'Cyc Env')!.amount = 50
    const edited = rowsWithMatrix(rows, m)
    const ours = [
      nameWriteMessage(448, 'Revert to Iron', 9, 0x3d),
      writeBeginMessage(448, 0x3e),
      writeStartMessage(),
      ...edited.map((r, i) => dataWriteMessage(r, i, edited.length)),
    ]
    expect(ours).toEqual(capture.messages)
  })

  it('selectors: Filter type / Cycling Env mode / LFO shape as index × 32767 / steps', () => {
    const before = selectorIndices(decodeRows(rows))
    expect(rowsWithSelectors(rows, before)).toEqual(rows)                      // unchanged: untouched
    const out = decodeRows(rowsWithSelectors(rows, { filterType: 2, cycMode: 2, lfoShape: 5 }))
    expect(selectorIndices(out)).toMatchObject({ filterType: 2, cycMode: 2, lfoShape: 5, lfoSync: 0, arpSync: 0 })
    expect(selectorIndices(decodeRows(rowsWithSelectors(rows, { lfoSync: 1, arpSync: 1 })))).toMatchObject({ lfoSync: 1, arpSync: 1 })
    expect(findParam(out, 'EG1', 'Mode')?.value).toBe(32767)
    expect(findParam(decodeRows(rowsWithSelectors(rows, { lfoShape: 1 })), 'LFO', 'Shape')?.value).toBe(6553)  // as the unit stores it
    expect(() => rowsWithSelectors(rows, { filterType: 3 })).toThrow()
  })

  it('selectors: Amp Mod and the Arp / Seq settings', () => {
    const before = selectorIndices(decodeRows(rows))
    for (const k of ['ampMod', 'arpOn', 'seqOn', 'hold', 'arpDir', 'arpRange', 'arpSwing', 'seqLength', 'seqGate', 'seqSmooth1', 'seqSmooth4'] as const)
      expect(before[k], k).not.toBeNull()
    const set = { ampMod: 0, arpOn: 1, seqOn: 1, hold: 1, arpDir: 3, arpRange: 2, arpSwing: 25, seqLength: 60, seqGate: 80, seqSmooth2: 1 }
    const out = decodeRows(rowsWithSelectors(rows, set))
    expect(out.error).toBeNull()
    expect(selectorIndices(out)).toMatchObject({ ...set, seqSmooth1: 0, filterType: before.filterType })
    expect(findParam(out, 'Seq', 'Length')?.value).toBe(32767)
    expect(() => rowsWithSelectors(rows, { arpSwing: 26 })).toThrow()
  })

  it('an empty slot (all 0xFF, the unit makes Init itself) is told apart from a preset', () => {
    const empty = Array.from({ length: 146 }, () => [0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, ...new Array(24).fill(0x7f)])
    expect(isEmptyDump(empty)).toBe(true)
    expect(isEmptyDump(rows)).toBe(false)
    expect(isEmptyDump([])).toBe(false)
  })

  it('unchanged matrix: rows untouched', () => {
    expect(rowsWithMatrix(rows, modMatrix(decodeRows(rows)))).toEqual(rows)
  })

  it('guards: only 449..512, clean names', () => {
    expect(isWritableSlot(448)).toBe(false)
    expect(isWritableSlot(449)).toBe(true)
    expect(isWritableSlot(512)).toBe(true)
    expect(isWritableSlot(513)).toBe(false)
    expect(cleanName(' Héllo wörld that is far too long ')).toBe('Hllo wrld that')   // 14: what the unit keeps
    expect(isAck(parseReply([0xf0, 0, 0x20, 0x6b, 7, 1, 5, 0, 0x18, 0xf7])!)).toBe(true)
  })

  it('writes with acknowledgements, refuses a non-Init slot, verifies by reading back', async () => {
    const slotName = { v: 'Init' }
    const stored: number[][] = []
    const emit = (d: number[]) => queueMicrotask(() => rawEmit(d))
    let rawEmit: (d: number[]) => void = () => {}
    const inp = {
      name: 'MicroFreak', connection: 'open', hs: new Set<any>(),
      addEventListener(_: string, h: any) { this.hs.add(h) }, removeEventListener(_: string, h: any) { this.hs.delete(h) },
      open: async () => {}, close: async () => {},
    }
    rawEmit = d => inp.hs.forEach((h: any) => h({ data: Uint8Array.from(d) }))
    inputs.length = 0
    inputs.push(inp)
    const nameReply = () => {
      const msg = new Array(45).fill(0)
      msg.splice(0, 9, 0xf0, 0, 0x20, 0x6b, 7, 1, 0, 0x23, 0x52)
      slotName.v.split('').forEach((c, i) => { msg[21 + i] = c.charCodeAt(0) })
      msg[44] = 0xf7
      return msg
    }
    let readRow = 0
    const out = {
      send: vi.fn((m: number[]) => {
        const t = m[8], c = m[7]
        if (c === 0x01 && t === 0x19) { readRow = 0; emit(nameReply()) }            // name request
        else if (c === 0x01 && t === 0x18) emit([0xf0, 0, 0x20, 0x6b, 7, 1, m[6], 0x20, 0x16, ...stored[readRow++], 0xf7])
        else if (c === 0x23 && t === 0x52) {                                          // name write
          slotName.v = String.fromCharCode(...m.slice(21, -1).filter(b => b)); emit([0xf0, 0, 0x20, 0x6b, 7, 1, m[6], 0, 0x18, 0xf7])
        } else if (c === 0x20) { stored.push(m.slice(9, -1)); emit([0xf0, 0, 0x20, 0x6b, 7, 1, m[6], 0, 0x18, 0xf7]) }
        else if (c === 0x01 && t === 0x19 || c === 0x03 || c === 0x00) emit([0xf0, 0, 0x20, 0x6b, 7, 1, m[6], 0, 0x18, 0xf7])
      }),
    } as any
    const reader = createMicroFreakReader(out, { inputName: 'MicroFreak' })
    expect((await reader.writePreset(10, { name: 'X', category: 0, rows })).stage).toBe('guard')
    const r = await reader.writePreset(448, { name: 'Revert to Iron', category: 9, rows })
    expect(r).toEqual({ ok: true, previous: 'Init' })
    expect(stored).toEqual(withOwnMark(rows))                                // SY.CORE's mark in (own-mark.ts)
    expect(hasOwnMark(stored)).toBe(true)
    const sent = out.send.mock.calls.length
    expect((await reader.writePreset(448, { name: 'Revert to Iron', category: 9, rows }, { overwrite: true, verify: false })).ok).toBe(true)
    expect(out.send.mock.calls.length - sent).toBe(1 + 3 + 146)             // name check + write, no read-back
    const again = await reader.writePreset(448, { name: 'Other', category: 9, rows })
    expect(again.ok).toBe(false)
    expect(again.error).toMatch(/not Init/)
    reader.dispose()
  }, 20000)
})

describe('isWritableSlot: My presets', () => {
  it('a slot SY.CORE wrote stays writable — inside the bank too, with or without a Sync layout', async () => {
    const { isWritableSlot: w } = await import('@/lib/microfreak/sysex')
    const layout = { presets: 300, firstFree: 301, inits: [60] }
    expect(w(120, layout)).toBe(false)
    expect(w(120, layout, [120])).toBe(true)
    expect(w(121, layout, [120])).toBe(false)
    expect(w(10, null, [10])).toBe(true)
    expect(w(10, null)).toBe(false)
  })
})
