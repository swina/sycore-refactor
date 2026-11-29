/**
 * midi-pick.ts — a list value picked by a MIDI-learned control: a CC (a knob) sweeps the list from its
 * first (0) to its last (127), a note steps to the next one (wraps). Sequencer Time / Direction / Steps /
 * Style, Drum Machine Style.
 */
export function pickFromMidi<T>(list: readonly T[], current: T, { value = 0, fromNote = false }: { value?: number; fromNote?: boolean } = {}): T {
  if (!list.length) return current
  if (fromNote) return list[(list.indexOf(current) + 1) % list.length]
  const v = Math.max(0, Math.min(127, Number(value) || 0))
  return list[Math.round((v / 127) * (list.length - 1))]
}

/** The value `dir` places on from `current` (wraps; a value not in the list: the first / last). */
export function stepList<T>(list: readonly T[], current: T, dir: number): T {
  if (!list.length) return current
  const i = list.indexOf(current)
  if (i < 0) return dir < 0 ? list[list.length - 1] : list[0]
  return list[(((i + dir) % list.length) + list.length) % list.length]
}
