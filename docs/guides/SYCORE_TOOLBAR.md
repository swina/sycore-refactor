# The Toolbar

The bar at the bottom of the window is always there, in every workspace. From left to right it holds the
way around the app, the track player, where you are (project, session, workspace), the transport and the
clock, what is playing now, and the tools you reach for at any moment: the mixer, Panic, History, Backup,
the guides.

<img src="../../public/help/guides/toolbar/toolbar-full.webp"/>

Hover any control to see what it does. Most of them can be played from a controller: **right-click → MIDI
Learn** (MIX, Panic, and the transport from the Rig Controls and the Controller Designer).

---

## Getting around

<img src="../../public/help/guides/toolbar/toolbar-left.webp"/>

| Control | What it does |
|---|---|
| **⌂ Home** | The workspaces on the studio picture: click one to open it. **Alt+1…6** switch from anywhere — see [Workspaces](./SYCORE_WORKSPACES.md). |
| **☰ Menu** | The **Apps**: every app, by type, with your pinned ones first; open one on top of the workspace. |
| **❐ Open Apps** | Shown when apps are open: a fan of the open apps — click one to bring it to the front (a minimized one comes back). |

## The track player

| Control | What it does |
|---|---|
| **⚙ Library & Playlist** | Your audio tracks (mp3, ogg, wav) and the playlist. While a playlist plays it shows the track number (3/12). |
| **Playlist** | Shows / hides the **floating player**: previous, play / pause, next (with crossfade), loop, the progress, the volume, the time, and the track's key and BPM. Drag it anywhere; double-click its handle to put it back above the toolbar. While a track plays it stays on screen. |
| **▶** | Plays the playlist from its first track (shown only when a playlist is loaded). |

More in [Tracks Player](./SYCORE_BACKING_TRACK_PLAYER.md).

---

## Where you are, the transport, what plays

<img src="../../public/help/guides/toolbar/toolbar-context.webp"/>

| Control | What it does |
|---|---|
| **Project** (📁 name) | The current project: your setup (MIDI Flow) and your controllers. Click to switch to another project, create one from what is on screen, rename, duplicate, export it to a file (setup and presets included), import one (added as a new project, nothing of yours overwritten), delete. |
| **Session** (◎ name) | The current session: click for the **Session Browser** — your sessions and their songs, and the song open. A session chosen while playing loads at the next stop. |
| **MIDI Flow · Studio · Arranger · Performance · Sound Design · Desktop** | The workspace switch. Each workspace keeps its own panels; what plays keeps playing when you switch. In **Desktop** the toolbar also shows your desktops' menu and 💾 to save one. |
| **↺** | Reset layout: the workspace's panels back to their places. |
| **■ Stop** | Stops every app and sends a MIDI Stop to the devices. There is no global Play: each workspace has its own (the apps, the Rig Controls). |
| **Clock & sync** (⟳) | Opens the **Clock & sync** window (below). With an external clock a chip shows its source, BPM and position (amber and blinking if the clock is lost: SY.CORE goes on on its own clock; **AUDIO** if the computer can't keep up). |
| **001:1:1** | The position: bar, beat, step. |
| **BPM** | The tempo when SY.CORE is the master: type a value (20–300). |
| **Chord** (♫ Cm7) | Shown while the Chord Progression plays: the chord playing now. |
| **Drum position** | Shown while the Drum Machine plays: its bar and beat. |
| **Virtual Device** (≡ ▾ 01 ▴ name) | The Virtual Device's channel and the preset on it: **▾ ▴** change the channel, the icon opens the Virtual Device. See [Multi Sounds](./SYCORE_DEVICE_PROGRAM_CHANGE.md). |
| **Control set** (PERFORM) | What your controllers do now — **Perform**, **Rig** or **Live** (with Ableton Live): click to switch. See [Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md). |
| **Controller presets** (⬚ 0) | How many controller presets are on; hover to turn each on or off. |

A red **● REC** appears when Audio Capture is recording: click it to open the recorder.

### Clock & sync

<img src="../../public/help/guides/toolbar/toolbar-clock-sync.webp"/>

- **Arm Record** — records (in the Piano Roll) from the first app that plays, or from the external clock's Start, and stops with the transport; the field sets the beats to wait.
- **Count-in** — before a Play on SY.CORE's own clock: count these bars first (a countdown on screen; click it, Play again or Stop to cancel). Never on an external clock's Start.
- **Source** — **Internal (INT)**: SY.CORE is the master, at the toolbar's BPM. Or a MIDI input: SY.CORE follows its clock, Start / Stop and Song Position. With an external source you can also forward its clock to your devices, and use the **Control Map**: notes on one channel of that port select slots in the apps (Ableton Live's clips as a control sheet).
- **SY.CORE Link** — connects to the SY.CORE Link device in Ableton Live: Live's transport as the clock, and a *Live (M4L)* destination in MIDI Flow. See [Link & Rig Controller](./SYCORE_ABLETON_LIVE_GUIDE.md).
- **Devices that get SY.CORE's clock** — every output, with its Clock and Start / Stop. A device that should follow and doesn't: turn on **SYNC** (clock) and **TRSP** (Start / Stop) on its card in [MIDI Flow](./SYCORE_MIDI_FLOW.md). A device with its own sequencer (MicroFreak, FM-1, SEQTRAK, a drum machine) starts its sequence at every Play with Start / Stop on; to start it yourself from its keys, keep SYNC on and TRSP off.

More in [Global Transport](./SYCORE_GLOBAL_TRANSPORT.md) and [General Settings](./SYCORE_MIDI_GENERAL_SETTINGS.md).

---

## Tools

<img src="../../public/help/guides/toolbar/toolbar-tools.webp"/>

| Control | What it does |
|---|---|
| **MIX** | Opens / closes the [Audio Mixer](./SYCORE_AUDIO_MIXER.md) in any workspace. Right-click: MIDI Learn. |
| **⚠ Panic** | All Notes Off to every device: for a stuck note. Right-click: MIDI Learn. |
| **⟲ History** | What each Generate wrote over and what it made, by app (Drum · Bass · Chord · Seq): load a take back, export / import takes as MIDI. See [Sequencer](./SYCORE_SEQUENCER.md). |
| **Backup & Restore** | All your work in one file, and back — see [Backup & Restore](./SYCORE_SESSION_MANAGER.md). |
| **📖 Guides** | These guides, inside the app. |
| **👤 Profile** | Optional: only for notifications, Freesound and your AI keys — see [Personal profile](./SYCORE_PERSONAL_PROFILE.md). Grey while you use SY.CORE without one. |

---

## Related Guides

- [Workspaces](./SYCORE_WORKSPACES.md) — Home and the six workspaces
- [Global Transport](./SYCORE_GLOBAL_TRANSPORT.md) — one clock for every app and device
- [MIDI Flow](./SYCORE_MIDI_FLOW.md) — SYNC and TRSP on each device's card
- [Audio Mixer](./SYCORE_AUDIO_MIXER.md) — the MIX button
