# Global Transport

> SY.CORE's own clock: it runs while any app plays. Each workspace has its own **Play**; the footer has **Stop** and the **Clock & sync** settings.

## What the user sees

**Footer:** **Stop** · the **Clock & sync** button (⟳) · the position · **BPM**.

- **Stop** stops every app and sends a MIDI Stop to the devices. Right-click: MIDI Learn (a Play All learned on a controller before still works: Play All / Stop All).
- There is no Play All button any more: you play from each workspace (Studio's rows, Performance's Rig Controls / song, Arranger's Preview…).
- **MIDI Start + Clock follow what plays**: when the first app starts, a **MIDI Start** goes out and the **clock** runs at the BPM to every device with **SYNC** (clock) / **TRSP** (Start / Stop) on; when the last app stops, a **MIDI Stop**. Not while following an external clock (Live, SY.CORE Link, a MIDI input): its clock is forwarded instead (*Forward clock to devices*).

**Clock & sync** (⟳, a window: settings on the left, the devices on the right):

| Setting | What it does |
|---|---|
| **Arm Record** | Records (MIDI Capture) when the transport starts — an app played, or the external clock's Start — and stops with it. The number: beats to wait. |
| **Count-in** | Off / 1 / 2 bars before a Play on SY.CORE's own clock (Rig Controls, Instrument Cockpit, a learned Play All). Never on an external Start. |
| **Clock › Source** | **Internal (INT)**: SY.CORE is the master. **EXT · Live (M4L)** (SY.CORE Link) or **EXT · a MIDI input**: follow it. |
| **Start with the source's Play** | Only with an external source: which apps start on its Start (Step Sequencer, Sequencer, Chord Prog, Samples Machine, Drum Machine, Backing Track), each with its beats to wait; on the bar line. |
| **On clock loss / Forward clock / Control Map** | As before (external source only). |
| **Devices that get SY.CORE's clock** | A table: every device that gets SY.CORE's clock (CLK ●) and Start / Stop (TRSP ●) right now, by the same rules as the transport, with the MIDI Flow canvas' devices that get neither. The Note says why: *Clock twice → double tempo* (a port that gets it as an output and through a virtual instrument on it: turn SYNC off on one), *the clock source's loopback*, *Not in MIDI Flow (set in MIDI Devices)* — e.g. a controller still getting the clock —, *In MIDI Flow, SYNC / TRSP off*. A device that should follow and doesn't: SYNC / TRSP on its card in **MIDI Flow** (the link opens it). |
| **SY.CORE Link** | The bridge to Ableton Live. |

**Devices with their own sequencer** (MicroFreak, FM-1, SEQTRAK, a drum machine): with **TRSP** on their sequence starts at every Play; with **SYNC on and TRSP off** it follows the tempo and starts when you play it (from the keys).

## Architecture

### Transport Manager (`useTransportManager`)

A module-level singleton composable that wraps Tone.Transport with a reference-counted lifecycle.

| Method | Description |
|--------|-------------|
| `acquireTransport()` | Increments the participant count. Starts Tone.Transport if not already running. |
| `releaseTransport()` | Decrements the participant count. Stops Tone.Transport when it reaches 0. |
| `forceStopAll()` | Resets the counter to 0 and stops the transport immediately (used by Stop All). |
| `getBarPosition()` | Returns `{ bar, beat, sixteenth }` (1-indexed) for display. |
| `getNextBarPosition()` | Returns a Tone.js position string for the next whole-bar boundary (e.g. `"4:0:0"`). |

The transport only stops when every participant has released it, preventing premature halts when multiple sequencers are running independently.

### TransportBar Component

Located in the app footer, the TransportBar provides:

- **Stop button** — stops every app (`stopAll`) and sends a MIDI Stop
- **Position display** — Real-time bar:beat:sixteenth readout updated via `requestAnimationFrame`
- **BPM input** — Controls the shared BPM (stored in `arpStore.arpBpm`)
- **Clock & sync panel** (⟳) — see above
- **MIDI Start + Clock** — `core/midi/clock-follows-play.ts`: a Start and the clock when `isRunning` turns on, a Stop when it turns off (not while following an external clock, not over a Start an app's Sync Transport sent)

Right-click the Stop button to MIDI Learn it via the context menu. This exposes `transport-play-all` as a MIDI-mappable action (see [MIDI Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md)).

## Sync to Transport

Three sequencers can be synced to the global transport:

| Sync Flag | Sequencer | Trigger Event |
|-----------|-----------|---------------|
| `syncSequencerToTransport` | Step Sequencer | `toggle-sequencer` (play/stop) |
| `syncChordProgToTransport` | Chord Prog Sequencer | `cp-start` / `cp-stop` |
| `syncDrumMachineToTransport` | Drum Machine | `timeline-dm-start` / `timeline-dm-stop` |

When **Play All** runs (an external clock's Start, a learned Play All, the Live Timeline, Rig Controls' Play):
1. `forceStopAll()` resets the transport to bar 0
2. `acquireTransport()` starts Tone.Transport
3. Each synced app receives its start event

When **Stop All** is pressed:
1. Each synced app receives its stop event
2. `forceStopAll()` stops the transport

### Bar-Aligned Start

When the transport is already running and a synced sequencer starts playing independently, it schedules its first event at the next whole-bar boundary using `getNextBarPosition()` rather than immediately. This prevents timing drift and keeps all synced sequencers phase-aligned.

### Count-in

**Count-in** (Clock & sync panel): **Off / 1 bar / 2 bars**, remembered per user (`S1_SYNC_COUNT_IN`). A Play pressed in SY.CORE — Play All, its MIDI Learn, the Instrument Cockpit, Rig Controls' Play — first counts the bars (4/4, at the global BPM) as a full-screen countdown: the number of beats left, the downbeat in neon, one dot per beat. Then the apps start as usual. While counting, the footer's Stop reads `Count N`; Play again, Stop, or a click on the countdown cancels it and nothing starts. Visual only (no click sound). A Start from an external clock (Live's Play, a MIDI input's Start) start at once: the master owns the bar. Rig Controls' Play (Performance) counts in too when it plays Live (EXT, SY.CORE Link): the countdown at Live's tempo, then Live's Play is sent; the toolbar's Stop or a second press cancels it. `lib/count-in.ts`, `CountInOverlay.vue`.

### Sync Configuration

Sync preferences are persisted in localStorage under keys:
- `S1_SYNC_SEQ_TRANSPORT`
- `S1_SYNC_CP_TRANSPORT`
- `S1_SYNC_DM_TRANSPORT`

These are read on page load and restored when the user logs in.

## MIDI Actions

Two MIDI actions are available for transport control:

| Action | Event | Description |
|--------|-------|-------------|
| `transport_play_all` | `transport-play-all` | Triggers Play All (synced) |
| `transport_stop_all` | `transport-stop-all` | Triggers Stop All |

These can be assigned to any pad, button, or key in the [MIDI Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md) or via `useAppActions` for custom mapping.

The `global_start_stop` action (in MIDI Actions) sends raw MIDI transport START/STOP messages to connected devices — it is separate from Global Transport.

## Integration in Sequencers

Each synced sequencer follows this pattern:

1. Watch its internal `isPlaying` state
2. On play: call `transportManager.acquireTransport()`, schedule repeats with `getNextBarPosition()` offset if the transport is already running
3. On stop: call `transportManager.releaseTransport()`, clear scheduled events
4. On unmount: release transport and clean up listeners

This decouples each sequencer's UI state from the shared clock while maintaining perfect sync alignment.
