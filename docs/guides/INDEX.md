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

## Overview & Presentation

| Guide | Description |
|-------|-------------|
| [SY.CORE Overview](./SYCORE_COMMERCIAL_PRESENTATION.md) | Full product overview — the problem, the solution, and the ecosystem |
| [Workspaces](./SYCORE_WORKSPACES.md) | Home and the six workspaces (Desktop, Studio, Arranger, Performance, Sound Design, MIDI Flow): what each opens, the Rig's row knobs, capture clips in the Piano Roll, play views |
| [Generative Engines](./SYCORE_GENERATIVE_ENGINES.md) | Drums, sequences, basslines, chord progressions and songs written for you: shared styles, one key, GEN on stage |
| [SY.CORE with Ableton Live — Link & Rig Controller](./SYCORE_ABLETON_LIVE_GUIDE.md) | The complete guide: SY.CORE Link devices, track layout and recording, Rig Controller (Trigger sync, arming, Density, Fill, GEN, key, Launchpad) |
| [SY.CORE for Ableton Live](./SYCORE_FOR_ABLETON_LIVE.md) | For musicians: generate and play inside Live with SY.CORE Link and the Rig Controller ([italiano](./SYCORE_FOR_ABLETON_LIVE_IT.md)) |
| [SY.CORE Advantages](./SYCORE_ADVANTEGES.md) | Why a browser-based app beats traditional desktop software |
| [Manifesto](./MANIFESTO.md) | Why SY.CORE exists — the personal story, principles, and the role of AI as a tool |
| [Note for Entrepreneurs](./SYCORE_FOR_ENTERPRENEURS.md) | Licensing notice regarding preset distribution |

## MIDI

| Guide | Description |
|-------|-------------|
| [Connecting Your MIDI Devices](./SYCORE_MIDI_SETUP.md) | Step-by-step setup procedure — connect hardware, register devices, configure routing, map controls |
| [Devices](./SYCORE_MIDI_DEVICES.md) | Auto-discover and register your devices; rename virtual instruments |
| [MIDI Flow](./SYCORE_MIDI_FLOW.md) | Visual drag-and-drop MIDI routing canvas with per-connection note-range filters (keyboard splits), MIDI channel filters, app→device cable filters, per-instrument note latch, reconnect input button, multi-channel conflict guard, and collapsible canvas nodes |
| [Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md) | Visual canvas for designing custom MIDI controller layouts — auto-generate surface layouts from built-in templates (Akai MIDI Mix, Launchpad Mini MK1, Launchkey 49 MK4), SysEx init strings, virtual instrument CC table, DECK navigation actions |
| [General Settings](./SYCORE_MIDI_GENERAL_SETTINGS.md) | Global channel defaults, clock/transport, Block Incoming Clock Thru (prevents MIDI echo), Smart Latch, config presets |
| [MIDI Capture](./SYCORE_MIDI_CAPTURE.md) | Record, view, and export MIDI events in real time — IN/OUT range cursors editable as text, playback routed as a MIDI Flow app source |
| [Multi Sound — Program Change Browser](./SYCORE_DEVICE_PROGRAM_CHANGE.md) | Browse and send Program Change messages — PC template assignment per device, import Access Virus .syx, Arturia Analog Lab db.db3, Kawai K1 .syx, Standard JSON, and .mfprojz banks. Virtual instruments show all 16 channels. Copy Map. |
<!-- | [MIDI Manager](./SYCORE_MIDI%20MANAGER.md) | Unified MIDI control center — routing, mapping, and device management |
| [Routing](./SYCORE_MIDI_ROUTING.md) | Configure MIDI routing flow |
| [Performance](./SYCORE_MIDI_PERFORMANCE.md) | Source-to-output routing matrix — controls |
| [Mapping](./SYCORE_MIDI_MAPPING.md) | MIDI CC → application parameter |
| [Actions](./SYCORE_MIDI_ACTIONS.md) | Per-device app action binding — maps MIDI CC/Note inputs to high-level SY.CORE actions (e.g. start sequencer, toggle looper, change preset). |
| [Sync](./SYCORE_MIDI_SYNC.md) | Cross-subsystem transport synchronization matrix | -->


---

## Sound Engine

| Guide | Description |
|-------|-------------|
| [Roland S-1 Adaptive Generator](./SYCORE_SOUND_ENGINE_S1.md) | Preset identity, real-time parameter control, modulation, and performance integration |
| Arturia Microfreak Adaptive Generator BETA | Preset identity, Sysex Sync, parameter control, modulation, and performance integration |


---

## Audio

| Guide | Description |
|-------|-------------|
| [Audio Capture](./SYCORE_AUDIO_CAPTURE.md) | Record audio directly within SY.CORE via the mic toolbar panel |
| [Audio Looper](./SYCORE_LOOPER.md) | Sample-accurate looper for live instrumental and digital performance *(Beta)* |
| [Samples Machine](./SYCORE_LOOP_MACHINE.md) | 24-pad simultaneous loop player with sync-quantized starts, mixer, Performance Sets, and Capture integration |
| [Sampler](./SYCORE_SAMPLER.md) | 7-pad multi-bank sampler with MIDI velocity, chromatic pitch-shifting, ADSR envelopes, lo-fi modes, and granular synthesis |
| [Backing Track Player](./SYCORE_BACKING_TRACK_PLAYER.md) | Dual-slot playback engine with crossfade, playlist, and MIDI sync |
| [Freesound Browser](./SYCORE_FREESOUND_BROWSER.md) | Search, preview, and inject sounds from freesound.org into playlists, loop pads, or Audio Capture |

---


## Live Performance

| Guide | Description |
|-------|-------------|
| [DECK](./SYCORE_INSTRUMENT_COCKPIT.md) | Performance console — controllers, apps, and instruments with live patches, channels, hover-to-highlight routing, custom background image, save/recall Performance Set, independent Play/Stop for Drum Machine and Chord Prog |
| [Live Timeline](./SYCORE_LIVE_TIMELINE.md) | Visual arrangement timeline in bars:beats format with bar-number rulers — segments, MIDI markers (including chord-prog markers), tempo markers, and transport control |
| [Drum Machine](./SYCORE_DRUM_MACHINE.md) | 11-track 16-step pattern sequencer with A–H sequence banks, Fill, Repeater, style generation, REC SYNC, Patterns DB, Euclidean Pattern Generator, Bassline generator (uses 3 tracks) |
| [Chord Progression Sequencer](./SYCORE_CHORD_PROG_SEQUENCER.md) | Step-based harmonic sequencer — 8 slots (A–H) chainable, chord library, chord suggestion modal with favorites, custom chord assignment via MIDI capture, per-step arp rate override, step copy/paste, save/load all 8 slots, chord-prog timeline markers, import standard MIDI files |
| [Sequencer](./SYCORE_SEQUENCER.md) | Chromatic piano-roll-style step sequencer — 12-note vertical bars per step (C–B), per-step octave/accent/probability, P1–P8 parameter locks with a per-lane Targets table (device, CH, CC per parameter), independent MIDI Flow app with own IN/OUT and pattern storage |
| [Sequencer — Generate](./SYCORE_SEQUENCER_GENERATE.md) | Generate options at a glance — Style, Key / Scale, octaves, Density, Rhythm (Wgt / Eucl / Rnd), Melody (Line / Classic), Chords, Arpeggio, P1–P8 RND%, Follow; Vary / Mutate (lock); links with Chord Prog, Rig and Map |
| [Step Sequencer](./SYCORE_STEP_SEQUENCER.md) | Algorithmic composition engine with style-based generation — 8 pattern slots (A–H) |
| [Arpeggiator](./SYCORE_ARPEGGIATOR.md) | Generates note patterns from held chords — now a routable MIDI Flow app with its own IN port and per-cable note-range filters |
| [Note Latch](./SYCORE_NOTE_LATCH.md) | Independent MIDI IN/OUT app that holds incoming notes after key release — configurable Max Notes, FIFO/BLOCK mode, cable-able on the MIDI Flow canvas |
| [Keyboard Split](./SYCORE_KEYBOARD_SPLIT.md) | MIDI Flow app: a controller split into note ranges, each on its own MIDI channel (transpose, Learn, overlaps layer); Pitch / Mod wheel to one split each |
| [MicroFreak Editor](./SYCORE_MICROFREAK_EDITOR.md) | Arturia MicroFreak: read presets over SysEx, front-panel editor, generator / Mutate, Mod Matrix and LEDs, Write to slot 449–512 (Auto), Sound Design: new presets from Init / copy / Generate |
| [Live Performance Pad](./SYCORE_LIVE_PERFORMANCE_PAD.md) | Pad-based performance panel for triggering sounds and sequences on stage |
| [Audio Mixer](./SYCORE_AUDIO_MIXER.md) | Per-channel volume/mute/solo with EXT mode (disables CC#7 for hardware that doesn't support it), MIDI mappable via Controller Designer |

---

## Platform

| Guide | Description |
|-------|-------------|
| [Module Manager & AI Settings](./SYCORE_MODULE_MANAGER.md) | Configure which modules are enabled in the UI and set up AI providers for generative features |
| [Personal profile](./SYCORE_PERSONAL_PROFILE.md) | SY.CORE works without registration; an optional profile only for notifications, the Freesound key and the AI key — encrypted with its password |
| [User Session — Backup & Restore](./SYCORE_SESSION_MANAGER.md) | Export your full user data set (presets, Chord Progressions, MIDI Flow routing, Controller Designer & Mixer configs, mappings, settings) to a single JSON file and restore it later |

---

*Last updated: 2026-08-31*
