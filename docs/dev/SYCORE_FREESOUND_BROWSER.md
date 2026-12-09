# Freesound Browser — developer notes

Moved out of the user guide [Freesound Browser](../guides/SYCORE_FREESOUND_BROWSER.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

## Integration Map

| Event dispatched | Consumer | Effect |
|-----------------|----------|--------|
| `freesound-add-to-playlist` | `TracksPlayer.vue` | Appends sound to active playlist |
| `loop-pad-assign` | `LivePerformancePad.vue` | Writes track to localStorage slot |
| `freesound-send-to-capture` | `AudioCapture.vue` | Loads blob as new recording, sets BPM |

The `loop-pad-assign` event carries `{ padIdx, track }` where `track` is `{ id, label, url, author, duration, bpm? }`. The Live Performance Pad resolves playback via `useFreesoundCache.resolveUrl(id, url)` — returning the cached blob URL if available, otherwise the streaming URL.

## Local Cache — Technical Notes

Cached sounds are stored in IndexedDB under the `freesound_cache` object store. Each entry contains:

| Field | Content |
|-------|---------|
| `id` | Track ID e.g. `freesound_123456` |
| `blob` | Full audio blob (MP3) |
| `name` | Sound title |
| `author` | Freesound username |
| `duration` | Seconds |
| `size` | Bytes |
| `downloadedAt` | ISO timestamp |

The `useFreesoundCache` composable maintains a reactive `cachedIds` Set at module level — it survives component unmount/remount cycles so the cache state is always in sync across the app without re-querying IDB on every open.
