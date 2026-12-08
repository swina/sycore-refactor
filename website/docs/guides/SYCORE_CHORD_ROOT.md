# Chord Root

A MIDI Flow app that listens to the chord you play and sends its **root** as a bass note: play **Cm** and it plays **C** (C2) on the bass synth; **G7** → G, **F/A** → F. Chords in any inversion are recognised.

## Wiring (MIDI Flow)

```
MIDI controller / Chord Prog ──OUT──▶ IN  Chord Root  OUT ──▶ bass synth
```

- Drop **Chord Root** on the MIDI Flow canvas, cable the controller (or an app: Chord Prog, Virtual Keyboard…) into its **IN** and its **OUT** to the bass synth.
- It needs that cable: nothing reaches it from an uncabled device. The chord still goes wherever else it is cabled (e.g. the controller to a pad synth as well).
- The bass goes out on the channel the chord came in on; a cable's OUT channels (or the device's OUT channel) apply as usual.
- It works with its panel closed (open it from the launcher, *MIDI Tools*, or by clicking its node).

## The panel

| Control | What it does |
|---|---|
| **Chord · Root · Bass** | the chord recognised, its root, the bass note sounding |
| **On / Off** | Off: the chord is still shown, nothing goes out |
| **Octave − / +** | the octave of the bass (0–5; 2 = C2, MIDI 36) |
| **Hold** | the bass keeps sounding when you release the chord, until the next one |
| **Vel** | the bass's velocity: the chord's (its first note) or a fixed value |

## How the root is found

- A known chord (triads, sus, 6, 7ths, 9…): its root, whatever the inversion.
- One or two notes, or a shape it doesn't know: the **lowest note** held.
- A strummed chord arrives a note at a time: the root is decided once the notes settle (a few milliseconds), so the bass doesn't flicker.
- Same root on the next chord (C → Cmaj7): the bass keeps sounding. A new chord after a release retriggers it.
