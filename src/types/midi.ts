/**
 * Shared MIDI types for SY.CORE
 *
 * These interfaces reflect the exact shapes used in MidiService.ts,
 * the routing system, and the MIDI monitor.
 */

/** Per-device Program Change bank/patch template — see src/constants/pc-templates.ts */
export type PcTemplateId = 'mfprojz' | 'roland-s1' | 'emulatorx3' | 'seqtrak' | 'json' | 'kawai-k1' | 'access-virus' | 'arturia' | 'sycore-fmos'
  /** a device of the built-in catalog (src/data/program_change/program_change.json), by its key */
  | `catalog:${string}`;

/** Last-sent Program Change state for one channel of a device — written by
 *  MidiDeviceProgramChangePanel.vue's recordChannelState(), read back to
 *  redraw "currently selected" highlighting and to re-send on app startup
 *  (see MidiService.resendAllProgramChanges). msb/lsb are the raw bytes
 *  actually transmitted (already template-resolved), not necessarily the
 *  catalog's own bank numbering. */
export interface PcChannelState {
  program: number | null;
  bank: string | null;
  soundName: string | null;
  category: string | null;
  msb: number;
  lsb: number;
  msgs?: number[][]; // the exact messages sent for it (bank select + PC, channel in the status), so it can be re-sent as is
  engine?: 'roland-s1'; // a Roland S-1 bank sound (lib/s1-bank.ts): recalled on the sound engine, no PC to send
}

/** Per-device registration stored in the routing config */
export interface DeviceRegistration {
  name: string;
  inEnabled: boolean;
  inChannel: number; // -1 for OMNI
  outEnabled: boolean;
  outChannel: number; // -1 for pass-through
  // Multi-timbral fanout — when non-empty, outgoing notes/CC/PC are
  // duplicated onto every channel listed here instead of the single
  // outChannel remap (e.g. a virtual multi-instrument split across parts
  // on CH 1, 2, and 4). Values are 0-based (channel 1 === 0).
  outChannels?: number[];
  clock: boolean;
  transport: boolean;
  notes: boolean;
  cc: boolean;
  pc: boolean;
  isMulti: boolean;
  smartLatch: boolean;
  latchEnabled?: boolean;   // per-device latch on/off (independent of global smartLatch)
  latchMaxNotes?: number;   // 1–16, default 4
  latchReplace?: boolean;   // true = FIFO (oldest dropped), false = block (new note rejected)
  // The apps' messages to this port are played by the SY.CORE Link bridge (Node, in Live) on Live's
  // beat while Live plays, instead of from the browser's Worker queue (main thread: 5–240 ms late,
  // Windows loopbacks ignore Web MIDI timestamps). Else, or with no bridge 1.4+, as before.
  viaLink?: boolean;
  midiThru: boolean;
  velocityMin: number;
  velocityMax: number;
  velocityMap: 'linear' | 'log' | 'exp' | 'fixed';
  receiveSyncIn: boolean;
  // Incoming CC values within this many steps of 0 / 127 snap to the end
  // (cheap faders that never reach 0). 0/unset = off.
  faderDeadZone?: number;
  // Which Program Change bank/patch template MidiDeviceProgramChangePanel
  // should show for this device — unset means "legacy/auto" (today's fuzzy
  // catalog-name-match + show-every-import-button behavior), so devices
  // nobody has migrated to an explicit template keep working unchanged.
  pcTemplate?: PcTemplateId;
  // Target channel for outgoing Program Change/bank-select messages
  // (0-based) — set via MidiDeviceProgramChangePanel.vue's channel picker.
  pcChannel?: number;
  // Last-sent PC state per channel — see PcChannelState.
  pcChannels?: Record<number, PcChannelState>;
}

/** Full routing configuration, persisted as 'S1_MIDI_ROUTING' */
export interface RoutingConfig {
  registrations: Record<string, DeviceRegistration>;
  globalThruEnabled: boolean;
  thruFilters: { notes: boolean; cc: boolean };
  // When true (default, including for configs saved before this field
  // existed — checked as `!== false`), incoming MIDI Clock/Start/Continue/Stop
  // from any input is used only for the incoming-BPM display and is never
  // re-sent via Global Thru, so it can't compete with the app's own generated
  // clock on other outputs.
  blockIncomingClockThru?: boolean;
}

/** Keyboard split configuration */
export interface SplitConfig {
  enabled: boolean;
  splitNote: number;
  lowDevice: string;
  highDevice: string;
  lowTranspose: number;
  highTranspose: number;
}

/** Categorised MIDI message types for the monitor */
export type MidiMessageType =
  | 'noteon' | 'noteoff' | 'cc' | 'pc' | 'pitchbend'
  | 'clock' | 'start' | 'stop' | 'sysex' | 'other'

/** A single entry in the MIDI monitor ring buffer */
export interface MidiMonitorEntry {
  id: number;
  timestamp: number;
  direction: 'in' | 'out';
  device: string;
  channel: number;
  type: MidiMessageType;
  data: number[];
  decoded: string;
  /** Incoming: who took the message (core/midi/midi-service.ts claimIngress). None: nobody. */
  owners?: MidiOwner[];
}

/** Who took an incoming message. Two of the kinds that act (not 'played') = a conflict. */
export type MidiOwnerKind = 'key' | 'rig' | 'live' | 'echo' | 'action' | 'profile' | 'param' | 'control-map' | 'played'
export interface MidiOwner { kind: MidiOwnerKind; label: string }

/** Well-known sources of MIDI messages within the app */
export enum MidiSource {
  SEQUENCER = 'SEQUENCER',
  SEQUENCER2 = 'SEQUENCER2',
  /** The Sequencer's Bass and Arp lanes (lib/seq-lanes.ts) */
  SEQ_BASS = 'SEQ_BASS',
  SEQ_ARP = 'SEQ_ARP',
  CHORD_PROG = 'CHORD_PROG',
  KEYBOARD = 'KEYBOARD',
  ARP = 'ARP',
  UI = 'UI',
  TRANSPORT = 'TRANSPORT',
  DRUM_MACHINE = 'DRUM_MACHINE',
  SAMPLER = 'SAMPLER',
  CAPTURE = 'CAPTURE',
  NOTE_LATCH = 'NOTE_LATCH',
  /** The Rig's capture clips (core/engines/rig-captures.js): records from its IN cables, plays to its OUT. */
  LIVE_PERF = 'LIVE_PERF',
  /** Keyboard Split (lib/keyboard-split.ts): a controller's note ranges → MIDI channels. */
  KEYBOARD_SPLIT = 'KEYBOARD_SPLIT',
  /** Chord Root (lib/chord-root.ts): the chord held on its IN → its root as a bass note. */
  CHORD_ROOT = 'CHORD_ROOT',
  /** The MIDI Looper (core/engines/midi-looper.js): IN — what may be recorded; OUT — a track with no target of its own. */
  LOOPER = 'LOOPER',
}

/** Optional note-range gate on a device→app input route (the "keyboard split" filter).
 *  Also used for device→device Thru cable filters, including a channel filter
 *  for multi-part instruments (only forward messages on the given MIDI channels). */
export interface InputRouteFilter {
  lowNote?: number;    // 0-127; omitted/undefined = 0 (no lower bound)
  highNote?: number;   // 0-127; omitted/undefined = 127 (no upper bound)
  channels?: number[]; // 0-15; omitted/undefined = no channel filter (pass all)
  outChannels?: number[]; // 0-15: the cable is the routing unit — it sends on these (several = layered
                          // parts of a multipart device), over the device's OUT ch / Multi-CH;
                          // omitted/empty = the device's own channel settings
}

/** A cable's own OUT channels (InputRouteFilter.outChannels, valid and deduped), [] = the device's. */
export function cableOutChannels(filter?: InputRouteFilter): number[] {
  const chs = filter?.outChannels;
  if (!chs || chs.length === 0) return [];
  return [...new Set(chs.filter(ch => Number.isInteger(ch) && ch >= 0 && ch <= 15))];
}

/** One app fed by a given input device, in MIDI FLOW's device→app routing */
export interface InputRouteEntry {
  app: string;   // a MidiSource value, e.g. MidiSource.SEQUENCER
  filter?: InputRouteFilter;
}

/** Shape passed to CC listeners */
export interface MidiCCEvent {
  cc: number;
  value: number;
  channel: number;
  inputId?: string;
}

/** Shape passed to Note listeners */
export interface MidiNoteEvent {
  type: 'on' | 'off';
  note: number;
  velocity: number;
  channel: number;
  inputId?: string;
}

/** Shape passed to Pitch Bend listeners */
export interface MidiPitchBendEvent {
  value: number;
  channel: number;
  inputId?: string;
}

/** A latched note held by Smart Latch */
export interface LatchedNote {
  inputId: string;
  channel: number;
  note: number;
  velocity: number;
}

/** One named CC entry in a virtual instrument's CC table (e.g. { cc: 74, name: 'Filter Cutoff' }) */
export interface VirtualCcMapping {
  cc: number;   // 0-127, unique within one instrument's table
  name: string; // user-assigned label
}

/** A virtual instrument — a standalone app that receives MIDI but can't be discovered via WebMIDI */
export interface VirtualRegistration {
  name: string;
  channel: number;   // MIDI channel (0-15)
  bankMsb: number;
  bankLsb: number;
  program: number;
  midiOutputPort: string; // real MIDI output port to route data through (e.g. "LoopBe Internal MIDI")
  ccTable?: VirtualCcMapping[]; // user-defined named CC controllers, exposed in MIDI Controller Designer
  // Virtual instruments have no real WebMIDI connection state to detect, so
  // "online" is a manual flag the user sets from its MIDI Flow card — e.g.
  // to mark it offline while the standalone synth/app it represents isn't
  // actually running. Undefined (pre-existing instruments) is treated as
  // online, matching the old always-online behavior.
  online?: boolean;
}