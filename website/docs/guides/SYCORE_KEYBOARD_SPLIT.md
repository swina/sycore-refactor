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
- The synth cabled from its OUT gets the splits' channels as its parts: the Virtual Device (CHANNEL ▼▲) and Multi Sound list them, to pick a sound per split.

### Several Keyboard Splits

Drop **Keyboard Split** on the canvas again for another one: **Keyboard Split 1**, **Keyboard Split 2**… Each has its own splits, wheels, IN and OUT — e.g. the Launchkey into one (bass + lead), a second keyboard into another (pads + strings). Click a node to open its own panel. A controller cabled into two of them plays both. Removing an extra node forgets its splits; the first one (**Keyboard Split**) keeps its splits as before.

## Splits

Each row is a split:

| Control | What it does |
|---|---|
| **Split N** | on / off (off: its notes don't play) |
| **Low / High** | the range, both keys included (C4 = 60) |
| **CH 1–16** | the MIDI channels it plays on — one or more (several: the same notes on each, e.g. two parts of a multitimbral synth layered); exactly those: the cable's and the device's OUT ch don't remap them. The last one can't be turned off |
| **Tr** | transpose in semitones (−48…+48; 12 = an octave) |
| **Latch** | this split's notes stay on after you release the key (the other splits as usual); the number shows the keys held / the most. **1–16**: the most keys held; **FIFO**: full, a new key pushes out the oldest · **BLOCK**: full, a new key is refused. Off: everything it held ends. **Right-click: MIDI Learn** (a button or a pad of your controller turns it on / off; that control no longer plays into the splits) |
| **Learn** | play the lowest key, then the highest: that's the range (the two keys don't sound) |
| 🗑 | removes the split (at least one stays) |

**Add split** adds one (up to 8), on the next free channel. Splits can **overlap**: a note in two ranges plays on both (a layer). The bar on top shows the ranges over the 128 notes.

A note's release always ends what its press played, even if you change a split while holding it.

## Wheels and controllers

- **Pitch wheel** → one split (or None), on all its channels.
- **Mod wheel** (CC 1) → one split (or None), on all its channels.
- Every **other CC** (sustain pedal, expression…) goes to every split's channels.

Settings are saved per user.
