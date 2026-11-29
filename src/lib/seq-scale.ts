/**
 * seq-scale.ts — the Sequencer Scale: one key + scale the Sequencer's lanes can share. Each lane is on
 * **Own** (its bank's key / scale) or **Seq** (the Sequencer Scale): on Seq its Key / Scale are the shared
 * ones — changed from any lane on Seq, every lane on Seq moves with it; back on Own it gets its own again.
 * The Chord Prog still leads a lane on Key: CP (its key and chords), as before.
 */
export interface SeqScale { key: string; scale: string }
export const NOTE_KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const DEFAULT_SEQ_SCALE: SeqScale = { key: 'C', scale: 'Major' }

/** A saved value → a SeqScale (null: not one). `scales`: the names allowed. */
export function seqScaleOf(v: unknown, scales?: readonly string[]): SeqScale | null {
  if (!v || typeof v !== 'object') return null
  const { key, scale } = v as Record<string, unknown>
  if (typeof key !== 'string' || !(NOTE_KEYS as readonly string[]).includes(key)) return null
  if (typeof scale !== 'string' || (scales && !scales.includes(scale))) return null
  return { key, scale }
}
export const sameSeqScale = (a: SeqScale | null | undefined, b: SeqScale | null | undefined) => !!a && !!b && a.key === b.key && a.scale === b.scale
