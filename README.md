# SY.CORE

![SY.CORE Home: the workspaces](./public/help/guides/workspaces/workspaces-home.webp)

> Chords, patterns and grooves generated while you play — in the browser, in time with your hardware rig and with Ableton Live.

**[Open the app](https://sycoreapp.vercel.app)** · **[Website](https://sycore-website.vercel.app)** · **[Ableton Live devices](https://github.com/swina/sycore-ableton/releases/latest)** · [Changelog](./CHANGES.md)

SY.CORE is a local-first web app for electronic musicians: generative instruments (Chord Prog, Sequencer, Drum Machine, Arpeggiator), a MIDI Looper, MIDI routing and mapping for a hardware rig, hardware editors (Arturia MicroFreak, Roland S-1), audio tools, and a performance layer driven from a Launchpad and a MIDImix. It runs in Chrome or Edge with no installation and no login, and keeps working offline; with **SY.CORE Link** it plays inside an Ableton Live set, on Live's clock.

---

## Generate and play

The four generative apps share one idea: generate, launch and reshape the music while it plays — not prepare clips beforehand.

- **Chord Prog** — harmonic sequencer with 8 slots (A–H) chainable into an arrangement, chord library and suggestions, Chord / Arp per step, MIDI file import, Now / Next display. It drives the key of the other apps.
- **Sequencer** — three lanes (Main / Bass / Arp), 8 banks (A–H), up to 64 steps, chain of 16. **Generate** by Style (16 styles), Key / Scale, octaves, Density, Rhythm (Weighted / Euclid / Random) and Melody (Line: a motif and its variation / Classic); Chords and Arpeggio modes; **Vary** changes only part of the pattern (a Turing-machine lock). P1–P8 per step (RND / LIN), each sent to its own targets (device, channel, CC). **Step REC** from the controllers. Save one bank or all of them. See [Sequencer — Generate](./docs/guides/SYCORE_SEQUENCER_GENERATE.md).
- **Drum Machine** — 11 tracks × 16 steps, A–H banks, Fill, Repeater, style generation, Euclidean generator, Patterns DB, a bassline generator.
- **MIDI Looper** — records what you play (notes and sustain pedal) into parts A–H per track, Q quantize on playback, Thru, a sound per part; played from the Launchpad's Looper page; a part opens in the Piano Roll, and a Sequencer lane can be copied into a part. See [MIDI Looper](./docs/guides/SYCORE_MIDI_LOOPER.md).
- **Arpeggiator**, **Note Latch**, **Keyboard Split** (several instances, Latch per split) and **Chord Root** — independent MIDI apps, cabled in MIDI Flow.
- **Step Sequencer** — the earlier algorithmic sequencer, 8 pattern slots.

Every Generate is kept in **History**, so nothing it replaces is lost; History and the session's slots export to MIDI files.

## Performance

- **Workspaces** — one screen per way of working, picked from **Home** (the studio picture) or **Alt+1…6**; switching never stops the music. See [Workspaces](./docs/guides/SYCORE_WORKSPACES.md).
  - **Studio** — compose and try parts: the players (play views, EDIT one click away), Rig Controls and the Rig; Play loops the slots picked.
  - **Arranger** — build the song: the Session Browser full screen (sections, lanes, clips, Tracks / Capture / Samples).
  - **Performance** — the song on stage: the song, Rig Controls, the Rig and the Virtual Device; the Audio Mixer floating.
  - **Sound Design** — the sound of each device cabled in MIDI Flow: its editor (S-1, MicroFreak, Virtual Device) and Multi Sound.
  - **MIDI Flow** — the setup: MIDI Flow and the Projects.
  - **Desktop** — empty: any app from the launcher, placed freely.
- **Rig Controller** — one panel, rows Drum · Chord · Seq · Bass · Arp: Trigger sync, arming, Mute / Solo, Intensity, Density, Fill, GEN and Mutate during playback, sections, Seq Free, Latch. Mapped to a Launchpad Mini MK1 and an AKAI MIDImix, or any controller through MIDI Learn and templates.
- **Live Timeline**, **Live Set** pads, **Samples Machine** (24 synced loop pads), **Deck** with Solo Performance Sets (Program Change recall A–H).

## Ableton Live — SY.CORE Link

Four Max for Live devices ([sycore-ableton](https://github.com/swina/sycore-ableton), GPL-3.0, a zip from the latest release):

| Device | What it does |
| --- | --- |
| **SY.CORE Link** | The bridge (one per set): SY.CORE follows Live's clock, tempo and position; Play / Stop and tempo of Live from SY.CORE; MIDI ports played on Live's beat |
| **Link Receive** | On each track that plays a SY.CORE app, on its channel |
| **SY.CORE Rig** | The Rig Controller's Launchpad layout inside Live |
| **SY.CORE Map** | Live instruments' parameters on 16 slots (tables for Drift, Analog, Simpler, Racks), moved from SY.CORE — including the Sequencer's P1 / P2 on any track (1.8) |

Setup and recording in Live: [SY.CORE with Ableton Live](./docs/guides/SYCORE_ABLETON_LIVE_GUIDE.md) · for musicians: [SY.CORE for Ableton Live](./docs/guides/SYCORE_FOR_ABLETON_LIVE.md) ([italiano](./docs/guides/SYCORE_FOR_ABLETON_LIVE_IT.md)).

## MIDI tools

- **Devices** — hardware auto-discovery, Virtual Instruments bound to a real port.
- **MIDI Flow** — drag-and-drop routing canvas: device → app and app → app, note-range splits, channel filters, multi-channel fan-out, saved configurations; cables "via SY.CORE Link" to play a port on Live's beat.
- **Mapping**, **Actions**, **Controller Designer** (draw your controller, Text boxes for notes, multi-select), **Monitor**, **MIDI Capture** (piano roll, export).
- **Virtual Device** — the devices cabled in MIDI Flow on one face: CC table (importable from a file), 8 sound slots, Multi Sound.
- **Sync** — one global BPM for every app; MIDI Start and Clock follow whatever SY.CORE is playing (Clock & sync shows who gets it).
- **Program Change** — custom banks per device and a built-in catalog (e.g. RS-802, HYBRID-12); Import JSON reads device exports as they are; imports from E-MU Emulator X3, MicroFreak, Pigments, SEQTrak, Bass Station, OsTirus and SQLite bank databases.
- **MIDI Diagnostics** *(beta)* — tests the real MIDI ports (clock in / out per port) and writes a JSON report to send with a MIDI problem.

## Sound design

- **MicroFreak Editor** — the Arturia MicroFreak's panel in the browser: presets read and written over SysEx (Write to slot, Category, My presets backup), Generate (Mod Matrix and the unit's samples too), Sequence Generator, Samples & Wavetables, MIDI Learn on every knob. See [MicroFreak Editor](./docs/guides/SYCORE_MICROFREAK_EDITOR.md) · [/microfreak](https://sycoreapp.vercel.app/microfreak).
- **Sound Engine** — Roland S-1 preset generation and management, beyond the hardware's 64 slots.

## Audio

- **Audio Capture**, **Audio Looper** *(beta)*, **Sampler** *(beta)*, **Backing Track Player**, **Freesound browser**.

## Platform

- **Module Manager** — turn off any app you don't use; it disappears from every toolbar and launcher.
- **Local-first, no login** — sessions, banks and libraries live in IndexedDB / localStorage, saved as you go; a profile is asked only for notifications, Freesound and AI. **Backup & Restore** of the whole setup.
- **Offline** — the service worker caches the app: after the first visit it opens and runs with no network.
- **In-app Guides** — the same pages as [`docs/guides/`](./docs/guides/INDEX.md), also on the website.

---

## Getting started

Requirements: **Node.js** 20.19+ or 22.12+, npm, and Chrome or Edge (Web MIDI).

```bash
git clone https://github.com/swina/sycore-refactor.git
cd sycore-refactor
npm install
npm run dev          # http://localhost:4100 (VITE_DEV_PORT to change it)
```

| Command | What it does |
| --- | --- |
| `npm run dev:refactor` | A second instance side by side: port 3999, its own IndexedDB (`sycore_2`) |
| `npm test` | Vitest unit and component tests |
| `npm run guide:shots` | The guides' screenshots, taken by Playwright from the app |
| `npm run build` / `npm run preview` | Production build in `dist/` and its preview (use it for timing tests with Live) |
| `npm run deploy:app` | The app on Vercel |
| `npm run deploy:website` | The website (the `website/` project, built by Vercel) |

Deploy details: [DEPLOY.md](./DEPLOY.md).

### Environment variables

| Variable | Description |
| --- | --- |
| `VITE_DEV_PORT` | Dev server port |
| `VITE_DB_NAME` | IndexedDB database name |
| `VITE_WEBSITE_URL` | The website link in the top bar |

---

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | [Vue 3](https://vuejs.org/) (`<script setup>`), [Tailwind CSS](https://tailwindcss.com/), [Lucide](https://lucide.dev/) |
| Language | JavaScript and [TypeScript](https://www.typescriptlang.org/) |
| State | [Pinia](https://pinia.vuejs.org/), [vue-router](https://router.vuejs.org/) |
| Build / tests | [Vite](https://vitejs.dev/), [Vitest](https://vitest.dev/) + Vue Test Utils |
| Audio / timing | [Tone.js](https://tonejs.github.io/), Web Audio API |
| MIDI | Web MIDI API, [webmidi.js](https://webmidijs.org/) |
| Ableton Live | Max for Live + Node for Max bridge over WebSocket ([protocol](https://github.com/swina/sycore-ableton/blob/main/docs/link-protocol-v1.md)) |
| Persistence | IndexedDB, localStorage, [sql.js](https://sql.js.org/) for bank imports |
| PWA / backend | [vite-plugin-pwa](https://vite-pwa-org.netlify.app/); Vercel functions + Upstash Redis for Web Push |

## Architecture

```
UI (Vue panels, play views, workspaces)
  │  read / write
Stores (Pinia: MIDI, UI, Chord Prog, Sequencer, Drum, Live Map, Rig…)
  │
Engines (src/core/engines: chord-prog, sequencer, drum… — run with their panel closed)
  │  notes / CC                      │  clock, tempo, map
Web MIDI ports                    SY.CORE Link (WebSocket) → Ableton Live
  │
Persistence (IndexedDB, localStorage)
```

- Engines are independent of their panels: the Rig Controller and Live drive them with the panels closed.
- Cross-app messages go through window events (`seq-generate`, `seq-bank-cue`, …) rather than shared component state.
- Panels are lazy-loaded; every change is persisted as it happens.

---

## Documentation

- [Guides index](./docs/guides/INDEX.md) — every app, MIDI tool and the Ableton Live setup
- [Manifesto](./docs/MANIFESTO.md) — why SY.CORE exists
- [CHANGES.md](./CHANGES.md) — what changed, newest first

## License

MIT. The Ableton Live devices ([sycore-ableton](https://github.com/swina/sycore-ableton)) are GPL-3.0.
