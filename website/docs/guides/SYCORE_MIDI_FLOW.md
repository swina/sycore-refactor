# MIDI Flow

> The setup, what goes where: your devices and SY.CORE's apps on a canvas, joined by cables. **Routing** says who plays what; **Control** says what each controller does.

<img src="../../public/help/guides/midi-flow/midi-flow-routing.webp"/>

---

## Where it is

The **MIDI Flow** workspace (footer, or **Alt+1**) shows it large, with **Projects** on its right. From any other workspace, the launcher opens it as a floating panel.

Changes apply **at once**: there is no Save needed for the routing to work. The footer's **● Live** says so, with the number of connections.

---

## Routing

Three columns:

| Column | What it holds |
|---|---|
| **MIDI Devices** (left) | The devices registered and online, grouped as **Instruments**, **Virtual Instruments** and **Controllers**; each with **IN** / **OUT** badges. The icon next to the title opens [MIDI Devices](./SYCORE_MIDI_DEVICES.md). |
| **Canvas** (middle) | What you dragged onto it, and the cables. |
| **MIDI Apps** (right) | SY.CORE's apps, A–Z. The icon on each opens the app. |

### Building a setup

1. **Drag** a device or an app onto the canvas.
2. **Connect**: drag from a node's **OUT** dot (green, right) to another node's **IN** dot (blue, left).
3. **Move** a node by its card; **✕** removes it with its cables.

Cable colours: **lime** device → device, **blue** device → app, **purple** from an app. A **dashed** cable has a filter on it.

### A cable's filter

Each cable has a **filter button** in its middle. It opens:

<img src="../../public/help/guides/midi-flow/midi-flow-cable.webp"/>

- **Note Range** — Low / High (0–127, the note name shown): only these notes pass. Split one keyboard: low half to the Drum Machine, high half to a synth.
- **MIDI Ch.** — only these channels pass (none ticked: all pass).
- **Out Ch.** — the channel(s) this cable sends on, over the device's OUT ch. On a **multipart** device you can tick several: layered parts (above: the Chord Sequencer on parts 5, 6 and 7 of the E-MU X3). **Device** goes back to the device's OUT ch. Not shown on cables into an app.
- **Remove Connection** deletes the cable.

Several apps can feed one multipart device, each cable on its own channel: Sequencer on CH 3, Seq Bass on CH 2, Drum Machine on CH 10 — one setup, one port.

### The apps

| App | OUT | IN (what it does with what arrives) |
|---|---|---|
| **Arpeggiator** | its arpeggio | the chord to arpeggiate |
| **Chord Root** | the root of the chord held, as a bass note | a chord |
| **Chord Sequencer** | the chords | a note starts it (panel open) |
| **Drum Machine** | the drums | a note starts it |
| **Keyboard Split** | each zone on its channel | a keyboard to split |
| **Live Perf** | the Rig's captures playing | what the captures record |
| **Note Latch** | the notes held | the notes to hold (several Note Latch nodes possible) |
| **Piano Roll** | MIDI Capture's piano roll | — |
| **Sampler** | its pads' MIDI | the notes play its pads |
| **Seq Arp / Seq Bass** | the Sequencer's Arp / Bass lane | as the Sequencer (without a cable, a lane follows the Sequencer's IN) |
| **Sequencer** | the Main lane | the chords it follows |
| **Sound Engine** | the S-1 controls | — |
| **Step Sequencer** | its steps | the notes it follows; a note starts it |
| **Transport / Clock** | clock, Start / Stop | — |
| **Virtual Keyboard** | the on-screen keys | the notes, shown and played |

---

## A device card

<img src="../../public/help/guides/midi-flow/midi-flow-device.webp"/>

**Header** (from the left): **↗** opens the [Device Program Change](./SYCORE_DEVICE_PROGRAM_CHANGE.md) panel on this device (instruments only) · **↻** reconnects its MIDI input (a port gone stale after a reload) · **⌄** header only / full card · **✕** removes it.

| Row | What it does |
|---|---|
| **SYNC · TRSP · NOTE · CC · PC** | What SY.CORE sends to it: clock, Start / Stop, notes, CC, Program Change. A device with its own sequencer (MicroFreak, FM-1, SEQTRAK, a drum machine): **TRSP on** starts its sequence at every Play of SY.CORE; to start it yourself (from its keys) keep **SYNC on** and turn **TRSP off** — on tempo, started by you. |
| **TIME** | **DIRECT**, or **VIA LINK**: while Ableton Live plays, the apps' notes to this port are played by the SY.CORE Link device on Live's beat — steady timing even with SY.CORE busy. See [SY.CORE for Ableton Live](./SYCORE_FOR_ABLETON_LIVE.md). |
| **LATCH** | Holds the notes after the key is released. **MAX** 1–16 notes; **FIFO** drops the oldest when full, **BLOCK** refuses new ones. Right-click any of them: MIDI Learn. |
| **IN CH / OUT CH** | The channel it listens to / sends on (OMNI or 1–16). |
| **FADER SNAP** | Values within ±N of 0 / 127 snap to the end — for faders that never quite reach it. Leave OFF on endless encoders. |

### Virtual instruments

A **virtual instrument** is a sound that is not a MIDI port of its own: a software synth, a multipart module, an app on another computer. Its card has more:

<img src="../../public/help/guides/midi-flow/midi-flow-virtual.webp"/>

- **⏻** online / offline · **☰** opens it in the **Virtual Device** (presets, controls, sounds).
- **OUTPUT PORT** — the real MIDI port that carries it. **The app's MIDI input must be this same port.** Also set in [MIDI Devices](./SYCORE_MIDI_DEVICES.md).
- **MULTI-CH OUT** — every note / CC / PC sent on all the channels ticked (layered parts); while any is ticked, OUT CH is ignored. Right-click a channel: MIDI Learn. Two cards for the same virtual instrument: only the first one's channels count, the second is locked.

---

## Setups and projects

<img src="../../public/help/guides/midi-flow/midi-flow-setups.webp"/>

The **folder** button (header) keeps your **setups** — the canvas, nodes and cables:

- **Save** — type a name, Save. Then SY.CORE asks which **Controller Designer presets** go with it: tick them and **Save project** (a project = a setup + its controllers), or **Setup only**.
- A click on a setup **loads** it (it replaces the canvas). Hover: **💾** overwrite with the canvas now, **🗑** delete.
- The footer shows the setup loaded (and its project) with **💾** to save changes into it.
- The last setup comes back at the next start.

In the MIDI Flow workspace the **Projects** panel lists the same projects and setups: a click shows what is in one, **Load** loads it.

---

## Control

<img src="../../public/help/guides/midi-flow/midi-flow-control.webp"/>

What each **controller** of the project does, drawn as controllers (left) → what they drive (right).

- **Control sets** — a project has one or more sets: the one **in force** is highlighted. A click switches, double-click renames, **+ Set** adds a copy of the one in force. A set marked **LIVE** gives some controllers to Ableton Live.
- **Key** — click it, press a button on any controller: that button now switches between the two sets chosen next to it. **Follow the clock**: while an external clock is followed (Live's MIDI clock or Link), the second set; when it stops, the first.
- **A controller** — click it. On the right:
  - **Role** in this set: **Perform** (SY.CORE uses its presets, with LEDs), **Rig** (the whole controller plays the [Rig Controller](./SYCORE_WORKSPACES.md), with its LEDs — Launchpad or MIDImix), **Live** (Ableton's control surface: SY.CORE ignores it, no LEDs).
  - **Presets in this set** — tick which Controller Designer presets are on; the count is controls assigned / controls.
  - Two presets on the same button are shown in red: turn one off or change one.
- **A target** on the right — click it: every control that drives it.

A preset with no device does nothing and lights nothing: give it its controller in **Controller Designer → Preset Settings → Device**.

---

## Header and footer

| Button | What it does |
|---|---|
| **↻ Reload** (Routing) | Rebuilds the canvas from what is in force now, dropping changes not saved. |
| **🎮 Controller Designer** | Opens / closes the [MIDI Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md). |
| **⚙ MIDI Settings** | [MIDI General Settings](./SYCORE_MIDI_GENERAL_SETTINGS.md). |
| **Monitor** (footer) | The MIDI Monitor: watch the messages while you cable. |
| **Re-apply** (footer) | Forces the routing again — normally not needed. |

## When something does not sound

- The device is not in the left column: it is not registered or not online — see [MIDI Devices](./SYCORE_MIDI_DEVICES.md).
- A device stopped answering after a reload: **↻** on its card.
- A virtual instrument is silent: its app's MIDI input is not its **OUTPUT PORT**, or it is offline (**⏻**).
- Notes on the wrong part: check the cable's **Out Ch.**, then the card's OUT CH / MULTI-CH OUT.
- Doubled notes, doubled clock, notes left on: open **MIDI Diagnostics** ([guide](./SYCORE_MIDI_DIAGNOSTICS.md)).
