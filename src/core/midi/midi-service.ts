/**
 * midi-service.ts — MidiService Facade
 *
 * Thin facade that delegates to focused sub-modules:
 *   - midi-broadcast:  pure encoding/decoding helpers
 *   - midi-monitor:    ring buffer for the MIDI monitor panel
 *   - midi-transport:  clock generation + incoming BPM detection
 *   - midi-smart-latch: note latching state machine
 *   - midi-routing:    routing matrix, broadcast mode, output routing
 *
 * All public methods/properties from the original MidiService.ts are
 * preserved so consumers need only update their import path.
 */

import { outTracker } from '@/lib/midi-diagnostics';
import { userKey } from '@/lib/userKey';
import type {
  DeviceRegistration,
  RoutingConfig,
  SplitConfig,
  MidiMessageType,
  MidiMonitorEntry,
  MidiOwnerKind,
  InputRouteFilter,
} from '@/types/midi'
import { cableOutChannels } from '@/types/midi';
import { MidiSource } from '@/types/midi';
import { MidiMonitor } from './midi-monitor';
import { MidiTransport } from './midi-transport';
import { createWorkerTicker } from './step-scheduler';
import { countSendDelay, countFlushGap, countSendCost } from './sys-clock-stats';
import { SmartLatch } from './midi-smart-latch';
import { NoteTransposer } from '@/lib/note-transpose';
import { PortNoteShift } from '@/lib/port-note-shift';
import { MidiRouter, ThruNoteTracker } from './midi-routing';
import { decodeRaw, decodeOut, applyVelocityCurve, noteStatusByte, snapFaderValue } from './midi-broadcast';

export type { DeviceRegistration, RoutingConfig, SplitConfig, MidiMessageType, MidiMonitorEntry };
export { MidiSource };
// The step sequencers (and the Sequencer's lanes) never fan out to every output unwired (see broadcast below).
const NO_BROADCAST_SOURCES = new Set<string>([MidiSource.SEQUENCER, MidiSource.SEQUENCER2, MidiSource.SEQ_BASS, MidiSource.SEQ_ARP]);

function _parseSysExString(input: string): number[] | null {
  const s = input.trim();
  let tokens: string[];
  if (/0x/i.test(s)) {
    tokens = s.split(/[\s,]+/).filter(Boolean);
    const b = tokens.map(t => parseInt(t, 16));
    return b.some(isNaN) ? null : b;
  }
  if (s.includes(',') && !/[a-fA-F]/.test(s)) {
    const b = s.split(',').map(t => Number(t.trim()));
    return b.some(isNaN) ? null : b;
  }
  tokens = s.split(/\s+/).filter(Boolean);
  const b = tokens.map(t => parseInt(t, 16));
  return b.some(isNaN) ? null : b;
}

/** The channels a message on `channel` goes out on to a device: the cable's OUT channels, else the
 *  device's fanout / OUT remap, else as is (exactChannel: always as is). cableWins (with exactChannel:
 *  a source that is one app, e.g. a Seq lane on its own CH 2): the device's remap is ignored, but the
 *  cable's OUT channels — set for this app → device cable — still win (Seq Bass on CH 2 + 9: both). */
function outChannelsFor(config: any, outputFilter: any, channel: number, exactChannel: boolean, cableWins = false): number[] {
  const cableChs = cableOutChannels(outputFilter);
  if (exactChannel) return cableWins && cableChs.length > 0 ? cableChs : [channel];
  if (cableChs.length > 0) return cableChs;   // the cable's own OUT channels win
  if (config?.outChannels && config.outChannels.length > 0) return config.outChannels;
  if (config?.isMulti) return [channel];
  if (config && config.outChannel !== -1) return [config.outChannel];
  return [channel];
}

/** Options for a single app send (see broadcast) */
export interface BroadcastOptions {
  /** send on exactly `channel`, bypassing the cable / device OUT channel remap and channel filter */
  exactChannel?: boolean
  /** with exactChannel: the cable's own OUT channels (MIDI Flow) still win — for a source that is
   *  one app on its own channel (a Seq lane), unlike the Drum Machine's bassline (drums share its cable) */
  cableWins?: boolean
  /** a scheduled send (real port or virtual output) is delivered by a
   *  Worker-timed queue, instead of a timestamped send (real ports) or a page
   *  setTimeout (virtual outputs, which stutters with the page and is throttled
   *  in the background). Measured on a Windows MIDI Services loopback
   *  (MIDIWIN): the timestamp is ignored — note-on and note-off left together
   *  and the note didn't sound. */
  workerTimed?: boolean
  /** tag of a workerTimed send, so it can be cancelled before it leaves
   *  (cancelWorkerTimed: an app stopping drops its queued note-ons) */
  workerTag?: string
  /** only to these cables' devices (names, case/space tolerant) — e.g. the Rig Controller's
   *  CC 7 to the cables picked in an app's scope */
  onlyTargets?: string[]
  /** the Live beat it plays on, exact from the app's grid: an output that schedules on Live's
   *  beat (SY.CORE Link) gets it as is, instead of a beat converted from `at` */
  beat?: number
}

/** A note-on velocity scaled by `f` (0–1); never below 1, as velocity 0 would be a note-off. */
export const scaleVelocity = (v: number, f: number): number => (f >= 1 ? v : Math.max(1, Math.min(127, Math.round(v * Math.max(0, f)))))

/** A note an app holds (MidiService.heldNotes): how it was sent, to end / strike it again. */
interface HeldNote {
  note: number
  velocity: number
  channel: number
  skipDeviceId: string | null
  exactChannel?: boolean
  cableWins?: boolean
  onlyTargets?: string[]
  /** sent with sendNoteTo (an app's dedicated output) */
  device?: string
}

/** Key of one app → device cable for setMutedCables(). */
export const cableMuteKey = (source: string, deviceName: string): string => `${source}→${deviceName.toLowerCase().trim()}`

// ── Diagnostics: who sends All Notes Off ─────────────────────────────────────
// Every CC 123 (All Notes Off) / CC 120 (All Sound Off) leaving SY.CORE — on a MIDI port (any
// out.send, also the components' own) or a virtual output (SY.CORE Link) — logs the caller's stack
// in the console, once per burst (250 ms): to find the notes cut that nobody asked for.
// On with localStorage.SY_TRACE = '1' (every app's stop sends some: off by default).
export function traceOn(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem('SY_TRACE') === '1'; } catch { return false; }
}
let _anoBurstAt = 0;
export function traceNotesOff(dest: string, data: ArrayLike<number>): void {
  if (!data || data.length < 2 || (data[0] & 0xf0) !== 0xb0 || (data[1] !== 123 && data[1] !== 120)) return;
  if (!traceOn()) return;
  const now = performance.now();
  if (now - _anoBurstAt < 250) return;
  _anoBurstAt = now;
  console.trace(`[MIDI] All Notes Off → ${dest} ch ${(data[0] & 0x0f) + 1} (CC ${data[1]})`);
}
let _outputSendPatched = false;
function patchOutputSend(): void {
  if (_outputSendPatched || typeof MIDIOutput === 'undefined') return;
  _outputSendPatched = true;
  const send = MIDIOutput.prototype.send;
  MIDIOutput.prototype.send = function (this: MIDIOutput, data: number[] | Uint8Array, ts?: number) {
    traceNotesOff(this.name ?? '?', data);
    outTracker.observe(this.name ?? '?', data);   // MIDI Diagnostics: clocks per port, notes sounding
    return send.call(this, data, ts);
  } as typeof send;
}

export class MidiService {
  // ── Core references ──────────────────────────────────────────────────────
  private midiAccess: MIDIAccess | null = null;
  private routingConfig: RoutingConfig | null = null;
  private globalChannel = 0;
  private splitConfig: SplitConfig | null = null;
  // Note-range filters for hardware/virtual device→device Thru connections
  // (MIDI Flow's "MIDI Controller → Instrument" cables) — keyed by
  // `${sourceDeviceName}→${destDeviceName}`. Kept separate from useMidiStore's
  // inputRouting, which apps use for their own fail-open input gating, so a
  // device→device filter can never accidentally affect app routing.
  private outputRouteFilters: Record<string, InputRouteFilter> = {};

  // Sub-module instances (created in constructor)
  readonly monitor: MidiMonitor;
  readonly transport: MidiTransport;
  readonly latch: SmartLatch;
  readonly router: MidiRouter;

  // ── Listener arrays (kept in the facade because they're the public API) ──
  private onCCListeners: ((cc: number, val: number, chan: number, inputId?: string, timeStamp?: number) => void)[] = [];
  /** timeStamp: when the browser received it (MIDIMessageEvent.timeStamp, performance.now() base) */
  private onNoteListeners: ((type: 'on' | 'off', note: number, velocity: number, chan: number, inputId?: string, timeStamp?: number) => void)[] = [];
  private onPitchBendListeners: ((val: number, chan: number, inputId?: string) => void)[] = [];
  private onStateChangeListeners: ((event: Event) => void)[] = [];
  private globalNoteOnListeners: ((note: number, velocity: number) => void)[] = [];
  private onTransportListeners: ((type: 'start' | 'stop' | 'clock') => void)[] = [];
  private onRawListeners: ((event: MIDIMessageEvent) => void)[] = [];

  // Self-loop detection: an input that keeps receiving what this app just sent
  // (Windows MIDI Services loopback pairs "X (A)"/"X (B)", loopMIDI…) is the
  // far end of one of our own outputs. Its name differs from the output's, so
  // isBlockedLoopbackInput() can't catch it; left open it feeds our own notes
  // and clock back into the Arpeggiator/sequencers/Thru — a feedback storm.
  // A flagged input keeps working for anything played on it: only echoes of our
  // sends (note-offs included) and real-time clock/transport are dropped, since
  // a keyboard with soft-thru can echo too. Inputs registered as an input in
  // MIDI Flow are never flagged.
  private static readonly ECHO_WINDOW_MS = 20;
  private static readonly LOOPBACK_MIN_ECHOES = 8;
  private _echoStats = new Map<string, { echo: number; other: number }>();
  /** Set while following an external clock: outputs that get no clock / transport (see MidiTransport). */
  private syncOutputBlock: ((outputName: string) => boolean) | null = null;
  private _loopbackInputs = new Map<string, string>(); // input id → name (echoes our output)
  private ingressFilter: ((event: MIDIMessageEvent) => boolean) | null = null;
  /** Takes an input over entirely (Rig Controller's Launchpad Rig mode): a message it
   *  returns true for reaches nothing else — raw listeners, MIDI Learn, mappings, Thru. */
  private exclusiveInput: ((event: MIDIMessageEvent) => boolean) | null = null;
  /** Controller profiles (core/midi/controller-profiles.ts): 'consumed' — the Live/Performance
   *  key (or its Learn), before everything; 'drop' — a Live controller in Live mode, after the
   *  exclusive input (a Rig turned on by hand still gets it). */
  private profileGate: ((event: MIDIMessageEvent) => 'consumed' | 'drop' | 'pass') | null = null;
  /** The Monitor entry of the incoming message being handled: its owners are added to it. */
  private ingressEntry: MidiMonitorEntry | null = null;

  /**
   * Who takes the incoming message being handled (called synchronously by the layer that
   * acts on it: an app action, a MIDI Learn parameter, a controller profile…). Shown in the
   * MIDI Monitor; two that act on one message are a conflict. Outside ingress: ignored.
   */
  claimIngress(kind: MidiOwnerKind, label: string): void {
    const e = this.ingressEntry;
    if (!e) return;
    const owners = e.owners ?? (e.owners = []);
    if (!owners.some(o => o.kind === kind && o.label === label)) owners.push({ kind, label });
  }
  // Sources whose note-ons are dropped (the Rig Controller's Mute/Solo on the real apps).
  // Note-offs still go out, so notes already playing end.
  private mutedSources = new Set<MidiSource>();
  // Single cables (app → device, as in MIDI Flow) whose note-ons are dropped: cableMuteKey().
  private mutedCables = new Set<string>();
  // The notes each app holds now (note-on sent or dropped by a Mute, no note-off yet), so a Mute
  // ends the ones sounding and an unmute strikes again the ones still held (a latched / long chord
  // would stay on through a Mute, or stay silent after it until the next chord). source → key → note.
  private heldNotes = new Map<string, Map<string, HeldNote>>();
  // Note-on velocity scales (the Rig Controller's Intensity): per source (whole app)
  // and per cable (cableMuteKey()); 1 = as played.
  private sourceVelocityScale = new Map<string, number>();
  private cableVelocityScale = new Map<string, number>();

  // ── Echo / ingress suppression ───────────────────────────────────────────
  private lastSentMessages = new Map<string, { data: string; time: number }>();
  private globalSentHashes = new Map<string, number>();
  // sendRawToDeviceByName() problems already reported, keyed by device name —
  // it runs per message (every pitch-bend/CC step to a virtual instrument),
  // so warning each time floods the console and stalls the main thread while
  // the device stays missing. Cleared once a send to that device succeeds.
  private _warnedSendIssues = new Set<string>();
  // Device→virtual-instrument Thru notes, so note-offs follow their note-on
  // (see ThruNoteTracker).
  private virtualThruNotes = new ThruNoteTracker();
  private ingressCount = 0;
  private lastIngressReset = Date.now();
  private isThruThrottled = false;

  // ── SysEx ────────────────────────────────────────────────────────────────
  private sysexEnabled = false;

  // ── Virtual output registry ──────────────────────────────────────────────
  private virtualOutputs = new Map<string, (data: number[], at?: number, beat?: number) => void>();
  // SY.CORE Link bridge 1.4+: plays MIDI ports on Live's beat (registrations[name].viaLink).
  private linkPort: { can: () => boolean; send: (port: string, data: number[], at?: number, beat?: number) => boolean; clear: () => void } | null = null;
  /** SY.CORE Link's port player (useLinkStore), or null. */
  setLinkPort(p: MidiService['linkPort']): void {
    // the port's note shift (Octave) applies on the bridge too
    this.linkPort = p ? { ...p, send: (port, data, at, beat) => p.send(port, this.portShift.apply(port, data) as number[], at, beat) } : null;
  }

  /** A pitch shift per output port (lib/port-note-shift.ts), e.g. the MicroFreak Editor's Octave:
   *  every note leaving that port moves by `semitones`; the ones sounding end on their own pitch. */
  private portShift = new PortNoteShift();
  setPortNoteShift(port: string, semitones: number): void {
    this.portShift.set(port, semitones);
    if (semitones) this.wrapShiftedOutputs();
  }
  getPortNoteShift(port: string): number {
    return this.portShift.get(port);
  }
  /** The output ports with a shift send through it (whatever path sends to them). Once wrapped,
   *  a port stays wrapped: a note-off after the shift went back to 0 still finds its pitch. */
  private wrapShiftedOutputs(): void {
    this.midiAccess?.outputs.forEach((out: any) => {
      if (out.__syPortShift || !this.portShift.get(out.name ?? '')) return;
      const send = out.send.bind(out);
      out.send = (data: number[], at?: number) => send(this.portShift.apply(out.name ?? '', data), at);
      out.__syPortShift = true;
    });
  }
  /** Whether this port's messages go through SY.CORE Link now (marked, and Link can play ports). */
  private viaLink(config: { viaLink?: boolean } | undefined): boolean {
    return !!config?.viaLink && !!this.linkPort && this.linkPort.can();
  }
  /** A virtual instrument marked viaLink (e.g. "E-MU X3 MULTI" on MIDIWIN (B)): its port, for SY.CORE Link; else null. */
  private linkPortOfVirtual(virtName: string): string | null {
    const port = this.virtualOutputPorts.get(virtName);
    return port && this.viaLink(this.routingConfig?.registrations[virtName]) ? port : null;
  }
  // Virtual outputs that schedule on their own (registerVirtualOutput opts.timestamped): a check
  // of whether they can right now (SY.CORE Link: only while Live plays), or always.
  private timestampedVirtuals = new Map<string, () => boolean>();
  /** Whether `name` takes a future time itself right now; else a timer here holds the message. */
  private canTimestamp(name: string): boolean {
    const can = this.timestampedVirtuals.get(name);
    return !!can && can();
  }
  // Real hardware port each virtual instrument is bound to (its Output port
  // setting) — tracked separately since the registered sendFn closure is
  // opaque. Used to detect the physical-loop case: an instrument's own bound
  // output port also being the input device that's being Thru-routed to it
  // (common when a keyboard's own Local Control/MIDI Thru echoes its output
  // back into its input) — see routeMessageToVirtualOutputs.
  private virtualOutputPorts = new Map<string, string>();

  // Ports currently mid-reset by the statechange handler below (its own
  // close()+open() cycle, not reconnectInput()), keyed by normalized name —
  // see setupStateChangeHandler's comment for why this guard exists.
  private _resettingInputs = new Set<string>();
  // Last time each port finished a statechange-triggered reset, keyed by
  // normalized name — a short cooldown on top of the in-flight guard, for
  // browsers whose event timing doesn't line up neatly with the in-flight
  // window alone.
  private _lastInputResetAt = new Map<string, number>();

  // ── Periodic device polling ──────────────────────────────────────────────
  // Some Web MIDI implementations (especially on Windows) do not reliably
  // fire onstatechange when a device is connected or disconnected after the
  // initial requestMIDIAccess(). The poll catches those missed transitions by
  // comparing the current port list against a cached snapshot every 2 s.
  private _devicePollTimer: ReturnType<typeof setInterval> | null = null;
  private _lastKnownOutputNames = new Set<string>();
  private _lastKnownInputNames = new Set<string>();

  private _startDevicePoll(): void {
    this._stopDevicePoll();
    // Snapshot the initial list so the first poll is a no-op.
    this._syncLastKnown();
    this._devicePollTimer = setInterval(() => this._checkDeviceChanges(), 2000);
  }

  private _stopDevicePoll(): void {
    if (this._devicePollTimer !== null) {
      clearInterval(this._devicePollTimer);
      this._devicePollTimer = null;
    }
  }

  private _syncLastKnown(): void {
    this._lastKnownOutputNames.clear();
    this._lastKnownInputNames.clear();
    if (this.midiAccess) {
      for (const p of this.midiAccess.outputs.values()) {
        this._lastKnownOutputNames.add(this.normPort(p.name ?? ''));
      }
      for (const p of this.midiAccess.inputs.values()) {
        this._lastKnownInputNames.add(this.normPort(p.name ?? ''));
      }
    }
  }

  private _checkDeviceChanges(): void {
    if (!this.midiAccess) return;
    const currentOutputs = new Set<string>();
    const currentInputs = new Set<string>();
    for (const p of this.midiAccess.outputs.values()) {
      currentOutputs.add(this.normPort(p.name ?? ''));
    }
    for (const p of this.midiAccess.inputs.values()) {
      currentInputs.add(this.normPort(p.name ?? ''));
    }

    const outputsChanged =
      currentOutputs.size !== this._lastKnownOutputNames.size ||
      ![...currentOutputs].every(n => this._lastKnownOutputNames.has(n));
    const inputsChanged =
      currentInputs.size !== this._lastKnownInputNames.size ||
      ![...currentInputs].every(n => this._lastKnownInputNames.has(n));

    if (!outputsChanged && !inputsChanged) return;

    console.log(`[MIDI] Device poll detected change — outputs ${outputsChanged ? 'changed' : 'same'}, inputs ${inputsChanged ? 'changed' : 'same'}`);

    // For any newly appeared input, run the close+open+reattach cycle to
    // clear the stale-port state that otherwise requires a physical replug.
    this._resetNewInputs(currentInputs);

    // Update cached snapshot.
    this._syncLastKnown();

    // Notify store (triggers refreshDevices).
    const fakeEvent = new Event('statechange');
    this.onStateChangeListeners.forEach(l => l(fakeEvent));
  }

  private _resetNewInputs(currentInputs: Set<string>): void {
    if (!this.midiAccess) return;
    for (const input of this.midiAccess.inputs.values()) {
      const key = this.normPort(input.name ?? '');
      if (!currentInputs.has(key)) continue;
      if (this._lastKnownInputNames.has(key)) continue;
      if (this.isBlockedLoopbackInput(input.name ?? '')) continue;
      const lastReset = this._lastInputResetAt.get(key) ?? 0;
      if (this._resettingInputs.has(key) || Date.now() - lastReset < 500) continue;
      this._resettingInputs.add(key);
      console.log(`[MIDI] Poll-resetting new input: ${input.name}`);
      this.detachIngress(input);
      this.attachIngress(input);
      this._resettingInputs.delete(key);
      this._lastInputResetAt.set(key, Date.now());
    }
  }

  // Normalise a MIDI port name for comparison — strips common OS prefixes
  // that differ between platforms/drivers for the same physical port.
  private normPort(s: string): string {
    return s.toLowerCase().replace(/^(1-|2-|midi\s+|usb\s+)/i, '').trim();
  }

  // An input that must stay closed because it's the other end of a loopback
  // cable (LoopBe1, loopMIDI…) a virtual instrument sends into — opening
  // both sides trips the driver's "MIDI Feedback" mute. A matching name
  // alone isn't proof: Windows MIDI Services gives a hardware device's
  // input and output ports the same name, so a virtual instrument bound to
  // e.g. the Worlde's output would otherwise block the Worlde's input from
  // ever being opened at startup (only a replug, via the statechange
  // handler, got it working). A port the user registered as an input in
  // MIDI Flow is a real input, never treated as a loopback.
  private isBlockedLoopbackInput(name: string): boolean {
    const key = this.normPort(name ?? '');
    if (!key) return false;
    const boundToVirtual = Array.from(this.virtualOutputPorts.values())
      .some(p => !!p && this.normPort(p) === key);
    if (!boundToVirtual) return false;
    const regs = this.routingConfig?.registrations ?? {};
    const wiredAsInput = Object.values(regs)
      .some(r => !!r?.inEnabled && this.normPort(r.name ?? '') === key);
    return !wiredAsInput;
  }

  /**
   * `opts.timestamped`: the output takes a future time itself (the SY.CORE Link
   * bridge plays it on Live's beat) — scheduled sends reach it at once with their
   * `at`, instead of being held back by a timer here.
   */
  registerVirtualOutput(name: string, sendFn: (data: number[], at?: number, beat?: number) => void, portName?: string, opts?: { timestamped?: boolean | (() => boolean) }): void {
    this.virtualOutputs.set(name, sendFn);
    if (opts?.timestamped) this.timestampedVirtuals.set(name, typeof opts.timestamped === 'function' ? opts.timestamped : () => true);
    else this.timestampedVirtuals.delete(name);
    if (portName) {
      this.virtualOutputPorts.set(name, portName);
      // Immediately close the input side of this loopback port if it was
      // already opened — prevents LoopBe1-style "MIDI Feedback" detection
      // that triggers when both sides of the same virtual cable are open.
      this._detachInputByPortName(portName);
    } else {
      this.virtualOutputPorts.delete(name);
    }
  }

  private _detachInputByPortName(portName: string): void {
    if (!this.midiAccess) return;
    const target = this.normPort(portName);
    this.midiAccess.inputs.forEach(input => {
      if (this.normPort(input.name) === target && this.isBlockedLoopbackInput(input.name)) {
        this.detachIngress(input);
        input.close();
      }
    });
  }

  // Reopens a specific MIDI input by name, re-attaching the
  // ingress listener. Fixes the stale-connection issue that appears after a
  // page reload where the port shows as "connected" but events stop arriving.
  async reconnectInput(portName: string): Promise<void> {
    if (!this.midiAccess) return;
    const target = this.normPort(portName);
    for (const input of Array.from(this.midiAccess.inputs.values())) {
      if (this.normPort(input.name) !== target) continue;
      if (this.isBlockedLoopbackInput(input.name)) return; // never reopen a loopback output side
      this.detachIngress(input);
      // open() only — same as reScanInputs(): a close()+open() cycle
      // corrupts some USB MIDI drivers (Worlde, etc.) until a replug.
      try { await input.open(); } catch (e) {
        console.warn(`[MIDI] Failed to open input "${input.name}":`, e);
      }
      this.attachIngress(input);
      console.log(`[MIDI] Reconnected input: ${input.name}`);
      break;
    }
  }

  unregisterVirtualOutput(name: string): void {
    this.virtualOutputs.delete(name);
    this.timestampedVirtuals.delete(name);
    this.virtualOutputPorts.delete(name);
  }

  getVirtualOutputNames(): string[] {
    return Array.from(this.virtualOutputs.keys());
  }

  /**
   * Channel-less dispatch targets among registered virtual instruments
   * (Clock/Start/Stop/Continue carry no channel), deduped by bound physical
   * output port. Several virtual instruments can legitimately share one
   * port — e.g. two logical instruments split across MIDI channels over a
   * single LoopBe cable — and sending once per virtual *name* in that case
   * puts duplicate copies of the same message on the same physical wire,
   * which corrupts a receiving device's tempo detection. Sends once per
   * distinct port (or once per instrument that has no bound port at all)
   * as long as at least one instrument sharing it has `configField` enabled.
   */
  private dedupedVirtualTargets(configField: 'clock' | 'transport'): string[] {
    const groups = new Map<string, string[]>();
    this.virtualOutputs.forEach((_fn, name) => {
      const boundPort = this.virtualOutputPorts.get(name);
      const key = boundPort ? this.normPort(boundPort) : `__unbound__:${name}`;
      const group = groups.get(key);
      if (group) group.push(name);
      else groups.set(key, [name]);
    });
    const targets: string[] = [];
    groups.forEach(names => {
      const anyEnabled = names.some(n => {
        const c = this.routingConfig?.registrations[n];
        // A virtual instrument on the external clock source's loopback peer
        // would echo our clock back into the source.
        if (this.syncOutputBlock?.(this.virtualOutputPorts.get(n) ?? n)) return false;
        return c?.outEnabled && c?.[configField];
      });
      if (anyEnabled) targets.push(names[0]);
    });
    return targets;
  }

  /**
   * Who gets SY.CORE's clock / Start-Stop now, by the same rules as the transport (midi-transport.ts):
   * the real outputs with Out + Clock / Transport on (not blocked: the clock source's loopback peer), and
   * the virtual instruments (one per port). `doubled`: a port that gets the clock both as an output and
   * through a virtual instrument on it — twice the tempo. For the clock settings' list.
   */
  syncReceivers(): { name: string; port: string | null; virtual: boolean; clock: boolean; transport: boolean; blocked: boolean; doubled: boolean }[] {
    const regs = this.routingConfig?.registrations ?? {};
    const rows: { name: string; port: string | null; virtual: boolean; clock: boolean; transport: boolean; blocked: boolean; doubled: boolean }[] = [];
    const realClock = new Set<string>();
    this.midiAccess?.outputs.forEach((out: any) => {
      const c = regs[out.name];
      if (!c?.outEnabled) return;
      const blocked = !!this.syncOutputBlock?.(out.name);
      const clock = !!c.clock && !blocked, transport = !!c.transport && !blocked;
      if (clock) realClock.add(this.normPort(out.name));
      rows.push({ name: out.name, port: out.name, virtual: false, clock, transport, blocked, doubled: false });
    });
    const clockV = new Set(this.getVirtualClockTargets()), transportV = new Set(this.getVirtualTransportTargets());
    this.virtualOutputs.forEach((_fn, name) => {
      const c = regs[name];
      if (!c?.outEnabled) return;
      const port = this.virtualOutputPorts.get(name) ?? null;
      const blocked = !!this.syncOutputBlock?.(port ?? name);
      const clock = clockV.has(name), transport = transportV.has(name);
      rows.push({ name, port, virtual: true, clock, transport, blocked, doubled: clock && !!port && realClock.has(this.normPort(port)) });
    });
    for (const r of rows) if (!r.virtual && r.clock && rows.some(v => v.virtual && v.doubled && v.port && this.normPort(v.port) === this.normPort(r.name))) r.doubled = true;
    return rows;
  }

  getVirtualClockTargets(): string[] {
    return this.dedupedVirtualTargets('clock');
  }

  getVirtualTransportTargets(): string[] {
    return this.dedupedVirtualTargets('transport');
  }

  /** Log an outbound raw message to the MIDI monitor (skip Clock to avoid flooding). */
  logOutbound(deviceName: string, data: number[]): void {
    if (data[0] === 0xF8) return;
    const { type: mType, channel: mCh, decoded: mDecoded } = decodeRaw(data);
    this.monitor.append({
      id: ++this._monitorSeq,
      timestamp: Date.now(),
      direction: 'out',
      device: deviceName,
      channel: mCh,
      type: mType,
      data: Array.from(data),
      decoded: `[${deviceName}] ${mDecoded}`,
    });
  }

  /** Send raw bytes to a virtual output by name */
  private sendToVirtualOutput(name: string, data: number[], at?: number, beat?: number): void {
    const fn = this.virtualOutputs.get(name);
    if (!fn) return;
    traceNotesOff(name, data);

    // Log to monitor — skip Clock (0xF8) same as broadcast() does for real
    // outputs, since at 24 ticks/quarter-note this would otherwise blow
    // through the 500-entry ring buffer in a couple of seconds and evict
    // everything else.
    this.logOutbound(name, data);

    fn(data, at, beat);
    // echo matching uses the time it will actually leave
    const deferMs = at != null ? Math.max(0, at - performance.now()) : 0;
    this.globalSentHashes.set(data.join(','), Date.now() + deferMs);
  }

  /**
   * Thru-routes a raw incoming hardware message to registered virtual
   * outputs — the counterpart to MidiRouter.routeMessageToOutputs, which
   * only ever loops MIDIAccess's real outputs and can't reach a virtual
   * instrument at all. Lives here (not in MidiRouter) since virtualOutputs
   * is private to this class. Mirrors broadcast()'s outChannels fanout so a
   * multi-timbral virtual instrument gets duplicated onto every selected
   * channel from hardware input the same way it already does from an app's
   * generated notes.
   */
  private routeMessageToVirtualOutputs(data: Uint8Array, inputName: string, now: number): void {
    if (this.virtualOutputs.size === 0) return;
    const status = data[0];
    const isNote = (status & 0xf0) === 0x90 || (status & 0xf0) === 0x80;
    const isCC = (status & 0xf0) === 0xb0;
    const targetsFromMatrix = inputName ? this.router.matrix.get(inputName) : null;
    const isNoteOn = (status & 0xf0) === 0x90 && data[2] > 0;
    const isNoteOff = (status & 0xf0) === 0x80 || ((status & 0xf0) === 0x90 && data[2] === 0);
    const inChannel = status & 0x0f;

    // A note-off goes straight to every virtual output its note-on reached,
    // on the same channel, bypassing all the gates below.
    const tracked = isNoteOff ? this.virtualThruNotes.take(inputName, inChannel, data[1]) : undefined;
    tracked?.forEach((chs, virtName) => {
      if (!this.virtualOutputs.has(virtName)) return;
      chs.forEach(ch => this.sendToVirtualOutput(virtName, [(status & 0xf0) | ch, data[1], data[2] ?? 0]));
    });

    this.virtualOutputs.forEach((_, virtName) => {
      if (tracked?.has(virtName)) return;
      const outConfig = this.routingConfig?.registrations[virtName];
      if (!outConfig || !outConfig.outEnabled) return;
      if (outConfig.midiThru === false) return;
      if (this.thruClaimed(inputName, virtName, data)) return;

      const isRoutedByMatrix = targetsFromMatrix ? targetsFromMatrix.has(virtName) : false;
      const hasMappings = !!targetsFromMatrix && targetsFromMatrix.size > 0;
      const isRouted = hasMappings ? isRoutedByMatrix : (isRoutedByMatrix || this.router.getBroadcastMode());
      if (!isRouted) return;

      // Don't Thru-routing back to a virtual device that's also used as an
      // input (controller), unless explicitly matrix-routed — prevents MIDI
      // feedback loops.
      if (!isRoutedByMatrix && outConfig.inEnabled) return;

      // Physical-loop guard: if this instrument's own bound Output port is
      // the same device we're currently routing FROM, forwarding here would
      // send straight back out to that same device — many keyboards/synths
      // echo their own output back into their input (Local Control/MIDI
      // Thru), so this closes the loop into a runaway repeat. Matches
      // MidiRouter.routeMessageToOutputs' equivalent same-device guard.
      const boundPort = this.virtualOutputPorts.get(virtName);
      if (boundPort) {
        const normIn  = inputName.toLowerCase().replace(/^(1-|2-|midi\s+|usb\s+)/i, '').trim();
        const normOut = boundPort.toLowerCase().replace(/^(1-|2-|midi\s+|usb\s+)/i, '').trim();
        if (normIn && normOut && normIn === normOut) return;
      }

      if (isNote && !outConfig.notes) return;
      if (isCC && !outConfig.cc) return;
      if (status === 0xF8 && !outConfig.clock) return;
      if ((status === 0xFA || status === 0xFC) && !outConfig.transport) return;

      // Note-range filter — MIDI Flow's per-cable "keyboard split" for
      // device→device connections (Controller → virtual Instrument). Only
      // gates note-ONS: note-offs must always pass through so a note that
      // reached this output via another route can still be silenced.
      // (looked up for every message: the cable's OUT ch remaps all of them, not only note-ons)
      const filter = this.getOutputRouteFilter(inputName, virtName);
      if (isNoteOn && filter) {
        const note = data[1];
        const lo = filter.lowNote ?? 0;
        const hi = filter.highNote ?? 127;
        if (note < lo || note > hi) return;
      }

      // Channel filter — per-cable MIDI channel gate for multi-part
      // instruments. When set, only messages on the listed channels pass
      // through this Thru connection. (Note-offs exempt, same reason.)
      if (isNote && !isNoteOff && filter?.channels && filter.channels.length > 0 && status < 0xF0) {
        const msgChannel = status & 0x0f;
        if (!filter.channels.includes(msgChannel)) return;
      }

      if (status >= 0xF0) {
        // System/realtime messages carry no channel nibble — send as-is.
        this.sendToVirtualOutput(virtName, Array.from(data));
        return;
      }

      // The cable's own OUT ch wins; then outChannels (multi-timbral fanout)
      // over the single outChannel remap, exactly like broadcast()'s
      // app-generated-note path.
      const cableChs = cableOutChannels(filter);
      const channels = cableChs.length > 0
        ? cableChs
        : (outConfig.outChannels && outConfig.outChannels.length > 0)
          ? outConfig.outChannels
          : [outConfig.outChannel !== -1 ? outConfig.outChannel : (status & 0x0f)];

      const virtDevice = { id: virtName, name: virtName };
      const applyLatch = (isNoteOn || isNoteOff) &&
        (!!outConfig.latchEnabled || (this.latch.isActive && outConfig.smartLatch));

      channels.forEach(ch => {
        if (applyLatch) {
          const forward = isNoteOn
            ? this.latch.handleNoteOn(virtDevice, outConfig, data[1], data[2], ch, '', now)
            : this.latch.handleNoteOff(virtDevice, data[1], ch);
          if (!forward) return;
        }
        const newStatus = (status & 0xf0) | (ch % 16);
        const bytes = data.length >= 2 ? [newStatus, ...Array.from(data.slice(1))] : [newStatus];
        this.sendToVirtualOutput(virtName, bytes);
        if (isNoteOn && !applyLatch) this.virtualThruNotes.noteOn(inputName, inChannel, data[1], virtName, ch);
      });
    });
  }

  // ── Public state flags ───────────────────────────────────────────────────
  isSmartLatchActive = false;
  isSequencerPlaying = false;

  // ── Monitor state (delegated to MidiMonitor) ─────────────────────────────
  private _monitorSeq = 0;

  constructor() {
    // The page going away (reload — a dev rebuild reloads the whole page, see the end of this file —,
    // close, navigation) with notes sounding: their note-offs (Worker queue, timers) die with it and the
    // instruments keep the notes (a sampler streaming from disk: voices never freed). Release everything.
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => this.releaseAllOnUnload());
    // Build context objects for sub-modules (inject the facade's state)
    const getMidiAccess = () => this.midiAccess;
    const getRoutingConfig = () => this.routingConfig;
    const getGlobalChannel = () => this.globalChannel;
    const getSequencerPlaying = () => this.isSequencerPlaying;
    const getOutputRouteFilter = (sourceKey: string, destKey: string) => this.getOutputRouteFilter(sourceKey, destKey);
    const onSent = (bytes: string, now: number) => {
      this.globalSentHashes.set(bytes, now);
    };

    const getVirtualClockTargets = () => this.getVirtualClockTargets();
    const getVirtualTransportTargets = () => this.getVirtualTransportTargets();
    const sendToVirtualOutput = (name: string, data: number[]) => this.sendToVirtualOutput(name, data);

    this.monitor = new MidiMonitor();
    const isSyncOutputBlocked = (name: string) => !!this.syncOutputBlock?.(name);
    this.transport = new MidiTransport({ getMidiAccess, getRoutingConfig, getVirtualClockTargets, getVirtualTransportTargets, sendToVirtualOutput, isSyncOutputBlocked });
    this.latch = new SmartLatch({ getMidiAccess, getRoutingConfig, getGlobalChannel, sendToVirtualOutput });
    this.router = new MidiRouter({
      getMidiAccess,
      getRoutingConfig,
      getGlobalChannel,
      getSmartLatch: () => this.latch,
      getSequencerPlaying,
      getOutputRouteFilter,
      onSent,
      isThruClaimed: (from, to, data) => this.thruClaimed(from, to, data),
    });
  }

  // ── Thru claim: an app taking over a device→device Thru cable (the MIDI Looper's Thru) ──
  private thruClaim: ((inputName: string, outputName: string, data: Uint8Array) => boolean) | null = null;
  /**
   * While set, a Thru cable's message the claim returns true for is not forwarded (the claimer plays it
   * itself, e.g. on another channel). Only note-ons and the sustain pedal are asked: note-offs always pass
   * (a note started before the claim must end). null: none.
   */
  setThruClaim(fn: ((inputName: string, outputName: string, data: Uint8Array) => boolean) | null): void {
    this.thruClaim = fn;
  }
  private thruClaimed(from: string, to: string, data: Uint8Array): boolean {
    if (!this.thruClaim) return false;
    const type = data[0] & 0xf0;
    const noteOn = type === 0x90 && data[2] > 0;
    // the pedal, the mod wheel and the pitch bend: the MIDI Looper's Thru plays them on its track's channel
    const ctl = (type === 0xb0 && (data[1] === 64 || data[1] === 1)) || type === 0xe0;
    if (!noteOn && !ctl) return false;
    try { return this.thruClaim(from, to, data); } catch { return false; }
  }
  /**
   * An app that plays a device's keys through (Keyboard Split…): its note-on / pedal from input `inputName`
   * taken over by the Thru claim when one of the app's cables goes to a device the claim holds — the app then
   * skips it (the MIDI Looper's Thru plays it on its track's channel instead of the app's).
   */
  isAppInputClaimed(inputName: string, app: string, data: ArrayLike<number>): boolean {
    if (!this.thruClaim || !inputName) return false;
    const bytes = Uint8Array.from(data as ArrayLike<number>);
    return this.getCableTargets(app).some(to => this.thruClaimed(inputName, to, bytes));
  }
  /** Two output names reach the same port: the same name, or a virtual instrument bound to the other / to the same port. */
  samePort(a: string, b: string): boolean {
    if (!a || !b) return false;
    if (a === b) return true;
    const pa = this.virtualOutputPorts.get(a) ?? a;
    const pb = this.virtualOutputPorts.get(b) ?? b;
    return pa === pb;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PUBLIC API (preserved from original MidiService.ts)
  // ══════════════════════════════════════════════════════════════════════════

  get isReady(): boolean {
    return this.midiAccess !== null;
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────

  private initDone = false;
  async init(): Promise<boolean> {
    // done once — an access already there (enableSysEx() first) still needs the setup below
    if (this.initDone) return true;
    if (!navigator.requestMIDIAccess) {
      console.error('WebMIDI is not supported in this browser.');
      return false;
    }
    try {
      if ((window as any).SY_LOG) (window as any).SY_LOG('[MIDI] Requesting Access...');
      const access = this.midiAccess ?? await navigator.requestMIDIAccess();
      // enableSysEx() may have answered while this waited (e.g. the MicroFreak Editor reopened at
      // load): its access (SysEx allowed) stays — this one would make every SysEx send fail
      if (!this.midiAccess) this.midiAccess = access;
      patchOutputSend();
      if ((window as any).SY_LOG) (window as any).SY_LOG('[MIDI] Access Granted.');
      this.setupStateChangeHandler(); this.wrapShiftedOutputs();
      await this.reScanInputs();
      this._startDevicePoll();
      this.router.load();
      this.router.loadBroadcastMode();
      this.initDone = true;
      return true;
    } catch (e: any) {
      console.error('[MIDI] Critical failure accessing MIDI devices:', e);
      if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Access Failed: ${e.message}`);
      return false;
    }
  }

  // ── Lifecycle cleanup ─────────────────────────────────────────────────────

  dispose(): void {
    this._stopDevicePoll();
  }

  // ── SysEx ────────────────────────────────────────────────────────────────

  /** SysEx allowed on the access in use (MIDIAccess.sysexEnabled: a flag alone can be stale). */
  isSysExEnabled(): boolean { return this.sysexEnabled && (this.midiAccess as any)?.sysexEnabled !== false; }

  async sendSysEx(deviceName: string, hexString: string): Promise<{ ok: boolean; error?: string; sent?: number }> {
    const allBytes = _parseSysExString(hexString);
    if (!allBytes) {
      const msg = 'Invalid SysEx — could not parse string';
      console.warn('[MidiService]', msg);
      return { ok: false, error: msg };
    }
    // Split into individual F0…F7 messages (supports multi-message dumps)
    const messages: number[][] = [];
    let cur: number[] = [];
    for (const b of allBytes) {
      cur.push(b);
      if (b === 0xF7) { if (cur[0] === 0xF0) messages.push(cur); cur = []; }
    }
    if (messages.length === 0) {
      const msg = 'No valid SysEx messages found (must start F0, end F7)';
      console.warn('[MidiService]', msg);
      return { ok: false, error: msg };
    }
    if (!this.isSysExEnabled()) {
      const granted = await this.enableSysEx();
      if (!granted) return { ok: false, error: 'SysEx permission denied by browser' };
    }
    if (!this.midiAccess) return { ok: false, error: 'No MIDI access' };
    const out = Array.from(this.midiAccess.outputs.values()).find((p: any) => p.name === deviceName);
    if (!out) {
      const available = Array.from(this.midiAccess.outputs.values()).map((p: any) => p.name).join(', ') || '(none)';
      console.warn(`[MidiService] SysEx: output "${deviceName}" not found. Available: ${available}`);
      return { ok: false, error: `Output "${deviceName}" not found` };
    }
    let sent = 0;
    for (const msg of messages) {
      try {
        out.send(msg);
        sent++;
        if (messages.length > 1) await new Promise(r => setTimeout(r, 20));
      } catch (e: any) {
        console.error('[MidiService] SysEx send failed:', e?.message ?? e);
        return { ok: false, error: e?.message ?? 'Send failed', sent };
      }
    }
    console.log(`[MidiService] SysEx → "${deviceName}": ${sent} message(s) sent`);
    return { ok: true, sent };
  }

  async enableSysEx(): Promise<boolean> {
    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      this.sysexEnabled = true;
      this.setupStateChangeHandler(); this.wrapShiftedOutputs();
      await this.reScanInputs();
      this.onStateChangeListeners.forEach(l => l(new Event('reinit')));
      if ((window as any).SY_LOG) (window as any).SY_LOG('[MIDI] SysEx access granted.');
      return true;
    } catch (e: any) {
      if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] SysEx access denied: ${e?.message ?? e}`);
      return false;
    }
  }

  disableSysEx(): void {
    this.sysexEnabled = false;
    if ((window as any).SY_LOG) (window as any).SY_LOG('[MIDI] SysEx disabled.');
  }

  // ── Device management ────────────────────────────────────────────────────

  async reScanInputs(): Promise<void> {
    if (!this.midiAccess) return;
    // Ports used as virtual-instrument outputs must never be opened as inputs —
    // loopback drivers (LoopBe1, loopMIDI, etc.) detect the simultaneous
    // open and mute themselves with a "MIDI Feedback" error.
    const inputs = Array.from(this.midiAccess.inputs.values())
      .filter(input => !this.isBlockedLoopbackInput(input.name));
    for (const input of inputs) {
      this.detachIngress(input);
      try {
        // open() alone on an already-open port is a spec no-op, but on
        // Chromium it actually re-establishes the internal stream that
        // goes stale after a page reload — without the destructive
        // close()+open() cycle that corrupts some USB MIDI devices
        // (Worlde, etc.) and requires a physical unplug/replug to fix.
        await input.open();
      } catch (e) {
        console.warn(`[MIDI] Failed to open input "${input.name}" on startup:`, e);
      }
      this.detachIngress(input);
      this.attachIngress(input);
    }
    console.log(`[MIDI] Attached to ${inputs.length} inputs: ${inputs.map(i => i.name).join(', ')}`);
  }

  getOutputs(): MIDIOutput[] {
    if (!this.midiAccess) return [];
    return Array.from(this.midiAccess.outputs.values());
  }

  getInputs(): MIDIInput[] {
    if (!this.midiAccess) return [];
    return Array.from(this.midiAccess.inputs.values());
  }

  // ── Config ───────────────────────────────────────────────────────────────

  setRoutingConfig(config: RoutingConfig): void {
    this.routingConfig = config;
  }

  /** Release all notes held by per-device latch for a specific device (called when latch is disabled). */
  clearLatchForDevice(deviceName: string): void {
    // Virtual instrument path — key in latchedNotesByOutput is the virtName
    if (this.virtualOutputs.has(deviceName)) {
      const notes = this.latch.getLatchedNotes(deviceName);
      if (!notes.length) { this.latch.clearNotesByKey(deviceName); return; }
      const channels = new Set<number>();
      notes.forEach(n => {
        const ch = n.channel; // the channel it went out on (the latch keeps the output channel)
        channels.add(ch);
        this.sendToVirtualOutput(deviceName, [0x80 | (ch & 0x0f), n.note, 0]);
      });
      channels.forEach(ch => {
        const s = ch % 16;
        this.sendToVirtualOutput(deviceName, [0xb0 + s, 123, 0]);
        this.sendToVirtualOutput(deviceName, [0xb0 + s, 64, 0]);
      });
      this.latch.clearNotesByKey(deviceName);
      return;
    }
    // Hardware path — key in latchedNotesByOutput is the Web MIDI port ID
    if (!this.midiAccess) return;
    for (const out of Array.from(this.midiAccess.outputs.values())) {
      if (out.name === deviceName) {
        this.latch.clearLatchedNotes(out.id);
        return;
      }
    }
  }

  setOutputRouteFilters(filters: Record<string, InputRouteFilter>): void {
    this.outputRouteFilters = filters;
  }

  private getOutputRouteFilter(sourceKey: string, destKey: string): InputRouteFilter | undefined {
    return this.outputRouteFilters[`${sourceKey}→${destKey}`];
  }

  setGlobalChannel(channel: number): void {
    this.globalChannel = channel;
  }

  // ── External clock source port (P1/P3) ──────────────────────────────────
  /** Inputs whose messages never go through Thru (the clock source port, e.g. "SYC CTRL B"). */
  private thruBlockedInput: ((inputName: string) => boolean) | null = null;
  /** Consumes control messages (the Control Map): true = handled, no Thru, no app listener. */
  private controlConsumer: ((data: ArrayLike<number>, inputName: string) => boolean) | null = null;

  setThruBlockedInput(fn: ((inputName: string) => boolean) | null): void {
    this.thruBlockedInput = fn;
  }

  setControlConsumer(fn: ((data: ArrayLike<number>, inputName: string) => boolean) | null): void {
    this.controlConsumer = fn;
  }

  setExclusiveInput(fn: ((event: MIDIMessageEvent) => boolean) | null): void {
    this.exclusiveInput = fn;
  }

  setProfileGate(fn: ((event: MIDIMessageEvent) => 'consumed' | 'drop' | 'pass') | null): void {
    this.profileGate = fn;
  }

  /** The Rig's Transpose per source (lib/note-transpose.ts): its notes go out moved by `semitones`
   *  from now; the ones sounding end on their own pitch. */
  private noteTranspose = new NoteTransposer();
  setSourceTranspose(source: MidiSource | string, semitones: number): void {
    this.noteTranspose.set(source, semitones);
  }
  getSourceTranspose(source: MidiSource | string): number {
    return this.noteTranspose.get(source);
  }

  /** Drop the note-ons of these sources (empty: none). A source muted now: its notes sounding end;
   *  unmuted: the notes it still holds sound again (the lane back in time, not at its next note). */
  setMutedSources(sources: Iterable<MidiSource>): void {
    const was = this.mutedSources;
    this.mutedSources = new Set(sources);
    for (const src of this.mutedSources) if (!was.has(src)) this.releaseHeld(src);
    for (const src of was) if (!this.mutedSources.has(src)) this.restrikeHeld(src);
  }

  private holdNote(source: string, h: HeldNote): void {
    if (source === MidiSource.KEYBOARD) return;
    let m = this.heldNotes.get(source);
    if (!m) this.heldNotes.set(source, (m = new Map()));
    m.set(`${h.channel}:${h.note}:${h.device ?? ''}`, h);
  }

  private unholdNote(source: string, note: number, channel: number, device?: string): void {
    this.heldNotes.get(source)?.delete(`${channel}:${note}:${device ?? ''}`);
  }

  /** The held notes of `source` off now (all its cables, or only `device`'s cable). */
  private releaseHeld(source: string, device?: string): void {
    for (const h of this.heldNotes.get(source)?.values() ?? []) {
      if (h.device) { if (!device) this.sendNoteTo(h.device, 'noteoff', h.note, 0, h.channel, source as MidiSource, undefined, { exactChannel: true }, true); continue; }
      const opts = this.restrikeOpts(h, device);
      if (opts) this.broadcast('noteoff', { note: h.note, velocity: 0 }, h.channel, source as MidiSource, h.skipDeviceId, undefined, opts);
    }
  }

  /** The held notes of `source` on again now (all its cables, or only `device`'s cable). */
  private restrikeHeld(source: string, device?: string): void {
    for (const h of [...(this.heldNotes.get(source)?.values() ?? [])]) {
      if (h.device) { if (!device) this.sendNoteTo(h.device, 'noteon', h.note, h.velocity, h.channel, source as MidiSource, undefined, undefined, true); continue; }
      const opts = this.restrikeOpts(h, device);
      if (!opts) continue;
      if (this.mutedSources.has(source as MidiSource)) continue;
      const vf = this.sourceVelocityScale.get(source);
      const velocity = vf !== undefined ? scaleVelocity(h.velocity, vf) : h.velocity;
      this.broadcast('noteon', { note: h.note, velocity }, h.channel, source as MidiSource, h.skipDeviceId, undefined, opts);
    }
  }

  /** A held note's send options for a release / restrike now (no schedule); null: not on `device`'s cable. */
  private restrikeOpts(h: HeldNote, device?: string): BroadcastOptions | null {
    const opts: BroadcastOptions = {};
    if (h.exactChannel) opts.exactChannel = true;
    if (h.cableWins) opts.cableWins = true;
    if (device) {
      const d = device.toLowerCase().trim();
      if (h.onlyTargets && !h.onlyTargets.some(n => n.toLowerCase().trim() === d)) return null;
      opts.onlyTargets = [device];
    } else if (h.onlyTargets) opts.onlyTargets = h.onlyTargets;
    return opts;
  }

  isSourceMuted(source: MidiSource): boolean {
    return this.mutedSources.has(source);
  }

  /** Drop the note-ons of these cables only (keys from cableMuteKey(); empty: none). */
  setMutedCables(keys: Iterable<string>): void {
    const was = this.mutedCables;
    this.mutedCables = new Set(keys);
    // a cable muted now: the notes its app holds end on that device; unmuted: they sound there again
    const each = (key: string, fn: (src: string, dev: string) => void) => {
      const i = key.indexOf('→');
      if (i > 0) fn(key.slice(0, i), key.slice(i + 1));
    };
    for (const k of this.mutedCables) if (!was.has(k)) each(k, (src, dev) => this.releaseHeld(src, dev));
    for (const k of was) if (!this.mutedCables.has(k)) each(k, (src, dev) => this.restrikeHeld(src, dev));
  }

  isCableMuted(source: MidiSource | string, deviceName: string): boolean {
    return this.mutedCables.size > 0 && this.mutedCables.has(cableMuteKey(source, deviceName));
  }

  /** Note-on velocity scales: per source and per cable key (cableMuteKey()); factors 0–1, missing = 1. */
  setVelocityScales(sources: Record<string, number>, cables: Record<string, number> = {}): void {
    this.sourceVelocityScale = new Map(Object.entries(sources).filter(([, f]) => f < 1));
    this.cableVelocityScale = new Map(Object.entries(cables).filter(([, f]) => f < 1));
  }

  /** The velocity a note-on of `source` goes out with to `deviceName`. */
  private cableVelocity(source: string, deviceName: string, v: number): number {
    if (!this.cableVelocityScale.size) return v;
    const f = this.cableVelocityScale.get(cableMuteKey(source, deviceName));
    return f === undefined ? v : scaleVelocity(v, f);
  }

  /** The channels an app's message on `channel` (0-based) reaches on a cabled device, after the
   *  cable / device OUT remaps and the cable's channel filter (as broadcast sends to a real port). */
  appChannelsOn(source: MidiSource | string, deviceName: string, channel: number, exactChannel = false, cableWins = false): number[] {
    const config = this.routingConfig?.registrations[deviceName];
    const filter = this.getOutputRouteFilter(source as string, deviceName);
    const chs = outChannelsFor(config, filter, channel, exactChannel, cableWins).map(c => c & 0x0f);
    if (exactChannel || !filter?.channels?.length) return chs;
    return chs.filter(c => filter.channels!.includes(c));
  }

  /** The devices an app is cabled to in MIDI Flow (routing matrix targets). */
  getCableTargets(source: MidiSource | string): string[] {
    return Array.from(this.router.matrix.get(source as string) ?? []);
  }

  setIngressFilter(fn: ((event: MIDIMessageEvent) => boolean) | null): void {
    this.ingressFilter = fn;
  }

  // Controls the app consumes (e.g. a Virtual Device dial learned with MIDI Learn): such a CC or
  // note still reaches the CC/note listeners, but Thru doesn't forward it — otherwise it would also
  // reach the device through the controller's MIDI Flow cable, on every channel of that cable.
  private thruExclude: ((deviceName: string, channel: number, kind: 'cc' | 'note', number: number) => boolean) | null = null;

  setThruExclude(fn: ((deviceName: string, channel: number, kind: 'cc' | 'note', number: number) => boolean) | null): void {
    this.thruExclude = fn;
  }

  /** A control the app consumes (MIDI Learn): apps forwarding what a controller plays (Keyboard Split) skip it too. */
  isThruExcluded(deviceName: string, channel: number, kind: 'cc' | 'note', number: number): boolean {
    return !!this.thruExclude?.(deviceName, channel, kind, number);
  }

  // ── Smart Latch (delegates to sub-module) ────────────────────────────────

  setSmartLatchConfig(maxNotes: number, replace: boolean, fadeTime = 0): void {
    this.latch.setConfig(maxNotes, replace, fadeTime);
  }

  async setSmartLatchActive(active: boolean): Promise<void> {
    this.isSmartLatchActive = active;
    await this.latch.setActive(active);
  }

  // ── Split config ─────────────────────────────────────────────────────────

  setSplitConfig(config: SplitConfig | null): void {
    this.splitConfig = config;
    if ((window as any).SY_LOG) (window as any).SY_LOG(
      config?.enabled
        ? `[MIDI] Keyboard Split ON at note ${config.splitNote} (${config.lowDevice} / ${config.highDevice})`
        : '[MIDI] Keyboard Split OFF'
    );
  }

  // ── Routing matrix (delegates to sub-module) ─────────────────────────────

  setRouting(source: string, outputNames: string[]): void {
    this.router.setRouting(source, outputNames);
  }

  toggleRouting(source: string, outputName: string): void {
    this.router.toggleRouting(source, outputName);
  }

  getRouting(source: string): string[] {
    return this.router.getRouting(source);
  }

  setBroadcastMode(enabled: boolean): void {
    this.router.setBroadcastMode(enabled);
  }

  getBroadcastMode(): boolean {
    return this.router.getBroadcastMode();
  }

  toggleBroadcastMode(): void {
    this.router.toggleBroadcastMode();
  }

  // ── Listener registration (kept in facade) ───────────────────────────────

  /** Names of inputs detected as loopbacks of our own outputs (diagnostics). */
  getLoopbackInputNames(): string[] {
    return Array.from(this._loopbackInputs.values());
  }

  // ── Worker-timed delivery (BroadcastOptions.workerTimedVirtual) ───────────
  private timedQueue: { at: number; fn: () => void; tag?: string; dest?: string }[] = [];
  /** Last flush while the queue was busy (0 = idle): the gap to the next one is main-thread time. */
  private lastBusyFlushAt = 0;
  private stopTimedTicker: (() => void) | null = null;
  private timedIdleSince = 0;

  /** Run `fn` at `at` (performance.now() ms), on a Worker timer (~2–4 ms resolution). */
  scheduleOnWorker(at: number, fn: () => void, tag?: string, dest?: string): void {
    const q = this.timedQueue;
    let i = q.length;
    while (i > 0 && q[i - 1].at > at) i--;   // keep sorted; messages mostly arrive in order
    q.splice(i, 0, { at, fn, tag, dest });
    if (!this.stopTimedTicker) this.stopTimedTicker = createWorkerTicker(() => this.flushTimed(), 2);
  }

  /** Drop the queued workerTimed sends with this tag (not yet sent). */
  cancelWorkerTimed(tag: string): void {
    this.timedQueue = this.timedQueue.filter(item => item.tag !== tag);
  }

  private flushTimed(): void {
    const now = performance.now();
    const q = this.timedQueue;
    if (this.lastBusyFlushAt) countFlushGap(now - this.lastBusyFlushAt);
    while (q.length > 0 && q[0].at <= now + 1) {
      const item = q.shift()!;
      countSendDelay(now - item.at);
      const t0 = performance.now();
      try { item.fn(); } catch (e) { console.warn('[MIDI] timed send failed', e); }
      countSendCost(item.dest ?? '?', performance.now() - t0);
    }
    this.lastBusyFlushAt = q.length > 0 ? performance.now() : 0;
    if (q.length > 0) { this.timedIdleSince = 0; return; }
    // Stop the Worker after 2 s with nothing queued.
    if (!this.timedIdleSince) this.timedIdleSince = now;
    else if (now - this.timedIdleSince > 2000) {
      this.stopTimedTicker?.();
      this.stopTimedTicker = null;
      this.timedIdleSince = 0;
    }
  }

  setSyncOutputBlock(fn: ((outputName: string) => boolean) | null): void {
    this.syncOutputBlock = fn;
  }

  /** Following an external clock: stop our own clock and forward the source's (see MidiTransport). */
  setFollowingExternalClock(on: boolean): void {
    this.transport.setFollowingExternal(on);
  }

  forwardExternalRealTime(data: ArrayLike<number>): void {
    this.transport.forwardRealTime(data);
  }

  addRawListener(callback: (event: MIDIMessageEvent) => void): () => void {
    this.onRawListeners.push(callback);
    return () => { this.onRawListeners = this.onRawListeners.filter(l => l !== callback); };
  }

  addGlobalNoteOnListener(callback: (note: number, velocity: number) => void): () => void {
    this.globalNoteOnListeners.push(callback);
    return () => { this.globalNoteOnListeners = this.globalNoteOnListeners.filter(l => l !== callback); };
  }

  addCCListener(callback: (cc: number, val: number, chan: number, inputId?: string, timeStamp?: number) => void): () => void {
    this.onCCListeners.push(callback);
    return () => { this.onCCListeners = this.onCCListeners.filter(l => l !== callback); };
  }

  addNoteListener(callback: (type: 'on' | 'off', note: number, velocity: number, chan: number, inputId?: string, timeStamp?: number) => void): () => void {
    this.onNoteListeners.push(callback);
    return () => { this.onNoteListeners = this.onNoteListeners.filter(l => l !== callback); };
  }

  addPitchBendListener(callback: (val: number, chan: number, inputId?: string) => void): () => void {
    this.onPitchBendListeners.push(callback);
    return () => { this.onPitchBendListeners = this.onPitchBendListeners.filter(l => l !== callback); };
  }

  addStateChangeListener(callback: (event: Event) => void): () => void {
    this.onStateChangeListeners.push(callback);
    return () => { this.onStateChangeListeners = this.onStateChangeListeners.filter(l => l !== callback); };
  }

  addTransportListener(callback: (type: 'start' | 'stop' | 'clock') => void): () => void {
    this.onTransportListeners.push(callback);
    return () => { this.onTransportListeners = this.onTransportListeners.filter(l => l !== callback); };
  }

  // ── Monitor API (delegates to sub-module) ───────────────────────────────

  addMonitorListener(cb: (entry: MidiMonitorEntry) => void): () => void {
    return this.monitor.addListener(cb);
  }

  getMonitorBuffer(): MidiMonitorEntry[] {
    return this.monitor.getBuffer();
  }

  clearMonitorBuffer(): void {
    this.monitor.clear();
  }

  // ── Incoming clock BPM API (delegates to sub-module) ─────────────────────

  /** Whether the outgoing MIDI clock is currently running (diagnostics). */
  get isClockRunning(): boolean {
    return this.transport.isPlayingClock;
  }

  addClockBpmListener(cb: (bpm: number) => void): () => void {
    return this.transport.addClockBpmListener(cb);
  }

  getIncomingBpm(): number {
    return this.transport.getIncomingBpm();
  }

  // ── High-level message send ──────────────────────────────────────────────

  sendCC(cc: number, value: number, channel = 0, source: MidiSource = MidiSource.UI, skipDeviceId: string | null = null, opts?: BroadcastOptions): void {
    this.broadcast('cc', { cc, value }, channel, source, skipDeviceId, undefined, opts);
  }

  sendProgramChange(program: number, channel = 0, source: MidiSource = MidiSource.UI): void {
    this.broadcast('pc', { program }, channel, source);
  }

  /**
   * `at` (optional): when the note should sound, in performance.now() ms. Real MIDI
   * outputs get a timestamped send (scheduled by the browser, immune to main-thread
   * stalls); virtual outputs and latched outputs, which can't take a timestamp, are
   * delivered by a timer at that time.
   */
  sendNoteOn(note: number, velocity = 100, channel = 0, source: MidiSource = MidiSource.UI, skipDeviceId: string | null = null, at?: number, opts?: BroadcastOptions): void {
    if (velocity <= 0) { this.sendNoteOff(note, 0, channel, source, skipDeviceId, at, opts); return; }
    const tr = this.noteTranspose.on(source, channel, note);
    if (tr.endFirst !== null) this.sendNoteOffRaw(tr.endFirst, 0, channel, source, skipDeviceId, at, opts);
    note = tr.note;
    if (velocity > 0) this.holdNote(source, { note, velocity, channel, skipDeviceId, exactChannel: opts?.exactChannel, cableWins: opts?.cableWins, onlyTargets: opts?.onlyTargets });
    else this.unholdNote(source, note, channel); // a note-on at 0 is a note-off
    if (this.mutedSources.size && this.mutedSources.has(source)) return;
    const vf = this.sourceVelocityScale.get(source);
    if (vf !== undefined) velocity = scaleVelocity(velocity, vf);
    if (source === MidiSource.KEYBOARD && this.splitConfig?.enabled) {
      this.sendNoteSplit('noteon', note, velocity, channel);
      return;
    }
    this.broadcast('noteon', { note, velocity }, channel, source, skipDeviceId, at, opts);
  }

  sendNoteOff(note: number, velocity = 0, channel = 0, source: MidiSource = MidiSource.UI, skipDeviceId: string | null = null, at?: number, opts?: BroadcastOptions): void {
    this.sendNoteOffRaw(this.noteTranspose.off(source, channel, note), velocity, channel, source, skipDeviceId, at, opts);
  }

  /** A note-off on this exact pitch (no transpose lookup). */
  private sendNoteOffRaw(note: number, velocity = 0, channel = 0, source: MidiSource = MidiSource.UI, skipDeviceId: string | null = null, at?: number, opts?: BroadcastOptions): void {
    this.unholdNote(source, note, channel);
    if (source === MidiSource.KEYBOARD && this.splitConfig?.enabled) {
      this.sendNoteSplit('noteoff', note, velocity, channel);
      return;
    }
    this.broadcast('noteoff', { note, velocity }, channel, source, skipDeviceId, at, opts);
  }

  sendPitchBend(value: number, channel = 0, source: MidiSource = MidiSource.UI, skipDeviceId: string | null = null, opts?: BroadcastOptions): void {
    const lsb = value & 0x7F;
    const msb = (value >> 7) & 0x7F;
    this.broadcast('pitchbend', { lsb, msb }, channel, source, skipDeviceId, undefined, opts);
  }

  /**
   * A note to ONE device by name (a real port or a virtual instrument), on exactly `channel`
   * (0–15), outside the MIDI Flow cables: an app's own dedicated output, e.g. the Chord Prog's
   * Bass (lowest note of each chord → its device/channel). Muted sources and velocity scale
   * apply as in broadcast; `at` / workerTimed schedule it the same way. False: no such device.
   */
  sendNoteTo(deviceName: string, type: 'noteon' | 'noteoff', note: number, velocity: number, channel: number,
    source: MidiSource = MidiSource.UI, at?: number, opts?: BroadcastOptions, rawPitch = false): boolean {
    if (!deviceName) return false;
    // the Rig's Transpose (rawPitch: a note-off already on its sent pitch)
    if (!rawPitch && type === 'noteon' && velocity > 0) {
      const tr = this.noteTranspose.on(source, channel, note, deviceName);
      if (tr.endFirst !== null) this.sendNoteTo(deviceName, 'noteoff', tr.endFirst, 0, channel, source, at, opts, true);
      note = tr.note;
    } else if (!rawPitch) note = this.noteTranspose.off(source, channel, note, deviceName);
    if (type === 'noteon' && velocity > 0) this.holdNote(source, { note, velocity, channel, skipDeviceId: null, device: deviceName });
    else this.unholdNote(source, note, channel, deviceName);
    if (type === 'noteon' && this.mutedSources.has(source)) return true;
    const vf = this.sourceVelocityScale.get(source);
    if (type === 'noteon' && vf !== undefined) velocity = scaleVelocity(velocity, vf);
    const msg = [noteStatusByte(type, channel & 0x0f), note & 0x7f, velocity & 0x7f];
    const want = deviceName.toLowerCase().trim();
    const outs = this.midiAccess
      ? Array.from(this.midiAccess.outputs.values()).filter(o => (o.name ?? '').toLowerCase().trim() === want)
      : [];
    const virt = this.virtualOutputs.has(deviceName) ? deviceName : null;
    if (!outs.length && !virt) return false;
    const deferMs = at != null ? at - performance.now() : 0;
    const scheduled = deferMs > 1;
    for (const out of outs) {
      // MIDI Flow "via SY.CORE Link": the bridge plays it on Live's beat (now if not scheduled)
      if (this.viaLink(this.routingConfig?.registrations[out.name ?? ''])) {
        this.logOutbound(out.name ?? deviceName, msg);
        this.linkPort!.send(out.name ?? deviceName, msg, scheduled ? at : undefined, opts?.beat);
        continue;
      }
      const deliver = () => { this.globalSentHashes.set(msg.join(','), Date.now()); out.send(msg); };
      if (!scheduled) { this.logOutbound(out.name ?? deviceName, msg); deliver(); }
      else if (opts?.workerTimed) this.scheduleOnWorker(at!, () => { this.logOutbound(out.name ?? deviceName, msg); deliver(); }, opts.workerTag, out.name ?? deviceName);
      else { this.logOutbound(out.name ?? deviceName, msg); this.globalSentHashes.set(msg.join(','), Date.now() + deferMs); out.send(msg, at); }
    }
    if (virt) {
      const deliver = () => this.sendToVirtualOutput(virt, msg);
      const linkPortName = this.linkPortOfVirtual(virt);
      if (linkPortName) { this.logOutbound(virt, msg); this.linkPort!.send(linkPortName, msg, scheduled ? at : undefined, opts?.beat); }
      else if (scheduled && this.canTimestamp(virt)) this.sendToVirtualOutput(virt, msg, at, opts?.beat);
      else if (scheduled && opts?.workerTimed) this.scheduleOnWorker(at!, deliver, opts.workerTag, virt);
      else if (scheduled) setTimeout(deliver, deferMs);
      else deliver();
    }
    return true;
  }

  /**
   * A CC straight to one device by name (the Sequencer's P1–P8 → Targets), on `channel` (0–15) as is: its
   * output port(s) of that name (via SY.CORE Link when MIDI Flow says so), else the virtual output / instrument
   * of that name — as sendNoteTo resolves it. Not sendRawToDeviceByName: that one first follows the routing
   * matrix of the name as a *source* (the device's own Thru cables), so the CC went to the Thru targets.
   * false: no output of that name.
   */
  sendCCTo(deviceName: string, cc: number, value: number, channel: number, at?: number): boolean {
    if (!deviceName) return false;
    return this.sendMsgTo(deviceName, [0xB0 | (channel & 0x0f), cc & 0x7f, value & 0x7f], at);
  }
  /** A pitch bend (0–16383, 8192 = centre) straight to one device by name, on `channel` — as sendCCTo. */
  sendPitchBendTo(deviceName: string, value: number, channel: number, at?: number): boolean {
    if (!deviceName) return false;
    const v = Math.max(0, Math.min(16383, value | 0));
    return this.sendMsgTo(deviceName, [0xE0 | (channel & 0x0f), v & 0x7f, (v >> 7) & 0x7f], at);
  }
  private sendMsgTo(deviceName: string, msg: number[], at?: number): boolean {
    const want = deviceName.toLowerCase().trim();
    const outs = this.midiAccess
      ? Array.from(this.midiAccess.outputs.values()).filter(o => (o.name ?? '').toLowerCase().trim() === want)
      : [];
    const virt = this.virtualOutputs.has(deviceName) ? deviceName
      : Array.from(this.virtualOutputs.keys()).find(n => n.toLowerCase().trim() === want) ?? null;
    if (!outs.length && !virt) return false;
    const scheduled = at != null && at - performance.now() > 1;
    for (const out of outs) {
      const name = out.name ?? deviceName;
      this.logOutbound(name, msg);
      if (this.viaLink(this.routingConfig?.registrations[name])) { this.linkPort!.send(name, msg); continue; }
      this.globalSentHashes.set(msg.join(','), Date.now());
      try { if (scheduled) out.send(msg, at); else out.send(msg); } catch {}
    }
    if (virt) {
      const linkPortName = this.linkPortOfVirtual(virt);
      if (linkPortName) { this.logOutbound(virt, msg); this.linkPort!.send(linkPortName, msg, scheduled ? at : undefined); }
      else if (scheduled && this.canTimestamp(virt)) this.sendToVirtualOutput(virt, msg, at);
      else if (scheduled) this.scheduleOnWorker(at!, () => this.sendToVirtualOutput(virt, msg), undefined, virt);
      else this.sendToVirtualOutput(virt, msg);
    }
    return true;
  }

  /** A device→device Thru cable in MIDI Flow from `from` (an input) to `to` (an output). */
  isThruRouted(from: string, to: string): boolean {
    return !!from && !!to && !!this.router.matrix.get(from)?.has(to);
  }

  sendRawNote(outputId: string | null, type: 'noteon' | 'noteoff', note: number, velocity: number, channel: number): void {
    if (!this.midiAccess) return;
    const status = noteStatusByte(type, channel);
    const msg = [status, note & 0x7F, velocity & 0x7F];
    const targets = outputId
      ? [this.midiAccess.outputs.get(outputId)].filter(Boolean) as MIDIOutput[]
      : Array.from(this.midiAccess.outputs.values());
    targets.forEach(out => { try { out.send(msg); } catch {} });
  }

  sendRawCC(portName: string, cc: number, value: number, channel = 0): void {
    const status = 0xB0 | (channel & 0xF);
    const msg = [status, cc & 0x7F, value & 0x7F];
    // Try real MIDI output
    if (this.midiAccess) {
      this.midiAccess.outputs.forEach((out: any) => {
        if (out.name === portName) {
          try { out.send(msg); } catch {}
        }
      });
    }
    // Try virtual output
    this.sendToVirtualOutput(portName, msg);
  }

  allNotesOff(channel = 0): void {
    this.broadcast('allnotesoff', {}, channel, MidiSource.UI);
    this.sendCC(120, 0, channel, MidiSource.UI);
    this.sendCC(64, 0, channel, MidiSource.UI);
  }

  panic(): void {
    this.heldNotes.clear(); // nothing held after a Panic: an unmute strikes nothing again
    console.log('[MIDI] PANIC! Sending All Notes Off to all devices and channels.');
    // SY.CORE Link: drop what is pending there (Live's track and the ports) and end what sounds
    try { this.linkPort?.clear(); } catch {}
    // who called it (a stop, a learned control, the Rig's hold…): the stack in the console
    console.trace('[MIDI] PANIC caller');
    this.router.clearThruNotes();
    this.virtualThruNotes.clear();
    const panicMsg = (ch: number) => [0xb0 + ch, 123, 0];
    const resetMsg = (ch: number) => [0xb0 + ch, 120, 0];
    const sustainMsg = (ch: number) => [0xb0 + ch, 64, 0];

    if (this.midiAccess) {
      Array.from(this.midiAccess.outputs.values()).forEach((out: any) => {
        for (let ch = 0; ch < 16; ch++) {
          try {
            out.send(panicMsg(ch));
            out.send(resetMsg(ch));
            out.send(sustainMsg(ch));
          } catch {}
        }
      });
    }

    // Also panic virtual outputs
    this.virtualOutputs.forEach((_, virtName) => {
      for (let ch = 0; ch < 16; ch++) {
        this.sendToVirtualOutput(virtName, panicMsg(ch));
        this.sendToVirtualOutput(virtName, resetMsg(ch));
        this.sendToVirtualOutput(virtName, sustainMsg(ch));
      }
    });
  }

  /**
   * The page unloading: what is queued with a future timestamp is dropped (a note-on would sound after
   * the release), then All Notes Off + All Sound Off + Sustain off on every channel of every output.
   */
  releaseAllOnUnload(): void {
    try { this.linkPort?.clear(); } catch {} // SY.CORE Link: drop what is pending there first
    if (this.midiAccess) {
      Array.from(this.midiAccess.outputs.values()).forEach((out: any) => {
        try { out.clear?.(); } catch {}
        for (let ch = 0; ch < 16; ch++) {
          try { out.send([0xb0 + ch, 123, 0]); out.send([0xb0 + ch, 120, 0]); out.send([0xb0 + ch, 64, 0]); } catch {}
        }
      });
    }
    this.virtualOutputs.forEach((_, virtName) => {
      for (let ch = 0; ch < 16; ch++) {
        try {
          this.sendToVirtualOutput(virtName, [0xb0 + ch, 123, 0])
          this.sendToVirtualOutput(virtName, [0xb0 + ch, 120, 0])
          this.sendToVirtualOutput(virtName, [0xb0 + ch, 64, 0])
        } catch {}
      }
    });
  }

  sendRawToDevice(deviceId: string, data: number[]): void {
    const out = this.midiAccess?.outputs.get(deviceId);
    if (out) {
      try { out.send(data); } catch {}
    }
  }

  /**
   * Silences one channel on a named output (real or virtual) — used when a
   * channel is dropped from a multi-timbral instrument's outChannels list,
   * so any note still sounding there doesn't get orphaned (we'd otherwise
   * never talk to that channel again — the routing fanout recomputes
   * target channels from the *current* outChannels on every send, so a
   * later Note Off for a note that started before the channel was removed
   * never reaches it either).
   *
   * Sends literal Note Off for every note 0-127 in addition to the CC-based
   * All Notes Off/Reset/Sustain Off, since many MIDI-to-CV/Gate interfaces
   * (Eurorack-style hardware in particular) only respond to explicit
   * Note On/Off pairs and silently ignore channel-mode CCs like CC123.
   */
  resetChannel(outputName: string, channel: number): void {
    const ch = channel % 16;
    for (let note = 0; note < 128; note++) {
      this.sendRawToDeviceByName(outputName, [0x80 + ch, note, 0]);
    }
    [[0xb0 + ch, 123, 0], [0xb0 + ch, 120, 0], [0xb0 + ch, 64, 0]].forEach(msg => {
      this.sendRawToDeviceByName(outputName, msg);
    });
  }

  private _warnSendIssueOnce(key: string, warn: () => void): void {
    if (this._warnedSendIssues.has(key)) return;
    this._warnedSendIssues.add(key);
    warn();
  }

  private _clearSendIssues(deviceName: string): void {
    if (this._warnedSendIssues.size === 0) return;
    for (const key of this._warnedSendIssues) {
      if (key === deviceName || key.startsWith(`${deviceName}→`)) this._warnedSendIssues.delete(key);
    }
  }

  /** `at` (performance.now() ms, optional): a timestamped send — the browser puts it out then. */
  sendRawToDeviceByName(deviceName: string, data: number[], at?: number): void {
    if (!this.midiAccess) {
      this.sendToVirtualOutput(deviceName, data, at);
      return;
    }

    // 1. Check the routing matrix: the device may be mapped to an output
    //    port whose name differs from the registration name (e.g. a device
    //    named "BassStation" routed to output "AG06/AG03-1").  If routing
    //    exists, send to every routed port.
    const routedPorts = this.router.getRouting(deviceName);
    if (routedPorts.length > 0) {
      let sent = false;
      for (const portName of routedPorts) {
        const out = Array.from(this.midiAccess.outputs.values()).find((p: any) => p.name === portName);
        if (out) {
          try {
            if (at != null) out.send(data, at); else out.send(data);
            this.logOutbound(deviceName, data);
            sent = true;
          } catch (e) {
            this._warnSendIssueOnce(`${deviceName}→${portName}`,
              () => console.warn(`[MIDI] sendRawToDeviceByName routed "${deviceName}"→"${portName}": send failed.`, e));
          }
        }
      }
      if (sent) { this._clearSendIssues(deviceName); return; }
    }

    // 2. Fallback: try to find a physical output with the same name
    const out = Array.from(this.midiAccess.outputs.values()).find((p: any) => p.name === deviceName);
    if (out) {
      try {
        if (at != null) out.send(data, at); else out.send(data);
        this.logOutbound(deviceName, data);
        this._clearSendIssues(deviceName);
        return;
      } catch (e) {
        this._warnSendIssueOnce(deviceName,
          () => console.warn(`[MIDI] sendRawToDeviceByName "${deviceName}": send failed, falling back to virtual. (Not repeated until it recovers.)`, e));
      }
    } else if (!this.virtualOutputs?.has(deviceName)) {
      this._warnSendIssueOnce(deviceName, () => {
        const available = Array.from(this.midiAccess!.outputs.values()).map((p: any) => p.name).join(', ') || '(none)';
        console.warn(`[MIDI] sendRawToDeviceByName: no route nor output named "${deviceName}". Available: ${available} (Not repeated until it reconnects.)`);
      });
    }

    // 3. Try virtual output
    this.sendToVirtualOutput(deviceName, data, at);
  }

  /**
   * Re-sends every registered device's last-known Program Change (bank
   * MSB/LSB + program) on its own pcChannel — the same wire format
   * MidiDeviceProgramChangePanel.vue's sendCatalogSound()/sendManual() send
   * and recordChannelState() records into pcChannels. Called once on app
   * startup (see useMidiInit.js) so hardware synths recall whatever patch
   * was selected before the restart, since most devices don't remember that
   * themselves across a fresh MIDI session.
   */
  resendAllProgramChanges(): void {
    if (!this.routingConfig) return;
    let sent = 0;
    Object.values(this.routingConfig.registrations).forEach(reg => {
      // Only devices actually cabled in MIDI Flow — a leftover registration
      // (device removed from the canvas, unplugged gear) shouldn't get PCs.
      if (!this.isRoutedInFlow(reg.name)) return;
      const channels = { ...(reg.pcChannels ?? {}) };
      // Fall back to the registration's own active-channel fields when
      // pcChannels is empty (e.g. nothing clicked since the config loaded) —
      // same channel selection the panel's sendCatalogSound() uses.
      if (Object.keys(channels).length === 0 && reg.pcProgram != null) {
        channels[Math.max(0, reg.pcChannel ?? 0)] = {
          program: reg.pcProgram,
          msb: reg.pcMsb ?? 0,
          lsb: reg.pcLsb ?? 0,
        };
      }
      Object.entries(channels).forEach(([chStr, info]) => {
        if (!info || info.program == null) return;
        const ch = Math.max(0, parseInt(chStr, 10) || 0);
        const msb = info.msb ?? 0;
        const lsb = info.lsb ?? 0;
        if (reg.pcTemplate === 'emulatorx3') {
          // Emulator X3 wire format — see sendCatalogSound(): CC64=0 fixed,
          // CC32=bank, no CC0.
          this.sendRawToDeviceByName(reg.name, [0xB0 | ch, 64, 0]);
          this.sendRawToDeviceByName(reg.name, [0xB0 | ch, 32, lsb]);
        } else {
          this.sendRawToDeviceByName(reg.name, [0xB0 | ch, 0, msb]);
          this.sendRawToDeviceByName(reg.name, [0xB0 | ch, 32, lsb]);
        }
        this.sendRawToDeviceByName(reg.name, [0xC0 | ch, info.program]);
        sent++;
      });
    });
    if ((window as any).SY_LOG) (window as any).SY_LOG(`[MIDI] Re-sent ${sent} Program Change message(s) to registered devices.`);
  }

  /** True when `deviceName` is the destination of at least one MIDI Flow
   *  cable (any source → this device in the routing matrix). */
  isRoutedInFlow(deviceName: string): boolean {
    for (const targets of this.router.matrix.values()) {
      if (targets.has(deviceName)) return true;
    }
    return false;
  }

  cleanupDevice(deviceId: string): void {
    const out = this.midiAccess?.outputs.get(deviceId);
    if (out) {
      const config = this.routingConfig?.registrations[out.name];
      const targetCh = (config && config.outChannel !== -1) ? config.outChannel : this.globalChannel;
      const statusCh = targetCh % 16;
      [[0xb0 + statusCh, 123, 0], [0xb0 + statusCh, 64, 0]].forEach(msg => {
        this.globalSentHashes.set(msg.join(','), Date.now());
        try { out.send(msg); } catch {}
      });
    }
  }

  // ── NRPN ─────────────────────────────────────────────────────────────────

  sendNRPN(nrpnLsb: number, value: number, channel = 0, source: MidiSource = MidiSource.UI): void {
    const statusCh = channel % 16;
    if (this.routingConfig) {
      const targetsFromMatrix = this.router.matrix.get(source) || new Set();
      Object.entries(this.routingConfig.registrations).forEach(([name, config]) => {
        if (config.outEnabled && config.cc) {
          const allOutputs = Array.from(this.midiAccess?.outputs.values() || []);
          const ports = allOutputs.filter((p: any) =>
            p.name === name && (this.router.getBroadcastMode() || targetsFromMatrix.has(p.name))
          );
          ports.forEach((out: any) => {
            let ch = statusCh;
            if (config.outChannel !== -1) ch = config.outChannel % 16;
            out.send([0xb0 + ch, 99, 0]);
            out.send([0xb0 + ch, 98, nrpnLsb]);
            out.send([0xb0 + ch, 6, value]);
          });

          // Also send to virtual output with same name
          const isVirtual = this.virtualOutputs.has(name);
          const isMatrixMatch = targetsFromMatrix.has(name);
          if (isVirtual && (this.router.getBroadcastMode() || isMatrixMatch)) {
            let ch = statusCh;
            if (config.outChannel !== -1) ch = config.outChannel % 16;
            this.sendToVirtualOutput(name, [0xb0 + ch, 99, 0]);
            this.sendToVirtualOutput(name, [0xb0 + ch, 98, nrpnLsb]);
            this.sendToVirtualOutput(name, [0xb0 + ch, 6, value]);
          }
        }
      });
    }
  }

  sendAllCCs(ccMap: Record<number, number>, channel = 0, nrpnCCs: number[] = [], source: MidiSource = MidiSource.UI): void {
    Object.entries(ccMap).forEach(([cc, val]) => {
      const ccNum = parseInt(cc);
      if (nrpnCCs.includes(ccNum)) {
        this.sendNRPN(ccNum, val, channel, source);
      } else {
        this.sendCC(ccNum, val, channel, source);
      }
    });
  }

  // ── Transport (delegates to sub-module) ──────────────────────────────────

  setBpm(bpm: number): void {
    this.transport.setBpm(bpm);
  }

  startClock(): void {
    this.transport.startClock();
  }

  stopClock(): void {
    this.transport.stopClock();
  }

  sendStart(): void {
    this.transport.sendStart();
  }

  sendStop(): void {
    this.transport.sendStop();
  }

  sendContinue(): void {
    this.transport.sendContinue();
  }

  // ══════════════════════════════════════════════════════════════════════════
  // INTERNALS (private)
  // ══════════════════════════════════════════════════════════════════════════

  private broadcast(
    type: 'noteon' | 'noteoff' | 'cc' | 'pc' | 'pitchbend' | 'clock' | 'start' | 'stop' | 'allnotesoff',
    data: any,
    channel = 0,
    source: MidiSource = MidiSource.UI,
    skipDeviceId: string | null = null,
    at?: number,
    opts?: BroadcastOptions,
  ): void {
    if (!this.midiAccess) return;
    // exactChannel: the app picked this channel itself (e.g. the Drum Machine's bassline channel) —
    // it goes out on it as is, ignoring the cable / device OUT channel remap and channel filter.
    const exactChannel = !!opts?.exactChannel;
    const onlyTargets = opts?.onlyTargets ? new Set(opts.onlyTargets.map(n => n.toLowerCase().trim())) : null;
    const allowed = (name: string) => !onlyTargets || onlyTargets.has(name.toLowerCase().trim());

    if (this.isSequencerPlaying && (type === 'noteon' || type === 'noteoff') && source === MidiSource.KEYBOARD) {
      return;
    }

    // Scheduled send (see sendNoteOn): ms until `at`, or 0 = send now.
    const deferMs = at != null ? at - performance.now() : 0;
    const scheduled = deferMs > 1;

    // Collect target device IDs
    const targetDeviceIds = new Set<string>();
    const virtualTargets = new Set<string>();
    const skipDeviceName = skipDeviceId ? this.midiAccess.inputs.get(skipDeviceId)?.name : null;
    const targetsFromMatrix = this.router.matrix.get(source) || new Set();
    const hasMappings = targetsFromMatrix.size > 0;

    // Normalize matrix names for case-insensitive / whitespace-tolerant matching
    const normalizedMatrix = new Set(Array.from(targetsFromMatrix).map(n => n.toLowerCase().trim()));

    if (hasMappings) {
      const syLog = (window as any).SY_LOG;
      if (typeof syLog === 'function') {
        const actualNames = Array.from(this.midiAccess.outputs.values()).map(o => o.name);
        syLog(
          `[MIDI] Matrix targets for ${source}: [${Array.from(targetsFromMatrix).join(', ')}] ` +
          `— available outputs: [${actualNames.join(', ')}]`
        );
      }
    }

    // Both step-sequencer sources (SEQUENCER, and its piano-roll-style
    // sibling SEQUENCER2) are excluded from broadcast-mode's implicit
    // fail-open fan-out — unlike other apps, a sequencer looping unattended
    // shouldn't start firing notes at every enabled output just because
    // nothing's been explicitly cabled yet in MIDI FLOW. Either source still
    // reaches outputs normally via an explicit routing-matrix mapping.
    this.midiAccess.outputs.forEach((outPort: any) => {
      const isMatrixMatch = targetsFromMatrix.has(outPort.name) || normalizedMatrix.has(outPort.name.toLowerCase().trim());
      const isBroadcastTarget = this.router.getBroadcastMode() && !NO_BROADCAST_SOURCES.has(source) && !hasMappings;
      if (!isMatrixMatch && !isBroadcastTarget) return;

      const config = this.routingConfig?.registrations[outPort.name];
      if (!config || !config.outEnabled) return;
      if (outPort.id === skipDeviceId || outPort.name === skipDeviceName) return;
      // Don't send app-generated messages to devices that are also used as
      // inputs (controllers), unless explicitly matrix-routed — prevents
      // MIDI feedback loops where the controller echoes the message back.
      if (!isMatrixMatch && config.inEnabled) return;

      let shouldAdd = true;
      switch (type) {
        case 'noteon': case 'noteoff': case 'allnotesoff': shouldAdd = config.notes; break;
        case 'cc': shouldAdd = config.cc; break;
        case 'pc': shouldAdd = config.pc; break;
        case 'pitchbend': shouldAdd = true; break;
        case 'clock': shouldAdd = config.clock; break;
        case 'start': case 'stop': shouldAdd = config.transport; break;
      }
      if (shouldAdd) targetDeviceIds.add(outPort.id);
    });

    // Also check virtual outputs against the routing matrix — same
    // SEQUENCER/SEQUENCER2 broadcast exclusion as above.
    this.virtualOutputs.forEach((_, virtName) => {
      const isMatrixMatch = targetsFromMatrix.has(virtName) || normalizedMatrix.has(virtName.toLowerCase().trim());
      const isBroadcastTarget = this.router.getBroadcastMode() && !NO_BROADCAST_SOURCES.has(source) && !hasMappings;
      if (!isMatrixMatch && !isBroadcastTarget) return;
      virtualTargets.add(virtName);
    });

    // Log to monitor (skip clock to avoid flooding) — only a message that goes somewhere:
    // an app sending with nothing cabled (e.g. an LFO) filled the Monitor with sends to nobody.
    if (type !== 'clock' && (targetDeviceIds.size > 0 || virtualTargets.size > 0)) {
      const { type: mType, decoded } = decodeOut(type, data, channel);
      this.monitor.append({
        id: ++this._monitorSeq,
        timestamp: Date.now(),
        direction: 'out',
        device: source,
        channel: channel + 1,
        type: mType,
        data: [],
        decoded,
      });
    }

    // Send to real MIDI outputs
    targetDeviceIds.forEach(id => {
      const out = this.midiAccess?.outputs.get(id);
      if (!out) return;
      if (!allowed(out.name)) return;
      if (type === 'noteon' && this.isCableMuted(source, out.name)) return;
      const vel = type === 'noteon' ? this.cableVelocity(source, out.name, data.velocity) : data?.velocity;

      const config = this.routingConfig?.registrations[out.name];

      // Note-range + channel filter for app→device cables (MIDI Flow) —
      // same outputRouteFilters map used by device→device Thru and
      // device→virtual-instrument Thru, but keyed by the app's MidiSource
      // (e.g. "SEQUENCER→Launchkey MK4 49 MIDI").
      const outputFilter = this.getOutputRouteFilter(source as string, out.name);
      if (outputFilter) {
        if ((type === 'noteon' || type === 'noteoff') &&
            (outputFilter.lowNote != null || outputFilter.highNote != null)) {
          const lo = outputFilter.lowNote ?? 0;
          const hi = outputFilter.highNote ?? 127;
          if (data.note < lo || data.note > hi) return;
        }
      }

      // outChannels (multi-timbral fanout) takes precedence over the single
      // outChannel remap when set — duplicates the message onto every
      // listed channel instead of picking just one.
      const channels = outChannelsFor(config, outputFilter, channel, exactChannel, !!opts?.cableWins);

      const applyLatch = config?.latchEnabled || (this.latch.isActive && config?.smartLatch);
      channels.forEach(targetChannel => {
        // Channel filter gates on the output channel (after remapping), not
        // the source channel — so selecting CH 2 on the cable means "send to
        // this device on CH 2" regardless of what channel the app emits on.
        if (!exactChannel && outputFilter?.channels && outputFilter.channels.length > 0) {
          if (!outputFilter.channels.includes(targetChannel & 0x0f)) return;
        }
        const statusCh = targetChannel % 16;
        let status = 0;
        let bytes: number[] = [];

        switch (type) {
          case 'noteon': status = 0x90 + statusCh; bytes = [data.note, vel]; break;
          case 'noteoff': status = 0x80 + statusCh; bytes = [data.note, data.velocity]; break;
          case 'cc': status = 0xb0 + statusCh; bytes = [data.cc, data.value]; break;
          case 'pc': status = 0xc0 + statusCh; bytes = [data.program]; break;
          case 'pitchbend': status = 0xe0 + statusCh; bytes = [data.lsb, data.msb]; break;
          case 'allnotesoff': status = 0xb0 + statusCh; bytes = [123, 0]; break;
          case 'clock': status = 0xF8; break;
          case 'start': status = 0xFA; break;
          case 'stop': status = 0xFC; break;
        }

        if (status > 0) {
          const fullMsg = [status, ...bytes];
          const latched = applyLatch && (type === 'noteon' || type === 'noteoff');
          // MIDI Flow "via SY.CORE Link": the bridge plays it on Live's beat (now if not scheduled)
          if (!latched && type !== 'clock' && type !== 'start' && type !== 'stop' && this.viaLink(config)) {
            this.logOutbound(out.name ?? '', fullMsg);
            this.globalSentHashes.set(fullMsg.join(','), Date.now() + (scheduled ? deferMs : 0));
            this.linkPort!.send(out.name ?? '', fullMsg, scheduled ? at : undefined, opts?.beat);
            return;
          }
          const deliver = () => {
            if (latched) {
              const forward = type === 'noteon'
                ? this.latch.handleNoteOn(out, config, data.note, vel, targetChannel, '', Date.now())
                : this.latch.handleNoteOff(out, data.note, targetChannel);
              if (!forward) return;
            }
            this.globalSentHashes.set(fullMsg.join(','), Date.now());
            out.send(fullMsg);
          };
          if (!scheduled) deliver();
          else if (opts?.workerTimed) this.scheduleOnWorker(at!, deliver, opts.workerTag, out.name);
          // the latch decides (and may send releases) at play time — keep it on a timer
          else if (latched) setTimeout(deliver, deferMs);
          else {
            // echo matching uses the time it will actually leave
            this.globalSentHashes.set(fullMsg.join(','), Date.now() + deferMs);
            out.send(fullMsg, at);
          }
        }
      });
    });

    // Send to virtual outputs
    // Determine which virtual outputs match the same routing criteria
    virtualTargets.forEach(virtName => {
      const config = this.routingConfig?.registrations[virtName];
      if (!config || !config.outEnabled) return;
      if (!allowed(virtName)) return;
      if (type === 'noteon' && this.isCableMuted(source, virtName)) return;
      const vel = type === 'noteon' ? this.cableVelocity(source, virtName, data.velocity) : data?.velocity;

          // Note-range + channel filter for app→virtual-instrument cables (MIDI Flow)
          const outputFilter = this.getOutputRouteFilter(source as string, virtName);
          if (outputFilter) {
            if ((type === 'noteon' || type === 'noteoff') &&
                (outputFilter.lowNote != null || outputFilter.highNote != null)) {
              const lo = outputFilter.lowNote ?? 0;
              const hi = outputFilter.highNote ?? 127;
              if (data.note < lo || data.note > hi) return;
            }
          }

      let shouldAdd = true;
      switch (type) {
        case 'noteon': case 'noteoff': case 'allnotesoff': shouldAdd = config.notes; break;
        case 'cc': shouldAdd = config.cc; break;
        case 'pc': shouldAdd = config.pc; break;
        case 'pitchbend': shouldAdd = true; break;
        case 'clock': shouldAdd = config.clock; break;
        case 'start': case 'stop': shouldAdd = config.transport; break;
      }
      if (!shouldAdd) return;

      // the cable's own OUT channels win (exactChannel too), then the device's fanout / OUT remap
      const cableChs = cableOutChannels(outputFilter);
      const channels = exactChannel
        ? (opts?.cableWins && cableChs.length > 0 ? cableChs : [channel])
        : cableChs.length > 0
        ? cableChs
        : (config.outChannels && config.outChannels.length > 0)
          ? config.outChannels
          : [config.outChannel !== -1 ? config.outChannel : channel];

      const virtDevice = { id: virtName, name: virtName };
      const virtApplyLatch = config.latchEnabled || (this.latch.isActive && config.smartLatch);
      channels.forEach(targetChannel => {
        // Channel filter gates on the output channel (after remapping)
        if (!exactChannel && outputFilter?.channels && outputFilter.channels.length > 0) {
          if (!outputFilter.channels.includes(targetChannel & 0x0f)) return;
        }
        const statusCh = targetChannel % 16;
        let status = 0;
        let bytes: number[] = [];

        switch (type) {
          case 'noteon': status = 0x90 + statusCh; bytes = [data.note, vel]; break;
          case 'noteoff': status = 0x80 + statusCh; bytes = [data.note, data.velocity]; break;
          case 'cc': status = 0xb0 + statusCh; bytes = [data.cc, data.value]; break;
          case 'pc': status = 0xc0 + statusCh; bytes = [data.program]; break;
          case 'pitchbend': status = 0xe0 + statusCh; bytes = [data.lsb, data.msb]; break;
          case 'allnotesoff': status = 0xb0 + statusCh; bytes = [123, 0]; break;
          case 'clock': status = 0xF8; break;
          case 'start': status = 0xFA; break;
          case 'stop': status = 0xFC; break;
        }

        if (status > 0) {
          const deliver = () => {
            if (virtApplyLatch && (type === 'noteon' || type === 'noteoff')) {
              const forward = type === 'noteon'
                ? this.latch.handleNoteOn(virtDevice, config, data.note, vel, targetChannel, '', Date.now())
                : this.latch.handleNoteOff(virtDevice, data.note, targetChannel);
              if (!forward) return;
            }
            this.sendToVirtualOutput(virtName, [status, ...bytes]);
          };
          // An output that schedules on its own (SY.CORE Link) gets the time now; latched notes
          // need the latch at play time, so they keep the timer.
          // MIDI Flow "via SY.CORE Link": the bridge plays the instrument's port on Live's beat
          const linkPortName = !virtApplyLatch && type !== 'clock' && type !== 'start' && type !== 'stop' ? this.linkPortOfVirtual(virtName) : null;
          if (linkPortName) {
            this.logOutbound(virtName, [status, ...bytes]);
            this.linkPort!.send(linkPortName, [status, ...bytes], scheduled ? at : undefined, opts?.beat);
          }
          else if (scheduled && !virtApplyLatch && this.canTimestamp(virtName)) this.sendToVirtualOutput(virtName, [status, ...bytes], at, opts?.beat);
          else if (scheduled && opts?.workerTimed) this.scheduleOnWorker(at!, deliver, opts.workerTag, virtName);
          // virtual instruments are plain JS callbacks: no timestamp, so a timer
          else if (scheduled) setTimeout(deliver, deferMs);
          else deliver();
        }
      });
    });
  }

  private setupStateChangeHandler(): void {
    if (!this.midiAccess) return;
    this.midiAccess.onstatechange = (event) => {
      const port = (event as MIDIConnectionEvent).port;
      if (port && port.name) {
        const key = this.normPort(port.name);
        if (port.state === 'connected') {
          // Ensure the poll cache stays in sync so the next poll doesn't
          // redundantly re-detect the same device and spam logs/listeners.
          if (port.type === 'output') { this._lastKnownOutputNames.add(key); this.wrapShiftedOutputs(); }
          else if (port.type === 'input') this._lastKnownInputNames.add(key);
        } else if (port.state === 'disconnected') {
          if (port.type === 'output') this._lastKnownOutputNames.delete(key);
          else if (port.type === 'input') this._lastKnownInputNames.delete(key);
        }

        if (port.type === 'input' && port.state === 'connected' && port.name) {
        // Just re-attach the midimessage listener — close()+open() cycles
        // corrupt the driver-level connection for some USB MIDI devices
        // (Worlde, etc.), causing them to show as "connected" but never
        // fire midimessage events.  The browser already opens the port
        // when it reports state='connected', so only the listener needs
        // to be wired up.  Guarded against re-entrancy.
          const input = port as MIDIInput;
          const name = input.name ?? '';
          const key = this.normPort(name);
          const lastReset = this._lastInputResetAt.get(key) ?? 0;
          if (!this._resettingInputs.has(key) && Date.now() - lastReset > 500) {
            this._resettingInputs.add(key);
            console.log(`[MIDI] Device (re)connected: ${name}`);
            this.detachIngress(input);
            this.attachIngress(input);
            this._resettingInputs.delete(key);
            this._lastInputResetAt.set(key, Date.now());
          }
        }
      }
      this.onStateChangeListeners.forEach(l => l(event));
    };
  }

  private handleIngress(event: MIDIMessageEvent): void {
    if (!event.data || event.data.length === 0) return;
    const input = event.target as MIDIInput;
    const inputId = input?.id;
    const status = event.data[0];
    const now = Date.now();

    // Log to the Monitor first, so every message is seen with who took it (claimIngress),
    // the ones the Live/Perf key, the Rig or Live mode take included.
    const entry: MidiMonitorEntry = (() => {
      const dev = this.midiAccess?.inputs.get(inputId);
      const { type: mType, channel: mCh, decoded } = decodeRaw(event.data as Uint8Array);
      return {
        id: ++this._monitorSeq,
        timestamp: now,
        direction: 'in',
        device: dev?.name ?? 'Unknown',
        channel: mCh,
        type: mType,
        data: Array.from(event.data as Uint8Array),
        decoded,
      };
    })();
    this.monitor.append(entry);
    // Restored after: a message handled inside another (a virtual port looping back) keeps
    // the outer one's claims on the outer entry.
    const outer = this.ingressEntry;
    this.ingressEntry = entry;
    try {
      this.handleIngressOwned(event, input, inputId, status, now);
    } finally {
      this.ingressEntry = outer;
    }
  }

  private handleIngressOwned(event: MIDIMessageEvent, input: MIDIInput, inputId: string, status: number, now: number): void {
    const gate = this.profileGate ? this.profileGate(event) : 'pass';
    if (gate === 'consumed') { this.claimIngress('key', 'Live / Perf key'); return; }

    // An input taken over (setExclusiveInput): nobody else sees its messages.
    if (this.exclusiveInput && this.exclusiveInput(event)) { this.claimIngress('rig', 'Rig Controller'); return; }

    // A controller that belongs to Ableton Live right now: SY.CORE ignores it.
    if (gate === 'drop') { this.claimIngress('live', 'Live mode (dropped)'); return; }

    // Fire raw listeners
    this.onRawListeners.forEach(l => l(event));

    const inputDevice = this.midiAccess?.inputs.get(inputId);
    const inConfig = inputDevice ? this.routingConfig?.registrations[inputDevice.name] : null;
    const wiredAsInput = !!inConfig?.inEnabled;

    // Loopback of our own output (see _loopbackInputs): its clock/transport is
    // our own coming back — drop it before BPM detection and transport listeners.
    const isLoopback = !wiredAsInput && this._loopbackInputs.has(inputId);
    if (isLoopback && status >= 0xF8) return;

    // Ingress filter
    if (this.ingressFilter && this.ingressFilter(event)) return;

    // Ingress rate limiting
    this.ingressCount++;
    if (now - this.lastIngressReset > 1000) {
      if (this.ingressCount > 1500) {
        console.error(`[MIDI] High ingress rate: ${this.ingressCount} msg/s. Throttling Thru relay.`);
        this.isThruThrottled = true;
        setTimeout(() => { this.isThruThrottled = false; }, 3000);
      }
      this.ingressCount = 0;
      this.lastIngressReset = now;
      const threshold = now - 2000;
      for (const [hash, time] of this.globalSentHashes) {
        if (time < threshold) this.globalSentHashes.delete(hash);
      }
    }

    if (this.isThruThrottled) return;

    // Block SysEx unless explicitly enabled
    if (status === 0xF0 && !this.sysexEnabled) return;

    // Channel filter
    if (this.routingConfig && status < 0xF0) {
      const msgChannel = status & 0x0f;
      if (inConfig && inConfig.inChannel !== -1 && inConfig.inChannel !== msgChannel) return;
    }

    // Velocity gating and curve transform
    let processedData: number[] | Uint8Array = event.data;
    const isNoteOn = (status & 0xf0) === 0x90;
    const isNoteOff = (status & 0xf0) === 0x80 || ((status & 0xf0) === 0x90 && event.data[2] === 0);
    if ((isNoteOn || isNoteOff) && event.data.length >= 3 && inConfig) {
      const rawVelocity = event.data[2];
      if (isNoteOn && rawVelocity > 0) {
        const min = inConfig.velocityMin ?? 0;
        const max = inConfig.velocityMax ?? 127;
        if (rawVelocity < min || rawVelocity > max) return;
        const mapped = applyVelocityCurve(rawVelocity, inConfig.velocityMap ?? 'linear');
        if (mapped !== rawVelocity) {
          const copy = new Uint8Array(event.data);
          copy[2] = mapped;
          processedData = copy;
        }
      }
    }

    // Fader end-of-travel snap: cheap sliders often bottom out at 1–3 (or top
    // out at 124–126) instead of 0/127. Per input device, opt-in. Applied to
    // Thru and the CC listeners only — the Monitor and raw listeners above
    // still see the value the controller really sent.
    const deadZone = inConfig?.faderDeadZone ?? 0;
    if ((status & 0xf0) === 0xb0 && deadZone > 0 && event.data.length >= 3) {
      const snapped = snapFaderValue(event.data[2], deadZone);
      if (snapped !== event.data[2]) {
        const copy = new Uint8Array(processedData);
        copy[2] = snapped;
        processedData = copy;
      }
    }

    // Echo suppression — guards against a virtual/hardware MIDI loopback cable
    // re-triggering itself, not against a musician genuinely repeating a
    // note. A real loopback echo arrives within single-digit ms; 300ms was
    // wide enough to also swallow a deliberately fast repeated note (trills,
    // drum-style rolls, fast runs hitting the same pitch+velocity twice) —
    // the dropped half of that on/off pair is exactly what leaves a stuck
    // note on the receiving synth. 20ms comfortably covers real echo
    // latency while sitting below realistic repeated-note timing.
    //
    // Compared against when the message *arrived* (event.timeStamp), not when
    // this handler runs: under main-thread load an echo is processed well past
    // the window, slipped through, and fed the loop it was meant to stop.
    const rawHash = event.data.join(',');
    const globalSentTime = this.globalSentHashes.get(rawHash);
    const arrivedAt = this.arrivalTime(event, now);
    const isEcho = !!globalSentTime && arrivedAt - globalSentTime >= -1 && arrivedAt - globalSentTime < MidiService.ECHO_WINDOW_MS;
    if (!wiredAsInput && status < 0xF0 && !isNoteOff) this.trackEcho(inputId, inputDevice?.name ?? '', isEcho);
    // Never suppress incoming note-offs based on global sent hashes — the app
    // may have generated a note-off for the same note+channel (panic, UI, etc.)
    // and the controller's real note-off must not be mistaken for a loopback.
    // On a detected loopback input it is our own note-off coming back, though.
    if (isEcho && (!isNoteOff || isLoopback)) { this.claimIngress('echo', 'echo of our own output (dropped)'); return; }
    const recent = this.lastSentMessages.get(inputId);
    if (recent && recent.data === `${inputId}:${rawHash}` && now - recent.time < 50) { this.claimIngress('echo', 'repeat of our own output (dropped)'); return; }

    // Control Map (P3): consumed here — no Thru, no app sees it as a note.
    if (status < 0xF0 && this.controlConsumer?.(processedData, inputDevice?.name ?? '')) { this.claimIngress('control-map', 'Control Map'); return; }

    // Global Thru routing (never from the external clock source port)
    const thruBlocked = !!this.thruBlockedInput?.(inputDevice?.name ?? '');
    if (this.routingConfig && this.routingConfig.globalThruEnabled && !thruBlocked) {
      const type = status & 0xf0;
      const isNote = type === 0x90 || type === 0x80;
      const isCC = type === 0xb0;
      // Clock/Start/Continue/Stop (0xF8-0xFF) — blocked from Thru by default
      // (blockIncomingClockThru !== false) so a device sending its own clock
      // can't fight the app's internally generated clock on other outputs.
      // Still processed above for the incoming-BPM display regardless.
      const isSystem = status >= 0xF8;
      const blockClockThru = this.routingConfig.blockIncomingClockThru !== false;
      const isSystemThru = isSystem && !blockClockThru;
      const thru = this.routingConfig.thruFilters || { notes: true, cc: true };
      const passGlobal = (isNote && thru.notes !== false) ||
        (isCC && thru.cc !== false) ||
        (isSystemThru) ||
        (!isNote && !isCC && !isSystem);
      const consumed = (isCC || isNote) && !!this.thruExclude?.(
        inputDevice?.name ?? '', status & 0x0f, isCC ? 'cc' : 'note', (processedData as Uint8Array)[1]);
      if (passGlobal && !consumed) {
        const targets = this.router.matrix.get(inputDevice?.name ?? '');
        if (targets?.size && (isNote || isCC)) this.claimIngress('played', Array.from(targets).join(', '));
        this.router.routeMessageToOutputs(processedData as Uint8Array, inputId, now);
        this.routeMessageToVirtualOutputs(processedData as Uint8Array, inputDevice?.name || '', now);
      }
    }

    // Real-time messages (clock / transport)
    const syncBlocked = inConfig && inConfig.receiveSyncIn === false;
    this.transport.handleIncomingRealTime(status, !!syncBlocked, this.onTransportListeners);

    // Voice messages
    if (status < 0xF0) {
      const type = status & 0xf0;
      const channel = status & 0x0f;
      if (type === 0x90 || type === 0x80) {
        const note = (processedData as any)[1];
        const velocity = (processedData as any)[2];
        // A Note On with velocity 0 is the standard MIDI running-status
        // encoding for Note Off (lets a device keep reusing the 0x90 status
        // byte instead of alternating to 0x80) — common on real controllers,
        // especially during fast passages where running status kicks in.
        // Treating it as a literal 'on' left every consumer here (Arp,
        // Virtual Keyboard, sequencers, SmartLatch, etc.) seeing a note that
        // never gets its matching 'off', i.e. a stuck note.
        const isNoteOn = type === 0x90 && velocity > 0;
        const ts = eventTime(event);
        this.onNoteListeners.forEach(l => l(isNoteOn ? 'on' : 'off', note, velocity, channel, inputId, ts));
        if (isNoteOn) this.globalNoteOnListeners.forEach(l => l(note, velocity));
      } else if (type === 0xb0) {
        const tsCc = eventTime(event);
        this.onCCListeners.forEach(l => l(processedData[1], processedData[2], channel, inputId, tsCc));
      } else if (type === 0xe0) {
        const val = (event.data[2] << 7) | event.data[1];
        this.onPitchBendListeners.forEach(l => l(val, channel, inputId));
      }
    }
  }

  private handleIngressBound = this.handleIngress.bind(this);

  /** The input object the ingress listener is attached to, per port id. */
  private ingressAttached = new Map<string, MIDIInput>();

  /**
   * Attach the ingress listener to an input — exactly once per port id. The
   * listener is (re)attached from several places (startup scan, reconnect,
   * statechange, device poll); when one of them got a different object for the
   * same port, the listener ended up on both and every message was handled
   * twice: notes were saved by echo suppression, but an incoming MIDI clock
   * read at double tempo (Live at 75 BPM → 150).
   */
  private attachIngress(input: MIDIInput): void {
    const prev = this.ingressAttached.get(input.id);
    if (prev && prev !== input) prev.removeEventListener('midimessage', this.handleIngressBound as EventListener);
    input.removeEventListener('midimessage', this.handleIngressBound as EventListener);
    input.addEventListener('midimessage', this.handleIngressBound as EventListener);
    this.ingressAttached.set(input.id, input);
  }

  private detachIngress(input: MIDIInput): void {
    input.removeEventListener('midimessage', this.handleIngressBound as EventListener);
    const prev = this.ingressAttached.get(input.id);
    if (prev && prev !== input) prev.removeEventListener('midimessage', this.handleIngressBound as EventListener);
    this.ingressAttached.delete(input.id);
  }

  /** Epoch ms when the browser received the message; `fallback` if the timestamp is unusable. */
  private arrivalTime(event: MIDIMessageEvent, fallback: number): number {
    const ts = event.timeStamp;
    if (!(ts > 0) || typeof performance === 'undefined') return fallback;
    const t = performance.timeOrigin + ts;
    // a timestamp from another clock base would land far off — ignore it
    return t <= fallback + 5 && t > fallback - 5000 ? t : fallback;
  }

  /** Count echoes of our own sends per (non-wired) input; mute it once it's clearly a loopback. */
  private trackEcho(inputId: string, name: string, isEcho: boolean): void {
    if (this._loopbackInputs.has(inputId)) return;
    let st = this._echoStats.get(inputId);
    if (!st) { st = { echo: 0, other: 0 }; this._echoStats.set(inputId, st); }
    if (isEcho) st.echo++; else st.other++;
    if (st.echo >= MidiService.LOOPBACK_MIN_ECHOES && st.echo >= st.other * 4) {
      this._loopbackInputs.set(inputId, name);
      console.warn(`[MIDI] Input "${name}" receives this app's own output (loopback) — its echoes and clock are now ignored. Register it as an input in MIDI Flow to opt out.`);
    }
  }

  private sendDirectToOutputByName(
    deviceName: string,
    type: 'noteon' | 'noteoff',
    note: number,
    velocity: number,
    channel: number,
  ): void {
    const now = Date.now();

    // Try real MIDI output
    if (this.midiAccess) {
      this.midiAccess.outputs.forEach((out: any) => {
        if (out.name !== deviceName) return;
        const config = this.routingConfig?.registrations[out.name];
        let targetCh = channel;
        if (config && !config.isMulti && config.outChannel !== -1) targetCh = config.outChannel;
        const statusCh = targetCh % 16;
        const status = (type === 'noteon' ? 0x90 : 0x80) + statusCh;
        const msg = [status, note & 0x7f, velocity & 0x7f];
        this.globalSentHashes.set(msg.join(','), now);
        try { out.send(msg); } catch {}
      });
    }

    // Try virtual output
    if (this.virtualOutputs.has(deviceName)) {
      const config = this.routingConfig?.registrations[deviceName];
      let targetCh = channel;
      if (config && !config.isMulti && config.outChannel !== -1) targetCh = config.outChannel;
      const statusCh = targetCh % 16;
      const status = (type === 'noteon' ? 0x90 : 0x80) + statusCh;
      const msg = [status, note & 0x7f, velocity & 0x7f];
      this.sendToVirtualOutput(deviceName, msg);
    }
  }

  private sendNoteSplit(type: 'noteon' | 'noteoff', note: number, velocity: number, channel: number): void {
    const split = this.splitConfig!;
    const isLow = note < split.splitNote;
    const deviceName = isLow ? split.lowDevice : split.highDevice;
    const semitones = isLow ? split.lowTranspose : split.highTranspose;
    const transposedNote = Math.max(0, Math.min(127, note + semitones));
    this.sendDirectToOutputByName(deviceName, type, transposedNote, velocity, channel);
  }
}

/** A MIDI message's receive time on the performance.now() clock (its timeStamp), else now. */
function eventTime(event: MIDIMessageEvent): number {
  const now = performance.now();
  const t = event.timeStamp;
  return Number.isFinite(t) && t > 0 && t <= now + 1 && now - t < 1000 ? t : now;
}

// ── Singleton ──────────────────────────────────────────────────────────────
export const midiService = new MidiService();

// Dev only: a hot update would create a second MidiService whose input
// listeners run alongside the old instance's (every message handled twice —
// doubled Thru, echoed notes). Force a full page reload instead.
if (import.meta.hot) import.meta.hot.decline();
