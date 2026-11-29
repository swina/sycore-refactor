import { describe, it, expect, vi, beforeEach } from 'vitest'

const inputs: any[] = []
const rawListeners: any[] = []
vi.mock('@/core/midi/midi-service', () => ({
  midiService: {
    getInputs: () => inputs,
    addRawListener: (cb: any) => { rawListeners.push(cb); return () => rawListeners.splice(rawListeners.indexOf(cb), 1) },
  },
}))

import { createMicroFreakReader } from '@/lib/microfreak/reader'

function nameReply(name: string): number[] {
  const msg = new Array(40).fill(0)
  msg.splice(0, 4, 0xf0, 0x00, 0x20, 0x6b)
  msg[8] = 0x52
  msg[19] = 3
  name.split('').forEach((c, i) => { msg[21 + i] = c.charCodeAt(0) })
  msg[msg.length - 1] = 0xf7
  return msg
}

function fakeInput(name: string, connection = 'closed') {
  const hs = new Set<(e: any) => void>()
  return {
    name, connection,
    addEventListener: (_: string, h: any) => hs.add(h),
    removeEventListener: (_: string, h: any) => hs.delete(h),
    open: vi.fn(async function (this: any) { this.connection = 'open' }),
    close: vi.fn(async () => {}),
    emit(d: number[]) { hs.forEach(h => h({ data: Uint8Array.from(d), target: this })) },
    get listeners() { return hs.size },
  }
}

describe('MicroFreak reader', () => {
  beforeEach(() => { inputs.length = 0; rawListeners.length = 0 })

  it("listens on the MicroFreak's MIDI In directly (the app's ingress may not open it) and restores it after", async () => {
    const inp = fakeInput('MicroFreak')
    inputs.push(inp)
    const out = { send: vi.fn(() => queueMicrotask(() => inp.emit(nameReply('Revert to Iron')))) } as any
    const reader = createMicroFreakReader(out, { inputName: 'MicroFreak' })
    expect(inp.open).toHaveBeenCalled()
    expect(rawListeners.length).toBe(0)
    const p = await reader.readPreset(0, 0)
    expect(p?.name).toBe('Revert to Iron')
    reader.dispose()
    expect(inp.listeners).toBe(0)
    expect(inp.close).toHaveBeenCalled() // it was closed before
  })

  it('no input of that name: the app-wide raw listener', () => {
    const reader = createMicroFreakReader({ send: vi.fn() } as any, { inputName: 'MicroFreak' })
    expect(rawListeners.length).toBe(1)
    reader.dispose()
    expect(rawListeners.length).toBe(0)
  })
})
