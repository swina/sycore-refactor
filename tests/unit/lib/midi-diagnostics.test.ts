import { describe, it, expect } from 'vitest'
import {
  OutTracker, normPort, pairInput, parseIdentityReply, clockVerdict, clockBpm, runMidiDiagnostics, type DiagIO,
} from '@/lib/midi-diagnostics'

describe('OutTracker', () => {
  it('counts clocks per port and keeps the notes sounding', () => {
    let t = 0
    const tr = new OutTracker(() => t)
    tr.observe('A', [0xf8]); tr.observe('A', [0xf8]); tr.observe('B', [0xf8])
    expect(tr.clockCounts()).toEqual({ A: 2, B: 1 })
    tr.observe('X', [0x94, 60, 100]); tr.observe('X', [0x95, 60, 100]); t = 5
    tr.observe('X', [0x94, 60, 0])                  // velocity 0 = off
    expect(tr.sounding()).toEqual([{ port: 'X', channel: 5, note: 60, velocity: 100, since: 0 }])
    tr.observe('X', [0xb5, 123, 0])                 // All Notes Off on CH 6
    expect(tr.sounding()).toEqual([])
    tr.observe('X', [0x90, 1, 1]); tr.observe('X', [0x80, 1, 0])
    expect(tr.sounding()).toEqual([])
  })
})

describe('port names', () => {
  it('pairs an output with its input across OS decorations', () => {
    expect(normPort('MIDIOUT2 (Launchkey MK4 49 MIDI)')).toBe(normPort('MIDIIN2 (Launchkey MK4 49 MIDI)'))
    expect(pairInput('Arturia MicroFreak', ['Launchpad Mini', 'Arturia MicroFreak'])).toBe('Arturia MicroFreak')
    expect(pairInput('MIDIOUT2 (Launchkey MK4 49 MIDI)', ['MIDIIN2 (Launchkey MK4 49 MIDI)', 'S-1'])).toBe('MIDIIN2 (Launchkey MK4 49 MIDI)')
    expect(pairInput('E-MU X3 MULTI', ['S-1'])).toBeNull()
  })
})

describe('Identity Reply', () => {
  it('reads a 3-byte manufacturer (Arturia) and a 1-byte one (Roland)', () => {
    const a = parseIdentityReply([0xf0, 0x7e, 0x7f, 0x06, 0x02, 0x00, 0x20, 0x6b, 0x02, 0x00, 0x05, 0x00, 0x01, 0x02, 0x03, 0x04, 0xf7])!
    expect(a.manufacturer).toBe('Arturia')
    expect(a.family).toBe(2)
    expect(a.version).toBe('1.2.3.4')
    expect(parseIdentityReply([0xf0, 0x7e, 0x10, 0x06, 0x02, 0x41, 0x01, 0x00, 0x02, 0x00, 0, 0, 0, 1, 0xf7])!.manufacturer).toBe('Roland')
    expect(parseIdentityReply([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7])).toBeNull()   // the request
  })
})

describe('clock verdict', () => {
  it('120 BPM = 48 msg/s; double, off, none', () => {
    expect(clockBpm(48)).toBe(120)
    expect(clockVerdict(48, 120)).toBe('ok')
    expect(clockVerdict(96, 120)).toBe('double')
    expect(clockVerdict(40, 120)).toBe('off')
    expect(clockVerdict(0, 120)).toBe('none')
    expect(clockVerdict(48, null)).toBe('ok')
  })
})

/** A fake rig: a clock source, a device that answers Identity, one that echoes, one stuck. */
function fakeRig() {
  let t = 0
  const listeners: ((i: string, d: number[]) => void)[] = []
  const emit = (i: string, d: number[]) => listeners.forEach(l => l(i, d))
  const outClocks: Record<string, number> = { 'E-MU X3 MULTI': 0 }
  const io: DiagIO = {
    outputs: () => [
      { name: 'Arturia MicroFreak', state: 'connected', send: d => { if (d[0] === 0xf0) emit('Arturia MicroFreak', [0xf0, 0x7e, 0x7f, 0x06, 0x02, 0x00, 0x20, 0x6b, 0x02, 0x00, 0x05, 0x00, 1, 0, 0, 0, 0xf7]) } },
      { name: 'Launchpad Mini', state: 'connected', send: () => { /* stuck: never answers */ } },
      { name: 'E-MU X3 MULTI', state: 'connected', send: d => { if ((d[0] & 0xf0) !== 0xf0) emit('E-MU X3 MULTI', d) } },  // echoes
    ],
    inputs: () => [{ name: 'Arturia MicroFreak', state: 'connected' }, { name: 'Launchpad Mini', state: 'connected' }, { name: 'E-MU X3 MULTI', state: 'connected' }, { name: 'Live', state: 'connected' }],
    listen: cb => { listeners.push(cb); return () => listeners.splice(listeners.indexOf(cb), 1) },
    sleep: async ms => {
      // while time passes: Live sends 120 BPM, twice over (two clocks); SY.CORE sends the X3 120 BPM
      const ticks = Math.round(ms / 1000 * 48)
      for (let k = 0; k < ticks; k++) { emit('Live', [0xf8]); emit('Live', [0xf8]); outClocks['E-MU X3 MULTI']++ }
      if (ms >= 1000) emit('Arturia MicroFreak', [0x90, 60, 100])   // a key pressed while listening
      t += ms
    },
    sysex: () => true,
    transport: () => ({ bpm: 120, running: true, sendClock: true }),
    incomingBpm: () => 0,
    outClockCounts: () => ({ ...outClocks }),
    sounding: () => [{ port: 'E-MU X3 MULTI', channel: 6, note: 48, velocity: 90, since: t - 120000 }],
    now: () => t,
  }
  return io
}

describe('runMidiDiagnostics', () => {
  it('finds the doubled clock, the device that answers, the echo and the note left on', async () => {
    const r = await runMidiDiagnostics(fakeRig(), { clockSecs: 1 })
    const live = r.clock.inputs.find(c => c.name === 'Live')!
    expect(live.verdict).toBe('double')
    expect(r.clock.outputs[0]).toMatchObject({ name: 'E-MU X3 MULTI', verdict: 'ok' })
    expect(r.identity.outputs.find(o => o.name === 'Arturia MicroFreak')!.reply!.manufacturer).toBe('Arturia')
    expect(r.identity.outputs.find(o => o.name === 'Launchpad Mini')!.reply).toBeNull()
    expect(r.echo.outputs.find(o => o.name === 'E-MU X3 MULTI')!.cameBackOn).toEqual(['E-MU X3 MULTI'])
    expect(r.echo.outputs.find(o => o.name === 'Arturia MicroFreak')!.cameBackOn).toEqual([])
    expect(r.stuck[0]).toMatchObject({ channel: 6, ageSecs: expect.any(Number) })
    expect(r.activity.inputs).toEqual([{ name: 'Arturia MicroFreak', count: 1 }])
    expect(r.activity.silent).toContain('Launchpad Mini')
    const st = Object.fromEntries(r.checks.map(c => [c.id, c.state]))
    expect(st).toEqual({ ports: 'ok', clock: 'bad', identity: 'ok', echo: 'warn', touch: 'ok', notes: 'warn' })
    expect(JSON.parse(JSON.stringify(r)).kind).toBe('sycore-midi-diagnostics')
  })

  it('leaves out the outputs to skip and works without SysEx', async () => {
    const io = fakeRig()
    io.sysex = () => false
    const r = await runMidiDiagnostics(io, { clockSecs: 1, skip: ['E-MU X3 MULTI'] })
    expect(r.echo.outputs.map(o => o.name)).not.toContain('E-MU X3 MULTI')
    expect(r.identity.outputs.every(o => o.reply === null)).toBe(true)
    expect(r.checks.find(c => c.id === 'identity')!.state).toBe('info')
  })
})

describe('from a real report (2026-12-08)', () => {
  it('loopback pairs are expected, a stale source BPM is dropped, a lit pad grid is LEDs', async () => {
    const { loopPartner } = await import('@/lib/midi-diagnostics')
    expect(loopPartner('MIDIWIN (A)')).toBe('MIDIWIN (B)')
    expect(loopPartner('SYC OUT B')).toBe('SYC OUT A')
    expect(loopPartner('Launchpad Mini')).toBeNull()

    const listeners: ((i: string, d: number[]) => void)[] = []
    let t = 0
    const io: DiagIO = {
      outputs: () => [{ name: 'MIDIWIN (A)', send: d => listeners.forEach(l => l('MIDIWIN (B)', d)) }, { name: 'MIDIWIN (B)', send: () => {} }, { name: 'Launchpad Mini', send: () => {} }],
      inputs: () => [{ name: 'MIDIWIN (A)' }, { name: 'MIDIWIN (B)' }, { name: 'Launchpad Mini' }],
      listen: cb => { listeners.push(cb); return () => {} },
      sleep: async ms => { t += ms },
      sysex: () => true,
      transport: () => ({ bpm: 80, running: false, sendClock: true }),
      incomingBpm: () => 209.1,                       // measured long ago: no clock now
      outClockCounts: () => ({}),
      sounding: () => Array.from({ length: 64 }, (_, n) => ({ port: 'Launchpad Mini', channel: 0, note: n, velocity: 63, since: 0 })),
      now: () => t,
    }
    const r = await runMidiDiagnostics(io, { clockSecs: 1 })
    expect(r.clock.incomingBpm).toBe(0)
    expect(r.echo.outputs.find(o => o.name === 'MIDIWIN (A)')!.loopback).toBe(true)
    expect(r.stuck).toEqual([])
    expect(r.leds).toEqual([{ port: 'Launchpad Mini', count: 64 }])
    const st = Object.fromEntries(r.checks.map(c => [c.id, c.state]))
    expect(st.echo).toBe('ok')
    expect(st.notes).toBe('ok')
    expect(r.checks.find(c => c.id === 'identity')!.detail).not.toContain('MIDIWIN')
  })
})
