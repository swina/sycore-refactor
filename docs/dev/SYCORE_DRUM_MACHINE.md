# Drum Machine — developer notes

Moved out of the user guide [Drum Machine](../guides/SYCORE_DRUM_MACHINE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

## Persistence

| Data | Storage | Survives reload |
|------|---------|-----------------|
| All 8 sequences (steps, velocity, accent, ratchet, lengths) | `localStorage` | ✔ |
| Sound assignments per sequence per track | `localStorage` (blob keys in IndexedDB) | ✔ |
| FX settings (pan, pitch, tone, reverb, delay) per track per sequence | `localStorage` | ✔ |
| BPM, Swing, Repeater settings | `localStorage` | ✔ |
| Presets | `localStorage` | ✔ |
| Panel position / size / minimized | `localStorage` | ✔ |
