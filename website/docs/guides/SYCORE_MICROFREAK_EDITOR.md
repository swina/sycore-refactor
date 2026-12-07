# MicroFreak Editor

An editor for the **Arturia MicroFreak**, without MIDI Control Center. It reads your presets over SysEx and shows them on a drawing of the front panel. You play with the sound (knobs, Generate, Mutate, Mod Matrix, LEDs) and **write it back to the synth**, name and sequences included.

Open it from the launcher, *Sound Design › MicroFreak Editor*, or straight from its own link: **`/microfreak`**.

<img src="../../public/help/guides/sound-design/microfreak-editor.webp"/>

## Quick start — a sound in a minute

1. Open SY.CORE at **`/microfreak`** (Chrome or Edge on a computer). No account, no setup: the project and its MIDI Flow are made by themselves.
2. **Plug the MicroFreak in** over USB and switch it on. SY.CORE finds it and sets it up (MIDI Devices, MIDI Flow, Multi Sound), also if you plug it in later.
3. **Allow** MIDI and **SysEx** when the browser asks.
4. The bank is read **once**, in the background (about a minute): the names of your presets and the free **Init** slots.
5. Click **Generate a Pad** on the welcome card: a new sound, written on the first free Init slot, played at once. Turn the knobs; **Auto** keeps your changes on that slot.

<img src="../../public/help/guides/sound-design/microfreak-welcome.webp"/>

The welcome card lights up the first three steps by itself as they happen; it shows once per browser.

## Setup

- The MicroFreak connected over **USB** (SysEx goes through the USB port).
- It is registered in **MIDI Devices** and placed on the **MIDI Flow** canvas by itself when plugged in (never over a setup of yours). By hand: as an instrument, or as a Virtual Device's instrument on its port "Arturia MicroFreak".
- With more than one MicroFreak, pick the port in the header; **CH** shows the MIDI channel the knobs are sent on.

### The bank

The editor needs to know how many presets your bank holds and which slots are **Init** (free): a bank loaded with MIDI Control Center may hold 100, 128… presets, not the factory 448.

It reads the bank **by itself** the first time it finds the MicroFreak: the toolbar shows **Bank 37/512…** while you play. The read pauses whenever the editor reads or writes a preset and resumes where it stopped. At the end the button reads **Bank N** (N presets) and a bank list (*MicroFreak synth <date>*) is saved in Multi Sound.

- After loading another bank with MCC: Multi Sound › **Scan synth** (the **Bank N** button opens it).
- Until the bank is read, the editor assumes the factory layout (Init slots 449–512).
- If the MicroFreak stops replying, the background read gives up after a few tries: use Scan synth.

## The editor at a glance

| Where | What |
|---|---|
| Header | the MicroFreak's port, **CH** |
| Toolbar | **Slot** (the current preset) and its name · **Load from synth** · **Bank / Sound Design** · **Send all** · Generator: character, **Generate**, **Matrix** keep / clean / generate · **Mutate** % · **Undo** · **Bank N** · **Probe** · **Auto** · **My presets** |
| Auto bar | when Auto is on: what it does on the current slot |
| Menu | **Write to slot** (with the count of changes not written), **On the synth**, **Snapshots**: dropdowns over the panel (click again, outside, or Esc to close) |
| Panel — top | Glide, the **Mod Matrix** (with **CLEAN**), **Category** above **Snapshot**, **Preset − / +** and the **display** |
| Panel — rows | Digital Oscillator, Analog Filter, Cycling Envelope · Arp / Seq (with **Oct − / +**), LFO, Envelope · Arp / Seq settings · Spice |
| Status line | what just happened (hover it to read a long message whole) |

The panel shows only the controls the editor can move, where they are on the unit. The **display** shows the loaded preset (category, number, name, oscillator); while a knob moves, its name and value; on a Matrix cell, **Source › Target › Value**.

## Browse presets — the current slot

The editor has **one current slot**: the **Slot** field in the toolbar. It is the preset you see, and the **only** slot Write and Auto go to.

- **Preset − / +** (left of the display), or a number typed in **Slot** + Enter: the MicroFreak goes to that slot at once (Program Change) and the editor reads it when you stop clicking (about one second).
- **Category** (above Snapshot) shows the current category and the preset's place in it (e.g. *Pad · 3/24*). A click goes to the next category (alphabetical, wraps) and its first preset; **Preset − / +** then step through that category only. It needs the bank list.
- **Load from synth** reads the current slot again (e.g. after a **Save** on the unit). It reads what is **stored**: edits made on the unit and not saved there are not seen. Reading sends nothing.
- **From elsewhere**: a Program Change to the MicroFreak from anywhere in SY.CORE (Multi Sound, Virtual Device, Live Timeline, Sequencer…) loads that preset into the editor too.
- **Changes not written yet**: if the preset is about to change, the editor asks first — **Create a snapshot**, then **Load from Synth**, or **Keep editing** (the editor stays on its slot).

### MIDI Learn

Right-click **Preset − / +**, **Category**, any **knob** (Type, Wave, Timbre, Shape, Cutoff, Resonance, the envelopes, Cycling Env, LFO, Arp / Seq rates, Glide) or the **Spice** strip → MIDI Learn, then move a control of your controller.

- A button or note steps the preset (or the category).
- A controller knob turns the editor's knob (the CC goes to the MicroFreak, Auto keeps it), or picks a category by its value.
- A learning control pulses orange; a mapped one has a teal ring.

## Shape the sound

### Knobs

| Gesture | What it does |
|---|---|
| Drag up / down | moves the knob; the CC is sent at once (you hear it) |
| **Shift** + drag | fine |
| Mouse wheel | ±1 |
| Double-click | back to the middle |
| Click on the label | locks the knob for **Mutate** (red) |

The ring tells where a value comes from: **teal** = as stored, **amber** = changed here, not written yet.

**Filter Amt** is a CC only, with no place in a preset: it is never stored (the editor sends it again after every write).

### Generate, Mutate, Undo

- **Generate**: a new sound of the chosen character — oscillator, filter, envelopes, LFO in ranges that suit it, heard at once.
  - It **names** the sound to fit it (*Velvet Pad*, *Sub Rumble*, *Glass Keys*…) and sets its **category**, unless you typed a name yourself. The display marks both with an amber dot until written.
  - With a preset loaded (or in Sound Design) it also sets the LEDs that suit the character (Cycling Env mode, LFO shape, filter type), Paraphonic, and **Preset volume** at its highest (factory presets often sit low).
  - The bipolar **Filter amt** is never set left of its centre (Mutate doesn't cross it either).
- **Matrix** (next to Generate) — what Generate does to the Mod Matrix: **generate** (default) a Matrix that suits the character, 1–6 cells, with Assign destinations to match; **clean** every amount to 0; **keep** the previous one.
- **Mutate**: moves the current sound by up to the % on the slider; **locked** knobs stay. With Matrix *generate*, the Matrix moves too.
- **Undo**: the previous sound, up to 50 steps, Matrix and Assign included.
- **Send all**: sends every knob's CC to the synth (e.g. after it changed preset on its own).

| Character | What it leans on |
|---|---|
| **Bass** | Env → Cutoff; Assign on Glide / Resonance |
| **Pad** | slow LFO on Wave, Cycling Env in Run / Loop; Cyc Env → *LFO › Wave* |
| **Strings** | SuperWave, slow attack, Paraphonic on; Press → vibrato |
| **Lead** | pressure brings the vibrato in (Press → *LFO › Pitch*) |
| **Brass** | the Cycling Env in Env mode opens the filter |
| **Keys** | FM: Cycling Env on Timbre, an envelope on Shape, touch on brightness |
| **Pluck** | Cyc Env → Cutoff / Timbre |
| **Perc** | Modal, inharmonic, short; a short Cycling Env sweeps the pitch |
| **Texture** | granular: slow Cycling Env in Loop, random LFO on start and density |
| **Free** | anything |

The knobs are heard at once; the **Matrix is heard once written** (Write, Auto, or Sound Design › Generate, which writes at once).

### Mod Matrix and Assign

The Matrix, its Assign destinations, the LEDs, Amp Mod and the Arp / Seq settings have **no MIDI CC** on the MicroFreak: the editor changes them by **writing the preset** (Write, or Auto to hear them at once).

- Rows are the sources (Cyc Env, Env, LFO, Press, Key/Arp), columns the destinations (Pitch, Wave, Timbre, Cutoff, Assign 1–3), amounts −100…+100 %.
- **Click** a cell: the display shows *Source › Target › Value*. **Drag** it up / down (Shift: fine), or type the value + Enter. A changed cell gets an amber outline.
- **CLEAN** (top-left corner of the Matrix): every amount to 0.
- **Assign 1–3**: what the last three columns modulate (on the unit: hold **Assign** and move a control). Pick it in **Write to slot** — an oscillator Par, the filter, an envelope, LFO / Arp rate, Glide, or a Matrix amount (e.g. *LFO › Assign 2*). It shows under each Assign header (amber: changed).

<img src="../../public/help/guides/sound-design/microfreak-matrix.webp"/>

### LEDs and settings

- **Filter type** (LPF / BPF / HPF), **Cycling Envelope mode** (Env / Run / Loop), **LFO shape** (Sine / Tri / Saw / Square / S&H / Slew S&H): click to pick; a changed one lights amber.
- **Sync** (LFO and Arp / Seq): the unit follows **either** the big **Rate** knob (free) **or** the small **Sync** knob (note divisions). The ignored knob is dimmed; click the Sync LED to switch.
- **Amp Mod** (Envelope): on, the Envelope shapes the volume; off, it is only a modulation source.
- **Arp / Seq settings** (the row under the knobs): **Arp**, **Seq**, **Hold**; the **Arp direction** (Up / Order / Rand / Pattern); **Oct** (1–4 octaves), **Swing** (50–75 %), the sequence's **Length** and **Gate**; **Smooth 1–4** (the four modulation lanes).

### Octave

The unit's own **Octave** buttons move only its keyboard: notes arriving over MIDI play as sent. **Oct − / +** on the panel (±3, right of the Arp / Seq knobs) moves **every note SY.CORE sends** to the MicroFreak, from any app. A note sounding when you change it ends on its own pitch. Click the LEDs to go back to 0. It stays on with the editor closed, until the app reloads.

## Make a new preset — Sound Design

Click **Sound Design** in the toolbar and choose where to start. The synth goes to the **first free Init slot**, which becomes the current slot:

| Start | What you get |
|---|---|
| **1. Init** | the Init sound. Nothing is written until you change something |
| **2. Copy current preset** | the preset in the editor, with your changes, copied there at once |
| **3. Generate** | a new sound of the generator's character, Matrix included, written there |

<img src="../../public/help/guides/sound-design/microfreak-sound-design.webp"/>

Then shape the sound, **name it** in Write to slot, and **Write** (or let Auto do it). Once named, the slot is no longer Init: the next Sound Design takes the next free one. **Bank** (next to Sound Design) is plain browsing; choosing another preset ends Sound Design.

**The Init template.** The MicroFreak's Init slots are empty (it makes the Init sound itself), so SY.CORE **ships the Init sound**: Sound Design works on any empty slot from the first time. Only if a write from it is refused (another firmware), capture your unit's own, once: select an empty Init slot on the unit, press **Save** into the **same slot** keeping the name **Init**, then load that slot in the editor.

## Store it — Write to slot and Auto

### Write to slot

The **Write to slot** menu writes the current preset with **everything you changed** — knobs, Matrix, Assign, LEDs, settings — and the **name**. Its first line shows the bank's layout; the badge counts the changes.

| Field | |
|---|---|
| **Clean Matrix** | every Matrix amount to 0 |
| **Assign 1–3** | the destinations (see above) |
| **Name** | up to **14** characters (letters, digits, spaces, punctuation; no accents) |
| **Categ.** | the category written with it: the loaded preset's, or after Generate the character's (Pluck → Keys, Perc → Percussion, Texture → SFX). Amber when it differs |
| **Slot** | the current slot, shown, not typed. Written only if it is **free**: the slots after the bank's presets and any slot named Init |
| **Write** | writes, then reads the slot back and compares: the status says **verified** or where it failed |

<img src="../../public/help/guides/sound-design/microfreak-write.webp"/>

After a write the synth plays that slot, Filter Amt is sent again, and the preset is added to the MicroFreak's bank list in **Multi Sound** (and so in the **Virtual Device**).

- **A preset of the bank** is never written: Write is off. To keep changes to it, **Sound Design › Copy current preset**.
- **Overwriting**: a slot named **Init** is written without a question; a free slot with another name (one you made earlier) asks once — always **Editor → MicroFreak**.

### Auto

**Auto** (toolbar, remembered) writes for you. A bar under the toolbar says what it does on the current slot:

- **A free slot (yours)**: every change is written live. Matrix, Assign and LEDs about 0.3 s after a change (a dragged cell when you release it), knobs 1.5 s after you stop turning — the synth reloads the slot so you **hear it at once**.
- **A preset of the bank**: you hear the knobs live (CC), and the preset is **never overwritten**. To keep your changes press **Save** on the MicroFreak, or **new preset** in the bar: the current sound is copied to the first free Init slot and Auto goes on there.

<img src="../../public/help/guides/sound-design/microfreak-auto.webp"/>

On a slot not named Init, the question comes at Auto's first write, once per slot; **Cancel** turns Auto off. Changing preset drops a write not yet done. If a write fails, Auto turns itself off.

## Sequences

### Sequence from SY.CORE

The MicroFreak keeps two sequences per preset, **A** and **B** (64 steps each). To write a SY.CORE Sequencer lane into one:

1. In the **Sequencer**, pick the lane (Main / Bass / Arp) and its bank, and make the pattern (Generate, step record or by hand).
2. In the editor, **Write to slot › Sequence from SY.CORE**: the lane, **Seq A / B**, **Write sequence**. The lane's current bank goes to the current slot (with the panel's changes); the sequencer is turned on, its length set, that sequence selected.
3. On the unit: Play.

Carried over: each step's notes (chords up to 4), velocity, rests, ties (legato), and **P1 → Cutoff** on modulation lane 1. Not carried: the step's gate % (the MicroFreak has one Gate). More than 64 steps: the first 64.

**Tempo**: written **synced** at the lane's **Time** (1/1 … 1/32T). With **Send MIDI Clock** on (MIDI Settings › Clock & Transport) the MicroFreak plays at SY.CORE's tempo; a Time it doesn't have (dotted, 1/64) is shown amber and leaves its Rate as it is.

### SEQ on the display

When a preset is loaded, the editor reads the rest of it (about two seconds); the display shows **SEQ A·B** (or **A** / **B**) when its sequences hold notes, **▸** on the one selected. Hover the display for the steps and the tempo.

<img src="../../public/help/guides/sound-design/microfreak-seq.webp"/>

A preset stores **no BPM**: with Arp / Seq **Sync off** it plays at its own Rate; with **Sync on** it follows the MIDI Clock it gets. To make a preset follow SY.CORE's tempo, switch **Sync** on in the panel and write it.

**Probe** (toolbar) reads a slot whole and shows Seq A / B as stored — notes, velocity, ties, lane 1 — to check a Write sequence.

## My presets — export and restore

**My presets** (toolbar) keeps your own presets in a file and puts them back, without MIDI Control Center:

- **Export**: *Find my presets* lists the slots that can be yours (written by SY.CORE, or free slots no longer named **Init**). Tick them, **Export**: each is read whole, sequences included (about 2 s a preset), into `microfreak-my-presets-<date>.json`. The bank's presets are not read or touched.
- **Restore**: *Open file…*, tick the presets, **Add to the MicroFreak**: each is **added** on the next slot named Init — never over a preset of the bank — then read back and compared, and listed in Multi Sound. With no Init slot left it stops and says how many were added.

<img src="../../public/help/guides/sound-design/microfreak-my-presets.webp"/>

**Stop** ends after the preset in progress. The file is SY.CORE's (not MCC's `.mfprojz`).

## Snapshots

**Snapshot** (on the panel, or **New snapshot** in the Snapshots menu) keeps the knobs' values in SY.CORE, not on the synth. In the menu: the arrow sends one back, click the name to rename, the bin deletes. Snapshots hold the knobs only, not the Matrix or the LEDs.

## Limits

**Not edited here** (the **On the synth** menu lists them): **Paraphonic**, **Preset volume** (Generate sets it), the preset's own **Octave** — set them on the unit and **Save** there. The sequences' steps are kept as they are when a preset is written, except with **Write sequence**.

**Still to check on the unit** — if something lands on another control after a write, report it:
- the Wave / Timbre / Shape and Cycling Env Rise / Fall mapping;
- the Assign destinations marked **?**;
- the Cycling Env mode order (Env / Run / Loop), Amp Mod, Arp + Seq on together, the Arp direction order, the Length / Gate scales;
- **Hold** is written but does not work yet;
- sequence modulation lanes other than Cutoff.

## Good to know

- Every write keeps the rest of the preset exactly as stored: only what you changed is written.
- Your presets are safe: the editor writes only the current slot, only if it is free, and asks before overwriting one not named Init.
- The unit's own **Save** still works as always; then **Load from synth** to see the result.
