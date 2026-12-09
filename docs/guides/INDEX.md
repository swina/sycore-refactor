# SY.CORE 

> Performance Tools & Sound Design Ecosystem for Electronic Musicians

<img src="../../public/help/guides/workspaces/workspaces-home.webp"/>

---

SY.CORE acts as an intelligent conductor that unifies and enhances your existing setup, transforming the hardware and software instruments you already own into a cohesive, expressive ecosystem.

> Rather than imposing a new sound engine or yet another closed environment, SY.CORE sits at the center of your workflow to solve three classic bottlenecks in music production and live performance:

## Unified Control of Hardware and Plugins

Sound-source independence: SY.CORE drives the gear you already love — a hardware synth, a sound module, a plugin in Live — with its presets and its MIDI CC parameters (cutoff, resonance, reverb, delay…). It doesn't necessarily make the sound: it plays and shapes it.

Instant mapping: right-click any control to MIDI Learn it, or lay out your controllers in the Controller Designer — simple gestures become modulations across your synths, without configuring MIDI track by track.

## From Creative Block to Fluid Arrangement

Dynamic structure: in **Arranger** and **Performance**, songs are sections (Intro, Build, Outro…) across five lanes — Drum, Chord, Seq, Bass, Arp — so ideas played on your instruments stay patterns you can rearrange, not audio frozen on a track.

Non-invasive assisted generation: **GEN** (on the Rig, in each app) and the Density, Swing, Gate and Intensity controls make instant variations of your patterns — new rhythmic and melodic ideas from your own setup. See [Generative Engines](./SYCORE_GENERATIVE_ENGINES.md).

## Turning the Studio into a Stage Instrument

Real-time performance: the Rig Controller (on screen and on a Launchpad) and the Performance controls — Fill, Repeat, chains, Latch, the key — turn a studio session into a playable live instrument.

Creative continuity: switch from composing (**Studio**) to playing (**Performance**) in the same environment — the [Workspaces](./SYCORE_WORKSPACES.md) — without rebuilding your tracks in another program to play them live.

> In short, SY.CORE doesn’t replace your instruments: it breaks down the technical barriers between them, letting you focus purely on musical interaction and composition.

<!-- guides:start (written by npm run guides:sync from guides.json: edit there) -->

## Start here

| Guide | Description |
|-------|-------------|
| [Workspaces](./SYCORE_WORKSPACES.md) *New* | Home and the six workspaces (MIDI Flow, Studio, Arranger, Performance, Sound Design, Desktop): what each opens, how to switch, your desktops |
| [The Toolbar](./SYCORE_TOOLBAR.md) *New* | The bar at the bottom: Home, Apps, track player, project, session, workspaces, Stop, Clock & sync, BPM, MIX, Panic, History, Backup |
| [Connecting MIDI Devices](./SYCORE_MIDI_SETUP.md) | Step-by-step setup — connect hardware, register devices, route, map controls |
| [Generative Engines (GEN)](./SYCORE_GENERATIVE_ENGINES.md) | Drums, sequences, basslines, chord progressions and songs written for you: shared styles, one key, GEN on stage |

## About SY.CORE

| Guide | Description |
|-------|-------------|
| [Manifesto — why SY.CORE exists](./MANIFESTO.md) | Why SY.CORE exists — the personal story, principles, and the role of AI as a tool |
| [Product Overview](./SYCORE_COMMERCIAL_PRESENTATION.md) | What SY.CORE is and does today: the six workspaces, MIDI Flow, GEN, the Rig, sound design, Ableton Live |
| [SY.CORE Advantages](./SYCORE_ADVANTAGES.md) | Why a browser-based app beats traditional desktop software |
| [Open & Extensible Architecture](./SYCORE_OPEN_ARCHITECTURE.md) | MIT-licensed and local-first: customize without code, extend with code |
| [Note for Entrepreneurs](./SYCORE_FOR_ENTREPRENEURS.md) | Selling what SY.CORE generates: a request for fairness, and an offer to collaborate |

## MIDI Flow

| Guide | Description |
|-------|-------------|
| [MIDI Flow](./SYCORE_MIDI_FLOW.md) | The routing canvas: devices, apps and cables, note-range and channel filters, per-instrument latch |
| [Devices](./SYCORE_MIDI_DEVICES.md) | Auto-discover and register your devices; rename virtual instruments |
| [Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md) | Your controllers' layouts and what each control does — templates for MIDI Mix, Launchpad Mini, Launchkey 49 |
| [Keyboard Split](./SYCORE_KEYBOARD_SPLIT.md) | A controller split into note ranges, each on its own MIDI channel |
| [Arpeggiator](./SYCORE_ARPEGGIATOR.md) | Note patterns from held chords — a routable MIDI Flow app |
| [Note Latch](./SYCORE_NOTE_LATCH.md) | Holds incoming notes after key release — Max Notes, FIFO / BLOCK |
| [Chord Root](./SYCORE_CHORD_ROOT.md) | The chord you play sends its root as a bass note (Cm → C, F/A → F), any inversion |
| [General Settings](./SYCORE_MIDI_GENERAL_SETTINGS.md) | Channel defaults, clock / transport, Block Incoming Clock Thru, Smart Latch |
| [MIDI Diagnostics](./SYCORE_MIDI_DIAGNOSTICS.md) *Beta* | Test your MIDI ports: doubled clock, a device stuck, echo loops, notes left on — and export a report |

## Studio

| Guide | Description |
|-------|-------------|
| [Drum Machine](./SYCORE_DRUM_MACHINE.md) | 11 tracks × 16 steps, A–H banks, Fill, Repeater, styles, Euclidean, Bassline |
| [Chord Progression](./SYCORE_CHORD_PROG_SEQUENCER.md) | Harmonic sequencer — 8 chainable slots, chord library and suggestions, MIDI import |
| [Sequencer](./SYCORE_SEQUENCER.md) | Main / Bass / Arp lanes, per-step octave / accent / probability, P1–P8 with per-lane targets |
| [Sequencer — Generate](./SYCORE_SEQUENCER_GENERATE.md) | Style, key / scale, density, rhythm, melody, chords; Vary / Mutate; links with Chord Prog, Rig and Map |
| [Piano Roll](./SYCORE_MIDI_CAPTURE.md) | Record, view, edit and export MIDI — capture clips from the Rig |
| [Global Transport](./SYCORE_GLOBAL_TRANSPORT.md) | One shared clock that starts and stops every sequencer and sound engine together |

## Performance

| Guide | Description |
|-------|-------------|
| [MIDI Looper](./SYCORE_MIDI_LOOPER.md) *New* | 8 tracks × parts A–H: record what you play, loop it in time; a sound per part; on the Launchpad |
| [Live Set](./SYCORE_LIVE_PERFORMANCE_PAD.md) | Pad-based panel for sounds and sequences on stage |
| [Samples Machine](./SYCORE_LOOP_MACHINE.md) | 24-pad loop player with quantized starts, mixer and sets |
| [Tracks Player](./SYCORE_BACKING_TRACK_PLAYER.md) | Dual-slot playback with crossfade, playlist and MIDI sync |
| [Live Timeline](./SYCORE_LIVE_TIMELINE.md) | Arrangement timeline — segments, MIDI and tempo markers |
| [DECK](./SYCORE_INSTRUMENT_COCKPIT.md) | Performance console — controllers, apps and instruments |

## Audio

| Guide | Description |
|-------|-------------|
| [Audio Mixer](./SYCORE_AUDIO_MIXER.md) | Per-channel volume / mute / solo, EXT mode, MIDI mappable |
| [Audio Capture](./SYCORE_AUDIO_CAPTURE.md) | Record audio inside SY.CORE |

## Sound Design

| Guide | Description |
|-------|-------------|
| [Arturia MicroFreak Editor](./SYCORE_MICROFREAK_EDITOR.md) *New* | Read, edit, generate and write MicroFreak presets and sequences over SysEx; My presets |
| [Roland S-1 Sound Engine](./SYCORE_SOUND_ENGINE_S1.md) | Edit and generate Roland S-1 sounds: types, AI, A/B, LFOs, velocity; your sounds in Multi Sound |
| [Multi Sounds (Program Change)](./SYCORE_DEVICE_PROGRAM_CHANGE.md) | Banks and presets of every device — PC templates, imports (Virus, Analog Lab, K1, JSON) |
| [Sampler](./SYCORE_SAMPLER.md) *Beta* | 7-pad multi-bank sampler — velocity, pitch, ADSR, lo-fi, granular |
| [Freesound.org Browser](./SYCORE_FREESOUND_BROWSER.md) | Search, preview and use sounds from freesound.org |

## Ableton Live

| Guide | Description |
|-------|-------------|
| [Link & Rig Controller — Guide](./SYCORE_ABLETON_LIVE_GUIDE.md) | SY.CORE Link devices, track layout and recording, Rig Controller |
| [SY.CORE for Ableton Live](./SYCORE_FOR_ABLETON_LIVE.md) | For musicians: generate and play inside Live |
| [SY.CORE per Ableton Live (IT)](./SYCORE_FOR_ABLETON_LIVE_IT.md) | La stessa guida, in italiano |

## Platform

| Guide | Description |
|-------|-------------|
| [AI Agent](./SYCORE_MODULE_MANAGER.md) | The AI provider for the AI Prompt: setup, your key, where AI is used |
| [Personal profile (optional)](./SYCORE_PERSONAL_PROFILE.md) | No registration needed; a profile only for notifications, Freesound and AI keys |
| [User Session — Backup & Restore](./SYCORE_SESSION_MANAGER.md) | All your data in one file, and back |

<!-- guides:end -->

## Community

Questions, ideas and feedback: the [GitHub Discussions](https://github.com/swina/sycore-refactor/discussions) — [SY.CORE Beta Tester](https://github.com/swina/sycore-refactor/discussions/2), [Welcome to the MicroFreak Editor](https://github.com/swina/sycore-refactor/discussions/3).

---

*Last updated: 2026-12-09*
