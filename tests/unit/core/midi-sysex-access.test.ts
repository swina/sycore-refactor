import { describe, it, expect, vi, afterEach } from 'vitest'
import { MidiService } from '@/core/midi/midi-service'

const access = (sysexEnabled: boolean) => ({
  sysexEnabled, inputs: new Map(), outputs: new Map(), onstatechange: null,
  addEventListener() {}, removeEventListener() {},
})

afterEach(() => { vi.unstubAllGlobals() })

describe('MIDI access and SysEx', () => {
  it("init's plain access never replaces a SysEx one granted meanwhile", async () => {
    let resolvePlain: (a: any) => void = () => {}
    const req = vi.fn((opts?: { sysex?: boolean }) => (opts?.sysex ? Promise.resolve(access(true)) : new Promise(r => { resolvePlain = r })))
    vi.stubGlobal('navigator', { ...globalThis.navigator, requestMIDIAccess: req })
    const svc = new MidiService()
    const initP = svc.init()
    expect(await svc.enableSysEx()).toBe(true)        // e.g. the MicroFreak Editor, before init answers
    resolvePlain(access(false))
    expect(await initP).toBe(true)
    expect(svc.isSysExEnabled()).toBe(true)
    expect((svc as any).midiAccess.sysexEnabled).toBe(true)
    svc.dispose()
  })

  it('a stale flag on an access without SysEx reads as not enabled', async () => {
    vi.stubGlobal('navigator', { ...globalThis.navigator, requestMIDIAccess: vi.fn(() => Promise.resolve(access(false))) })
    const svc = new MidiService()
    await svc.init()
    ;(svc as any).sysexEnabled = true
    expect(svc.isSysExEnabled()).toBe(false)
    svc.dispose()
  })
})
