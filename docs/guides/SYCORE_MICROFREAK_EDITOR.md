# MicroFreak Editor

An editor for the **Arturia MicroFreak**: it reads the synth's presets over SysEx, shows them on a drawing of the unit's front panel, lets you play with the sound (knobs, generator, Mutate) and **writes your sounds back to the synth** — knobs, Mod Matrix and its Assign destinations, LEDs, Arp / Seq settings and name — without MIDI Control Center.

Open it from the launcher, *Sound Design › MicroFreak Editor* — or straight from its own link, **`/microfreak`**.

## Quick start — a sound in a minute

1. Open SY.CORE at **`/microfreak`** (Chrome or Edge on a computer). No account, no setup: the project and its MIDI Flow are made by themselves.
2. **Plug the MicroFreak in** over USB and switch it on. SY.CORE finds it and sets it up (MIDI Devices, MIDI Flow, Multi Sound) — also if you plug it in later.
3. **Allow** MIDI and **SysEx** when the browser asks.
4. The bank is read **once** (about a minute, in the background): the names of your presets and the free **Init** slots.
5. Click **Generate a Pad** on the welcome card: a new sound, written on the first free Init slot, played at once. Turn the knobs; **Auto** keeps your changes on that slot.

The welcome window shows the first three steps lighting up by themselves; it shows once per browser.

## Before you start

- The MicroFreak connected over **USB** (SysEx goes through the USB port).
- Registered in **MIDI Devices** and on the **MIDI Flow** canvas: done by itself when it is plugged in (never over a setup of yours). By hand: as an instrument, or as a Virtual Device's instrument on its port "Arturia MicroFreak".
- The browser asks once for **SysEx** access: allow it.
- Pick the MicroFreak in the header if you have more than one port; **CH** shows the MIDI channel the knobs are sent on.

### Sync the bank (once)

The editor needs to know how many presets your bank holds and which slots are **Init** (free): a bank loaded with MIDI Control Center may hold 100, 128… presets, not the factory 448.

The editor reads the bank **by itself, in the background**, the first time it finds the MicroFreak: the toolbar shows **Bank 37/512…** while you play. It waits whenever the editor reads or writes a preset and goes on from where it stopped; at the end the layout and a bank list (*MicroFreak synth <date>*, in Multi Sound) are saved.

The button then reads **Bank N** (N presets) and opens Multi Sound. After loading another bank with MCC, read it again with Multi Sound › **Scan synth**. Until the bank is read the editor assumes the factory layout (Init slots 449–512); if the MicroFreak stops replying, the background read gives up after a few tries and Scan synth does it by hand. 

## The editor at a glance

| Where | What |
|---|---|
| Toolbar | **Slot** (the current preset) and its name, **Load from synth**, **Bank / Sound Design**, Send all, Generate (character, **Matrix** keep / clean / generate), Mutate, Undo, **Sync bank / Bank N** |
| Menu (under the toolbar) | **Write to slot**, **On the synth**, **Snapshots**: each opens as a dropdown over the panel (click again, outside, or Esc to close) |
| Panel — top | **MICROFREAK EDITOR**, Glide, the **Mod Matrix** (with **CLEAN**), **Category** above **Snapshot**, **Preset + / −** and the **display** |
| Panel — rows | Digital Oscillator, Analog Filter, Cycling Envelope · Arp / Seq (with **Oct − / +**), LFO, Envelope · Arp / Seq settings · Spice |
| Status line (bottom) | what just happened — hover it to read a long message whole |

## The panel

The editor draws the MicroFreak's front panel with only the controls the editor can move, where they are on the unit. The **display** shows the loaded preset (category, number, name, oscillator); while a knob moves, its name and value; when you click a Matrix cell, **Source › Target › Value** (an Assign column with its destination).

## The menu

Under the toolbar:

| Menu | |
|---|---|
| **Write to slot** | Clean Matrix, the bank's layout, the Assign 1–3 destinations, Name, Category, Slot, **Write**. The amber number next to it counts the changes not written yet |
| **On the synth** | the preset's settings that have no CC (see *What isn't edited here*) |
| **Snapshots** | **New snapshot** and the list (it scrolls) |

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

## Choosing a preset — the current slot

The editor has **one current slot**: the **Slot** field in the toolbar. It is the preset the editor shows, and the **only** slot Write and Auto go to — there is no other slot number to get wrong.

- **Preset + / −** (the two buttons left of the display) or a number typed in **Slot** + Enter: the MicroFreak goes to that slot at once (Program Change — no need for Multi Sound) and the editor reads it once you stop clicking (about one second). Browsing is fast: the synth follows every click.
- **Category** (above Snapshot): the current preset's category, with its position in it (e.g. *Pad · 3/24*). A click goes to the next category of the bank list (alphabetical, wraps) — the MicroFreak goes to its first preset and the editor reads it. **Preset + / −** then step through that category only (every slot when there is no bank list). It needs the bank list (**Sync bank**: Multi Sound › Scan synth). Right-click: **MIDI Learn** — a button or a note steps to the next category, a knob picks one by its value.
- **MIDI Learn, less mouse**: right-click **Preset + / −**, any **knob** (Type, Wave, Timbre, Shape, Cutoff, Resonance, the envelopes, Cycling Env, LFO, Arp / Seq rates, Glide) or the **Spice** strip → MIDI Learn, then move a control of your controller. A button / note steps the preset; a controller knob turns the editor's knob (the CC goes to the MicroFreak, the editor shows it, Auto keeps it). A learning control pulses orange, a mapped one has a teal ring.
- **Load from synth** reads the current slot again (e.g. after a **Save** on the unit). Reading sends nothing to the synth.
- It reads what is **stored**, not edits made on the unit and not saved there.

**From elsewhere.** A Program Change to the MicroFreak from anywhere in SY.CORE (Multi Sound, Virtual Device, Live Timeline, Sequencer…) changes the current slot too: that preset is loaded into the editor.

**Changes not written yet.** If the editor holds changes not stored (knobs, Matrix, LEDs) and the preset is about to change — from − / + or from elsewhere — it asks first: **Create a snapshot**, then **Load from Synth**, or **Keep editing** (the editor stays on its slot; after a Program Change from elsewhere the synth plays the other one).

**Bank / Sound Design** (toolbar): **Bank** is plain browsing. **Sound Design** puts the synth on the first free Init slot to make a new preset (see *Making a new preset*); choosing another preset ends it.

## Octave

The unit's own **Octave** buttons move only its keyboard: notes arriving over MIDI play as sent. **Oct − / +** (±3; right of the Arp / Seq knobs, as on the unit, with LEDs) moves **every note SY.CORE sends** to the MicroFreak — from any app (Sequencer, Chord Prog, keyboards through MIDI Flow…). A note sounding when you change it ends on its own pitch (nothing hangs). Click the LEDs to go back to 0. It stays on with the editor closed, until the app reloads.

## Mod Matrix, Assign and LEDs

The Matrix, its Assign destinations, the selectors (LEDs), Amp Mod and the Arp / Seq settings have **no MIDI CC** on the MicroFreak: the editor changes them by **writing the preset** (Write, or Auto to hear them at once).

### Mod Matrix

On the Panel (top left): rows are the sources (Cyc Env, Env, LFO, Press, Key/Arp), columns the destinations (Pitch, Wave, Timbre, Cutoff, Assign 1–3), amounts −100…+100 %.

- **Click** a cell: the display shows *Source › Target › Value*.
- **Drag** it up / down (Shift: fine), or click and **type** the value + Enter. A changed cell gets an amber outline.
- **CLEAN** (top-left corner of the Matrix, also **Clean Matrix** in the Write to slot menu): every amount to 0.

### Assign 1–3: their destinations

The Matrix's last three columns modulate whatever they are assigned to (on the unit: hold **Assign** and move a control). In the **Write to slot** menu each Assign has a menu with its destination — oscillator Par 1–3, filter, Cycling Env, Envelope, LFO / Arp rate, Glide, or a Matrix amount (e.g. *LFO › Assign 2*). On the Panel it is shown under each Assign header (amber: changed). Destinations marked **?** follow the decoded pattern but were not yet checked on the unit: if one lands on another control, report it.

### LEDs and settings

- **Filter type** (LPF / BPF / HPF), **Cycling Envelope mode** (Env / Run / Loop), **LFO shape** (Sine / Tri / Saw / Square / S&H / Slew S&H): click to pick. A changed one lights amber.
- **Sync** (LFO and Arp / Seq): the unit follows **either** the big **Rate** knob (free) **or** the small **Sync** knob (note divisions). The knob it ignores is dimmed; click the Sync LED to switch.
- **Amp Mod** (Envelope): on, the Envelope shapes the volume; off, it is only a modulation source (Matrix row Env).
- **Arp / Seq settings** (the row under the knobs): **Arp**, **Seq** and **Hold** on / off; the **Arp direction** (Up / Order / Rand / Pattern); small knobs for **Oct** (arp range, 1–4 octaves), **Swing** (50–75 %), the sequence's **Length** and **Gate**; **Smooth 1–4** (the smoothing of the sequence's four modulation lanes).

Still to check on the unit: Amp Mod = the preset's `EG2.Mode`, how Arp and Seq on combine (`Arp.Enable` / `Arp.SeqOn`), the order of the directions, the Length / Gate scales. **Hold** is written but does not work yet.

## Writing to the synth — Write to slot

The **Write to slot** menu writes the current preset with **everything you changed** — the knobs you moved, the Matrix, the Assign destinations, the LEDs and settings — and the **name** you type. Its first line shows the bank's layout from the last Sync; the menu counts the changes.

| Field | |
|---|---|
| **Assign 1–3** | the destinations (see above) |
| **Name** | up to **14** characters — what the MicroFreak keeps (plain letters, digits, spaces, punctuation; the counter turns amber at 14) |
| **Categ.** | the category the slot is written with (the synth's Category browsing): the loaded preset's; after **Generate**, the character's (Pluck → Keys, Perc → Percussion, Texture → SFX; Free leaves it as it is). Pick another here; amber when it differs from the preset's |
| **Slot** | the current slot, shown, not typed. Written only if it is **free** from the bank's Sync: the slots after its presets and any slot named Init (a 128-preset bank: 129–512; the factory bank: 449–512) |
| **Auto** | writes by itself after every change (see below) |
| **Write** | writes, then reads the slot back and compares: the status says **verified** or where it failed |

What happens:

1. The preset is written as MIDI Control Center does (about a quarter of a second).
2. The synth goes to that slot and plays it.
3. Filter Amt is sent again over it as CC.
4. The preset is added to the MicroFreak's bank list in **Multi Sound** (and so in the **Virtual Device**): name, category and oscillator on its slot — replaced if the slot was already listed. It needs a bank there (Scan synth or .mfprojz).

**A preset of the bank** (not free) is never written: Write is off, Auto pauses. To keep changes made to it, use **Sound Design › Copy current preset**.

**Overwriting.** A slot named **Init** is written without a question. A free slot with another name (e.g. a preset you made earlier) asks first (*Write the editor to slot N of the MicroFreak?* — always **Editor → MicroFreak**: the synth's slot is replaced, the editor never); once you say yes, not again until you reload the app.

### Auto

**Auto** is in the toolbar (remembered). On, a bar under the toolbar says what it does on the current slot:

- **A free slot** (yours): every change is written to it live — you don't press Write.
- **A preset of the bank**: you hear the knobs live (CC), and **the preset is never overwritten** (the Matrix and the LEDs have no CC: you hear them on a new preset). To keep your changes: press **Save** on the MicroFreak, or click **new preset** in the bar — the current preset, with your changes, is copied to the first free Init slot and Auto goes on there.

On a free slot:

- **Matrix, Assign and LEDs** are written about 0.3 s after a change — a dragged Matrix cell when you **release** it — and the synth reloads the slot, so you **hear the change at once**.
- **Knobs** are written 1.5 s after you stop turning (you already hear them as CC; a write reloads the slot, so the sound restarts).
- Turning Auto on or loading a preset (also from Multi Sound) asks nothing. On a slot not named Init, the question comes at Auto's **first write** (your first change), once per slot; **Cancel** turns Auto off and leaves the slot as it is. On a preset of the bank Auto writes nothing (see above).
- Changing preset drops a write not yet done: it never lands on the next preset.
- No read-back in Auto (each message is still acknowledged by the synth). If a write fails, Auto turns itself off.

## Making a new preset — Sound Design

Click **Sound Design** in the toolbar and choose where to start. The editor finds the **first Init slot** among the free ones of the last bank Sync, puts the synth there, and it becomes the **current slot**:

| Start | What you get |
|---|---|
| **1. Init** | the Init sound, read into the editor. Nothing is written until you change something |
| **2. Copy current preset** | the preset in the editor — with your changes to knobs, Matrix, Assign and LEDs — copied to the Init slot at once (no preset loaded: the editor's knobs over the Init sound) |
| **3. Generate** | a new sound of the generator's character (Bass, Pad, Strings, Lead, Brass, Keys, Pluck, Perc, Texture, Free), Matrix included, over the Init sound, written to the slot |

Then:

1. **Shape the sound** — knobs, Generate, Mutate, Matrix, Assign, LEDs. With Auto on, everything is stored as you go.
2. **Name it** in the Write to slot menu.
3. **Write** (or let Auto do it). The status should say *verified*; the preset appears in Multi Sound's bank list.

Once named, the slot is no longer Init: the next Sound Design takes the next free one.

### The Init template (built in)

The MicroFreak's Init slots are **empty**: it stores no data there and makes the Init sound itself. A new preset needs real data to start from, so SY.CORE **ships the Init sound** (the template): Sound Design (Init or Generate) works on any empty slot from the first time, with nothing to do on the unit.

Only if a write from it is refused (another firmware: every write is read back and compared), capture your unit's own, once — it then wins over the built-in one:

1. On the unit, select an empty Init slot (it plays the Init sound).
2. Press **Save** and store it in the **same slot**, keeping the name **Init**.
3. In the editor, load that slot (or try Sound Design again).

## Generator, Mutate, Undo

- **Generate** — a new sound of the chosen character: oscillator, filter, envelopes, LFO within ranges that suit it (heard at once as CC).
  - It also **names** the sound to fit it (*Velvet Pad*, *Sub Rumble*, *Glass Keys*…, 14 characters at most) and sets its **category** — unless you typed a name yourself. The display shows the new name and category with an amber dot until they are written (Write, or Auto).
  - Characters: **Bass**, **Pad** (slow LFO on Wave, the Cycling Env in Run / Loop stacked on it), **Strings** (SuperWave, slow attack, Paraphonic on), **Lead** (pressure brings the vibrato in), **Brass** (the Cycling Env in Env mode opens the filter), **Keys** (FM: Cycling Env on Timbre, an envelope on the feedback — Shape, touch on brightness), **Pluck**, **Perc** (Modal inharmonic, dull, short; a short Cycling Env sweeps the pitch), **Texture** (granular: a slow Cycling Env in Loop and a random LFO on the start point and density), **Free**.
  - The **Filter amt** knob is bipolar (centre = 0, left closes the filter): Generate never sets it left of the centre, Mutate doesn't move a sound across it.
  - With a preset loaded (or Sound Design), Generate also sets the LEDs that suit the character — Cycling Env mode, LFO shape, filter type — Paraphonic, and **Preset volume** at its highest (24: factory presets often sit low). Written with the preset; Undo brings them back. The Cycling Env mode order (Env / Run / Loop) is still unverified on the unit.
- **Matrix** (next to Generate) — what Generate does to the Mod Matrix:
  - **generate** (default): a Matrix that suits the character — a few cells (1–6), e.g. Env → Cutoff for a Bass, a slow LFO on Timbre / Wave for a Pad, a little Press → Pitch vibrato for a Lead, Cyc Env → Cutoff / Timbre for a Pluck, anything for Free; an Assign can aim at a Matrix cell — the source then scales that cell (Lead / Strings: Press → Assign 1 = *LFO › Pitch*, vibrato by touch; Pad: Cyc Env → *LFO › Wave*; Perc: Press → *Cyc Env › Pitch*), and that cell is turned on; Pitch always small but in Free. Each Assign row it uses gets a destination that suits the character (e.g. Pad: LFO Rate / Resonance; Bass: Glide / Resonance).
  - **clean**: every amount to 0.
  - **keep**: the previous sound's Matrix stays.
- **Mutate** — moves the current sound by up to the % on the slider; **locked** knobs stay. With Matrix *generate*, the Matrix moves too (now and then a cell goes off or a new one comes on).
- **Undo** — the previous sound (up to 50 steps), Matrix and Assign included.
- **Send all** — sends every knob's CC to the synth (e.g. after it changed preset on its own).

The knobs are heard at once; the **Matrix is heard once written** (Write, Auto, or Sound Design › Generate, which writes at once).

## Sequence from SY.CORE

The MicroFreak keeps two sequences per preset, **A** and **B** (64 steps each). The **Write to slot** menu's **Sequence from SY.CORE** writes a SY.CORE Sequencer lane into one of them:

1. In the **Sequencer**, pick the lane (Main / Bass / Arp) and its bank, and make the pattern — **Generate** (style, scale, density…), step record or by hand.
2. In the editor, **Write to slot** › **Sequence from SY.CORE**: the lane, **Seq A / B**, then **Write sequence**. The lane's current bank is written to the current slot (with the panel's changes), the MicroFreak's sequencer is turned on, its length set to the bank's steps, and that sequence selected.
3. On the unit: Play.

How it is carried over: each step's notes (a chord up to 4 notes), its velocity, rests; a **tie** holds the note over the next empty steps (into a note: legato). **P1 → Cutoff**: each step's P1 (0..127) recorded on the MicroFreak's modulation lane 1 as Cutoff. The step's gate % is not carried (the MicroFreak has one Gate for the whole sequence). More than 64 steps: the first 64.

**Tempo**: the sequence is written **synced** (Arp / Seq Sync on) at the lane's **Time** — 1/1, 1/2, 1/4, 1/4T, 1/8, 1/8T, 1/16, 1/16T, 1/32, 1/32T (the MicroFreak's Sync divisions). With **Send MIDI Clock** on in SY.CORE (MIDI Settings › Clock & Transport) the MicroFreak plays at SY.CORE's tempo, step for step like the Sequencer; without a clock it uses its own tempo. A Time it doesn't have (dotted, 1/64…) is shown amber and leaves its Rate as it is.

### Presets with sequences: SEQ on the display, and their tempo

When you load a preset, the editor shows its knobs at once, then reads the rest of it (about two seconds) and the display shows **SEQ A·B** (or only **A** / **B**) when its sequences hold notes — **▸** marks the one selected on the unit. Hover the display for the steps with notes of each sequence and the tempo.

A preset stores **no BPM**. Its sequence's tempo depends on the Arp / Seq **Sync** LED of the preset:

- **Sync off** — it plays at the preset's own **Rate** (the big Rate knob, free): SY.CORE's BPM doesn't change it.
- **Sync on** — it follows the **MIDI Clock** it gets, at the division of the small Rate knob (1/16, 1/8…). With **Send MIDI Clock** on in SY.CORE (MIDI Settings › Clock & Transport) that is the BPM in the toolbar; with no clock coming in it uses its own tempo.

To make a preset follow SY.CORE's tempo: switch **Sync** on in the Panel (Arp / Seq) and write it (Write, or Auto on a free slot); **Write sequence** (above) already writes it synced.

The **Probe** button (toolbar) reads a slot whole and shows Seq A / B as stored: notes, velocity, ties and the lane 1 value of each step — to check a Write sequence.

Not yet: modulation lanes other than Cutoff (their codes are still to be recorded on the unit).

## My presets — export and restore (no MIDI Control Center)

**My presets** (toolbar) keeps your own presets in a file and puts them back, without MIDI Control Center:

- **Export** — *Find my presets* reads the names of the slots that can be yours: the ones SY.CORE wrote, and the bank's free slots that are no longer named **Init**. Tick the ones to keep, **Export**: each is read whole (the sound and its sequences A / B, about 2 s a preset) into `microfreak-my-presets-<date>.json`. The bank's own presets are not read or touched.
- **Restore** — *Open file…*, tick the presets, **Add to the MicroFreak**: each one is **added** on the next slot named **Init** — never over a preset of the bank — then read back and compared. The slots they had (*was 455*) are only shown. They go into the bank lists (Multi Sound) as well. With no Init slot left it stops and says how many were added.

**Stop** ends after the preset in progress. The file is SY.CORE's (not MCC's `.mfprojz`): restore it here, on this MicroFreak or another one.

## Snapshots

**Snapshot** (on the panel, next to Preset + / −, or **New snapshot** in the Snapshots menu) keeps the knobs' values in SY.CORE (not on the synth), listed in the **Snapshots** menu: click its send arrow to send it back to the synth, rename it inline, delete it with the bin. Snapshots hold the knobs only, not the Matrix or the LEDs.

## What isn't edited here

The **On the synth** menu lists the preset's settings that have no CC. Some are edited on the Panel (filter type, Cycling Env mode, LFO shape, Arp / Seq / Hold); the others are not: **Paraphonic**, **Preset volume**, the preset's own **Octave** setting — set them on the unit and **Save** there. The **sequences' steps** are kept as they are when a preset is written — except with **Write sequence** (*Sequence from SY.CORE*).

## Good to know

- Every write keeps the rest of the preset exactly as it was stored: only what you changed is written.
- Your presets are safe: the editor writes only the current slot, only if it is free from the bank's Sync (without one, 449–512), and asks before overwriting one not named Init.
- Saving on the unit (its own **Save**) still works as always; after it, **Load from synth** to see the stored result.
- Not yet checked on the unit: Wave / Timbre / Shape and the Cycling Env Rise / Fall mapping, and the Assign destinations marked **?**. If something lands on another control after a write, report it.
