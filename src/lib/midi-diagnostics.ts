/**
 * midi-diagnostics.ts — MIDI Diagnostics: tests run on the user's real ports, to tell a MIDI-system
 * problem (a device stuck, a doubled clock, an echo loop, a note left on) from an SY.CORE one, and a
 * report (JSON) to export and analyse.
 *
 * - OutTracker: every message SY.CORE sends to a real port (MIDIOutput.send, patched in
 *   midi-service) — clocks counted per port, notes sounding per port / channel. Always on, cheap.
 * - runMidiDiagnostics(io): ports, clock IN / OUT (BPM), device response (SysEx Identity Request),
 *   echo / loop (a silent probe note), notes left on. The ports are given by `io` (tests: fakes).
 */

// ── Outgoing traffic tracker ─────────────────────────────────────────────────

export interface SoundingNote { port: string; channel: number; note: number; velocity: number; since: number }

export class OutTracker {
  private clocks = new Map<string, number>()
  private notes = new Map<string, SoundingNote>()   // `${port}|${ch}|${note}`
  constructor(private now: () => number = () => performance.now()) {}

  observe(port: string, data: ArrayLike<number>): void {
    if (!data || data.length === 0) return
    const s = data[0]
    if (s === 0xf8) { this.clocks.set(port, (this.clocks.get(port) ?? 0) + 1); return }
    const hi = s & 0xf0
    if (hi !== 0x80 && hi !== 0x90 && hi !== 0xb0) return
    const ch = s & 0x0f
    if (hi === 0xb0) {
      // All Notes Off / All Sound Off: the channel is clear
      if (data[1] === 123 || data[1] === 120) {
        const pre = `${port}|${ch}|`
        for (const k of [...this.notes.keys()]) if (k.startsWith(pre)) this.notes.delete(k)
      }
      return
    }
    const key = `${port}|${ch}|${data[1]}`
    if (hi === 0x90 && (data[2] ?? 0) > 0) this.notes.set(key, { port, channel: ch, note: data[1], velocity: data[2], since: this.now() })
    else this.notes.delete(key)
  }

  clockCounts(): Record<string, number> { return Object.fromEntries(this.clocks) }
  sounding(): SoundingNote[] { return [...this.notes.values()] }
  reset(): void { this.clocks.clear(); this.notes.clear() }
}

export const outTracker = new OutTracker()

// ── Pure helpers ────────────────────────────────────────────────────────────

/** A port name without the OS decorations ("MIDIIN2 (x)", "MIDIOUT2 (x)", "1- x", "x 1", "MIDI x"). */
export function normPort(name: string): string {
  let n = (name || '').toLowerCase().trim()
  n = n.replace(/^midi(in|out)\d*\s*\((.*)\)?$/, '$2').replace(/\)$/, '')
  n = n.replace(/^\d+-\s*/, '').replace(/^(midi|usb)\s+/, '')
  n = n.replace(/\s+(midi\s*)?\d*$/, '').replace(/\s+(in|out|input|output)$/, '')
  return n.trim()
}

/** The input that belongs to the same device as an output (same name, else the same once decorations go). */
export function pairInput(outName: string, inNames: string[]): string | null {
  if (inNames.includes(outName)) return outName
  const n = normPort(outName)
  if (!n) return null
  return inNames.find(i => normPort(i) === n) ?? null
}

/** The other end of a loopback pair (Windows MIDI Services "X (A)" / "X (B)", "SYC OUT A" / "SYC OUT B"): what goes
 *  out on one comes in on the other by design. null when the name isn't one of a pair. */
export function loopPartner(name: string): string | null {
  const m = /^(.*?)(\s*\(|\s+)([AB])(\))?$/.exec(name || '')
  if (!m) return null
  return `${m[1]}${m[2]}${m[3] === 'A' ? 'B' : 'A'}${m[4] ?? ''}`
}

/** Notes "sounding" on a port that are a controller's LEDs (a pad grid lit by note-ons), not notes:
 *  16 or more at once on one port. */
export const LED_GRID_MIN = 16

const MANUFACTURERS: Record<string, string> = {
  '000041': 'Microsoft', '41': 'Roland', '42': 'Korg', '43': 'Yamaha', '44': 'Casio', '47': 'Akai', '18': 'E-MU',
  '0': 'unknown', '00206b': 'Arturia', '002029': 'Novation / Focusrite', '002032': 'Behringer',
  '00201f': 'TC Electronic', '000066': 'Mackie', '00202b': 'Native Instruments', '000106': 'M-Audio',
  '000e': 'Alesis', '00000e': 'Alesis', '002013': 'Elektron', '0021': 'Teenage Engineering',
}

export interface IdentityReply { manufacturer: string; manufacturerId: string; family: number; member: number; version: string }

/** A Universal Identity Reply: F0 7E <dev> 06 02 <mfr 1|3 bytes> <family 2> <member 2> <version 4> F7. */
export function parseIdentityReply(d: ArrayLike<number>): IdentityReply | null {
  if (!d || d.length < 11 || d[0] !== 0xf0 || d[1] !== 0x7e || d[3] !== 0x06 || d[4] !== 0x02) return null
  let i = 5
  const mfr = d[i] === 0 ? [d[i], d[i + 1], d[i + 2]] : [d[i]]
  i += mfr.length
  const family = (d[i] ?? 0) | ((d[i + 1] ?? 0) << 7)
  const member = (d[i + 2] ?? 0) | ((d[i + 3] ?? 0) << 7)
  const version = [d[i + 4], d[i + 5], d[i + 6], d[i + 7]].filter(v => v != null && v !== 0xf7).join('.')
  const id = mfr.map(b => b.toString(16).padStart(2, '0')).join('').replace(/^0(?=[1-9a-f]$)/, '')
  return { manufacturerId: id, manufacturer: MANUFACTURERS[id] ?? `id ${id}`, family, member, version }
}

/** Clock rate (messages/s) → BPM (24 per quarter note). */
export const clockBpm = (rate: number) => (rate * 60) / 24

export type ClockVerdict = 'none' | 'ok' | 'double' | 'off'
/** A clock rate against the one expected (BPM): about 2× or more = doubled (two clocks or a loop). */
export function clockVerdict(rate: number, expectedBpm: number | null): ClockVerdict {
  if (rate < 1) return 'none'
  if (!expectedBpm || expectedBpm <= 0) return 'ok'
  const r = clockBpm(rate) / expectedBpm
  if (r > 1.6) return 'double'
  if (r < 0.85 || r > 1.15) return 'off'
  return 'ok'
}

// ── The run ─────────────────────────────────────────────────────────────────

export interface DiagPort { name: string; state?: string; connection?: string }
export interface DiagIO {
  outputs: () => (DiagPort & { send: (data: number[]) => void })[]
  inputs: () => DiagPort[]
  /** every message arriving on any input (raw: before SY.CORE's own filters); returns unsubscribe */
  listen: (cb: (input: string, data: ArrayLike<number>) => void) => () => void
  sleep: (ms: number) => Promise<void>
  sysex: () => boolean
  /** SY.CORE's own clock: BPM and whether it is running */
  transport: () => { bpm: number; running: boolean; sendClock: boolean }
  /** BPM measured on the clock source, if SY.CORE follows one */
  incomingBpm: () => number
  outClockCounts: () => Record<string, number>
  sounding: () => SoundingNote[]
  now: () => number
  /** inputs SY.CORE detected as loopbacks of its own outputs */
  loopbacks?: () => string[]
}

export interface DiagOptions {
  clockSecs?: number      // listening time for the clock (default 5)
  replyMs?: number        // wait for an Identity Reply (default 600)
  echoMs?: number         // wait for an echo of the probe (default 300)
  skip?: string[]         // outputs left out of the sent tests (e.g. a port the user doesn't want touched)
}

export type CheckState = 'ok' | 'warn' | 'bad' | 'info'
export interface DiagCheck { id: string; label: string; state: CheckState; detail: string }

export interface DiagReport {
  kind: 'sycore-midi-diagnostics'
  version: 1
  at: string
  ports: { inputs: DiagPort[]; outputs: DiagPort[]; duplicates: string[]; notConnected: string[] }
  clock: {
    secs: number
    transport: { bpm: number; running: boolean; sendClock: boolean }
    incomingBpm: number
    inputs: { name: string; rate: number; bpm: number; verdict: ClockVerdict }[]
    outputs: { name: string; rate: number; bpm: number; verdict: ClockVerdict }[]
  }
  identity: { sysex: boolean; outputs: { name: string; input: string | null; reply: (IdentityReply & { on: string; ms: number }) | null; repliesOn: string[] }[] }
  echo: { outputs: { name: string; cameBackOn: string[]; loopback: boolean }[] }
  /** what each input sent while listening (clock / active sensing aside): a controller touched then
   *  that sent nothing is stuck */
  activity: { inputs: { name: string; count: number }[]; silent: string[] }
  stuck: (SoundingNote & { ageSecs: number })[]
  /** ports whose "notes" are LEDs (a pad grid), left out of stuck */
  leds: { port: string; count: number }[]
  checks: DiagCheck[]
  extra?: Record<string, unknown>
}

const PROBE_ON = [0x9f, 0, 1]     // CH 16, note 0, velocity 1: as quiet as a note gets
const PROBE_OFF = [0x8f, 0, 0]
const IDENTITY_REQUEST = [0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]
const isProbe = (d: ArrayLike<number>) => d.length >= 3 && (d[0] === 0x9f || d[0] === 0x8f) && d[1] === 0

export async function runMidiDiagnostics(io: DiagIO, opts: DiagOptions = {}, progress?: (step: string) => void): Promise<DiagReport> {
  const clockSecs = opts.clockSecs ?? 5
  const replyMs = opts.replyMs ?? 600
  const echoMs = opts.echoMs ?? 300
  const skip = new Set(opts.skip ?? [])

  // ports
  progress?.('ports')
  const inputs = io.inputs().map(p => ({ name: p.name, state: p.state, connection: p.connection }))
  const outputs = io.outputs()
  const outPorts = outputs.map(p => ({ name: p.name, state: p.state, connection: p.connection }))
  const names = [...inputs.map(p => `in:${p.name}`), ...outPorts.map(p => `out:${p.name}`)]
  const duplicates = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))].map(n => n.replace(/^(in|out):/, '$1 '))
  const notConnected = [...inputs.map(p => ({ ...p, dir: 'in' })), ...outPorts.map(p => ({ ...p, dir: 'out' }))]
    .filter(p => p.state && p.state !== 'connected').map(p => `${p.dir} ${p.name}`)

  // everything arriving while the tests run
  const got: { input: string; data: number[]; t: number }[] = []
  const off = io.listen((input, data) => got.push({ input, data: Array.from(data), t: io.now() }))

  try {
    // clock: what comes in on each input, what SY.CORE sends to each output
    progress?.('clock')
    const transport = io.transport()
    const out0 = io.outClockCounts()
    const t0 = io.now()
    const from = got.length
    await io.sleep(clockSecs * 1000)
    const secs = Math.max(0.001, (io.now() - t0) / 1000)
    const out1 = io.outClockCounts()
    const inCounts = new Map<string, number>()
    const touched = new Map<string, number>()
    for (const m of got.slice(from)) {
      if (m.data[0] === 0xf8) inCounts.set(m.input, (inCounts.get(m.input) ?? 0) + 1)
      else if (m.data[0] < 0xf8) touched.set(m.input, (touched.get(m.input) ?? 0) + 1)   // not clock / realtime
    }
    const pairPorts = new Set(inputs.map(i => i.name).filter(n => { const q = loopPartner(n); return q && inputs.some(i => i.name === q) }))
    const activity = {
      inputs: [...touched].map(([name, count]) => ({ name, count })),
      silent: inputs.map(i => i.name).filter(n => !touched.has(n) && !pairPorts.has(n)),
    }
    // the source's BPM only while its clock arrives (the measured value stays after it stops)
    const incomingBpm = inCounts.size ? io.incomingBpm() : 0
    const ownBpm = transport.running ? transport.bpm : null
    const clockIn = [...inCounts].map(([name, n]) => {
      const rate = n / secs
      return { name, rate, bpm: clockBpm(rate), verdict: clockVerdict(rate, incomingBpm > 0 ? incomingBpm : ownBpm) }
    })
    const clockOut = Object.keys(out1).map(name => {
      const rate = ((out1[name] ?? 0) - (out0[name] ?? 0)) / secs
      return { name, rate, bpm: clockBpm(rate), verdict: clockVerdict(rate, incomingBpm > 0 ? incomingBpm : ownBpm) }
    }).filter(c => c.rate > 0)

    // device response: Identity Request to each output, the reply looked for on every input
    progress?.('identity')
    const sysex = io.sysex()
    const identity: DiagReport['identity']['outputs'] = []
    const inNames = inputs.map(i => i.name)
    for (const o of outputs) {
      const input = pairInput(o.name, inNames)
      if (!sysex || skip.has(o.name)) { identity.push({ name: o.name, input, reply: null, repliesOn: [] }); continue }
      const start = got.length
      const sent = io.now()
      try { o.send(IDENTITY_REQUEST) } catch { /* a port that refuses: no reply */ }
      await io.sleep(replyMs)
      const replies = got.slice(start).filter(m => parseIdentityReply(m.data))
      const mine = replies.find(m => m.input === input) ?? replies[0]
      identity.push({
        name: o.name, input,
        reply: mine ? { ...parseIdentityReply(mine.data)!, on: mine.input, ms: Math.round(mine.t - sent) } : null,
        repliesOn: [...new Set(replies.map(r => r.input))],
      })
    }

    // echo / loop: a silent probe note to each output, looked for on every input
    progress?.('echo')
    const loopbacks = new Set(io.loopbacks?.() ?? [])
    const echo: DiagReport['echo']['outputs'] = []
    for (const o of outputs) {
      if (skip.has(o.name)) continue
      const start = got.length
      try { o.send(PROBE_ON); await io.sleep(20); o.send(PROBE_OFF) } catch { /* ignore */ }
      await io.sleep(echoMs)
      const back = [...new Set(got.slice(start).filter(m => isProbe(m.data)).map(m => m.input))]
      const partner = loopPartner(o.name)
      echo.push({ name: o.name, cameBackOn: back, loopback: back.length > 0 && back.every(b => loopbacks.has(b) || b === partner) })
    }

    // notes left on
    progress?.('notes')
    const now = io.now()
    const all = io.sounding()
    const perPort = new Map<string, number>()
    for (const n of all) perPort.set(n.port, (perPort.get(n.port) ?? 0) + 1)
    const leds = [...perPort].filter(([, c]) => c >= LED_GRID_MIN).map(([port, count]) => ({ port, count }))
    const ledPorts = new Set(leds.map(l => l.port))
    const stuck = all.filter(n => !ledPorts.has(n.port))
      .map(n => ({ ...n, ageSecs: Math.round((now - n.since) / 1000) })).sort((a, b) => b.ageSecs - a.ageSecs)

    const report: DiagReport = {
      kind: 'sycore-midi-diagnostics', version: 1, at: new Date().toISOString(),
      ports: { inputs, outputs: outPorts, duplicates, notConnected },
      clock: { secs: Math.round(secs * 10) / 10, transport, incomingBpm, inputs: clockIn, outputs: clockOut },
      identity: { sysex, outputs: identity },
      echo: { outputs: echo },
      activity,
      stuck,
      leds,
      checks: [],
    }
    report.checks = summarize(report)
    return report
  } finally {
    off()
  }
}

const list = (xs: string[]) => xs.join(', ')
const bpm = (v: number) => v.toFixed(1)

/** The report as a few checks, each green / amber / red with what it means. */
export function summarize(r: DiagReport): DiagCheck[] {
  const checks: DiagCheck[] = []
  const p = r.ports
  checks.push({
    id: 'ports', label: 'Ports',
    state: p.duplicates.length || p.notConnected.length ? 'warn' : 'ok',
    detail: `${p.inputs.length} in · ${p.outputs.length} out`
      + (p.duplicates.length ? ` · same name twice: ${list(p.duplicates)}` : '')
      + (p.notConnected.length ? ` · not connected: ${list(p.notConnected)}` : ''),
  })

  const c = r.clock
  const dIn = c.inputs.filter(x => x.verdict === 'double')
  const dOut = c.outputs.filter(x => x.verdict === 'double')
  const offAll = [...c.inputs, ...c.outputs].filter(x => x.verdict === 'off')
  const ref = c.incomingBpm > 0 ? `source ${bpm(c.incomingBpm)} BPM` : c.transport.running ? `SY.CORE clock out ${bpm(c.transport.bpm)} BPM` : `SY.CORE clock out off (it runs between a MIDI Start and Stop${c.transport.sendClock ? '' : '; Send Clock is off'})`
  checks.push({
    id: 'clock', label: 'MIDI clock',
    state: dIn.length || dOut.length ? 'bad' : offAll.length ? 'warn' : 'ok',
    detail: dIn.length || dOut.length
      ? `doubled (${ref}): ${list([...dIn.map(x => `in ${x.name} ${bpm(x.bpm)}`), ...dOut.map(x => `out ${x.name} ${bpm(x.bpm)}`)])} BPM — two clocks reach it, or it loops back`
      : offAll.length
        ? `tempo not the expected (${ref}): ${list(offAll.map(x => `${x.name} ${bpm(x.bpm)}`))} BPM`
        : c.inputs.length + c.outputs.length
          ? `${ref} · in: ${list(c.inputs.map(x => `${x.name} ${bpm(x.bpm)}`)) || '—'} · out: ${c.outputs.length} port(s)`
          : `no clock in or out (${ref}) — to test it, start the transport with MIDI Start (an app's Sync Transport on, or the global Play)`,
  })

  const id = r.identity
  if (!id.sysex) checks.push({ id: 'identity', label: 'Devices respond', state: 'info', detail: 'SysEx not allowed: allow it (the browser asks) to test the devices' })
  else {
    const replied = id.outputs.filter(o => o.reply)
    const pairs = new Set(r.ports.outputs.map(p => p.name).filter(n => { const q = loopPartner(n); return q && r.ports.outputs.some(p => p.name === q) }))
    const silent = id.outputs.filter(o => !o.reply && o.input && !pairs.has(o.name))
    checks.push({
      id: 'identity', label: 'Devices respond', state: replied.length ? 'ok' : 'info',
      detail: `${replied.length} answered: ${list(replied.map(o => `${o.name} (${o.reply!.manufacturer}, ${o.reply!.ms} ms)`)) || '—'}`
        + (silent.length ? ` · no answer: ${list(silent.map(o => o.name))} — normal for a device without Identity; a device that answered in an earlier report and not now is stuck: restart it` : ''),
    })
  }

  const echoes = r.echo.outputs.filter(o => o.cameBackOn.length && !o.loopback)
  const nLoop = r.echo.outputs.filter(o => o.loopback).length
  checks.push({
    id: 'echo', label: 'Echo / loops',
    state: echoes.length ? 'warn' : 'ok',
    detail: (echoes.length
      ? `what is sent comes back: ${list(echoes.map(o => `${o.name} → ${list(o.cameBackOn)}`))} — a device's MIDI Thru / Local echo, or a cable loop: notes and clock can double`
      : 'nothing sent came back on an input')
      + (nLoop ? ` · ${nLoop} loopback port(s) came back on their other end, as they should` : ''),
  })

  const a = r.activity
  if (a) checks.push({
    id: 'touch', label: 'Controllers touched',
    state: a.inputs.length ? 'ok' : 'info',
    detail: a.inputs.length
      ? `sent something: ${list(a.inputs.map(i => `${i.name} (${i.count})`))}`
        + (a.silent.length ? ` · nothing from: ${list(a.silent)} — a controller you touched that is here is stuck: unplug it and plug it back` : '')
      : 'no input sent anything — press a pad / key on each controller during the first 5 s of the test',
  })

  const old = r.stuck.filter(n => n.ageSecs >= 60)
  checks.push({
    id: 'notes', label: 'Notes left on',
    state: old.length ? 'warn' : r.stuck.length ? 'info' : 'ok',
    detail: (r.stuck.length
      ? `${r.stuck.length} sounding: ${list(r.stuck.slice(0, 8).map(n => `${n.port} CH ${n.channel + 1} note ${n.note} ${n.ageSecs}s`))}${r.stuck.length > 8 ? '…' : ''}`
        + (old.length ? ' — on for a minute or more: held (latch) or stuck (a Note Off lost)' : '')
      : 'none')
      + (r.leds?.length ? ` · LEDs, not notes: ${list(r.leds.map(l => `${l.port} (${l.count})`))}` : ''),
  })
  return checks
}
