# SY.CORE 

> Performance Tools & Sound Design Ecosystem for Electronic Musicians

![landing](images/landing.png)
---

SY.CORE acts as an intelligent conductor that unifies and enhances your existing setup, transforming the hardware and software instruments you already own into a cohesive, expressive ecosystem.

> Rather than imposing a new sound engine or yet another closed environment, this interface (as shown in the SY.CORE REFACTOR screen) sits at the center of your workflow to solve three classic bottlenecks in music production and live performance:

## Unified Control of Hardware and Plugins

Sound-source independence: The bottom-right panel shows direct control over an external module (E-MU X3 MULTI, channel 10, preset bts:Trancer) alongside its MIDI CC parameters (Cutoff, Resonance, Rev, Delay). SY.CORE doesn’t necessarily generate the sound—it precisely drives the gear you already love to use.

Instant mapping: The central KNOBS section and lower controls translate simple gestures into complex modulations across your synths or VSTs, eliminating the need for tedious MIDI configurations for every single track.

## From Creative Block to Fluid Arrangement
Dynamic structure: The SESSION BROWSER displays a clear grid divided into sections (1 INTRO, 2 BUILD, 3 OUTRO) and functional tracks (DRUM, CHORD, SEQ, BASS, ARP). This approach lets you organize ideas from external instruments without having to commit them to static audio tracks right away.

Non-invasive assisted generation: Features like the GEN buttons on the RIG CONTROLLER or GENERATE: BUILT-IN, along with the Density, Swing, Gate, and Intensity controls, create instant variations on existing patterns—sparking new rhythmic and melodic ideas starting directly from your current setup.

## Turning the Studio into a Stage Instrument

Real-time performance: The RIG CONTROLLER matrix on the right and the PERFORMANCE controls (FILL, REPEAT, DRUM/CHORD/SEQ CHAIN, Key A modal) transform a static studio session into a playable live instrument.

Creative continuity: You can switch from composition (STUDIO DEV) to execution (PERFORMANCE) within the exact same environment, avoiding the hassle of rebuilding your tracks from scratch in another software just to play them live.

> In short, SY.CORE doesn’t replace your instruments: it breaks down the technical barriers between them, letting you focus purely on musical interaction and composition.

<!-- guides:start (written by npm run guides:sync from guides.json: edit there) -->

## Start here

| Guide | Description |
|-------|-------------|
| [Manifesto — why SY.CORE exists](./MANIFESTO.md) | Why SY.CORE exists — the personal story, principles, and the role of AI as a tool |
| [Workspaces](./SYCORE_WORKSPACES.md) *New* | Home and the six workspaces (MIDI Flow, Studio, Arranger, Performance, Sound Design, Desktop): what each opens, how to switch, your desktops |
| [Connecting MIDI Devices](./SYCORE_MIDI_SETUP.md) | Step-by-step setup — connect hardware, register devices, route, map controls |
| [Generative Engines (GEN)](./SYCORE_GENERATIVE_ENGINES.md) | Drums, sequences, basslines, chord progressions and songs written for you: shared styles, one key, GEN on stage |
| [Product Overview](./SYCORE_COMMERCIAL_PRESENTATION.md) | Full product overview — the problem, the solution, and the ecosystem |
| [SY.CORE Advantages](./SYCORE_ADVANTEGES.md) | Why a browser-based app beats traditional desktop software |
| [Note for Entrepreneurs](./SYCORE_FOR_ENTERPRENEURS.md) | Licensing notice regarding preset distribution |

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
| [Chord Prog](./SYCORE_CHORD_PROG_SEQUENCER.md) | Harmonic sequencer — 8 chainable slots, chord library and suggestions, MIDI import |
| [Sequencer](./SYCORE_SEQUENCER.md) | Main / Bass / Arp lanes, per-step octave / accent / probability, P1–P8 with per-lane targets |
| [Sequencer — Generate](./SYCORE_SEQUENCER_GENERATE.md) | Style, key / scale, density, rhythm, melody, chords; Vary / Mutate; links with Chord Prog, Rig and Map |
| [Piano Roll](./SYCORE_MIDI_CAPTURE.md) | Record, view, edit and export MIDI — capture clips from the Rig |
| [Global Transport](./SYCORE_GLOBAL_TRANSPORT.md) | One shared clock that starts and stops every sequencer and sound engine together |

## Performance

| Guide | Description |
|-------|-------------|
| [MIDI Looper](./SYCORE_MIDI_LOOPER.md) *New* | 8 tracks × parts A–H: record what you play, loop it in time; a sound per part; on the Launchpad |
| [Audio Mixer](./SYCORE_AUDIO_MIXER.md) | Per-channel volume / mute / solo, EXT mode, MIDI mappable |
| [Backing Track Player](./SYCORE_BACKING_TRACK_PLAYER.md) | Dual-slot playback with crossfade, playlist and MIDI sync |

## Sound Design

| Guide | Description |
|-------|-------------|
| [Arturia MicroFreak Editor](./SYCORE_MICROFREAK_EDITOR.md) *New* | Read, edit, generate and write MicroFreak presets and sequences over SysEx; My presets |
| [Roland S-1 Sound Engine](./SYCORE_SOUND_ENGINE_S1.md) | Edit and generate Roland S-1 sounds: types, AI, A/B, LFOs, velocity; your sounds in Multi Sound |
| [Multi Sound (Program Change)](./SYCORE_DEVICE_PROGRAM_CHANGE.md) | Banks and presets of every device — PC templates, imports (Virus, Analog Lab, K1, JSON) |
| [Sampler](./SYCORE_SAMPLER.md) *Beta* | 7-pad multi-bank sampler — velocity, pitch, ADSR, lo-fi, granular |
| [Freesound.org Browser](./SYCORE_FREESOUND_BROWSER.md) | Search, preview and use sounds from freesound.org |

## Ableton Live

| Guide | Description |
|-------|-------------|
| [Link & Rig Controller — Guide](./SYCORE_ABLETON_LIVE_GUIDE.md) | SY.CORE Link devices, track layout and recording, Rig Controller |
| [SY.CORE for Ableton Live](./SYCORE_FOR_ABLETON_LIVE.md) | For musicians: generate and play inside Live |
| [SY.CORE per Ableton Live (IT)](./SYCORE_FOR_ABLETON_LIVE_IT.md) | La stessa guida, in italiano |

## And also

| Guide | Description |
|-------|-------------|
| [Samples Machine](./SYCORE_LOOP_MACHINE.md) | 24-pad loop player with quantized starts, mixer and sets |
| [Audio Looper](./SYCORE_LOOPER.md) *Beta* | Sample-accurate looper for live playing |
| [Audio Capture](./SYCORE_AUDIO_CAPTURE.md) | Record audio inside SY.CORE |
| [DECK](./SYCORE_INSTRUMENT_COCKPIT.md) | Performance console — controllers, apps and instruments |
| [Live Set](./SYCORE_LIVE_PERFORMANCE_PAD.md) | Pad-based panel for sounds and sequences on stage |
| [Live Timeline](./SYCORE_LIVE_TIMELINE.md) | Arrangement timeline — segments, MIDI and tempo markers |
| [Step Sequencer](./SYCORE_STEP_SEQUENCER.md) | Style-based algorithmic sequencer, 8 slots |

## Platform

| Guide | Description |
|-------|-------------|
| [AI Agent](./SYCORE_MODULE_MANAGER.md) | The AI provider for the AI Prompt: setup, your key, where AI is used |
| [Personal profile (optional)](./SYCORE_PERSONAL_PROFILE.md) | No registration needed; a profile only for notifications, Freesound and AI keys |
| [User Session — Backup & Restore](./SYCORE_SESSION_MANAGER.md) | All your data in one file, and back |

<!-- guides:end -->

---

*Last updated: 2026-12-07*
