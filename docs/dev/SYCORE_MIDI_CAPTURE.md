# MIDI Capture — developer notes

Moved out of the user guide [MIDI Capture](../guides/SYCORE_MIDI_CAPTURE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

### Playback Engine

Uses `setTimeout` chains (one per note) rather than Web Audio clock, giving browser-accurate timing for the note density of typical MIDI captures. A `requestAnimationFrame` loop drives the playhead animation and auto-scroll independently.

## Persistence

`useCaptureStore` persists `frozenNotes`, `phase`, `rangeStartMs`, and `rangeEndMs` across panel open/close cycles. On re-mount, if phase is `review` and notes exist, the piano roll redraws immediately.

The store is cleared only on explicit **Reset**.


## Send to Sequencer (parked: hidden with the Step Sequencer, STEP_SEQUENCER_ENABLED)

Converts the cropped notes into Step Sequencer steps and emits `sendToSequencer`:

1. **Step count:** Rounded to the nearest multiple of 16, between 16 and 64, based on the range duration.
2. **Step mapping:** For each step time slot, find all notes that start within that slot. If multiple notes land in one step, they become a chord (`notes: [pitch1, pitch2, …]`).
3. **Gate:** Average note duration as a percentage of the step duration (5–100%).
4. **Velocity:** Average velocity of notes in the step.
5. **Empty steps:** `{ active: false }`.

The resulting payload is ready for the Step Sequencer to load directly.
