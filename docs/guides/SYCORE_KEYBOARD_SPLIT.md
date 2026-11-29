# Keyboard Split

A MIDI Flow app that splits one controller into zones: each **split** is a note range played on its own MIDI channel(s) — bass on the left on CH 1, a lead on the right on CH 2, a pad layered over the middle on CH 3…

## Wiring (MIDI Flow)

```
MIDI controller ──OUT──▶ IN  Keyboard Split  OUT ──▶ synth(s)
```

- Drop **Keyboard Split** on the MIDI Flow canvas, cable the controller into its **IN** and its **OUT** to the synth (a multitimbral one, or several synths on different channels).
- It needs that cable: nothing reaches it from an uncabled device. An app can feed it too (e.g. the Virtual Keyboard).
- Don't cable the controller straight to the same synth as well, or every note plays twice.
- It works with its panel closed (open it from the launcher, *MIDI Tools*, or by clicking its node).

## Splits

Each row is a split:

| Control | What it does |
|---|---|
| **Split N** | on / off (off: its notes don't play) |
| **Low / High** | the range, both keys included (C4 = 60) |
| **CH 1–16** | the MIDI channels it plays on — one or more (several: the same notes on each, e.g. two parts of a multitimbral synth layered); exactly those: the cable's and the device's OUT ch don't remap them. The last one can't be turned off |
| **Tr** | transpose in semitones (−48…+48; 12 = an octave) |
| **Learn** | play the lowest key, then the highest: that's the range (the two keys don't sound) |
| 🗑 | removes the split (at least one stays) |

**Add split** adds one (up to 8), on the next free channel. Splits can **overlap**: a note in two ranges plays on both (a layer). The bar on top shows the ranges over the 128 notes.

A note's release always ends what its press played, even if you change a split while holding it.

## Wheels and controllers

- **Pitch wheel** → one split (or None), on all its channels.
- **Mod wheel** (CC 1) → one split (or None), on all its channels.
- Every **other CC** (sustain pedal, expression…) goes to every split's channels.

Settings are saved per user.
