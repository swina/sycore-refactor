# Sequencer — Generate — developer notes

Moved out of the user guide [Sequencer — Generate](../guides/SYCORE_SEQUENCER_GENERATE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

## References

| What | File |
| --- | --- |
| User guide | [Sequencer](./SYCORE_SEQUENCER.md) (§5.3 Generating a Pattern, §5.5 P1–P8) |
| Engine: Generate, the Rig's GEN, Vary | `src/core/engines/sequencer.js` (`_generateSequence`, `_generateFresh`, `_rigGenerate`) |
| Rhythm (Wgt / Eucl / Rnd) | `src/lib/seq-gen/rhythm.ts` |
| Melody (Line / Classic) | `src/lib/seq-gen/melody.ts` |
| Harmony and Arpeggio | `src/lib/seq-gen/harmony.ts` |
| Chords / Alt | `src/lib/seq-gen/chords.ts` |
| P1–P8 RND% | `src/lib/seq-gen/params.ts` |
| P1–P8 → Targets | `src/lib/seq-param-targets.ts`, `src/stores/useSeqParamTargetsStore.ts` |
| Vary / Mutate | `src/lib/seq-gen/mutate.ts` |
| Phase plan | `docs/plans/sequencer-generation.md` |
