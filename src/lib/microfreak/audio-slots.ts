/**
 * microfreak/audio-slots.ts — Samples & Wavetables, phase 1 (branch feat/microfreak-samples-wavetables).
 *
 * The MicroFreak's samples and user wavetables are not listed over SysEx yet (the protocol MIDI Control
 * Center uses for them is still to capture). What a preset does tell: its oscillator type (VCO.Type) and,
 * for the sample engines and WaveUser, which slot it plays — VCO.SmpIdx, the 6th item of the #VCO section
 * (found 2026-12-10 in preset 1 "Revert to Iron": Sample, SmpIdx 1548). So the list is built from the bank:
 * every slot some preset uses, with those presets — and a preset that uses it is how it is heard.
 *
 * To check on the unit: SmpIdx's scale. Read as a normalized value over 128 slots (0..127), 1548 → 6.
 *
 * Phase 2a — the unit's own list (decoded 2026-12-10 from MIDI Control Center captures, docs/plans/
 * microfreak-samples-wavetables.md). Each read is a select message (`03 <cmd> <slot> <block> 01`, answered
 * `00 15`), then the usual data requests until a row of type 0x17:
 *   samples     `03 5B <slot 0..127> 00 01` → the slot's header (MCC's read-back after a write)
 *   wavetables  `03 57 <slot 0..15> 00 01`  → the slot's header (name)
 *               `03 55 <slot> <block 0..3> 01` → its audio, 16-bit PCM LE, up to 4 blocks of 147 rows
 * Only reads: nothing here writes to the unit.
 */
import { findParam, decodeRows, unpack7, pack7, parsePresetStream, setParamValue, OSC_TYPES, ARTURIA_ID, MF_DEVICE, type Rows } from './sysex'

/** Data chunks that hold the whole #VCO section, SmpIdx included (ends at unpacked byte 78: 3 × 28). */
export const CHUNKS_VCO = 3

/** Oscillator types that play a sample (Sample, Scan / Cloud / Hit Grains). */
export const SAMPLE_OSC = [19, 20, 21, 22] as const
/** The user-wavetable oscillator (WaveUser). */
export const WAVETABLE_OSC = [18] as const

export type AudioKind = 'sample' | 'wavetable'

export const audioKindOf = (osc: number | null | undefined): AudioKind | null =>
  osc == null ? null : (SAMPLE_OSC as readonly number[]).includes(osc) ? 'sample' : (WAVETABLE_OSC as readonly number[]).includes(osc) ? 'wavetable' : null

/** Oscillator name (as the bank lists store it) → its kind. */
const OSC_BY_NAME = Object.fromEntries(Object.entries(OSC_TYPES).map(([i, n]) => [n, Number(i)]))
export const audioKindOfName = (name: string | null | undefined): AudioKind | null => audioKindOf(name ? OSC_BY_NAME[name] : null)

/** Hypothesis (to check on the unit): SmpIdx normalized over 128 slots. */
export const SMP_SLOTS = 128
export const smpIndex = (value: number) => Math.max(0, Math.min(SMP_SLOTS - 1, Math.round((value * (SMP_SLOTS - 1)) / 32767)))

/** One preset's oscillator and slot: from its first CHUNKS_VCO rows (or more). */
/** hash: a sample preset's Gen.SmpHash (the sample header's checksum, what the unit finds the sample by) — null if not read. */
/** knobs: Wave / Timbre / Shape as CC 0..127 (a sampled preset's: what sounds with its engine). */
export interface AudioUse { preset: number; name: string; osc: number | null; kind: AudioKind | null; smp: number | null; raw: number | null; hash?: number | null; knobs?: [number, number, number] | null }

export function audioUseFromRows(preset: number, name: string, rows: Rows): AudioUse {
  const p = decodeRows(rows)
  const osc = findParam(p, 'VCO', 'Type')?.index ?? null
  const kind = audioKindOf(osc)
  const raw = findParam(p, 'VCO', 'SmpIdx')?.value ?? null
  const h = kind === 'sample' ? findParam(p, 'Gen', 'SmpHash') : undefined
  const cc = (k: string) => { const v = findParam(p, 'VCO', k)?.value; return v == null ? null : Math.max(0, Math.min(127, Math.round((v * 127) / 32767))) }
  const kn = [cc('Param1'), cc('Param2'), cc('Param3')]
  return { preset, name, osc, kind, raw: kind ? raw : null, smp: kind && raw !== null ? smpIndex(raw) : null, hash: h ? h.value & 0xffff : null,
    knobs: kind && kn.every(x => x !== null) ? kn as [number, number, number] : null }
}

/** Wave / Timbre / Shape triples by sample engine, from the presets read (what sounds with each engine). */
export function engineKnobs(uses: AudioUse[]): Record<number, [number, number, number][]> {
  const out: Record<number, [number, number, number][]> = {}
  // not the test preset (SY Audition): one of its versions, tried on the unit, was silent
  for (const u of uses) if (u.kind === 'sample' && u.osc != null && u.knobs && u.name.trim() !== AUDITION_NAME) (out[u.osc] ??= []).push(u.knobs)
  return out
}

/** A preset's sample: VCO.SmpIdx and Gen.SmpHash set (the oscillator type is the knob's). */
export function rowsWithSample(rows: Rows, slot: number, hash: number): Rows {
  const b = unpack7(rows)
  if (!setParamValue(b, 'VCO', 'SmpIdx', smpValue(slot))) throw new Error('VCO.SmpIdx not in the preset')
  if (!setParamValue(b, 'Gen', 'SmpHash', toInt16(hash))) throw new Error('Gen.SmpHash not in the preset')
  return pack7(b).slice(0, rows.length)
}

/** The sample a preset names: { smp, hash } (null without a sample engine or the checksum not read). */
export function presetSample(p: ReturnType<typeof decodeRows>): { smp: number; hash: number } | null {
  const osc = findParam(p, 'VCO', 'Type')?.index ?? null
  if (audioKindOf(osc) !== 'sample') return null
  const raw = findParam(p, 'VCO', 'SmpIdx')?.value, h = findParam(p, 'Gen', 'SmpHash')?.value
  return raw == null || h == null ? null : { smp: smpIndex(raw), hash: h & 0xffff }
}

/**
 * The sample each preset really plays: the unit finds it by checksum (Gen.SmpHash), not by slot — so with the
 * unit's list read, a preset's sample is the slot whose header has its checksum; none: the sample is not on
 * this unit (it plays the first sample instead), smp −1. No list, or a preset read without the checksum: SmpIdx.
 */
export function resolveByHash(uses: AudioUse[], samples: { slot: number; hash?: number; empty: boolean }[] | null | undefined): AudioUse[] {
  if (!samples?.some(h => h.hash != null)) return uses
  const bySum = new Map<number, number>()
  for (const h of samples) if (!h.empty && h.hash != null && !bySum.has(h.hash)) bySum.set(h.hash, h.slot)
  return uses.map(u => (u.kind !== 'sample' || u.hash == null ? u : { ...u, smp: bySum.get(u.hash) ?? -1 }))
}

/**
 * The slots to read for the list: those whose oscillator (in the bank list) plays a sample or a user
 * wavetable. null when the bank list has no oscillators (an old list, or none): read every slot.
 */
export function slotsToRead(bank: { program: number; osc?: string | null }[]): number[] | null {
  if (!bank.length || !bank.some(p => p.osc)) return null
  return bank.filter(p => audioKindOfName(p.osc)).map(p => p.program).sort((a, b) => a - b)
}

export interface AudioSlot { kind: AudioKind; index: number; presets: { preset: number; name: string; osc: string }[] }

/** Every slot used, by kind, in slot order; each with the presets that play it (in preset order). */
export function audioSlots(uses: AudioUse[]): { sample: AudioSlot[]; wavetable: AudioSlot[]; missing: AudioSlot['presets'] } {
  const by = { sample: new Map<number, AudioSlot>(), wavetable: new Map<number, AudioSlot>() }
  const missing: AudioSlot['presets'] = []
  for (const u of [...uses].sort((a, b) => a.preset - b.preset)) {
    if (!u.kind || u.smp === null) continue
    if (u.smp < 0) { missing.push({ preset: u.preset, name: u.name, osc: OSC_TYPES[u.osc!] ?? `#${u.osc}` }); continue }
    const m = by[u.kind]
    if (!m.has(u.smp)) m.set(u.smp, { kind: u.kind, index: u.smp, presets: [] })
    m.get(u.smp)!.presets.push({ preset: u.preset, name: u.name, osc: OSC_TYPES[u.osc!] ?? `#${u.osc}` })
  }
  const sorted = (m: Map<number, AudioSlot>) => [...m.values()].sort((a, b) => a.index - b.index)
  return { sample: sorted(by.sample), wavetable: sorted(by.wavetable), missing }
}

/** A saved read (localStorage): when, and what each preset uses. */
export interface AudioScan { at: string; uses: AudioUse[] }

export function parseAudioScan(text: string | null): AudioScan | null {
  try {
    const j = JSON.parse(text ?? '')
    return j && typeof j.at === 'string' && Array.isArray(j.uses) ? j : null
  } catch { return null }
}

/** The preview: middle C held, on the channel (0-based). */
export const AUDITION_NOTE = 60
export const AUDITION_MS = 1500
export const auditionMessages = (ch: number) => ({ on: [0x90 | ch, AUDITION_NOTE, 100], off: [0x80 | ch, AUDITION_NOTE, 0] })

// ── Phase 2a: the unit's list ───────────────────────────────────────────────

export const SAMPLE_SLOTS = 128
export const WT_SLOTS = 16
export const WT_BLOCKS = 4

const frame = (body: number[]) => [0xf0, ...ARTURIA_ID, MF_DEVICE, 0x01, 0x00, ...body, 0xf7]
export const sampleHeaderSelect = (slot: number) => frame([0x03, 0x5b, slot & 0x7f, 0x00, 0x01])
export const wtHeaderSelect = (slot: number) => frame([0x03, 0x57, slot & 0x7f, 0x00, 0x01])
export const wtDataSelect = (slot: number, block: number) => frame([0x03, 0x55, slot & 0x7f, block & 0x7f, 0x01])

const cString = (b: number[], from: number, max: number) => {
  let s = ''
  for (let i = from; i < Math.min(b.length, from + max) && b[i] !== 0; i++) s += String.fromCharCode(b[i])
  return s.trim()
}
const u32 = (b: number[], i: number) => ((b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + b[i + 3] * 0x1000000) >>> 0

/** hash: the header's bytes 8..9 (u16 LE) — what a preset names its sample by (Gen.SmpHash, found 2026-12-10). */
export interface SampleHeader { slot: number; name: string; bytes: number; hash: number; empty: boolean }
/** A sample slot's header (its first row): [4..7] size in bytes, [10..] name (≤ 12), [23] slot; empty: no size. */
export function parseSampleHeader(slot: number, rows: Rows): SampleHeader {
  const b = unpack7(rows.slice(0, 1))
  const bytes = b.length >= 8 ? u32(b, 4) : 0
  const name = b.length > 10 ? cString(b, 10, 13) : ''
  const hash = b.length >= 10 ? b[8] | (b[9] << 8) : 0
  return { slot, name, bytes, hash, empty: !bytes || !name }
}

export interface WtHeader { slot: number; name: string; empty: boolean }
/** A wavetable slot's header: [0] slot, [12..] name (as `57 06` "FM Triangle"). */
export function parseWtHeader(slot: number, rows: Rows): WtHeader {
  const b = unpack7(rows.slice(0, 2))
  const name = b.length > 12 && b[12] !== 0xff ? cString(b, 12, 24) : ''
  return { slot, name, empty: !name }
}

/** The audio of the rows read (16-bit PCM LE) as floats −1..1. */
export function pcm16(rows: Rows, maxBytes = Infinity): Float32Array {
  const b = unpack7(rows)
  const n = Math.floor(Math.min(b.length, maxBytes) / 2)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const v = b[2 * i] | (b[2 * i + 1] << 8)
    out[i] = (v > 0x7fff ? v - 0x10000 : v) / 32768
  }
  return out
}

/** Sample length in seconds (the MicroFreak's rate taken as 32 kHz, mono — to confirm). */
export const SAMPLE_RATE = 32000
export const sampleSeconds = (bytes: number) => bytes / 2 / SAMPLE_RATE

/** A wavetable's frames: 256 samples each (a full table, 16384 bytes, is 32 frames). */
export const WT_FRAME = 256

// ── Audition slot: any sample heard on the synth ────────────────────────────
//
// MIDI Control Center never reads a sample's audio back (only sends it), so a sample is heard on the MicroFreak
// itself: a test preset — the Init sound, oscillator Sample, the slot chosen — written to one Init slot kept for
// it (asked once), then selected and played. Only that slot is ever written.

export const AUDITION_NAME = 'SY Audition'
/** Category byte: Template. */
export const AUDITION_CATEGORY = 10
export const SAMPLE_OSC_TYPE = 19

/** SmpIdx for a sample slot (the inverse of smpIndex). */
export const smpValue = (slot: number) => Math.round((Math.max(0, Math.min(SMP_SLOTS - 1, slot)) * 32767) / (SMP_SLOTS - 1))

/**
 * The test preset's rows: `template` (146 rows, the Init sound) with oscillator Sample on sample `slot`, whose
 * header checksum is `hash`. The unit finds a preset's sample by Gen.SmpHash (the sample header's bytes 8..9):
 * with no match it plays the first sample — found 2026-12-10 by the user (sample changed on the unit, saved,
 * read back: only VCO.SmpIdx and Gen.SmpHash changed; Cyber Pad = 0x383c, as its header).
 */
export function auditionRows(template: Rows, slot: number, hash: number): Rows {
  const b = unpack7(template)
  const type = findParam(parsePresetStream(b), 'VCO', 'Type')
  if (!type || !(type.steps > 0 && type.steps < 0x80)) throw new Error('VCO.Type not in the template')
  if (!setParamValue(b, 'VCO', 'Type', Math.round((SAMPLE_OSC_TYPE * 32767) / type.steps))) throw new Error('VCO.Type not in the template')
  if (!setParamValue(b, 'VCO', 'SmpIdx', smpValue(slot))) throw new Error('VCO.SmpIdx not in the template')
  if (!setParamValue(b, 'Gen', 'SmpHash', toInt16(hash))) throw new Error('Gen.SmpHash not in the template')
  return pack7(b).slice(0, template.length)
}

/** A u16 (a checksum) as the dump's int16. */
export const toInt16 = (u: number) => ((u & 0xffff) > 0x7fff ? (u & 0xffff) - 0x10000 : u & 0xffff)
/** A preset's Gen.SmpHash as the u16 of a sample header. */
export const smpHash = (value: number) => value & 0xffff

/** Data chunks that reach Gen.SmpHash (unpacked byte ~624: 23 × 28 = 644). */
export const CHUNKS_HASH = 23
