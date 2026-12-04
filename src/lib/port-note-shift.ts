/**
 * port-note-shift.ts — a pitch shift per OUTPUT PORT, applied to the bytes as they leave (every
 * path: MIDI Flow cables, an app's own output, Thru, virtual instruments on the port, the Link
 * bridge). The MicroFreak Editor's Octave: the unit's own Octave buttons move only its keyboard,
 * not the notes it receives over MIDI.
 *
 * A note-off goes out on the pitch its note-on went out on, whatever the shift is now (no note
 * hangs when the octave changes while it sounds).
 */
const clamp = (n: number) => Math.max(0, Math.min(127, n))

export class PortNoteShift {
  private semis = new Map<string, number>()
  private sounding = new Map<string, number>()

  set(port: string, semitones: number): void {
    if (semitones) this.semis.set(port, semitones)
    else this.semis.delete(port)
  }

  get(port: string): number {
    return this.semis.get(port) ?? 0
  }

  /** The message as it leaves `port`: a note moved by the port's shift, anything else as is. */
  apply<T extends ArrayLike<number>>(port: string, data: T): T | number[] {
    if (data.length !== 3) return data
    const type = data[0] & 0xf0
    if (type !== 0x90 && type !== 0x80) return data
    const ch = data[0] & 0x0f
    const note = data[1]
    const k = `${port}|${ch}|${note}`
    if (type === 0x90 && data[2] > 0) {
      const t = this.semis.get(port) ?? 0
      const out = t ? clamp(note + t) : note
      if (out === note) { this.sounding.delete(k); return data }
      this.sounding.set(k, out)
      return [data[0], out, data[2]]
    }
    const prev = this.sounding.get(k)
    if (prev === undefined) return data
    this.sounding.delete(k)
    return [data[0], prev, data[2]]
  }
}
