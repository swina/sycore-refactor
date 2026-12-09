# Workspaces — MIDI Flow, Studio, Arranger, Performance, Sound Design and Desktop

> One screen per way of working: the panels of a scenario side by side, the others closed. What plays keeps playing.

---

## Switching

**Home** (footer, left) shows the workspaces on the studio picture: the tablet is Arranger, the top rack Sound Design, the audio interface MIDI Flow, the Launchpad Performance, the synth Studio — click one (or its box below). It shows at every start while the setup loads under it, then **Continue** (the last workspace) or **Start** (the first time: Studio) closes it. **Alt+1…6** switch from anywhere: 1 MIDI Flow, 2 Studio, 3 Arranger, 4 Performance, 5 Sound Design, 6 Desktop. **MIX** (footer) opens / closes the Audio Mixer in any workspace (right-click: MIDI Learn). **Playlist** (footer) shows / hides the floating track player; **▶** next to it plays the playlist from its first track (shown only with a playlist loaded).

The **workspace switch** is in the footer: **MIDI Flow | Studio | Arranger | Performance | Sound Design | Desktop**. The workspace of the last session comes back at start. All the toolbar's controls: [The Toolbar](./SYCORE_TOOLBAR.md).

| Workspace | What it does |
|---|---|
| **Desktop** | Your own desktops (was *Classic*): open any app from the launcher, place and size it freely, then save the arrangement as a desktop and load it back whenever you want (below). The last desktop used comes back at start; with none, Desktop is empty (every panel closed, the Audio Mixer stays). |
| **Performance** | The stage: the **song** (the Session Browser without its Slots pane), the Rig's controls with Play, the Rig (Launchpad layout) and the **Virtual Device** (bottom right) side by side — **Mixer** (Rig Controls, under Performance) opens the Audio Mixer floating over them; the Map · Live Instruments only while SY.CORE Link is connected. The players are not shown: the song drives them. Lighter visual effects (no blur, no transitions). |
| **Arranger** | Building the song: the **Session Browser** alone, full screen, in EDIT (sections, lanes, clips, its Slots pane, Save presets, Preview); the engines play on behind it. |
| **Sound Design** | The sound of each device. Left: the **sound devices** cabled in MIDI Flow (instruments and virtual instruments, with their image from MIDI Devices). A click opens its editor in the middle — **Roland S-1**: the Sound Engine (its sounds: Multi Sound's **Sound Library** bank); **Arturia MicroFreak**: the MicroFreak Editor; any other: the **Virtual Device**, large (face and sounds, the open bank's categories — a click sends the first preset — and the controls) — and takes **Multi Sound** (banks and presets, right) to it. The editor shown comes back next time. The Sound Folder, the Program Change drawer, the Sampler and Freesound stay open when opened here. |
| **MIDI Flow** | The setup, what goes where: **MIDI Flow** large on the left (devices grouped as Instruments / Virtual Instruments / Controllers, the canvas, the apps A–Z on the right), **Projects** on the right — the projects and the MIDI Flow setups: a click shows what is in one, **Load** loads it. MIDI Devices, the Virtual Device, the Controller Designer, Live Input, the controller profiles, the FM-1 and the MIDI Monitor stay open when opened here. |
| **Studio** | Composing and trying parts: the players, the Rig's controls and the Rig side by side (tiled, no overlap), every other panel closed, lighter visual effects. **Play** here never starts the song: each row loops the slot picked on it, so every slot can be tried on its own. A capture pad (Rig › Captures, or the Launchpad's C1–C8) opens in **MIDI Capture**'s Piano Roll with a right-click (it floats over Studio and Performance). |

### What each one looks like

**Home**

<img src="../../public/help/guides/workspaces/workspaces-home.webp"/>

**MIDI Flow**

<img src="../../public/help/guides/workspaces/workspaces-midi-flow.webp"/>

**Studio**

<img src="../../public/help/guides/workspaces/workspaces-studio.webp"/>

**Arranger**

<img src="../../public/help/guides/workspaces/workspaces-arranger.webp"/>

**Performance**

<img src="../../public/help/guides/workspaces/workspaces-performance.webp"/>

**Sound Design**

<img src="../../public/help/guides/workspaces/workspaces-sound-design.webp"/>

**Desktop**

<img src="../../public/help/guides/workspaces/workspaces-desktop.webp"/>

### Desktop: your desktops

In **Desktop**, the footer shows the desktop's menu next to the workspaces (**🖥 name ▴** and **💾**):

- **💾 Save** — the apps open now, their places and sizes, into the current desktop (none yet: asks a name).
- The menu: your desktops — a click loads one (its apps open where they were, the others close; from another workspace it switches to Desktop); **✎** rename, **🗑** delete (its apps stay open). **Save as…** saves a new one; **New** an empty desktop (every app closed, your desktops kept).
- The **last desktop used** comes back at start and when you switch back to Desktop — as it was **saved** (changes not saved are not kept).
- Places are kept as parts of the screen: a desktop fits a window of another size. The Audio Mixer and the apps open in the background for MIDI stay open.
- **Play view / Edit** here too (as in Studio) on the Rig Controller, Drum Machine, Chord Prog, Sequencer, Session Browser and Audio Mixer: Play view folds the settings away (the Rig Controller: the Launchpad filling the panel) and lets the panel be made as small as in Studio; each one's choice is saved with the desktop.
- **Rig Controls** — the central column of Studio and Performance (Transport / Clock, Performance, Now / Next, Play) — is an app of its own too: APPS › Performance Tools › **Rig Controls**. Open it, place it, save it with the desktop; outside Studio / Performance it has a title bar with **✕**.

Switching never stops the music: the Drum Machine, Chord Prog and Sequencer play on whether their panels are open or not.

---

## Apps (footer › MENU)

Every app, to open it on top of the workspace: the **☰ MENU** button at the left of the footer.

<img src="../../public/help/guides/workspaces/workspaces-apps-pinned.webp" width="720"/>

- **On the left** — **Pinned** first (your apps), then the app types: MIDI Configuration, Sound Design, MIDI Tools, Audio Tools, Performance Tools, System, each with how many apps it has. The one you chose last opens next time.
- **On the right** — the apps of the type chosen: click one to open it. **Beta**, **Prototype**, **Ableton Live** say what kind of app it is; in Pinned and in a search the type is written under the name.
- **☆ Pin** — the star on an app (on hover; yellow when pinned): it goes to **Pinned**. Click the yellow star to take it out.
- **Search apps** — type a name: the apps of every type that match. **Enter** opens the first one.
- **Esc** or **✕** closes it.

<img src="../../public/help/guides/workspaces/workspaces-apps-type.webp" width="720"/>

A MIDI dial mapped to the main menu (MIDI Learn) scrolls through the same apps, Pinned first.

## The song on stage (Performance)

<img src="../../public/help/guides/workspaces/workspaces-performance.webp"/>

The Session Browser shows the song as in EDIT — sections, lanes and their clips (the section playing in green, each clip's preset), Bar / Section / Now → Next, Play · Hold · Pause · Stop song (Stop rewinds: the next Play starts from the first section; Pause: Resume goes on from its section), M / S per lane, In / Out and X-fade (another song: fade out, X-fade bars of silence, fade in), ● Save presets (EDIT: the presets changed while it plays go into the clips), the Tracks / Capture / Samples lanes (a library backing track, the Rig's capture pads C1–C8, a sound from the Sound Folder Browser — right-click a Tracks / Samples slot) — without the **Slots** pane (dragging slots into the song: **EDIT** in its header). Everything goes to the Rig engine: it plays with the Rig panel closed.

The **Audio Mixer** (Mixer button) has a thin header in Performance: its configuration name, EDIT (the full header: save / load, assignments) and the window buttons — the sliders get the room.

---

## The Studio layout

<img src="../../public/help/guides/workspaces/workspaces-studio.webp"/>

| Column | Panels |
|---|---|
| **Left** | **Drum Machine**, **Chord Prog**, **Sequencer** (play views) |
| **Middle** | **Rig Controls** — Transport / Clock (Play / Stop, TAP, − / +, Round, the tempo knob), Performance (Fill with *Auto* and *Now / Bar*, key, the focused track's knobs (the lane picked with its button, **◀ / ▶**, a MIDI-learned control, the PC keys **1–5**, or the Virtual Device's **CH − / +**: the lane cabled in MIDI Flow on that channel; SEQ / BAS / ARP also show that lane in the Sequencer) — under them, for CHR / SEQ / BAS / ARP, **Transpose** (each click the next step: 0 +12 +24 +12 0 −12 −24 −12 0…, MIDI-learnable), and for SEQ / BAS / ARP the lane's own **Key** CP / Own / Key / Stay; all of these kept **per slot A–H** — the slot playing takes the changes, another slot brings its own (the slot shown next to *Knobs →*), saved with the session — Generate mode), Safety (Panic, → INT, Undo, Shift), with row S on Captures **Harmony** (a capture slot driving the Seq / Bass / Arp lanes), **Now / Next** (the chord sounding over the next one) right above a big **Play** (the Controller template: in the Rig's EDIT); they work with the Rig panel closed |
| **Right** | the **Rig Controller** (its Launchpad layout, labels on) and — with Ableton Live set up in MIDI Flow ("Live (M4L)") — **Map · Live Instruments** under it while SY.CORE Link is connected, the **Virtual Device** in its place while it is not |

A panel moved or resized by hand stays there in Performance (remembered per user); **↺** puts them back on their tiles. Every panel resizes from any edge or corner, by mouse or touch, and can be made smaller than on the Desktop.

### The row knobs (Rig Controls)

The focused row's **Density**, **Swing**, **Gate** and **Intensity** act on the real apps in LIVE; every one can be MIDI-learned (right-click; a learned knob gets an amber ring).

| Knob | 127 / 0 | Rows |
|---|---|---|
| **Density** | 127 as written; lower thins the weakest steps of the bar out | Drum, Seq, Bass, Arp (on the Arpeggiator: its octave) |
| **Swing** | 0 as written; higher delays the off-beat 16ths, up to half a 16th (the app's own swing if larger) | Drum, Seq, Bass (lane or bassline), Seq Arp lane — not the Chord Prog, not the Arpeggiator |
| **Gate** | 127 notes as long as written; lower shortens them, down to 10% | Drum, Seq, Bass, Seq Arp lane, Chord Prog — not the Arpeggiator |
| **Intensity** | 127 as played; lower scales the velocity / CC 7 | every row (on the Arpeggiator: its rate) |

Under Intensity, with **SEQ**, **BAS** or **ARP** picked, **Mod ON / OFF** — each lane its own (on by default, saved): **ON** the lane sends its **P1 / P2** CCs on every step — or, with **P1–P8 → Targets**, the table's CCs (and, Main lane, to Map · Live Instruments); **OFF** it doesn't, so an external controller can drive those CCs on the instrument without being overwritten. Notes play as before. Right-click: MIDI Learn (`rig_seq_mod_<seq|bass|arp>`, a press toggles).

### Capture clips in the Piano Roll

Right-click a capture pad: its clip opens in MIDI Capture on its own bar grid, from its 1, with the notes **as played** (not yet quantized). **Q** with a grid (1/16 · 1/8 · 1/4) snaps the note-ons and ends; drag notes in time and pitch, change length and velocity, Ctrl+click adds, right-click a note: menu. **IN** / **OUT** (bar.beat.sixteenth) and **Apply length** set the clip's length in whole bars (IN 1.1.0, OUT 3.1.0 = 2 bars; OUT can go past the last note to lengthen it). **Save to C#** writes it back to the pad (the clip before is kept in History › Capt); **Cancel** leaves it. The notes captured in MIDI Capture before come back after either.

### Capture clips follow the chords

A capture clip playing moves onto the chord, as the Sequencer follows it:

- **the Chord Prog's** chords (no cable needed), from the step its chord sounds on;
- **a chord played into Live Perf's IN** (the inputs cabled into it in MIDI Flow; none cabled: every input) while nothing is being recorded — the lowest note held is the root, with three notes or more the clip is fitted to that chord. Channel 10 (drum pads) doesn't move it.

The clip moves **by scale degree in its own key** (in C major, a D moves C-E-G to D-F-A) and, when the chord's notes are known, its strong steps land on a chord tone. Its key is the Chord Prog's when it was recorded with the Chord Prog playing, otherwise detected from its notes. The last chord stays until **Stop**, which puts the clips back as recorded. In the Piano Roll banner: **Follow on / off** (on by default; off for a clip all on channel 10, i.e. drums) and the clip's **Key** (tonic and scale), saved with **Save to C#**.

### Harmony: a capture clip drives the Sequencer lanes

With the Rig's row S in **Captures** mode, Rig Controls › Performance shows **Harmony**: the chip **C1…C8** is the capture slot being set (a click: the next one; pressing a capture pad picks it too), and **Seq · Bas · Arp** are the lanes it drives — any of them, all three at once. Each slot keeps its own, saved on its clip: the Piano Roll banner shows the same **Harmony Seq / Bas / Arp** buttons, saved with **Save to C#**.

While a slot with lanes picked plays, those lanes follow **its notes sounding** as the **Key** mode does — the lowest note is the root, three or more notes are the chord Fit CHD fits to — and the **Chord Prog doesn't move them**, whatever their Key (CP / Own / Key / Stay). Several slots on the same lane: their notes together. The clip itself plays **as recorded** (it is the harmony: it doesn't follow the chords, so its Follow is hidden). When no slot drives a lane any more (the clip ends, Harmony switched off, **Stop**), the lane goes back to its own Key.

### Capture pads: in the session, and as a MIDI file

The 8 capture pads belong to the **session** (each session has its own; loading a session brings its pads). **Export .mid** (Rig › Captures, under the sets) saves the pads as one MIDI file — a track per pad (C1…C8), the notes as they play, each track as long as its loop — for a DAW; the Piano Roll's **MIDI** button, with a clip open, exports that clip alone.

### Sessions: New is empty

In the Session Browser, **+** (New session) saves the session you are in and starts an **empty** one: no chords in the Chord Prog, no Drum Machine steps (the kit's sounds stay), new Sequencer banks on every lane, one blank song, the capture pads empty. The tempo, the key and the Rig's settings stay. Only with everything stopped. To start from a copy of a session instead: **Duplicate**.

### Play views

The players show **what plays**, in one colour scheme with the Rig (dark amber filled · amber blinking queued / armed · full amber playing). **EDIT** in the header opens the full panel; **Play view** in the full panel's header goes back.

| Player | Play view | Header |
|---|---|---|
| **Drum Machine** | sequences A–H, a beat bar, every pad of the sequence; with a bassline in use the last three rows are **BASS 1–3** (purple). The pads edit as in the panel: click a step on / off, right-click for velocity, accent, ratchet, tie; on BASS rows the wheel changes the note and a double-click takes it from MIDI (the bassline shown: the Rig's bass part's own sequence, else the drums'); a row's name previews its pad | EDIT · **style** menu (what GEN writes) |
| **Chord Prog** | slots A–H, the slot's chords, each with its **length** (`1/1`, `1/4`…), the chord sounding lit | EDIT |
| **Sequencer** | banks A–H, **Steps** (2–64), **Time** and **Direction** (right-click each: MIDI Learn `seq_steps`, `seq_time`, `seq_direction` — a knob sweeps the values, a note steps to the next), the pattern on one row (low cells: each step's note, its background the **velocity** — green low < 70, orange medium, red high ≥ 105; **click** a step to turn it on / off, its notes kept), the step sounding lit | EDIT · the bank's **style** menu |
| **Now / Next** (Rig Controls, above Play) | the chord sounding and the next one with their lengths, a bar filling over the chord | — |

With an app's **Chain** on (its panel, or the Rig's Drum / Chord / Seq Chain), its play view shows a **Chain** strip under the slots: the chain's entries in order (the Drum Machine's empty ones as `·`, they play on the one before), the one playing in red.

### Map · Live Instruments

A slim header (as the players). Its 16 slots: **TILES** (drag a slot up / down), **SLIDERS** (two rows of eight vertical faders filling the panel — a finger on a fader sets the value there) or **KNOBS** (two rows of eight encoders drawn like Live's — bipolar ones such as Pan from 12 o'clock — dragged up / down), cycled in its header and remembered; the track (◀ menu ▶), FOLLOW and Pickup are in the header too. A value moved on the screen goes straight to Live (no pickup); an encoder picks the new value up again.

## Session — nothing Generate replaces is lost

Generate writes into the slot in use (Drum sequence, bassline, Chord Prog slot, Sequencer bank), and the slots save themselves: an edit not saved elsewhere was gone after the next Generate. Now every Generate — from the panels, the Rig (pads, GEN rows, Launchpad), MIDI or the AI — keeps in the **session**:

- the slot's content **before** it (the first time a slot is touched: **Start**, as it was when the session began; then **Before**, only when it changed since the last take — an edit made by hand between two Generates);
- what it **made** (**Gen**, or **AI**).

**Session** (Rig Controls, next to *Generate*, or the footer's ⟲ button) lists them, newest first, filtered by app (Drum · Bass · Chord · Seq), with the time and a summary (the style and hits, the chords, the key and style). **Load** puts a take back into its slot — or, choosing another one in its menu, into a free slot / bank to keep it; what was in the slot is kept as a take first, so a Load can be undone too. While playing, a take loaded into the slot playing is heard at once. ✕ deletes a take; **Clear** (twice) empties the session and starts a new one.

The session stays across reloads and restarts until cleared (in the browser, per user), up to the last 60 takes per app — the **Start** takes always stay.

---

See [SY.CORE with Ableton Live](./SYCORE_ABLETON_LIVE_GUIDE.md) for the Rig Controller, its Launchpad layout, Fill, Repeat and Live's transport and tempo.
