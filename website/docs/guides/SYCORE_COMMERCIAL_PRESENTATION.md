# SY.CORE
## Performance Tools & Sound Design Ecosystem for Electronic Musicians

> *Your instruments, one setup: route, compose, arrange, perform and shape sounds — in the browser, offline, open source.*

<img src="../../public/help/guides/workspaces/workspaces-home.webp"/>

---

## The problem every electronic musician knows

You have hardware synths, a controller or two, maybe Ableton Live. Making them play together — routing MIDI, keeping
everything on one clock, recalling the right sound on each device, turning a studio idea into something you can play
live — still means fragile setups, too many windows and a lot of time not making music.

**SY.CORE was built to fix this.** It doesn't replace your instruments: it sits in the middle and makes them one
instrument.

---

## What SY.CORE is

A **local-first, browser-based** app for MIDI routing, generative composition, live performance and sound design.

- **No installation** — open a URL (or install it as an app); no drivers.
- **Offline** — once loaded it works without a connection; your data stays on your computer.
- **Open source** — MIT-licensed: use it, study it, change it.
- **No account needed** — a profile is optional, only for notifications, Freesound and your AI keys.

---

## Six workspaces, one app

The app is organised by what you are doing. Switch from **Home** or the toolbar (**Alt+1…6**); what plays keeps
playing. See [Workspaces](./SYCORE_WORKSPACES.md) and [The Toolbar](./SYCORE_TOOLBAR.md).

| Workspace | What you do there |
|---|---|
| **MIDI Flow** | The setup: your devices, the apps and the cables between them, as a canvas. Projects keep a whole setup. |
| **Studio** | Compose and try parts: the Drum Machine, Chord Progression and Sequencer side by side with the Rig. |
| **Arranger** | Build songs: sections (Intro, Build, Outro…) across five lanes — Drum, Chord, Seq, Bass, Arp. |
| **Performance** | The stage: the song, the Rig's controls and the Launchpad layout, the Virtual Device. |
| **Sound Design** | The sound of each device: the Roland S-1 Sound Engine, the MicroFreak Editor, the Virtual Device, Multi Sounds. |
| **Desktop** | Your own layouts: any app, placed where you want, saved as desktops. |

---

## MIDI Flow — the setup, visible

| Capability | |
|---|---|
| **Auto-discovery** | Devices appear when connected; templates for common synths and controllers. |
| **Routing canvas** | Devices, apps and cables; note-range and channel filters per cable; per-instrument latch. |
| **MIDI apps** | Keyboard Split, Arpeggiator, Note Latch, Chord Root — routable like devices. |
| **Controller Designer** | Your controllers' layouts and what each control does; templates for MIDI Mix, Launchpad Mini, Launchkey 49. |
| **MIDI Learn** | Right-click almost any control and move a knob. |
| **One clock** | SY.CORE as master, or following an external clock (Ableton Live); Clock and Start / Stop per device. |
| **MIDI Diagnostics** | Test your ports — doubled clock, stuck devices, echo loops, hanging notes — and export a report. |

See [MIDI Flow](./SYCORE_MIDI_FLOW.md) and [Connecting MIDI Devices](./SYCORE_MIDI_SETUP.md).

---

## Studio and Arranger — ideas that stay patterns

- **Drum Machine** — 11 tracks × 16 steps, banks A–H, Fill, Repeater, styles, Euclidean, a bassline.
- **Chord Progression** — 8 chainable slots, chord library and suggestions, MIDI import, a tempo per slot.
- **Sequencer** — Main, Bass and Arp lanes, 8 patterns each, per-step octave / accent / probability, up to 8 parameters per step (P1–P8) sent to the device and CC you choose; the lanes follow the chords.
- **GEN** — every engine generates in a style and a key, and they share them: a progression, a bassline and a groove made a minute apart still fit. Vary and Mutate keep what works. See [Generative Engines](./SYCORE_GENERATIVE_ENGINES.md).
- **Piano Roll** — record what you play, edit it, export it as MIDI.
- **History** — every Generate keeps what it replaced: load it back, export it as MIDI.
- **Songs** — in the Arranger, sections across the five lanes; patterns stay patterns, not audio frozen on a track.

---

## Performance — the studio becomes a stage instrument

- **The Rig** — the Rig Controls on screen and on a Launchpad: Play, slots, Fill, Repeat, chains, Latch, the key, Mute / Solo, GEN.
- **Songs on stage** — the song drives the engines; next section, next song, fade out.
- **MIDI Looper** — 8 tracks × parts A–H: record what you play and loop it in time, a sound per part, on the Launchpad.
- **Live Set, Samples Machine, Tracks Player** — sound sets on pads, loops on 24 pads, backing tracks with playlist and crossfade.
- **Audio Mixer** — per-channel volume, mute and solo, MIDI-mappable.

---

## Sound Design — your devices, deeper

- **Roland S-1 Sound Engine** — generate and edit S-1 sounds: 19 types, AI, A/B, two extra LFOs, velocity mapping; the knobs on the S-1 and on screen stay in sync. Your sounds are a bank in Multi Sounds.
- **Arturia MicroFreak Editor** — read, edit, generate and write MicroFreak presets and sequences over SysEx.
- **Multi Sounds** — the banks and presets of every device, Program Change templates, imports (Virus, Analog Lab, K1, JSON).
- **Virtual Device** — any device's face, sounds and controls on screen.
- **Sampler, Freesound** — a 7-pad sampler, and sounds from freesound.org.

---

## Ableton Live

The **SY.CORE Link** devices (Max for Live) connect SY.CORE to Live: Live's transport as the clock, SY.CORE's engines
recorded on Live's tracks, the Rig Controller and Launchpad driving both. See
[SY.CORE for Ableton Live](./SYCORE_FOR_ABLETON_LIVE.md) and the [Link & Rig Controller guide](./SYCORE_ABLETON_LIVE_GUIDE.md).

---

## Built on the web platform

| Technology | Role |
|:---|:---|
| **Web MIDI API** | Talks to your devices directly — no drivers, low latency |
| **Web Audio API** | The sampler, the players, the mixer, audio capture |
| **Service Worker (PWA)** | Works offline, installs as an app on Windows, macOS, Linux |
| **IndexedDB** | Everything you make, saved in your browser; one-file Backup & Restore |

Your work never depends on a server: no cloud round-trips, no account, nothing to lose when the network drops on
stage. See [SY.CORE Advantages](./SYCORE_ADVANTAGES.md) and [Open & Extensible Architecture](./SYCORE_OPEN_ARCHITECTURE.md).

---

## Who SY.CORE is for

- **Live electronic artists** — one reliable setup for hardware on stage, with or without a DAW.
- **Composers and producers** — ideas fast from your own gear, kept as patterns you can rearrange.
- **Sound designers and hardware lovers** — more from the synths you already own.

---

## Join in

SY.CORE is in beta and grows with the people who use it: ideas, bug reports and tests on real setups are welcome in
the [GitHub Discussions](https://github.com/swina/sycore-refactor/discussions) — start from
[SY.CORE Beta Tester](https://github.com/swina/sycore-refactor/discussions/2).

*SY.CORE is open source under the MIT license.*
