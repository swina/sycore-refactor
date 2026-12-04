# MicroFreak Editor

An editor for the **Arturia MicroFreak**: it reads the synth's presets over SysEx, shows them on a drawing of the unit's front panel, lets you play with the sound (knobs, generator, Mutate) and **writes your sounds back to the synth** — knobs, Mod Matrix, filter type, Cycling Envelope mode, LFO shape and name — without MIDI Control Center.

Open it from the launcher, *Sound Design › MicroFreak Editor*.

## Before you start

- The MicroFreak connected over **USB** (SysEx goes through the USB port).
- The MicroFreak registered in **MIDI Devices** and present in **MIDI Flow** (as an instrument, or as a Virtual Device's instrument on its port "Arturia MicroFreak"). Without it in MIDI Flow, Program Changes do nothing.
- The browser asks once for **SysEx** access: allow it.
- Pick the MicroFreak in the header if you have more than one port; **CH** shows the MIDI channel the knobs are sent on.
- **Sync the bank** once (and again after loading a bank with MIDI Control Center): the toolbar's **Sync bank** button opens **Multi Sound** on the MicroFreak — there **Scan synth** reads every slot's name (about a minute). The editor learns how many presets the bank holds and which slots are **Init**: Sound Design and Write to slot use only those. Until then it assumes the factory layout (448 presets, Init from 449); the first time you open the editor without a Sync, Multi Sound opens by itself. Once synced the button reads **Bank N** (N presets) and still opens Multi Sound.

## Octave

The unit's own **Octave** buttons move only its keyboard: notes arriving over MIDI play as sent. **Oct − / +** (±3) — in the Panel view right of the Arp / Seq knobs, as on the unit, with LEDs; in the Sections view in the toolbar — moves every note SY.CORE sends to the MicroFreak's port — from any app (Sequencer, Chord Prog, keyboards through MIDI Flow…). A note sounding when you change it ends on its own pitch (nothing hangs). Click the LEDs (Panel) or the number (toolbar) to go back to 0. It stays on with the editor closed, until the app reloads.

## The two views

The toolbar switches between **Panel** and **Sections** (remembered).

**Panel** draws the front panel with only the controls the editor can move, where they are on the unit: Glide; Digital Oscillator (Type, Wave, Timbre, Shape); Analog Filter (Cutoff, Resonance); Cycling Envelope (Rise, Fall, Hold, Amount); Arp / Seq (Rate, Sync); LFO (Rate, Sync); Envelope (Attack, Decay / Rel, Sustain, Filter Amt); Spice in the bottom strip; the **Mod Matrix** and the **LEDs**. The display shows the loaded preset (category, number, name, oscillator) and, while a knob moves, its name and value.

**Sections** shows the same knobs grouped by section, with the oscillator as a list.

### Knobs

| Gesture | What it does |
|---|---|
| Drag up / down | moves the knob (the CC is sent at once: you hear it) |
| **Shift** + drag | fine |
| Mouse wheel | ±1 |
| Double-click | back to the middle |
| Click on the label | locks the knob for **Mutate** (red) |

The ring tells you where a value comes from: **teal** = as stored in the preset, **amber** = changed here and not stored yet.

**Filter Amt** has no place in a MicroFreak preset: it is a CC only, so it is never stored (the editor sends it again after every write).

## Reading a preset

The editor has **one current slot**: the toolbar's **Slot** field — the preset it shows, and the only slot **Write** and **Auto** go to. Type a number (1–512) and press Enter, or step with **Preset + / −** (Panel view: the two buttons left of the display; Sections view: around the field): the MicroFreak goes to that slot (Program Change — no need for Multi Sound) and the slot is read (about one second) and the knobs, Matrix and LEDs show it. Nothing is sent to the synth.

It reads what is **stored**, not edits made on the unit and not yet saved there.

A Program Change to the MicroFreak from anywhere in SY.CORE (Multi Sound, Virtual Device, Live Timeline, Sequencer…) changes the current slot too: that preset is loaded into the editor. If the editor holds changes not written yet (knobs, Matrix, LEDs), it asks first: **Create a snapshot**, then **Load from Synth**, or **Keep editing** (the editor stays on its slot, the synth plays the other one). A preset loaded this way ends Sound Design.

A preset of the bank (not a free slot from its Sync) is never written: Write is off and Auto pauses there. To keep changes made to it, use **Sound Design › Copy current preset**: it goes to the first Init slot, which becomes the current slot.

## Mod Matrix and LEDs

The Matrix, the filter / Cycling Env / LFO selectors, Amp Mod and the Arp / Seq settings have **no MIDI CC** on the MicroFreak: the editor changes them by writing the preset.

- **Mod Matrix** (top left of the Panel): rows are the sources (Cyc Env, Env, LFO, Press, Key/Arp), columns the destinations (Pitch, Wave, Timbre, Cutoff, Assign 1–3), amounts −100…+100 %. **Drag** a cell up / down (Shift: fine) or **click** it, type the value and press **Enter**. A changed cell gets an amber outline. The same grid is in the **Write to slot** card.
- **LEDs**: click to pick the **filter type** (LPF / BPF / HPF), the **Cycling Envelope mode** (Env / Run / Loop) and the **LFO shape** (Sine / Tri / Saw / Square / S&H / Slew S&H). A changed one lights amber.
- **Sync** (LFO and Arp / Seq): the unit follows **either** the big **Rate** knob (free) **or** the small **Sync** knob (rate in note divisions), by this setting of the preset. The knob it ignores is dimmed; click the Sync LED to switch.
- **Amp Mod** (Envelope section): on, the Envelope shapes the volume; off, the Envelope is only a modulation source (Matrix row Env) and the amp follows the keys. Click to switch.
- **Arp / Seq settings** (the row under the knobs): **Arp**, **Seq** and **Hold** on / off; the **Arp direction** (Up / Order / Rand / Pattern); small knobs for **Oct** (arp range, 1–4 octaves), **Swing** (50–75 %), the sequence's **Length** and **Gate**; **Smooth 1–4**, the smoothing of each of the sequence's four modulation lanes. Drag a knob (or the wheel) to change it; the display shows the value. A changed one turns amber.

Still to check on the unit: that Amp Mod is the preset's `EG2.Mode`, how Arp and Seq on combine (two settings in the preset, `Arp.Enable` and `Arp.SeqOn`), the order of the directions, and the exact Length / Gate scales. The **sequence's steps** (notes and modulation) are not edited yet.

### Assign 1–3: their destinations

The Matrix's last three columns, **Assign 1–3**, modulate whatever you assign them to (on the unit: hold **Assign** and move a control). In the **Write to slot** card each Assign has a menu with its destination — oscillator Par 1–3, filter, Cycling Env, Envelope, LFO / Arp rate, Glide, or another Matrix amount (e.g. *LFO › Assign 2*) — written like the Matrix (Write / Auto). The Panel view shows it under each Assign header (amber: changed). Destinations marked **?** follow the decoded pattern but were not yet checked on the unit: if one lands on another control, report it.

## Writing to the synth — Write to slot

The **Write to slot** card is in the side pane (in the Panel view, unfold it with the ◂ ▸ bar on the right). Its first line shows the bank's layout from the last Sync; **Clean Matrix** (also **CLEAN** in the Panel view's Matrix corner) sets every Matrix amount to 0, written like any Matrix edit.

It writes the loaded preset with **everything you changed** — the knobs you moved, the Matrix, the LEDs — and the **name** you type, to the **slot** you choose. The card counts the changes.

| Field | |
|---|---|
| **Name** | up to 22 characters (plain letters, digits, spaces, punctuation) |
| **Slot** | the current slot (toolbar), shown here, not typed. Written only if it is free from the bank's **Sync**: the slots after its presets and any slot named Init (a 128-preset bank: 129–512; the factory bank: 449–512). The presets themselves are never written |
| **Write** | writes, then reads the slot back and compares: the status says **verified** or where it failed |
| **Auto** | writes by itself after every change (see below) |

What happens:

1. The preset is written as MIDI Control Center does (about a quarter of a second).
2. The synth goes to that slot and plays it.
3. Filter Amt is sent again over it as CC.
4. The preset is added to the MicroFreak's bank list in **Multi Sound** (and so in the **Virtual Device**): name, category, oscillator on its slot — replaced if the slot was already listed. It needs a bank there (Scan synth or .mfprojz).

**Overwriting.** A slot named **Init** is free: it is written without a question. A slot with another name asks first, in the editor's own dialog (*Overwrite slot N?*). Once you say yes, that slot is not asked about again until you reload the app.

### Auto

With **Auto** on (remembered), you don't press Write:

- **Matrix and LEDs** are written about 0.3 s after a change — a dragged Matrix cell when you **release** it — and the synth reloads the slot, so you **hear the change at once**.
- **Knobs** are written 1.5 s after you stop turning (you already hear them as CC; a write reloads the slot, so the sound restarts).
- Turning Auto on checks the slot: if it isn't an Init slot you are asked **once**, not in the middle of an edit. If the slot changes, it is checked again.
- No read-back in Auto (each message is still acknowledged by the synth). If a write fails, Auto turns itself off.
- The status shows each write's time, and whether the preset had to be read first (only the first write after loading a preset).

## Making a new preset — Sound Design

Click **Sound Design** in the toolbar and choose where to start. The editor finds the synth's **first slot named Init** among the free ones of the last bank Sync (the slots after the bank's presets, or an Init slot among them), puts the synth there and points **Write to slot** at it:

| Start | What you get |
|---|---|
| **1. Init** | the Init sound, read into the editor. Nothing is written until you change something |
| **2. Copy current preset** | the preset loaded in the editor — with your changes to knobs, Matrix and LEDs — copied to the Init slot at once (with no preset loaded: the editor's knobs over the Init sound) |
| **3. Generate** | a new sound of the generator's character (Bass, Pad, Lead, Pluck, Free) over the Init sound, written to the slot |

Then:

1. **Shape the sound** — knobs, Generate, Mutate, Matrix, LEDs. With Auto on, everything is stored as you go.
2. **Name it** in the Write to slot card.
3. **Write** (or let Auto do it). The status should say *verified*.

Once named, the slot is no longer an Init slot: the next Sound Design takes the next free one.

### Once only: the Init template

The MicroFreak's Init slots are **empty**: it stores no data there and makes the Init sound itself when you select one. A new preset needs real data to start from, so the first time, Sound Design (Init or Generate) or a write to an empty slot stops with *Slot N is empty on the MicroFreak*. Then, **once**:

1. On the unit, select that slot (it plays the Init sound).
2. Press **Save** and store it in the **same slot**, keeping the name **Init**.
3. Try again in the editor.

SY.CORE reads that Init sound and keeps it as the **Init template**: from then on every new preset starts from it, on any empty slot, without saving on the unit again. (Copy current preset doesn't need it: it starts from the loaded preset.)

## Generator, Mutate, Undo

- **Generate** — a new sound of the chosen character (oscillator, filter, envelopes, LFO within a range that suits it).
- **Mutate** — moves the current sound by up to the % on the slider; **locked** knobs stay.
- **Undo** — the previous sound (up to 50 steps).
- **Send all** — sends every knob's CC to the synth (e.g. after it changed preset on its own).

They change the knobs only (CC): with Auto on they are stored after the pause; otherwise **Write**. **Matrix** next to Generate says what happens to the Mod Matrix: **keep** (the previous sound's stays), **clean** (every amount to 0) or **generate** (the default): a Matrix that suits the character — a few cells, e.g. Env → Cutoff for a Bass, a slow LFO on Timbre for a Pad, a little Press → Pitch vibrato for a Lead, Cyc Env → Cutoff for a Pluck, anything for Free — and a destination for each Assign row it uses. With generate, **Mutate** moves the Matrix too, and **Undo** brings it back. The Matrix has no CC: you hear it once it is written (Write, Auto, or Sound Design › Generate, which writes at once).

## Snapshots

**Snapshot** keeps the knobs' values in SY.CORE (not on the synth), in the side pane: click its send arrow to send it back to the synth, rename it inline, delete it with the bin. Snapshots hold the knobs only, not the Matrix or the LEDs.

## What isn't edited here

The side pane's **On the synth** box lists what the editor shows but doesn't change: Octave, Paraphonic, Preset volume, Arp / Seq on, Hold. Set them on the unit and **Save** there. The sequencer's steps are kept as they are when a preset is written.

## Good to know

- Every write keeps the rest of the preset exactly as it was stored: only what you changed is written.
- To keep your presets safe, the editor writes only the bank's free slots (from its Sync; without one, 449–512), and asks before overwriting a slot not named Init.
- Saving on the unit (its own **Save**) still works as always; after it, **Load from synth** to see the stored result.
- Not yet checked on the unit: Wave / Timbre / Shape and the Cycling Env Rise / Fall mapping. If a knob sounds different after a write than before it, that knob's place in the preset is wrong — report it.
