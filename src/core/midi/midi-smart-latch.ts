/**
 * midi-smart-latch.ts — Smart Latch state machine.
 *
 * Manages which notes are latched per output device and handles
 * fade-out and cleanup when the latch is deactivated.
 *
 * Each entry keeps the channel the note went OUT on (after the cable / device
 * OUT channel remap). A device with several OUT channels gets the note once per
 * channel: the latch holds it on every one of them, and Max notes counts the
 * note once (not once per channel) — a FIFO replace releases it on all of them.
 */

import type { LatchedNote } from '@/types/midi';

export interface LatchContext {
  /** Current MIDIAccess (may be null before init) */
  getMidiAccess: () => any | null;
  /** Current routing config */
  getRoutingConfig: () => any | null;
  /** Current global channel */
  getGlobalChannel: () => number;
  /** Sends to a virtual instrument (outputs that are not Web MIDI ports) */
  sendToVirtualOutput?: (name: string, data: number[]) => void;
}

export class SmartLatch {
  isActive = false;
  private maxNotes = 4;
  private replace = true;
  private fadeTime = 0;
  private latchedNotesByOutput = new Map<string, LatchedNote[]>();
  private ctx: LatchContext;

  constructor(ctx: LatchContext) {
    this.ctx = ctx;
  }

  setConfig(maxNotes: number, replace: boolean, fadeTime: number = 0): void {
    this.maxNotes = maxNotes;
    this.replace = replace;
    this.fadeTime = fadeTime;
    if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Smart Latch Config: Max=${maxNotes}, Replace=${replace}, Fade=${fadeTime}ms`);
  }

  /** Returns true if this note-on should be forwarded (not blocked) */
  handleNoteOn(
    outDevice: any,
    outConfig: any,
    note: number,
    velocity: number,
    channel: number,
    inputId: string,
    now: number
  ): boolean {
    const maxNotes = outConfig?.latchMaxNotes ?? this.maxNotes;
    const replace  = outConfig?.latchReplace != null ? outConfig.latchReplace : this.replace;

    let latched = this.latchedNotesByOutput.get(outDevice.id);
    if (!latched) {
      latched = [];
      this.latchedNotesByOutput.set(outDevice.id, latched);
    }

    // The note (all its channels) moves to the newest end; this channel's copy is added once.
    const existingIdx = latched.findIndex(n => n.note === note && n.channel === channel);
    if (existingIdx !== -1) latched.splice(existingIdx, 1);
    const sameNote = latched.filter(n => n.note === note);
    const others = latched.filter(n => n.note !== note);
    latched.length = 0;
    latched.push(...others, ...sameNote, { inputId, channel, note, velocity });

    // Max notes counts distinct notes: another OUT channel of a note held is not a new one.
    const distinct = new Set(latched.map(n => n.note)).size;
    if (distinct > maxNotes) {
      if (replace) {
        const oldestNote = latched[0].note;
        if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Latch FIFO: Replacing note ${oldestNote} with ${note}`);
        const evicted = latched.filter(n => n.note === oldestNote);
        const kept = latched.filter(n => n.note !== oldestNote);
        latched.length = 0;
        latched.push(...kept);
        evicted.forEach(n => this.sendDirectNoteOff(outDevice, n));
      } else {
        latched.pop();
        if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Latch BLOCKED: Limit reached (${maxNotes}) and Replace is OFF`);
        return false; // block
      }
    } else {
      if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Latch: Holding note ${note} on ${outDevice.name}`);
    }
    return true;
  }

  /** Returns true if this note-off should be forwarded (i.e. not blocked by latch) */
  handleNoteOff(outDevice: any, note: number, channel: number): boolean {
    const latched = this.latchedNotesByOutput.get(outDevice.id);
    if (!latched) return true;
    const isLatched = latched.some(n => n.note === note && n.channel === channel);
    return !isLatched; // block release if latched
  }

  async setActive(active: boolean): Promise<void> {
    if (this.isActive === active) return;
    this.isActive = active;
    if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Smart Latch: ${active ? 'ENABLED' : 'DISABLED'}`);

    if (!active) {
      if (this.fadeTime > 0) {
        await this.startFadeOut();
      } else {
        this.clearLatchedNotes();
      }
    }
  }

  /** Get latched notes for a specific output */
  getLatchedNotes(outId: string): LatchedNote[] {
    return this.latchedNotesByOutput.get(outId) || [];
  }

  /** Remove the latched-note entry for a specific output key without sending note-offs */
  clearNotesByKey(key: string): void {
    this.latchedNotesByOutput.delete(key);
  }

  /** Send note-off for all latched notes on all outputs */
  clearLatchedNotes(outputUpToDate?: string): void {
    this.latchedNotesByOutput.forEach((notes, outId) => {
      if (outputUpToDate && outId !== outputUpToDate) return;
      const outDevice = this.outputOf(outId);
      if (!outDevice) return;

      notes.forEach(n => this.sendDirectNoteOff(outDevice, n));

      // Send All Notes Off + Sustain Off on each channel a note went out on
      const channels = new Set<number>(notes.map(n => n.channel));
      channels.forEach(ch => {
        const statusCh = ch % 16;
        [[0xb0 + statusCh, 123, 0], [0xb0 + statusCh, 64, 0]].forEach(msg => this.send(outDevice, msg));
      });
    });

    if (!outputUpToDate) this.latchedNotesByOutput.clear();
    else this.latchedNotesByOutput.delete(outputUpToDate);
  }

  // ── Internal ──────────────────────────────────────────────────────────────

  /** A Web MIDI output by id, else a virtual instrument (its key is its name). */
  private outputOf(outId: string): any | null {
    const real = this.ctx.getMidiAccess()?.outputs.get(outId);
    if (real) return real;
    return this.ctx.sendToVirtualOutput ? { id: outId, name: outId } : null;
  }

  private send(outDevice: any, msg: number[]): void {
    try {
      if (typeof outDevice?.send === 'function') outDevice.send(msg);
      else this.ctx.sendToVirtualOutput?.(outDevice.name, msg);
    } catch {}
  }

  /** The note off on the channel the note went out on (kept as sent: already remapped). */
  private sendDirectNoteOff(outDevice: any, n: LatchedNote): void {
    this.send(outDevice, [0x80 | (n.channel & 0x0f), n.note, 0]);
  }

  private async startFadeOut(): Promise<void> {
    const fadeMs = this.fadeTime;
    const steps = 12;
    const interval = Math.max(20, fadeMs / steps);

    const outputChannels = new Map<string, Set<number>>();
    this.latchedNotesByOutput.forEach((notes, outId) => {
      outputChannels.set(outId, new Set(notes.map(n => n.channel)));
    });

    if (outputChannels.size === 0) return;

    for (let i = steps; i >= 0; i--) {
      const expValue = Math.floor((i / steps) * 127);
      outputChannels.forEach((channels, outId) => {
        const outDevice = this.ctx.getMidiAccess()?.outputs.get(outId);
        if (outDevice) {
          channels.forEach(ch => {
            outDevice.send([0xB0 | (ch & 0x0f), 11, expValue]);
          });
        }
      });
      if (i > 0) await new Promise(r => setTimeout(r, interval));
    }

    this.clearLatchedNotes();

    outputChannels.forEach((channels, outId) => {
      const outDevice = this.ctx.getMidiAccess()?.outputs.get(outId);
      if (outDevice) {
        channels.forEach(ch => {
          outDevice.send([0xB0 | (ch & 0x0f), 11, 127]);
        });
      }
    });
  }
}