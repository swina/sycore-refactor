/**
 * note-transpose.ts — a transpose per MIDI source (the Rig's momentary Transpose: Chord Prog,
 * Sequencer lanes, Arp), applied where the notes go out (midi-service.ts).
 *
 * A note-off goes out on the pitch its note-on went out on, whatever the transpose is now (a
 * transpose released while a note sounds would leave it hanging otherwise). A note-on on a pitch
 * still sounding under another transpose first ends that one (returned as `endFirst`).
 */
const clamp = (n: number) => Math.max(0, Math.min(127, n))

export class NoteTransposer {
  private semis = new Map<string, number>()
  private sounding = new Map<string, number>()

  set(source: string, semitones: number): void {
    if (semitones) this.semis.set(source, semitones)
    else this.semis.delete(source)
  }

  get(source: string): number {
    return this.semis.get(source) ?? 0
  }

  private key(source: string, channel: number, device: string | null | undefined, note: number) {
    return `${source}|${channel}|${device ?? ''}|${note}`
  }

  /** The pitch a note-on goes out on; `endFirst`: a pitch of the same note to end before it. */
  on(source: string, channel: number, note: number, device?: string | null): { note: number; endFirst: number | null } {
    const k = this.key(source, channel, device, note)
    const t = this.semis.get(source) ?? 0
    const out = t ? clamp(note + t) : note
    const prev = this.sounding.get(k)
    if (out === note) this.sounding.delete(k)
    else this.sounding.set(k, out)
    // (a note sounding untransposed needs nothing: its note-off finds no entry and goes out as is)
    return { note: out, endFirst: prev !== undefined && prev !== out ? prev : null }
  }

  /** The pitch a note-off goes out on (its note-on's). */
  off(source: string, channel: number, note: number, device?: string | null): number {
    const k = this.key(source, channel, device, note)
    const prev = this.sounding.get(k)
    if (prev === undefined) return note
    this.sounding.delete(k)
    return prev
  }
}
