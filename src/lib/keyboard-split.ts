/**
 * keyboard-split.ts — the Keyboard Split app's logic (MIDI Flow app KEYBOARD_SPLIT, MidiSource.KEYBOARD_SPLIT):
 * a controller cabled into it plays any number of splits, each a note range → one or more MIDI channels
 * (plus a transpose). Splits may overlap (a note in two ranges plays on both: a layer). Pitch wheel and Mod wheel
 * go to one split each (all its channels, or none); the other CCs (sustain…) go to every split's channels.
 * The engine (core/engines/keyboard-split.js) sends through the app's MIDI Flow OUT, on exactly the
 * split's channels (no cable / device OUT ch remap).
 */
export interface KeyboardSplit {
  id: string
  low: number       // 0–127, inclusive
  high: number      // 0–127, inclusive
  channels: number[] // 1–16, one or more (several = the same notes on each: a multitimbral layer)
  transpose: number // semitones, −48…+48
  on: boolean
  /** Latch: its notes held after the key is released (until it is turned off, or pushed out) */
  latch: boolean
  /** Latch: the most notes held (keys played), 1–16 */
  latchMax: number
  /** Latch full: 'fifo' the oldest goes · 'block' a new key is refused */
  latchMode: 'fifo' | 'block'
}

export interface KeyboardSplitState {
  splits: KeyboardSplit[]
  /** the split the Pitch wheel goes to (id), null = none */
  pitchSplit: string | null
  /** the split the Mod wheel (CC 1) goes to (id), null = none */
  modSplit: string | null
}

export const MAX_SPLITS = 8
export const LATCH_DEFAULTS = { latch: false, latchMax: 8, latchMode: 'fifo' as 'fifo' | 'block' }
const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d
}

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
/** C4 = 60 (as the Virtual Keyboard, the Sequencer). */
export const splitNoteName = (n: number) => `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`

let _seq = 0
export const newSplitId = () => `s${Date.now().toString(36)}${(_seq++).toString(36)}`

export function defaultKeyboardSplitState(): KeyboardSplitState {
  return {
    splits: [
      { id: 's1', low: 0, high: 59, channels: [1], transpose: 0, on: true, ...LATCH_DEFAULTS },
      { id: 's2', low: 60, high: 127, channels: [2], transpose: 0, on: true, ...LATCH_DEFAULTS },
    ],
    pitchSplit: 's2',
    modSplit: 's2',
  }
}

/** A new split: above the highest one, on the next free channel. */
export function makeSplit(existing: KeyboardSplit[]): KeyboardSplit {
  const used = new Set(existing.flatMap(s => s.channels))
  let ch = 1
  while (used.has(ch) && ch < 16) ch++
  return { id: newSplitId(), low: 0, high: 127, channels: [ch], transpose: 0, on: true, ...LATCH_DEFAULTS }
}

/** 1–16 (clamped), deduped, sorted; at least one (CH 1). */
export function sanitizeChannels(chs: unknown[]): number[] {
  const out = [...new Set(chs.map(c => Math.round(Number(c))).filter(c => Number.isFinite(c)).map(c => Math.max(1, Math.min(16, c))))].sort((a, b) => a - b)
  return out.length ? out : [1]
}

export function sanitizeSplit(raw: any, i: number): KeyboardSplit {
  let low = clamp(raw?.low, 0, 127, 0)
  let high = clamp(raw?.high, 0, 127, 127)
  if (low > high) [low, high] = [high, low]
  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `s${i + 1}`,
    low, high,
    channels: sanitizeChannels(Array.isArray(raw?.channels) ? raw.channels : [raw?.channel]),
    transpose: clamp(raw?.transpose, -48, 48, 0),
    on: raw?.on !== false,
    latch: raw?.latch === true,
    latchMax: clamp(raw?.latchMax, 1, 16, LATCH_DEFAULTS.latchMax),
    latchMode: raw?.latchMode === 'block' ? 'block' : 'fifo',
  }
}

export function sanitizeKeyboardSplitState(raw: any): KeyboardSplitState {
  if (!raw || !Array.isArray(raw.splits) || raw.splits.length === 0) return defaultKeyboardSplitState()
  const splits = raw.splits.slice(0, MAX_SPLITS).map(sanitizeSplit)
  const ids = new Set(splits.map((s: KeyboardSplit) => s.id))
  const pick = (v: unknown) => (typeof v === 'string' && ids.has(v) ? v : null)
  return { splits, pitchSplit: pick(raw.pitchSplit), modSplit: pick(raw.modSplit) }
}

/** Where a note played goes: one entry per split it falls in (channel 0-based, the note transposed). */
export function splitTargets(splits: KeyboardSplit[], note: number): { channel: number; note: number }[] {
  const out: { channel: number; note: number }[] = []
  for (const s of splits) {
    if (!s.on || note < s.low || note > s.high) continue
    const n = note + s.transpose
    if (n < 0 || n > 127) continue
    for (const c of s.channels) if (!out.some(o => o.channel === c - 1 && o.note === n)) out.push({ channel: c - 1, note: n })
  }
  return out
}

/** As splitTargets, split by split: [split, its targets] for each split the note falls in (none: left out). */
export function splitTargetsBySplit(splits: KeyboardSplit[], note: number): [KeyboardSplit, { channel: number; note: number }[]][] {
  const out: [KeyboardSplit, { channel: number; note: number }[]][] = []
  const seen = new Set<string>()
  for (const s of splits) {
    if (!s.on || note < s.low || note > s.high) continue
    const n = note + s.transpose
    if (n < 0 || n > 127) continue
    const t = s.channels.filter(c => !seen.has(`${c}:${n}`)).map(c => { seen.add(`${c}:${n}`); return { channel: c - 1, note: n } })
    if (t.length) out.push([s, t])
  }
  return out
}

/** The MIDI Learn name of a split's Latch (instance `key`: KEYBOARD_SPLIT, KEYBOARD_SPLIT:1…). */
export const splitLatchParam = (key: string, id: string) => `kbsplit_latch_${id}@${key}`
/** A learned name back to { key, id }, or null. */
export function parseSplitLatchParam(name: string): { key: string; id: string } | null {
  const m = /^kbsplit_latch_([^@]+)@(KEYBOARD_SPLIT(?::\d+)?)$/.exec(name)
  return m ? { id: m[1], key: m[2] } : null
}

type Target = { channel: number; note: number }
/**
 * A split's Latch: the keys held (played note → what it sent), oldest first. on(): what to send off first
 * (a key played again: its old notes; full with FIFO: the oldest key's) and whether to send this key
 * (false: BLOCK and full). The key's release is swallowed (it stays held); release(): all of them.
 */
export class SplitLatch {
  private held = new Map<number, Target[]>()
  on(played: number, targets: Target[], max: number, mode: 'fifo' | 'block'): { off: Target[]; send: boolean } {
    const off: Target[] = []
    const again = this.held.get(played)
    if (again) { off.push(...again); this.held.delete(played) }
    if (this.held.size >= max) {
      if (mode === 'block') return { off, send: false }
      while (this.held.size >= max) {
        const [k, t] = this.held.entries().next().value as [number, Target[]]
        this.held.delete(k); off.push(...t)
      }
    }
    this.held.set(played, targets)
    return { off, send: true }
  }
  /** Every note held, and forgets them. */
  release(): Target[] {
    const all = [...this.held.values()].flat()
    this.held.clear()
    return all
  }
  get size() { return this.held.size }
}

/** The channels (0-based) a wheel goes to: its split's; none when it's missing or off. */
export function wheelChannels(state: KeyboardSplitState, which: 'pitch' | 'mod'): number[] {
  const id = which === 'pitch' ? state.pitchSplit : state.modSplit
  const s = id ? state.splits.find(x => x.id === id) : null
  return s && s.on ? s.channels.map(c => c - 1) : []
}

/** The other CCs: every split's channels (0-based, once each). */
export function allSplitChannels(splits: KeyboardSplit[]): number[] {
  return [...new Set(splits.filter(s => s.on).flatMap(s => s.channels.map(c => c - 1)))].sort((a, b) => a - b)
}

/**
 * The notes sounding, per note played: a note-off releases exactly what its note-on sent, even if
 * the splits changed meanwhile (no hanging notes).
 */
export class SplitNoteTracker {
  private held = new Map<string, { channel: number; note: number }[]>()
  private key(inCh: number, note: number) { return `${inCh}:${note}` }
  on(inCh: number, note: number, targets: { channel: number; note: number }[]) { this.held.set(this.key(inCh, note), targets) }
  off(inCh: number, note: number): { channel: number; note: number }[] {
    const k = this.key(inCh, note)
    const t = this.held.get(k) ?? []
    this.held.delete(k)
    return t
  }
  /** Every note sounding, and forgets them. */
  drain(): { channel: number; note: number }[] {
    const all = [...this.held.values()].flat()
    this.held.clear()
    return all
  }
  get size() { return this.held.size }
}
