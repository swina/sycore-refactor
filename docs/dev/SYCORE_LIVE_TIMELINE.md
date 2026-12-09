# Live Timeline — developer notes

Moved out of the user guide [Live Timeline](../guides/SYCORE_LIVE_TIMELINE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

### `perf-set` vs `load-perf-set`

- **`perf-set`** triggers a pad slot (0–15) on the Live Performance Pad. The set must already be assigned to that pad.
- **`load-perf-set`** loads a saved performance set directly by its persisted ID from `SYCORE_PC_PERFORMANCE_SETS` in localStorage. No pad assignment required — `recallSet()` is called directly.

### `transport-start` vs `clock-start`

| Marker | MIDI bytes sent | Use case |
|---|---|---|
| `transport-start` | 0xFC (reset) → 10ms → 0xFA (start) + 0xF8 ticks | Full sync; device needs START to lock to clock |
| `clock-start` | 0xF8 ticks only | Device already started; just re-enable the clock |

### BTP Integration and `source: 'timeline'`

The timeline passes `source: 'timeline'` in every `playlist-play` event. BTP's transport sync
watcher (`watch(isPlaying)`) checks `triggerSource.value === 'timeline'` and skips auto-sync,
preventing double transport messages when the timeline controls BTP playback.

Without this guard, a `transport-start` marker firing 10 seconds into a set would race with BTP's
own `sendStart()` triggered by track playback starting.

## Playback Engine

```
play()
  └─ requestAnimationFrame(_tick)

_tick():
  timelinePos = _posAtStart + (performance.now() - _startedAt) / 1000
  ├─ check end → stop() or loop restart
  ├─ auto-scroll canvas (keeps playhead 35% from right edge)
  ├─ _checkSegments()   → fires playlist-play + BPM sync
  └─ _checkMarkers()    → fires each marker once (guarded by _fired Set)
       └─ requestAnimationFrame(_tick)
```

### Seeking

Click anywhere on the time ruler to seek. If currently playing:
- `_posAtStart` and `_startedAt` are reset to the new position
- All markers and segments before the new position are added to `_fired` (will not re-fire)

### Loop

When `loopTimeline` is true and the playhead reaches the end of the last segment:
- `timelinePos` resets to 0
- `_posAtStart` and `_startedAt` reset
- `_fired` is cleared (all markers re-arm)
- `_lastTransportWasPlay` resets to `false`

## Event Bus API

All events are dispatched and consumed via `window.dispatchEvent` / `window.addEventListener`.

### Dispatched by LiveTimeline

| Event | Detail | Consumer |
|---|---|---|
| `playlist-play` | `{ idx, playlist, crossfade, source: 'timeline' }` | BackingTrackPlayer |
| `playlist-seek` | `ratio` (0–1) | BackingTrackPlayer |
| `toggle-backing-track` | `{ play: false }` | BackingTrackPlayer (stop only) |
| `playlist-mutate` | `{ key: 'crossfadeSec', value: sec }` | BackingTrackPlayer |
| `bpm-update` | `{ bpm }` | AppFooter, ArpPanel, global listeners |
| `toggle-sequencer` | `{ play, source: 'timeline' }` | StepSequencer |
| `timeline-trigger-perf-set` | `{ idx }` | LivePerformancePad |
| `timeline-load-perf-set` | `{ setId }` | LivePerformancePad |

### Consumed by LiveTimeline

None — the timeline only dispatches; it does not listen to external events.

## Known Constraints

- **Segment `segStart`/`segEnd`**: sub-region playback is passed to BTP via `playlist-play`; actual track seek support depends on BTP implementing the seek offset.
- **Performance set loading**: `recallSet()` in LivePerformancePad is called synchronously; any async loading (e.g., large soundfonts) is not awaited by the timeline.
- **Loop + MIDI transport**: On loop restart, no MIDI STOP/START pair is automatically sent. Place explicit `transport-stop` and `transport-start` markers near the loop boundary if devices need resync.
