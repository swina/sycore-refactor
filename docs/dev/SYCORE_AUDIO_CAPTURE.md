# Audio Capture — developer notes

Moved out of the user guide [Audio Capture](../guides/SYCORE_AUDIO_CAPTURE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

### Web Audio Pipeline

```
getUserMedia → MediaStreamSource → AnalyserNode → (level meter + canvas)
                                 ↓
                           MediaRecorder → chunks[] → Blob → blobURL
                                                             ↓
                                              AudioElement 1 ─┬─→ GainNode 1 ─┐
                                              AudioElement 2 ─┴─→ GainNode 2 ─┴→ destination
```

Dual audio elements (`audioRef1` / `audioRef2`) plus two gain nodes enable **crossfade looping** — when the playhead nears the loop end, the second element begins playing from the loop start while the first fades out.

## Crossfade Looping — Technical Detail

When `isLooping` is true and the active audio element reaches `loopEnd - crossfadeDur`:
1. The **inactive** element is seeked to `loopStart` and played.
2. A Web Audio `linearRampToValueAtTime` fades the active gain from 1 → 0 and the inactive from 0 → 1 over `crossfadeDur` seconds.
3. After the fade, the old active element is paused and the reference swaps.
4. `isCrossfading` flag prevents re-triggering until the swap completes.

This produces gapless looping for sample-accurate material when crossfade = 0, or smooth blended loops when crossfade > 0.
