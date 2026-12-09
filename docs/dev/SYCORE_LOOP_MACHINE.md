# Samples Machine — developer notes

Moved out of the user guide [Samples Machine](../guides/SYCORE_LOOP_MACHINE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

## Persistence

| Data | Storage | Survives reload |
|------|---------|-----------------|
| Pad assignments (24) | `localStorage` | ✔ |
| Loaded local files / Freesound audio | Local cache (IndexedDB) | ✔ — fully offline |
| Sync, Rec Sync | `localStorage` | ✔ |
| Fade Out / Fade In settings | `localStorage` | ✔ |
| Session BPM value, Session BPM toggle, Vol Reset toggle | `localStorage` | ✔ |
| Panel position / size / minimized | `localStorage` | ✔ |
| Performance Sets & slot layout | Shared with Live Set | ✔ |
