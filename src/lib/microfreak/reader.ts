// MicroFreak SysEx reader over midiService: one request, one reply, in turn.
// Used by the MicroFreak probe (MIDI Manager) and the Device Program Change
// panel's "Scan synth" (the bank list read from the unit).
import { midiService } from '@/core/midi/midi-service'
import {
  nameRequest, idRequest, dataRequest, parseReply, isArturiaSysEx, decodeRows, findParam, hex,
  nameWriteMessage, writeBeginMessage, writeStartMessage, dataWriteMessage, isAck, isWritableSlot, writableLabel, cleanName,
  CHUNKS_HEAD, CHUNKS_FULL, PRESET_SLOTS, type Reply, type Rows, type ScanRow, type SlotLayout,
} from './sysex'
import { withOwnMark } from './own-mark'

export interface ReadPreset { preset: number; name: string | null; category: number | null; rows: Rows }

export interface WriteResult {
  ok: boolean
  /** Why it failed (nothing written when `stage` is 'guard'). */
  error?: string
  stage?: 'guard' | 'name' | 'begin' | 'start' | 'data' | 'verify'
  /** The name the slot had before. */
  previous?: string | null
}

export interface ReaderOptions {
  /** Only replies from this MIDI input (by name); any input when omitted. */
  inputName?: string
  /** Progress / diagnostics lines. */
  log?: (line: string) => void
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Asks the browser for SysEx when needed; the output by name, or null. */
export async function microFreakOutput(name: string): Promise<MIDIOutput | null> {
  if (!midiService.isSysExEnabled() && !(await midiService.enableSysEx())) throw new Error('SysEx access denied by the browser')
  return midiService.getOutputs().find(p => p.name === name) ?? null
}

export function createMicroFreakReader(out: MIDIOutput, opts: ReaderOptions = {}) {
  const log = opts.log ?? (() => {})
  let pending: { accept: (r: Reply) => boolean; resolve: (r: Reply | null) => void; timer: ReturnType<typeof setTimeout> } | null = null
  let stopped = false
  /** Every Arturia reply since the last clearReplies(), hex. */
  const replies: string[] = []

  function onMessage(ev: MIDIMessageEvent, src?: string) {
    const d = ev.data
    if (!d || !isArturiaSysEx(d)) return
    if (opts.inputName && src && src !== opts.inputName) return
    if (!pending) return
    replies.push(hex(d))
    const r = parseReply(d)
    if (r && pending.accept(r)) {
      clearTimeout(pending.timer)
      const p = pending
      pending = null
      p.resolve(r)
    }
  }
  // The MicroFreak's MIDI In listened to directly: the app's ingress doesn't open the input of a port
  // a Virtual Device plays on (loopback guard, midi-service isBlockedLoopbackInput) unless its IN is
  // on in MIDI Flow — the replies never came. Its own state restored after (closed if it was).
  const input = opts.inputName ? midiService.getInputs().find(p => p.name === opts.inputName) ?? null : null
  let unsub: () => void
  if (input) {
    const wasClosed = input.connection === 'closed'
    const h = (ev: Event) => onMessage(ev as MIDIMessageEvent)
    input.addEventListener('midimessage', h)
    input.open?.().catch(() => log(`MIDI In "${input.name}" could not be opened.`))
    unsub = () => {
      input.removeEventListener('midimessage', h)
      if (wasClosed) input.close?.().catch(() => {})
    }
  } else {
    unsub = midiService.addRawListener((ev: MIDIMessageEvent) => onMessage(ev, (ev.target as MIDIInput | null)?.name))
  }

  function request(bytes: number[], accept: (r: Reply) => boolean, timeoutMs = 1000): Promise<Reply | null> {
    return new Promise(resolve => {
      pending = { accept, resolve, timer: setTimeout(() => { pending = null; resolve(null) }, timeoutMs) }
      out.send(bytes)
    })
  }

  /** Name + ID + `chunks` data requests for one preset (0-based). Null when the synth does not answer. */
  /** `gapMs`: the pause between data requests (MIDI Control Center makes none: 146 rows in ~0.1 s). */
  async function readPreset(index: number, chunks: number, verbose = false, gapMs = 15): Promise<ReadPreset | null> {
    const nameR = await request(nameRequest(index), r => r.kind === 'name' || r.kind === 'other')
    if (!nameR) { log(`Preset ${index + 1}: no reply to the name request — check the MIDI In port${opts.inputName ? ` (${opts.inputName})` : ' (none found named MicroFreak)'} and that the MicroFreak is on USB.`); return null }
    if (verbose) log(nameR.kind === 'name' ? `Name: "${nameR.name}", category byte ${nameR.category}.` : `Name request answered with an unknown reply (type 0x${nameR.type.toString(16)}).`)
    await wait(15)
    const idR = await request(idRequest(index), () => true, 400)
    if (verbose) log(idR ? `ID request answered (${idR.kind}, ${idR.raw.length} bytes).` : 'ID request: no reply.')
    await wait(15)
    const rows: Rows = []
    for (let i = 0; i < chunks && !stopped; i++) {
      const r = await request(dataRequest(i), x => x.kind === 'data' || x.kind === 'other')
      if (!r) { log(`Preset ${index + 1}, chunk ${i}: no reply — stopping (${rows.length} chunks read).`); break }
      if (r.kind !== 'data') { log(`Preset ${index + 1}, chunk ${i}: unexpected reply type 0x${r.type.toString(16)}, ${r.raw.length} bytes — stopping.`); break }
      rows.push(r.row)
      if (gapMs) await wait(gapMs)
    }
    return {
      preset: index + 1,
      name: nameR.kind === 'name' ? nameR.name : null,
      category: nameR.kind === 'name' ? nameR.category : null,
      rows,
    }
  }

  /**
   * A block the unit serves after a select message (samples / wavetables, audio-slots.ts): the select answered
   * `00 15`, then data requests until a row of type 0x17 (the block's last) or `maxRows`. Null: no answer.
   */
  async function readBlock(select: number[], maxRows = 148): Promise<{ rows: Rows; ended: boolean } | null> {
    const ok = await request(select, x => x.kind === 'other' && x.type === 0x15)
    if (!ok) return null
    const rows: Rows = []
    for (let i = 0; i < maxRows && !stopped; i++) {
      const r = await request(dataRequest(i), x => x.kind === 'data' || x.kind === 'other')
      if (!r || r.kind !== 'data') break
      rows.push(r.row)
      if (r.raw[8] === 0x17) return { rows, ended: true }
    }
    return { rows, ended: false }
  }

  /** More data chunks of the preset just read by readPreset (same reader, right after it): chunks
   *  `from`..`to - 1`. Stops on stop() or no reply: the rows read until then. */
  async function readChunks(from: number, to: number, gapMs = 15): Promise<Rows> {
    const rows: Rows = []
    for (let i = from; i < to && !stopped; i++) {
      const r = await request(dataRequest(i), x => x.kind === 'data' || x.kind === 'other')
      if (!r || r.kind !== 'data') break
      rows.push(r.row)
      if (gapMs) await wait(gapMs)
    }
    return rows
  }

  /** Only the name of preset `index` (0-based): null when the synth does not answer. */
  async function readName(index: number): Promise<string | null | undefined> {
    const r = await request(nameRequest(index), x => x.kind === 'name' || x.kind === 'other')
    if (!r) return undefined
    return r.kind === 'name' ? r.name : null
  }

  /**
   * The first slot (1..512) named "Init", looking from `from` on and wrapping round; null if none,
   * undefined when the synth stops answering. `onProgress` gets each slot looked at; `accept`: the
   * slots worth asking (the writable ones), the others skipped unread.
   */
  async function findInit(from = 1, onProgress?: (preset: number) => void, accept: (preset: number) => boolean = () => true): Promise<number | null | undefined> {
    for (let k = 0; k < PRESET_SLOTS && !stopped; k++) {
      const preset = ((from - 1 + k) % PRESET_SLOTS) + 1
      if (!accept(preset)) continue
      onProgress?.(preset)
      const name = await readName(preset - 1)
      if (name === undefined) return undefined
      if (/^init$/i.test((name ?? '').trim())) return preset
    }
    return null
  }

  /** Name, category and oscillator of every slot (the first chunks only), from slot index `from` (0-based: a
   *  scan resumed; `done` counts from 0 then). Stops early on stop() or no reply. Returns the rows read now. */
  async function scan(onProgress?: (done: number, total: number, rows: ScanRow[]) => void, from = 0): Promise<ScanRow[]> {
    const out: ScanRow[] = []
    for (let i = Math.max(0, from); i < PRESET_SLOTS && !stopped; i++) {
      replies.length = 0
      const p = await readPreset(i, CHUNKS_HEAD)
      if (!p) break
      out.push({ preset: p.preset, name: p.name, category: p.category, osc: findParam(decodeRows(p.rows), 'VCO', 'Type')?.index ?? null })
      onProgress?.(from + out.length, PRESET_SLOTS, out)
    }
    replies.length = 0
    return out
  }

  /**
   * Writes a whole preset (146 rows) to slot `index` (0-based), as MIDI Control Center does: name,
   * begin, start, the rows, each acknowledged before the next. Only slots 449..512, and only an
   * "Init" slot unless `overwrite`. Then reads it back and compares (unless `verify: false`). SY.CORE's mark goes in
   * (own-mark.ts) unless `mark: false`.
   */
  async function writePreset(index: number, p: { name: string; category: number; rows: Rows }, o: { overwrite?: boolean; verify?: boolean; layout?: SlotLayout | null; mine?: readonly number[] | null; mark?: boolean } = {}): Promise<WriteResult> {
    const slot = index + 1
    if (!isWritableSlot(slot, o.layout, o.mine)) return { ok: false, stage: 'guard', error: `slot ${slot} is not writable (only ${writableLabel(o.layout)})` }
    if (p.rows.length !== CHUNKS_FULL) return { ok: false, stage: 'guard', error: `a preset is ${CHUNKS_FULL} rows, got ${p.rows.length}` }
    const name = cleanName(p.name)
    if (!name) return { ok: false, stage: 'guard', error: 'empty name' }
    // SY.CORE's mark in (own-mark.ts: the preset known as the user's on any browser) — not on a slot given back (Init)
    const rows = o.mark === false ? p.rows : withOwnMark(p.rows)
    const previous = await readName(index)
    if (previous === undefined) return { ok: false, stage: 'guard', error: 'no reply from the MicroFreak' }
    if (!o.overwrite && !/^init$/i.test((previous ?? '').trim())) return { ok: false, stage: 'guard', previous, error: `slot ${slot} holds "${previous}", not Init` }
    const ack = (bytes: number[], ms = 1500) => request(bytes, isAck, ms)
    await wait(15)
    if (!(await ack(nameWriteMessage(index, name, p.category, 0x3d)))) return { ok: false, stage: 'name', previous, error: 'no acknowledgement of the name' }
    if (!(await ack(writeBeginMessage(index, 0x3e)))) return { ok: false, stage: 'begin', previous, error: 'no acknowledgement of the write begin' }
    if (!(await ack(writeStartMessage()))) return { ok: false, stage: 'start', previous, error: 'no acknowledgement of the data start' }
    for (let i = 0; i < rows.length; i++) {
      if (stopped) return { ok: false, stage: 'data', previous, error: `stopped at row ${i} — the slot is incomplete` }
      if (!(await ack(dataWriteMessage(rows[i], i, rows.length), 3000))) {
        log(`Write ${slot}: row ${i} not acknowledged.`)
        return { ok: false, stage: 'data', previous, error: `row ${i} not acknowledged — the slot is incomplete` }
      }
    }
    if (o.verify === false) return { ok: true, previous }
    await wait(50)
    const back = await readPreset(index, CHUNKS_FULL, false, 0)
    if (!back || back.rows.length !== CHUNKS_FULL) return { ok: false, stage: 'verify', previous, error: 'written, but the read-back failed' }
    const bad = back.rows.findIndex((r, i) => r.some((b, k) => b !== rows[i][k]))
    if (bad >= 0) return { ok: false, stage: 'verify', previous, error: `written, but row ${bad} reads back different` }
    if ((back.name ?? '') !== name) return { ok: false, stage: 'verify', previous, error: `written, but the name reads "${back.name}"` }
    return { ok: true, previous }
  }

  return {
    readPreset,
    readChunks,
    readBlock,
    writePreset,
    readName,
    findInit,
    scan,
    replies,
    clearReplies: () => { replies.length = 0 },
    stop: () => { stopped = true },
    get stopped() { return stopped },
    dispose: () => { stopped = true; if (pending) { clearTimeout(pending.timer); pending.resolve(null); pending = null } unsub() },
  }
}

export type MicroFreakReader = ReturnType<typeof createMicroFreakReader>
