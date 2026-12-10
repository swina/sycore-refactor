# MicroFreak Editor

An editor for the **Arturia MicroFreak**, without MIDI Control Center. It reads your presets over SysEx and shows them on a drawing of the front panel. You play with the sound (knobs, Generate, Mutate, Mod Matrix, LEDs) and **write it back to the synth**, name and sequences included.

Open it from the launcher, *Sound Design › MicroFreak Editor*, or straight from its own link: **`/microfreak`**.

<img src="../../public/help/guides/sound-design/microfreak-editor.webp"/>

## Quick start — a sound in a minute

1. Open SY.CORE at **`/microfreak`** (Chrome or Edge on a computer). No account, no setup: the project and its MIDI Flow are made by themselves.
2. **Plug the MicroFreak in** over USB and switch it on. SY.CORE finds it and sets it up (MIDI Devices, MIDI Flow, Multi Sound), also if you plug it in later.
3. **Allow** MIDI and **SysEx** when the browser asks.
4. The bank is read **once**, in the background (about a minute): the names of your presets and the free **Init** slots.
5. Click **Generate a Pad** on the welcome card: a new sound, written on the first free Init slot, played at once. Turn the knobs (the display goes amber: not saved) and press **Save** to keep them on that slot.

<img src="../../public/help/guides/sound-design/microfreak-welcome.webp"/>

The welcome card lights up the first three steps by itself as they happen; it shows the first time, and again at every start while the MicroFreak is not connected (close it: the panel waits for the synth, the steps on it).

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
| Toolbar | **Slot** (the current preset) and its name · **Load from synth** · **New preset** · **Send all** · Generator: character, **oscillators / samples**, **Generate**, **Matrix** keep / clean / generate · **Mutate** % · **Undo** · **Bank N** · **Probe** · **Auto** · **My presets** · **Samples** |
| Auto (i) | when Auto is on: what Auto does on the current slot, in a window (it blinks on a preset of the bank) |
| Menu buttons | after My presets: **Write** (Write to slot, with the count of changes not written), **Synth** (On the synth), **Snapshots** — dropdowns over the panel (click again, outside, or Esc to close) |
| Panel — top | Glide, **Paraphonic**, the **Mod Matrix** (with **CLEAN**), **Category** above **Save** and **Snapshot** (📷), **Preset − / +** and the **display** (amber with a * while not saved) |
| Panel — rows | Digital Oscillator, Analog Filter, Cycling Envelope · Arp / Seq (with **Oct − / +**), LFO, Envelope · Arp / Seq settings · Spice (a thin strip, ▴ opens it; remembered) |
| Status line | what just happened (hover it to read a long message whole) |

The panel shows only the controls the editor can move, where they are on the unit. The **display** shows the loaded preset (category, number, name, oscillator); while a knob moves, its name and value; on a Matrix cell, **Source › Target › Value**.

## Browse presets — the current slot

The editor has **one current slot**: the **Slot** field in the toolbar. It is the preset you see, and the **only** slot Write and Auto go to.

- **Preset − / +** (left of the display), or a number typed in **Slot** + Enter: the MicroFreak goes to that slot at once (Program Change) and the editor reads it when you stop clicking (about one second).
- **Category** (above Save) shows the current category and the preset's place in it (e.g. *Pad · 3/24*). A click goes to the next category (alphabetical, wraps) and its first preset; **Preset − / +** then step through that category only. It needs the bank list.
- **Load from synth** reads the current slot again (e.g. after a **Save** on the unit). It reads what is **stored**: edits made on the unit and not saved there are not seen. Reading sends nothing.
- **From elsewhere**: a Program Change to the MicroFreak from anywhere in SY.CORE (Multi Sound, Virtual Device, Live Timeline, Sequencer…) loads that preset into the editor too.
- **Changes not written yet**: if the preset is about to change, the editor asks first — **Create a snapshot**, then **Load from Synth**, or **Keep editing** (the editor stays on its slot).

### MIDI Learn

Right-click **Preset − / +**, **Category**, any **knob** (Type, Wave, Timbre, Shape, Cutoff, Resonance, the envelopes, Cycling Env, LFO, Arp / Seq rates, Glide) or the **Spice** strip → MIDI Learn, then move a control of your controller.

- A button or note steps the preset (or the category).
- A controller knob turns the editor's knob (the CC goes to the MicroFreak; Save keeps it), or picks a category by its value.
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

**The display draws what you turn**, as the unit's screen does (about 2 s, then the preset again):
- **Envelope** (Attack, Decay / Rel, Sustain, Amp Mod): its shape — the Decay is also the Release;
- **Cycling Envelope** (Rise, Fall, Hold / Sustain, Amount, the mode LEDs): **Env** rises, falls to the sustain level and holds it; **Run** rises, holds, falls once; **Loop** repeats it. Amount sets the height;
- **Filter** (Cutoff, Resonance, LPF / BPF / HPF): the response, the resonance peak at the cutoff.
- **LFO** (Rate, Sync, the shape and Sync LEDs): its shape — Sine, Tri, Saw, Square, S&H, Slew S&H — more cycles as the rate goes up (with Sync on, the synced rate).

The times are drawn in proportion to the knobs, not in seconds.

**Filter Amt** is a CC only, with no place in a preset: it is never stored (the editor sends it again after every write).

### Generate, Mutate, Undo

- **Generate**: a new sound of the chosen character — oscillator, filter, envelopes, LFO in ranges that suit it, heard at once.
  - It **names** the sound to fit it (*Velvet Pad*, *Sub Rumble*, *Glass Keys*…) and sets its **category**, unless you typed a name yourself. The display marks both with an amber dot until written.
  - With a preset loaded (or on a new preset) it also sets the LEDs that suit the character (Cycling Env mode, LFO shape, filter type), Paraphonic, and **Preset volume** at its highest (factory presets often sit low).
  - The bipolar **Filter amt** is never set left of its centre (Mutate doesn't cross it either).
- **oscillators / samples** (next to the character) — what the sound plays:
  - **oscillators** (default): the synthesis engines, as above;
  - **samples**: one of the samples on your MicroFreak, of a kind that suits the character (Pad → pads and choirs, Keys → pianos…), on the **Sample**, **Scan Grains**, **Cloud Grains** or **Hit Grains** engine;
  - **samples: Pad / Choir / Vocal / Keys / Pluck / Strings / Lead / Bass / Perc / Loop / Texture**: a sample of that kind, whatever the character (e.g. *Pad* + *samples: Choir*: Voice Aah, SQ Choir).
  It needs the list of the samples: **Samples › Read the list** once. The status says which sample was picked. Wave / Timbre / Shape (Start / Length / Loop on a sample) come from a preset of yours on the same engine, or from the Init sound; Mutate leaves them. The sample is **heard once written** (Save, Write or Auto): the MicroFreak picks a sample only from the preset.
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

The knobs are heard at once; the **Matrix is heard once written** (Write, Auto, or New preset › Generate, which writes at once).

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
- **Paraphonic** (next to Glide): on, up to 4 notes at once; off, one note at a time. Generate sets it by character (Strings: on).
- **Arp / Seq settings** (the row under the knobs): **Arp**, **Seq**, **Hold**; the **Arp direction** (Up / Order / Rand / Pattern); **Oct** (1–4 octaves), **Swing** (50–75 %), the sequence's **Length** and **Gate**; **Smooth 1–4** (the four modulation lanes).

### Octave

The unit's own **Octave** buttons move only its keyboard: notes arriving over MIDI play as sent. **Oct − / +** on the panel (±3, right of the Arp / Seq knobs) moves **every note SY.CORE sends** to the MicroFreak, from any app. A note sounding when you change it ends on its own pitch. Click the LEDs to go back to 0. It stays on with the editor closed, until the app reloads.

## Make a new preset — New preset

Click **New preset** in the toolbar and choose where to start from the menu. The synth goes to the **first free Init slot**, which becomes the current slot:

| Start | What you get |
|---|---|
| **From Init** | the Init sound. Nothing is written until you change something |
| **Copy of the current one** | the preset in the editor, with your changes, copied there at once |
| **Generate a …** | a new sound of the generator's character, Matrix included, written there |

<img src="../../public/help/guides/sound-design/microfreak-new-preset.webp"/>

Then shape the sound, **name it** in Write to slot, and **Save** (or Write in the menu). Once named, the slot is no longer Init: the next New preset takes the next free one. While you work on it the button reads **New preset · 471** (the slot); choosing another preset (Preset − / +, the Slot field, Multi Sound) goes back to plain browsing.

**The Init template.** The MicroFreak's Init slots are empty (it makes the Init sound itself), so SY.CORE **ships the Init sound**: New preset works on any empty slot from the first time. Only if a write from it is refused (another firmware), capture your unit's own, once: select an empty Init slot on the unit, press **Save** into the **same slot** keeping the name **Init**, then load that slot in the editor.

## Store it — Save, Write to slot and Auto

### Not saved: the display goes amber

As on the MicroFreak, a sound changed and not yet written to the synth is marked: the **display turns amber** and the name takes a **\*** (hover it: how many changes). It goes back to blue once written — by **Save** or **Write to slot**. Auto never stores the knobs: what you changed stays amber, a good map of your edits, until you save.

### Save

**Save** (on the panel, under Category) writes the current slot **now**, without opening the menu: knobs, Matrix, Assign, LEDs, settings, with the name and category shown in Write to slot. Amber when there is something to save; greyed on a preset of the bank, which is never overwritten (*New preset › Copy of the current one*, or Save on the MicroFreak). Open **Write to slot** only to change the name, the category, the Assign destinations or to clean the Matrix.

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

- **A preset of the bank** is never written: Write is off. To keep changes to it, **New preset › Copy of the current one**.
- **Overwriting**: a slot named **Init** is written without a question; a free slot with another name (one you made earlier) asks once — always **Editor → MicroFreak**.

### Auto

**Auto** (toolbar, remembered) lets you hear what has no CC — the Mod Matrix, Assign, the LEDs and the Arp / Seq settings — by writing it into your slot as you change it. When it is on, the **(i)** next to it opens a window with what it does on the current slot (it blinks when the slot is a preset of the bank):

- **A free slot (yours)**: Matrix, Assign and LEDs are written about 0.3 s after a change (a dragged cell when you release it) and the synth reloads the slot, so you **hear them at once** (a note held is cut by the reload). **The knobs are never written by Auto**: heard as CC, they stay amber until **Save**.
- **A preset of the bank**: you hear the knobs live (CC), and the preset is **never overwritten**. To keep your changes press **Save** on the MicroFreak, or **New preset** in the (i) window: the current sound is copied to the first free Init slot and Auto goes on there.

<img src="../../public/help/guides/sound-design/microfreak-auto.webp"/>

**My presets** (the slots SY.CORE wrote) are yours too: Write, Auto and the Sequence Generator's Write work there, also on an Init slot inside the bank once written and renamed. One still holding the name SY.CORE gave it is rewritten without a question. On another slot not named Init, the question comes at Auto's first write, once per slot; **Cancel** turns Auto off. Changing preset drops a write not yet done. If a write fails, Auto turns itself off.

## Sequences

> **Clock and Start: how the MicroFreak's own sequences follow SY.CORE.** With **TRSP** (Start / Stop) on, the MicroFreak's sequence **starts by itself at every Play** of SY.CORE (any app playing). To **play the sequences from the keys**, turn **TRSP off** and keep **SYNC on** (the MicroFreak's card in MIDI Flow): they stay on SY.CORE's tempo and start when you play. SYNC off: they run on the MicroFreak's own tempo. The **Synth** menu says which of the three is set now; **Clock & sync** (⟳ in the footer) lists every device's Clock and Start / Stop.

### The Sequence Generator

**Sequence Generator** is a section of the panel, under Arp / Seq settings: it makes a **new** pattern for the MicroFreak, apart from the Sequencer — it does not show the preset's own Seq A / B unless you load one (below). It is folded to its title row (click the arrow to open it), and folds again each time the preset changes; Preview and GEN work folded too.

0. **Preset Seq A / Seq B** (shown when the loaded preset holds a sequence, e.g. one recorded on the unit) — loads it into the generator: its notes, chords, ties, velocities, Cutoff lane, length and Time. Edit it, Preview it, and **Write** puts it back (to the same Seq; a free slot only).
1. **SEQ / BAS / ARP** — start from that Sequencer lane's settings (style, key, octave, density…). They are copied: changing them here never changes the lane.
2. Set **Pattern** (Steps, Time — the MicroFreak's Sync divisions —, **Cutoff**: each step's Cutoff and how far it moves; its **Gen** makes only the Cutoff again on the pattern you have — notes, velocities and mutes stay, also for a preset's own Seq A / B loaded; **Gate → Decay**: see below), **Gen** (Style, Key, Oct) and **Shape** (Density, Melody, Rhythm, Chords up to 4 notes), then **GEN**. The steps work as the Sequencer's: drag a step up / down to change its note (by the key's degrees), click / drag across the bar under it for the velocity, **M** mutes it. **Density** works live, also while it plays: lower it and the weakest steps go, raise it and the strong empty steps come in; back where GEN made it, the pattern is as it was.
3. **▶ Preview** plays it in a loop to the MicroFreak over MIDI, at SY.CORE's tempo, on the preset loaded — nothing is written. Change preset while it plays to hear the pattern on others; GEN again and the new pattern is heard at once.
4. Keep it:
   - **Preset › Seq A / B › Write** — written into the current preset (with the panel's changes), the sequencer on, its length and Time (synced) set, Cutoff on mod lane 1. Same rules as Write to slot: a free slot only.
   - **Sequencer › lane › Copy** — into the lane's first empty bank, with the view's settings, named by the style (e.g. `Acid-C` on the pads and the Rig), made active (History keeps it).

<img src="../../public/help/guides/sound-design/microfreak-sequence-generator.webp"/>

The generator keeps its pattern and settings in this browser.

### Sequence from SY.CORE

The MicroFreak keeps two sequences per preset, **A** and **B** (64 steps each). To write a SY.CORE Sequencer lane into one:

1. In the **Sequencer**, pick the lane (Main / Bass / Arp) and its bank, and make the pattern (Generate, step record or by hand).
2. In the editor, **Write to slot › Sequence from SY.CORE**: the lane, **Seq A / B**, **Write sequence**. The lane's current bank goes to the current slot (with the panel's changes); the sequencer is turned on, its length set, that sequence selected.
3. On the unit: Play.

Carried over: each step's notes (chords up to 4), velocity, rests, ties (legato), and **P1 → Cutoff** on modulation lane 1. More than 64 steps: the first 64.

**Gate → Decay.** The MicroFreak has one Gate for the whole sequence: a step has no gate of its own. With **Gate → Decay** on (Pattern row), each step's gate — the blue bar under it, click / drag across to set it — is written as the **Envelope's Decay** on a modulation lane (after Cutoff, or lane 1 without it), as if you had turned Decay / Rel while recording on the unit: short gate, short Decay. The slider is the Decay a 100 % gate gets (% of the knob): **25 %** (the default) at 80 BPM, 1/16 sounds as the Preview; slower steps want more, faster less — the **(i)** next to it says how to set it by ear. It works with **Sustain low** (with Sustain high the Decay changes little), and a note can't sound longer than the sequence's Gate; **Preview** moves the Decay the same way (CC 106). A preset's Seq A / B with a Decay lane loads back with its gates (the longest Decay = 100 %).

**Tempo**: written **synced** at the lane's **Time** (1/1 … 1/32T). With **Send MIDI Clock** on (MIDI Settings › Clock & Transport) the MicroFreak plays at SY.CORE's tempo; a Time it doesn't have (dotted, 1/64) is shown amber and leaves its Rate as it is.

### SEQ on the display

When a preset is loaded, the editor reads the rest of it (about two seconds); the display shows **SEQ A·B** (or **A** / **B**) when its sequences hold notes, **▸** on the one selected. Hover the display for the steps and the tempo.

<img src="../../public/help/guides/sound-design/microfreak-seq.webp"/>

A preset stores **no BPM**: with Arp / Seq **Sync off** it plays at its own Rate; with **Sync on** it follows the MIDI Clock it gets. To make a preset follow SY.CORE's tempo, switch **Sync** on in the panel and write it.

**Probe** (toolbar) reads a slot whole and shows Seq A / B as stored — notes, velocity, ties, lane 1 — to check a Write sequence.

## Samples & Wavetables

**Samples** (toolbar) shows what your MicroFreak holds and which presets play it (beta):

- **Read the list**: every sample slot (name, length, free) and every user wavetable, read over SysEx in a few seconds. Remembered in this browser.
- **Read the presets**: which sample or wavetable each preset plays (about 0.5 s a preset, only the presets with a sample or wavetable engine when the bank list knows them). Under each sample, its presets: a click plays that preset on the MicroFreak, **Back to N** returns to yours.
- **▶ on a sample**: plays it on the MicroFreak — SY.CORE writes a **test preset** (*SY Audition*, on an Init slot, asked first) set to that sample and plays middle C. A window lists each step (written, read back, played) with **▶ Again** and **Back to N**. The test preset stays on its slot and is used again for the next sample.
- **▶ on a wavetable**: plays it here, in the browser — its frames in turn.
- **Sample not on this MicroFreak**: presets that name a sample your unit doesn't have (e.g. a factory preset after the samples were changed with MCC). The MicroFreak plays its **first** sample instead.

<img src="../../public/help/guides/sound-design/microfreak-samples.webp"/>

The MicroFreak knows a preset's sample by its slot **and** its checksum (read with the list): that is why ▶ and Generate › samples need **Read the list** first. Loading your own samples onto the unit is not here yet: use MIDI Control Center.

## My presets — export and restore

**My presets** (toolbar) keeps your own presets in a file and puts them back, without MIDI Control Center:

- **Export**: *Find my presets* lists the slots that can be yours (written by SY.CORE, or free slots no longer named **Init**). Tick them, **Export**: each is read whole, sequences included (about 2 s a preset), into `microfreak-my-presets-<date>.json`. The bank's presets are not read or touched.
- **Which presets are yours**: every preset SY.CORE writes carries a small mark inside it (it stays when you Save on the unit), so the editor knows it on any browser — it becomes one of My presets as soon as it is loaded. Presets written before, from elsewhere or with MIDI Control Center: **Mark as mine** slots *from … to …* writes each back as it is with the mark (Init slots skipped, asked first). Use it only on your own presets.
- **Delete**: the bin next to a preset in the Export list deletes it (asked first; it cannot be undone — export it before): the Init sound is written there, named Init, and the slot is free again.
- **Restore**: *Open file…*, tick the presets, **Add to the MicroFreak**: each is **added** on the next slot named Init — never over a preset of the bank — then read back and compared, and listed in Multi Sound. With no Init slot left it stops and says how many were added.

<img src="../../public/help/guides/sound-design/microfreak-my-presets.webp"/>

**Stop** ends after the preset in progress. The file is SY.CORE's (not MCC's `.mfprojz`).

## Snapshots

**Snapshot** (📷 on the panel, next to Save, or **New snapshot** in the Snapshots menu) keeps the knobs' values in SY.CORE, not on the synth. In the menu: the arrow sends one back, click the name to rename, the bin deletes. Snapshots hold the knobs only, not the Matrix or the LEDs.

## Limits

**Not edited here** (the **On the synth** menu lists them): **Preset volume** (Generate sets it), the preset's own **Octave** — set them on the unit and **Save** there. The sequences' steps are kept as they are when a preset is written, except with **Write sequence**.

**Still to check on the unit** — if something lands on another control after a write, report it:
- the Wave / Timbre / Shape and Cycling Env Rise / Fall mapping;
- the Assign destinations marked **?**;
- the Cycling Env mode order (Env / Run / Loop), Amp Mod, Arp + Seq on together, the Arp direction order, the Length / Gate scales;
- **Hold** is written but does not work yet;
- sequence modulation lanes other than Cutoff;
- **Paraphonic** from the panel, the Grains engines' knobs from Generate › samples.

## Feedback

Tested it on your MicroFreak? Questions, setups and reports go in the discussion [Welcome to the MicroFreak Editor](https://github.com/swina/sycore-refactor/discussions/3). To test new features before they ship: [SY.CORE Beta Tester](https://github.com/swina/sycore-refactor/discussions/2).

## Good to know

- Every write keeps the rest of the preset exactly as stored: only what you changed is written.
- Your presets are safe: the editor writes only the current slot, only if it is free, and asks before overwriting one not named Init.
- The unit's own **Save** still works as always; then **Load from synth** to see the result.
