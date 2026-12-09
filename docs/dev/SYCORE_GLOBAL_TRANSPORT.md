# Global Transport — developer notes

Moved out of the user guide [Global Transport](../guides/SYCORE_GLOBAL_TRANSPORT.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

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

### Sync Configuration

Sync preferences are persisted in localStorage under keys:
- `S1_SYNC_SEQ_TRANSPORT`
- `S1_SYNC_CP_TRANSPORT`
- `S1_SYNC_DM_TRANSPORT`

These are read on page load and restored when the user logs in.

## Integration in Sequencers

Each synced sequencer follows this pattern:

1. Watch its internal `isPlaying` state
2. On play: call `transportManager.acquireTransport()`, schedule repeats with `getNextBarPosition()` offset if the transport is already running
3. On stop: call `transportManager.releaseTransport()`, clear scheduled events
4. On unmount: release transport and clean up listeners

This decouples each sequencer's UI state from the shared clock while maintaining perfect sync alignment.
