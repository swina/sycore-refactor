// Arturia MicroFreak — preset read over SysEx (probe).
//
// The protocol is not documented by Arturia. What follows is the community's
// reverse-engineered picture (from MIDI Control Center traffic), re-implemented
// here: a name request, an ID request, then N data requests (chunk 0..N-1),
// each answered by one message. Everything is unverified on our side — the
// probe exists to check it on a real unit.

export const ARTURIA_ID = [0x00, 0x20, 0x6b] as const
export const MF_DEVICE = 0x07

/** A full preset: 146 data chunks (the parameter sections need ~43, the rest is the sequence). */
export const CHUNKS_FULL = 146
/** The parameter sections with margin (they end at byte ~1187 = chunk 43): what the editor reads. */
export const CHUNKS_PARAMS = 48

export const REPLY_NAME = 0x52
export const REPLY_DATA = [0x16, 0x17] as const

/** Preset slots: 4 banks of 128 (FW 5: 448 factory presets, then Init). */
export const PRESET_SLOTS = 512

/** 0-based preset index (0..511) → [bank, program]. */
export function presetAddress(index: number): [number, number] {
  if (!Number.isInteger(index) || index < 0 || index >= PRESET_SLOTS) throw new Error(`preset index out of range: ${index}`)
  return [Math.floor(index / 128), index % 128]
}

const frame = (body: number[]) => [0xf0, ...ARTURIA_ID, ...body, 0xf7]

export function nameRequest(index: number): number[] {
  const [bank, prog] = presetAddress(index)
  return frame([MF_DEVICE, 0x01, 0x00, 0x01, 0x19, bank, prog, 0x00])
}

export function idRequest(index: number): number[] {
  const [bank, prog] = presetAddress(index)
  return frame([MF_DEVICE, 0x01, 0x01, 0x01, 0x19, bank, prog, 0x01])
}

/** Data chunk request — no preset in it: it reads the one the name/ID requests selected. */
export function dataRequest(chunk: number): number[] {
  return frame([MF_DEVICE, 0x01, chunk & 0x7f, 0x01, 0x18, 0x00])
}

export function isArturiaSysEx(d: ArrayLike<number>): boolean {
  return d.length >= 10 && d[0] === 0xf0 && d[1] === 0x00 && d[2] === 0x20 && d[3] === 0x6b
}

export type Reply =
  | { kind: 'name'; name: string; category: number; raw: number[] }
  | { kind: 'data'; row: number[]; raw: number[] }
  | { kind: 'other'; type: number; raw: number[] }

export function parseReply(d: ArrayLike<number>): Reply | null {
  if (!isArturiaSysEx(d)) return null
  const raw = Array.from(d)
  const type = raw[8]
  if (type === REPLY_NAME) {
    let name = ''
    for (let i = 21; i < raw.length - 1 && raw[i] !== 0; i++) name += String.fromCharCode(raw[i])
    return { kind: 'name', name: name.trim(), category: raw[19] ?? -1, raw }
  }
  if ((REPLY_DATA as readonly number[]).includes(type) && raw.length === 42) {
    return { kind: 'data', row: raw.slice(9, -1), raw }
  }
  return { kind: 'other', type, raw }
}

// ── Preset data ─────────────────────────────────────────────────────────────
//
// Verified on a real unit (2026-11-21, preset 1 "Revert to Iron", 146 chunks):
// the 32-byte rows are 7-bit packed — groups of 8 bytes, the first holding the
// high bits of the next 7 (bit k → byte k). Unpacked, the preset is a
// self-describing stream:
//
//   section := '#' <3-char name> item* 0x40
//   item    := (0x40 + L) <L-char name> 'c' <steps> <int16 LE>
//
// <steps> is the number of values minus 1 for a discrete parameter (0 =
// continuous; ≥ 0x80: a continuous kind not understood yet). The value is
// normalized: a discrete index is round(value / 32767 * steps). After the last
// section comes the sequencer's step data (not decoded yet).

export type Rows = number[][]

export function unpack7(rows: Rows): number[] {
  const out: number[] = []
  for (const r of rows) {
    for (let g = 0; g < r.length; g += 8) {
      const hi = r[g]
      for (let k = 0; k < 7 && g + 1 + k < r.length; k++) out.push(r[g + 1 + k] | ((hi >> k) & 1 ? 0x80 : 0))
    }
  }
  return out
}

export interface MfParam {
  name: string
  steps: number          // values − 1 if discrete; 0 continuous; ≥ 0x80 unknown kind
  value: number          // int16 (signed)
  /** Discrete index, when steps is 1..0x7f. */
  index: number | null
}
export interface MfSection { name: string; params: MfParam[] }
export interface MfPreset {
  sections: MfSection[]
  /** Offset where the section stream ended (the sequencer data starts there). */
  end: number
  /** Unpacked bytes after the sections. */
  rest: number[]
  /** Set if the stream broke the grammar before its natural end. */
  error: string | null
}

const ascii = (b: number[]) => String.fromCharCode(...b)

export function parsePresetStream(b: number[]): MfPreset {
  const sections: MfSection[] = []
  let i = 0
  let error: string | null = null
  outer: while (i < b.length && b[i] === 0x23) {
    const sec: MfSection = { name: ascii(b.slice(i + 1, i + 4)), params: [] }
    i += 4
    for (;;) {
      const c = b[i]
      if (c === undefined) { error = `truncated in section ${sec.name}`; sections.push(sec); break outer }
      if (c === 0x40) { i++; break }
      const len = c - 0x40
      if (len < 1 || len > 15) { error = `bad name length 0x${c.toString(16)} at ${i} in ${sec.name}`; sections.push(sec); break outer }
      const name = ascii(b.slice(i + 1, i + 1 + len))
      i += 1 + len
      if (b[i] !== 0x63 || i + 3 >= b.length) { error = `bad value tag at ${i} (${sec.name}.${name})`; sections.push(sec); break outer }
      const steps = b[i + 1]
      const u = b[i + 2] | (b[i + 3] << 8)
      const value = u > 0x7fff ? u - 0x10000 : u
      i += 4
      const index = steps > 0 && steps < 0x80 ? Math.round((value / 32767) * steps) : null
      sec.params.push({ name, steps, value, index })
    }
    sections.push(sec)
  }
  return { sections, end: i, rest: b.slice(i), error }
}

/** Continuous value as a percent of 0..32767 (negative for bipolar amounts). */
export const percent = (v: number) => Math.round((v * 1000) / 32767) / 10

export function decodeRows(rows: Rows): MfPreset {
  return parsePresetStream(unpack7(rows))
}

// ── Labels (checked on the unit unless marked) ──────────────────────────────

/** Mod matrix: sections Co1..Co7 are the destinations (rows), their params the sources (columns). */
export const MATRIX_ROWS: Record<string, string> = {
  Co1: 'Pitch',                                               // checked (write of slot 449, 2026-12-03)
  Co2: 'Wave', Co3: 'Timbre', Co4: 'Cutoff',                  // inferred from the panel order
  Co5: 'Assign 1', Co6: 'Assign 2', Co7: 'Assign 3',          // checked (preset 1)
}
export const MATRIX_COLS: Record<string, string> = {
  EG1: 'Cyc Env', EG2: 'Env', LFO: 'LFO', Xpr: 'Press', Key: 'Key/Arp',
}

/** Oscillator type index (VCO.Type) → name, checked on the unit (2026-11-21). 0: no factory preset uses it. */
export const OSC_TYPES: Record<number, string> = {
  1: 'Basic Waves', 2: 'SuperWave', 3: 'Wavetable', 4: 'Harmo', 5: 'KarplusStr', 6: 'V. Analog',
  7: 'Waveshaper', 8: 'Two Op. FM', 9: 'Formant', 10: 'Chords', 11: 'Speech', 12: 'Modal',
  13: 'Noise', 14: 'Vocoder', 15: 'Bass', 16: 'SawX', 17: 'Harm', 18: 'WaveUser',
  19: 'Sample', 20: 'Scan Grains', 21: 'Cloud Grains', 22: 'Hit Grains',
}

/** Category byte → name: alphabetical, the same names as SY.CORE's MicroFreak bank (checked on all 256 presets). */
export const CATEGORIES = [
  'Bass', 'Brass', 'Keys', 'Lead', 'Organ', 'Pad', 'Percussion', 'Sequence', 'SFX', 'Strings', 'Template', 'Vocoder',
] as const

export const categoryName = (c: number | null) => (c === null ? '—' : CATEGORIES[c] ?? `#${c}`)

export const oscTypeName = (i: number | null) => (i === null ? '—' : OSC_TYPES[i] ?? `#${i}`)

export function findParam(p: MfPreset, section: string, name: string): MfParam | undefined {
  return p.sections.find(s => s.name === section)?.params.find(x => x.name === name)
}

/** The 7×5 mod matrix as percent amounts (−100..100). */
export function modMatrix(p: MfPreset): { row: string; cells: { col: string; amount: number }[] }[] {
  return Object.entries(MATRIX_ROWS).map(([sec, row]) => ({
    row,
    cells: Object.entries(MATRIX_COLS).map(([key, col]) => ({ col, amount: percent(findParam(p, sec, key)?.value ?? 0) })),
  }))
}

/** Data chunks that hold the #VCO section — enough for a bank scan of names + oscillator. */
export const CHUNKS_HEAD = 2

// ── Bank list ───────────────────────────────────────────────────────────────

/** One slot of a bank scan: name, category byte, oscillator index. */
export interface ScanRow { preset: number; name: string | null; category: number | null; osc: number | null }

/** A program-change catalog entry (the program_change/*.json shape). */
export interface BankEntry {
  category: string; no: number; name: string; osc: string | null
  msb: number; lsb: number; bank: number; program: number
}

/**
 * The bank list from a scan: numbered as on the synth (`program` 1..512, to use
 * with program_base −1), the trailing empty "Init" slots left out.
 */
export function bankFromScan(scan: ScanRow[]): BankEntry[] {
  let last = scan.length
  while (last > 0 && /^init$/i.test((scan[last - 1].name ?? '').trim())) last--
  return scan.slice(0, last).map((r, i) => {
    if (r.preset !== i + 1) throw new Error(`preset ${i + 1} out of order (${r.preset})`)
    const bank = Math.floor(i / 128)
    return {
      category: categoryName(r.category),
      no: r.preset,
      name: r.name ?? `Preset ${r.preset}`,
      osc: r.osc === null ? null : oscTypeName(r.osc),
      msb: bank,
      lsb: 0,
      bank,
      program: i + 1,
    }
  })
}

/** A bank list's entry for slot `preset` (1..512), as bankFromScan numbers it. */
export function bankEntry(preset: number, name: string, category: number | null, osc: number | null): BankEntry {
  const bank = Math.floor((preset - 1) / 128)
  return { category: categoryName(category), no: preset, name, osc: osc === null ? null : oscTypeName(osc), msb: bank, lsb: 0, bank, program: preset }
}

/**
 * A bank list with slot `entry.program` set to `entry` (a preset written from the editor): the
 * entry on that slot replaced (its position `no` kept), else added in slot order.
 */
export function bankWithPreset<T extends { program: number; no?: number }>(presets: T[], entry: BankEntry): (T | BankEntry)[] {
  const i = presets.findIndex(p => p.program === entry.program)
  if (i >= 0) return presets.map((p, k) => (k === i ? { ...entry, no: p.no ?? entry.no } : p))
  const at = presets.findIndex(p => p.program > entry.program)
  const out: (T | BankEntry)[] = [...presets]
  out.splice(at < 0 ? out.length : at, 0, entry)
  return out
}

export interface MicroFreakDump {
  preset: number          // 1..512, as on the synth
  name: string | null
  category: number | null
  rows: Rows
  /** Every Arturia reply, in arrival order, hex — the evidence. */
  replies: string[]
  readAt: string
}

// ── Preset write ────────────────────────────────────────────────────────────
//
// Decoded from MIDI Control Center → MicroFreak USB traffic (2026-12-03, slot
// 449). The unit acknowledges every message with `00 18`. Sequence:
//   1. name     `23 52 bank prog 00 00 00 00 00 00 40 06 <category> 33 <name>`
//   2. begin    `03 52 bank prog 01`
//   3. start    `00 15` (counter 00)
//   4. 146 data `20 16 <row>` (the last `20 17`), counter 01, 02 … wrapping 7F → 00
// The rows are the same as a read's: the name is not in them. The bytes
// `00 … 40 06` and `33` are copied from MCC as they are (meaning unknown).

/**
 * An empty slot: the unit stores no data there (all 0xFF) and makes the Init sound itself when it
 * is selected (checked 2026-12-04, slot 451). Its name still reads "Init".
 */
export const isEmptyDump = (rows: Rows) => rows.length > 0 && rows[0].length > 1 && unpack7([rows[0]])[0] === 0xff

/** The first slot that may be written (1-based): 1..448 are the factory presets. */
export const WRITABLE_FIRST = 449

/**
 * Where the presets end and the Init slots are, from a bank Sync (scan of the 512 names). A bank
 * loaded with MIDI Control Center may hold 100, 128… presets: the slots after the last one, and any
 * slot named Init, are free. Without a Sync: the factory layout (449..512).
 */
export interface SlotLayout {
  /** Presets before the trailing Init slots (the bank's size). */
  presets: number
  /** The first slot after them (1-based; > 512 when the bank is full). */
  firstFree: number
  /** Every slot named Init (1-based), in order. */
  inits: number[]
  /** When the Sync ran (ISO). */
  at?: string
}

/** The layout from a complete scan (512 slots, in order); null when it is not complete. */
export function slotLayoutFromScan(scan: ScanRow[], at?: string): SlotLayout | null {
  if (scan.length !== PRESET_SLOTS || scan.some((r, i) => r.preset !== i + 1)) return null
  const isInit = (r: ScanRow) => /^init$/i.test((r.name ?? '').trim())
  let presets = scan.length
  while (presets > 0 && isInit(scan[presets - 1])) presets--
  return { presets, firstFree: presets + 1, inits: scan.filter(isInit).map(r => r.preset), ...(at ? { at } : {}) }
}

/**
 * May slot `preset` (1-based) be written: with a Sync layout, a slot after the bank's presets or
 * one named Init; without, 449..512 — and, either way, the user's own presets (`mine`: the slots SY.CORE
 * wrote, My presets — an Init slot inside the bank stays the user's once written and renamed).
 * (A slot not named Init on the unit still asks first.)
 */
export const isWritableSlot = (preset: number, layout?: SlotLayout | null, mine?: readonly number[] | null) =>
  Number.isInteger(preset) && preset >= 1 && preset <= PRESET_SLOTS &&
  ((layout ? preset >= layout.firstFree || layout.inits.includes(preset) : preset >= WRITABLE_FIRST) || !!mine?.includes(preset))

/** The first slot that may be written (the first Init of the Sync; 449 without one), null: none. */
export function firstWritableSlot(layout?: SlotLayout | null): number | null {
  if (!layout) return WRITABLE_FIRST
  const first = Math.min(layout.inits[0] ?? Infinity, layout.firstFree)
  return first <= PRESET_SLOTS ? first : null
}

/** The writable range as words: "449..512", "129..512", or "Init slots 60, 70; 129..512". */
export function writableLabel(layout?: SlotLayout | null): string {
  if (!layout) return `${WRITABLE_FIRST}..${PRESET_SLOTS}`
  const inner = layout.inits.filter(n => n < layout.firstFree)
  const tail = layout.firstFree <= PRESET_SLOTS ? `${layout.firstFree}..${PRESET_SLOTS}` : ''
  const head = inner.length ? `Init slot${inner.length > 1 ? 's' : ''} ${inner.length > 4 ? `${inner.slice(0, 4).join(', ')}…` : inner.join(', ')}` : ''
  return [head, tail].filter(Boolean).join('; ') || 'none (no Init slot)'
}

/** Preset names: printable ASCII, at most 14 characters — what the unit keeps (a longer name is cut there:
 *  "Tracteuraaaaaa" read back, 2026-12-06). The message's name field stays 23 bytes, NUL-padded (as MCC sends). */
export const NAME_MAX = 14
const NAME_FIELD = 22

export function cleanName(name: string): string {
  return name.replace(/[^\x20-\x7e]/g, '').trim().slice(0, NAME_MAX).trim()
}

export function nameWriteMessage(index: number, name: string, category: number, counter: number): number[] {
  const [bank, prog] = presetAddress(index)
  const field = new Array(NAME_FIELD + 1).fill(0)
  cleanName(name).split('').forEach((c, i) => { field[i] = c.charCodeAt(0) })
  return frame([MF_DEVICE, 0x01, counter & 0x7f, 0x23, 0x52, bank, prog, 0, 0, 0, 0, 0, 0, 0x40, 0x06, category & 0x7f, 0x33, ...field])
}

export function writeBeginMessage(index: number, counter: number): number[] {
  const [bank, prog] = presetAddress(index)
  return frame([MF_DEVICE, 0x01, counter & 0x7f, 0x03, 0x52, bank, prog, 0x01])
}

export const writeStartMessage = () => frame([MF_DEVICE, 0x01, 0x00, 0x00, 0x15])

/** Data row `i` (0-based) of `total`: counter i + 1, the last one typed 0x17. */
export function dataWriteMessage(row: number[], i: number, total: number): number[] {
  if (row.length !== 32 || row.some(b => b < 0 || b > 0x7f)) throw new Error(`bad data row ${i}`)
  return frame([MF_DEVICE, 0x01, (i + 1) & 0x7f, 0x20, i === total - 1 ? 0x17 : 0x16, ...row])
}

/** The unit's acknowledgement of a write message. */
export const isAck = (r: Reply) => r.kind === 'other' && r.type === 0x18 && r.raw[7] === 0x00

/** The inverse of unpack7: 28 bytes → one 32-byte row (4 groups of a high-bit byte + 7). */
export function pack7(bytes: number[]): Rows {
  if (bytes.length % 28 !== 0) throw new Error(`pack7: ${bytes.length} bytes is not a whole number of rows`)
  const rows: Rows = []
  for (let r = 0; r < bytes.length; r += 28) {
    const row: number[] = []
    for (let g = r; g < r + 28; g += 7) {
      let hi = 0
      const lo: number[] = []
      for (let k = 0; k < 7; k++) {
        const b = bytes[g + k]
        if (b & 0x80) hi |= 1 << k
        lo.push(b & 0x7f)
      }
      row.push(hi, ...lo)
    }
    rows.push(row)
  }
  return rows
}

/** Offset of a parameter's int16 in the unpacked stream, or −1. */
export function paramOffset(b: number[], section: string, name: string): number {
  let i = 0
  while (i < b.length && b[i] === 0x23) {
    const sec = ascii(b.slice(i + 1, i + 4))
    i += 4
    for (;;) {
      const c = b[i]
      if (c === undefined) return -1
      if (c === 0x40) { i++; break }
      const len = c - 0x40
      if (len < 1 || len > 15) return -1
      const n = ascii(b.slice(i + 1, i + 1 + len))
      i += 1 + len
      if (b[i] !== 0x63) return -1
      if (sec === section && n === name) return i + 2
      i += 4
    }
  }
  return -1
}

/** Sets a parameter's value (int16) in the unpacked stream; false when not found. */
export function setParamValue(b: number[], section: string, name: string, value: number): boolean {
  const at = paramOffset(b, section, name)
  if (at < 0) return false
  const v = Math.max(-32768, Math.min(32767, Math.round(value))) & 0xffff
  b[at] = v & 0xff
  b[at + 1] = v >> 8
  return true
}

/** Percent (−100..100) → the dump's value (±32767 = ±100, checked: +50 = 16384). */
export const fromPercent = (p: number) => Math.round((Math.max(-100, Math.min(100, p)) / 100) * 32767)

/** Matrix cell keys: [section, param] for a row (destination) and column (source) label. */
export function matrixKey(row: string, col: string): [string, string] | null {
  const sec = Object.entries(MATRIX_ROWS).find(([, l]) => l === row)?.[0]
  const key = Object.entries(MATRIX_COLS).find(([, l]) => l === col)?.[0]
  return sec && key ? [sec, key] : null
}

/** The rows of a preset with its matrix set to `matrix` (as modMatrix gives it). Throws on a cell not found. */
export function rowsWithMatrix(rows: Rows, matrix: { row: string; cells: { col: string; amount: number }[] }[]): Rows {
  const b = unpack7(rows)
  for (const r of matrix) for (const c of r.cells) {
    const k = matrixKey(r.row, c.col)
    if (!k) throw new Error(`no matrix cell ${r.row} ← ${c.col}`)
    const cur = findParam(parsePresetStream(b), k[0], k[1])
    // unchanged cells keep their exact stored value (percent is rounded)
    if (cur && percent(cur.value) === c.amount) continue
    if (!setParamValue(b, k[0], k[1], fromPercent(c.amount))) throw new Error(`matrix cell ${k.join('.')} not in the preset`)
  }
  return pack7(b)
}

/** The panel's selectors with no CC (LEDs on the unit): [section, param] by key. Order of values: as on the panel. */
export const SELECTORS = {
  filterType: ['VCF', 'Type'],     // LPF / BPF / HPF
  cycMode: ['EG1', 'Mode'],        // Env / Run / Loop (order unverified)
  lfoShape: ['LFO', 'Shape'],      // Sine / Tri / Saw / Square / S&H / Slew S&H (order checked by the user)
  // Sync on / off: which rate the unit follows — Rate (free, CC 93 / 91) or the synced one (CC 94 / 92)
  lfoSync: ['LFO', 'Sync'],
  arpSync: ['Arp', 'Sync'],
  // Envelope: Amp Mod on = the Envelope drives the amp; off = only a modulation source (unverified: EG2.Mode, 2 values)
  ampMod: ['EG2', 'Mode'],
  // Utility › Preset: Preset volume (25 values, factory often low) and Paraphonic on / off
  presetVol: ['Gen', 'PrstVol'],
  paraphonic: ['Gen', 'Parafon'],
  // Arp / Seq (meanings and orders unverified on the unit)
  arpOn: ['Arp', 'Enable'],
  seqOn: ['Arp', 'SeqOn'],
  hold: ['Kbd', 'Hold'],
  arpDir: ['Arp', 'Dir'],          // 4 values: Up / Order / Rand / Pattern?
  arpRange: ['Arp', 'Range'],      // 4 values: 1..4 octaves?
  arpSwing: ['Arp', 'Swing'],      // 26 values: 50..75 %?
  seqLength: ['Seq', 'Length'],    // 61 values: 4..64 steps?
  seqGate: ['Seq', 'GateLen'],     // 81 values
  seqSmooth1: ['Seq', 'Smooth1'],  // per modulation lane, on / off
  seqSmooth2: ['Seq', 'Smooth2'],
  seqSmooth3: ['Seq', 'Smooth3'],
  seqSmooth4: ['Seq', 'Smooth4'],
} as const
export type SelectorKey = keyof typeof SELECTORS

/** The selectors' indices in a preset (null when not found or not discrete). */
export function selectorIndices(p: MfPreset): Record<SelectorKey, number | null> {
  const out = {} as Record<SelectorKey, number | null>
  for (const [k, [sec, name]] of Object.entries(SELECTORS) as [SelectorKey, readonly [string, string]][]) out[k] = findParam(p, sec, name)?.index ?? null
  return out
}

/** The rows with these selector indices set (value = index × 32767 / steps, as the unit stores them); unchanged ones untouched. */
export function rowsWithSelectors(rows: Rows, sel: Partial<Record<SelectorKey, number | null>>): Rows {
  const b = unpack7(rows)
  const p = parsePresetStream(b)
  for (const [k, index] of Object.entries(sel) as [SelectorKey, number | null][]) {
    if (index == null) continue
    const [sec, name] = SELECTORS[k]
    const cur = findParam(p, sec, name)
    if (!cur || !(cur.steps > 0 && cur.steps < 0x80)) throw new Error(`selector ${sec}.${name} not in the preset`)
    if (!Number.isInteger(index) || index < 0 || index > cur.steps) throw new Error(`selector ${sec}.${name}: index ${index} out of 0..${cur.steps}`)
    if (cur.index === index) continue
    setParamValue(b, sec, name, Math.round((index * 32767) / cur.steps))
  }
  return pack7(b)
}

// ── Matrix Assign 1–3: their destinations ───────────────────────────────────
//
// Section Mat, items Assign1..3: an int16 code = (section's position in the preset stream) × 256 +
// (the parameter's position in that section). Decoded 2026-12-04 from preset 1 "Revert to Iron"
// against what the unit shows: 0x0603 = EG2.Sustain ("Sustain"), 0x0F02 = Co6.LFO (the Matrix cell
// "LFO > Assign 2"), 0x0005 = "VCO Par 3". VCO is the exception: Param3 is 3rd in the stream but 5
// in the code — the firmware counts two entries before Param1, so Param1 = 3, Param2 = 4 (inferred).

export const ASSIGN_KEYS = ['Assign1', 'Assign2', 'Assign3'] as const
export type AssignKey = typeof ASSIGN_KEYS[number]

const VCO_ASSIGN_INDEX: Record<string, number> = { Param1: 3, Param2: 4, Param3: 5 }

/** A destination: its code, label, group, and whether its code was seen on the unit. */
export interface AssignDest { code: number; label: string; group: string; checked: boolean }

/** [section, param, label] offered as destinations (besides the Matrix cells). */
const ASSIGN_PARAMS: [string, string, string, string][] = [
  ['VCO', 'Param1', 'Oscillator', 'Wave (Par 1)'], ['VCO', 'Param2', 'Oscillator', 'Timbre (Par 2)'], ['VCO', 'Param3', 'Oscillator', 'Shape (Par 3)'],
  ['VCF', 'Cutoff', 'Filter', 'Cutoff'], ['VCF', 'Reso', 'Filter', 'Resonance'],
  ['EG1', 'RiseLvl', 'Cycling Env', 'Rise'], ['EG1', 'FallLvl', 'Cycling Env', 'Fall'], ['EG1', 'Hold', 'Cycling Env', 'Hold / Sustain'], ['EG1', 'Amount', 'Cycling Env', 'Amount'],
  ['EG2', 'Attack', 'Envelope', 'Attack'], ['EG2', 'DecRel', 'Envelope', 'Decay / Release'], ['EG2', 'Sustain', 'Envelope', 'Sustain'],
  ['LFO', 'Rate', 'LFO', 'LFO Rate'],
  ['Arp', 'Rate', 'Arp / Seq', 'Arp / Seq Rate'],
  ['Kbd', 'Glide', 'Keyboard', 'Glide'],
]
const ASSIGN_CHECKED = new Set([0x0005, 0x0603, 0x0f02])

/** The code of section.param in this preset's stream (null: not there). */
export function assignCode(p: MfPreset, section: string, param: string): number | null {
  const si = p.sections.findIndex(s => s.name === section)
  if (si < 0) return null
  const pi = section === 'VCO' ? (VCO_ASSIGN_INDEX[param] ?? -1) : p.sections[si].params.findIndex(x => x.name === param)
  return pi < 0 ? null : si * 256 + pi
}

/** Every destination offered: the panel's parameters, then each Matrix cell ("LFO › Assign 2"). */
export function assignDestinations(p: MfPreset): AssignDest[] {
  const out: AssignDest[] = []
  for (const [sec, name, group, label] of ASSIGN_PARAMS) {
    const code = assignCode(p, sec, name)
    if (code !== null && (sec === 'VCO' || findParam(p, sec, name))) out.push({ code, label, group, checked: ASSIGN_CHECKED.has(code) })
  }
  for (const [row, rowLabel] of Object.entries(MATRIX_ROWS)) {
    const s = p.sections.find(x => x.name === row)
    for (const prm of s?.params ?? []) {
      const code = assignCode(p, row, prm.name)
      if (code !== null) out.push({ code, label: `${MATRIX_COLS[prm.name] ?? prm.name} › ${rowLabel}`, group: 'Matrix amount', checked: ASSIGN_CHECKED.has(code) })
    }
  }
  return out
}

/** What a code points to: a known destination's label, else section.param from the stream, else hex. */
export function assignLabel(p: MfPreset, code: number | null): string {
  if (code === null) return '—'
  const d = assignDestinations(p).find(x => x.code === code)
  if (d) return d.label
  const s = p.sections[code >> 8]
  const prm = s?.params[code & 0xff]
  return s ? `${s.name}.${prm?.name ?? `#${code & 0xff}`}` : `0x${(code & 0xffff).toString(16).padStart(4, '0')}`
}

/** Assign 1–3's codes in a preset (null: not in it). */
export function assignCodes(p: MfPreset): Record<AssignKey, number | null> {
  const out = {} as Record<AssignKey, number | null>
  for (const k of ASSIGN_KEYS) out[k] = findParam(p, 'Mat', k)?.value ?? null
  return out
}

/** The rows with Assign 1–3 set to these codes (unchanged ones left as stored). */
export function rowsWithAssigns(rows: Rows, codes: Partial<Record<AssignKey, number | null>>): Rows {
  const b = unpack7(rows)
  const p = parsePresetStream(b)
  for (const [k, code] of Object.entries(codes) as [AssignKey, number | null][]) {
    if (code == null) continue
    const cur = findParam(p, 'Mat', k)
    if (!cur) throw new Error(`Mat.${k} not in the preset`)
    if (cur.value === code) continue
    setParamValue(b, 'Mat', k, code)
  }
  return pack7(b)
}

export const hex = (a: ArrayLike<number>) => Array.from(a, b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')
