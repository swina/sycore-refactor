# MIDI LOOPER

Record what you play, part by part, and let it loop while you play on top. Eight **tracks**, each with eight **parts** (A–H, like clips): a part records the notes of a source (a keyboard, a controller, an app) and plays them back, in a loop and in time, on a target (a synth, a channel of a multitimbral module, a virtual instrument).

It records **notes** as you played them (not quantized) and the **sustain pedal** — never the controls. Cutoff, resonance and the other knobs stay in your hands, live.

<img src="../../public/help/guides/midi-looper/midi-looper-panel.webp" width="900"/>

## Where it is

- **APPS** (footer › MENU) › **Performance Tools** › **MIDI Looper**: the app, where the tracks are set up.
- **Rig Controller** › the Launchpad's **Looper** page: where you play it (record, start and stop parts, the bar meter). See [On the Launchpad](#on-the-launchpad).

The looper keeps running with the app closed: open it to set it up, play it from the Launchpad.

## A track

<img src="../../public/help/guides/midi-looper/midi-looper-track.webp" width="900"/>

| | |
|---|---|
| **#** | The track (1–8): its column on the Launchpad. |
| **●** | Arm the selected part: it records from the first note you play. Again: stops / disarms it. |
| **Name** | Yours (e.g. *Chords*, *Bass line*); empty: *Track n*. Shown in the messages and on the Launchpad. |
| **Type** | **Looper** — the track records and loops. A **sequence** (Drum Machine, Chord Prog, Sequencer, Seq Bass, Seq Arp) — see [A track linked to a sequence](#a-track-linked-to-a-sequence). |
| **Parts** | **A–H**. Click: select it (the next settings and buttons act on it); double-click: play / stop it; right-click: its notes in the **Piano Roll** (MIDI Capture) to correct — move, delete, add, quantize, Apply length — then **Save to T1·A** writes them back (Cancel leaves it as it was; the pedal is kept). Amber: recorded · green: playing · blinking: starting / stopping on the next bar · red: recording. |
| **Part: Mode · Bars** | **Beats** 1, 2, 4, 8 or 16 bars: the recording stops by itself at the end. **Free**: it goes on until you press ● again, rounded to whole bars. |
| **Part: CH** | **Trk**: the track's channel. A channel of its own: another sound of the same module — see [A sound per part](#a-sound-per-part). |
| **Part: PC** | The preset recorded with the part (lit when there is one): sent when the part starts. Click to turn it off / on. |
| **Source** | Where it records from: a device (and its channel, or **Omni**), or **MIDI Flow IN** — what you cable into the MIDI Looper node in [MIDI Flow](./SYCORE_MIDI_FLOW.md) (an app such as the Chord Prog, or a controller). |
| **Target** | Where it plays: a device or virtual instrument and its channel, or **MIDI Flow OUT** — the MIDI Looper node's cables. |
| **Thru** (👂) | What the Source plays sounds on the Target at once — see [Thru](#thru). |
| **Bars · position** | One segment per bar, filled as it goes, and the position as **bar.beat.sixteenth** (2.3.1). The part, its length, its notes, its sound. |
| **▶ / ■** | Play / stop the selected part, on the next bar. |
| **🗑** | Clear the selected part. |

At the top, **Stop all** stops every track at once (the loops stay). SY.CORE's **Stop** does the same.

## Record a part

1. Select a part (**A**) and its **Mode**: *Beats* and its bars, or *Free*.
2. Press **●**: the part is armed (red, blinking; on the Launchpad steady red, blinking while it records). The Thru stays where it is: to hear what you play on this track, put the Thru on it first (👂, or the Launchpad's **Track** button).
3. Play. The recording starts with **the first note**, on the bar line of that note (a note played just ahead of the bar counts as on it).
4. **Beats**: at the end of its bars the recording stops and the part plays on at once, in time. **Free**: press **●** again; the length is rounded to whole bars.

<img src="../../public/help/guides/midi-looper/midi-looper-recording.webp" width="900"/>

While it records, the meter is red and counts the bars (*of 8*, or *free*). Recording a part again replaces its loop; the part playing on its track stops meanwhile.

While a part is armed or recording, the Rig Controller's **Fade In / Fade Out** are off: Play brings every level up to its Max at once and Stop doesn't fade, so you hear what you record at its level.

## Settings

In the app's header:

- **Sync start** — when a part you start or stop takes effect: the next **Beat**, the next **Bar** (default) or the next **4 bars**. The recording itself always starts on its first note's bar line.
- **LP bars** — how many bars an empty pad records on the Launchpad: 4, 8 or 16 (the same as the Launchpad's Song button).

## Select a part: the Virtual Device follows

Selecting a part (click, or its pad on the Launchpad) puts the **Virtual Device** and the Program Change panel on that part's target device and channel, and sends **the preset recorded with the part** on that channel — ready to tweak its sound. Not while another loop plays on the same channel (its sound would change under it), and not for *MIDI Flow* targets.

## Play the parts

- A recorded part starts on **the next bar** (or beat / 4 bars: *Sync start*; ▶, a double-click, or its pad) and loops until you stop it — again on the sync.
- **One part per track** plays at a time: start B while A plays and B takes over on the next bar, A's last notes ending there.
- Different tracks play together, all on the same bars.
- Starting a part puts SY.CORE's **transport in Play** (MIDI Start and clock to the synced devices), as a sequence does; it stops when no part plays or records any more.

## Thru

The Thru lets you hear what you play through a track's target — **one track at a time**, armed or not. Click 👂 to move it to a track (again: off), or press the Launchpad's **Track** button (next track). Arming a part or pressing a pad does **not** move it.

If MIDI Flow already takes the source to the same device — a cable, or an app that plays the keys through (**Keyboard Split**, **Note Latch**; e.g. the keyboard → Keyboard Split → the X3 on CH 1) — the Thru takes it over while it is on that track: you hear what you play **only on the track's channel** (its selected part's), not on the cable's too. Move the Thru away (or off) and the cable plays as before. The **pitch bend**, the **mod wheel** (CC 1) and the sustain pedal go with the notes, on the track's channel; the keyboard's other controls (knobs) still go through the cable. With *MIDI Flow* as the target the cable plays and the Thru does not double it.

## A sound per part

A part remembers **the preset its target channel had when the recording ended** (the one set in [Multi Sound](./SYCORE_DEVICE_PROGRAM_CHANGE.md) or the Virtual Device). When the part starts, that preset is sent on its channel **on the bar**, just before its notes — not when the channel has it already, so the module does not reload. Turn **PC** off for a part to keep whatever sound the channel has.

One channel plays one sound at a time: changing the preset on the channel of a part that is playing changes that part too. To prepare a new sound while another part plays, give the new part **its own channel** (**CH**):

> **Emulator X3, example.** Track *Chords* → E-MU X3 MULTI. Part **A** on CH 3 with a piano; part **B** on CH 4: while A plays, pick strings on CH 4 and record B. Switching A ⇄ B, each one recalls its own sound on its own channel.

The parts' channels are offered by the Virtual Device and the Program Change panel like the channels you cable in MIDI Flow.

The preset is kept for a **named target device** (with *MIDI Flow OUT* SY.CORE does not know the channel's preset).

## A track linked to a sequence

Set a track's **Type** to a sequence — e.g. track 8 → **Drum Machine**: on the Launchpad's Looper page its column then plays that sequence's slots A–H, the same as its row on the Rig page (its Press mode, its Trigger sync). Change the Studio Drum Machine's patterns, or the Chord Prog's slots, without leaving the Looper page.

A linked track records nothing; its loops (if it had any) are kept for when you set it back to *Looper*.

> **Drum Machine + Looper**: keep the Studio Drum Machine's patterns A–H on one column and use the other tracks for percussion, fills and variations played on top.

## On the Launchpad

In the [Rig Controller](./SYCORE_ABLETON_LIVE_GUIDE.md), the Launchpad's **Page** button steps through Rig → Studio → Step → **Looper** (its LED blinks green on the Looper page).

<img src="../../public/help/guides/midi-looper/midi-looper-launchpad.webp" width="420"/>

**Pads** — columns = the 8 tracks (the first row shows their names), rows = the parts A–H.

| Pad | Press |
|---|---|
| Off — empty | Records into it (armed, from the first note), for the bars of the **Song** button. |
| Dark amber — recorded | Plays on the next bar. |
| Lime green — playing | Stops on the next bar. |
| **Double press** on a recorded pad | Plays it **once** from its start (on the next sync), then it stops; lime green **blinking** while it plays. Another part pressed before its end takes over as usual. |
| Amber blinking — starting | Cancels. |
| Amber blinking — stopping | Keeps it playing. |
| Red — armed | Disarms. |
| Red blinking — recording | Stops it (before its end). |
| **Shift** + a recorded pad | Clears it (recorded pads dim red while Shift is on). |

The **Thru's column** has its empty pads dim red: that is the channel you hear when you play. The Rig display names it (track → device, channel).

**Round buttons**

| | |
|---|---|
| **1–4** (side) | The **bar meter**: the bars played lit green, the bar now blinking green, the last one blinking amber; all off when the loop starts again. 8 bars: an LED per 2. It follows the recording; otherwise whoever started the play: started with the transport's **Play** (or a Drum Machine pattern, the sequences, Live) it counts that clock in phrases of 4 bars, the loops playing or not; started by a Looper part, it follows the track you touched last, else any part playing. |
| **1–3** (side) **held** + a pad | **Copies a Sequencer lane** into that part: **1 Main**, **2 Bass**, **3 Arp**. The lane's pattern now (its active bank, its Time, Align and Transpose) becomes the part's loop and **replaces** what it had — then it plays, Q, PC and Thru as a recorded part. A pattern that doesn't end on a bar line is repeated until it does (12 steps of 1/16 → 3 bars, at most 16). Every step is copied: Probability, Density, Direction and Fit stay the Sequencer's own. While held, its LED is red. Not on a track linked to a sequence. |
| **5–7** (side) | **Fill**, **Auto** Fill, **Repeat** (hold) — as on the Rig page. |
| **Q** (side 8; DJ on the Rig page) | Quantize on playback, on / off, for **one part**: the armed one, else the part you pressed last. Green: it plays on the 1/16 grid; amber: as played. The recording is kept as played — Q off and you hear it as you played it again. In the app: the **Q** button next to PC (the selected part). |
| **Track** (top 1, Beat elsewhere) | Selects the next track (tracks linked to a sequence are skipped): on screen its first pad gets a red border, the **Thru** moves to it and the Virtual Device follows its part. |
| **Sound** (top 2, EXT/INT elsewhere) | Saves the preset the channel has now into the **armed** part (else the selected part of the selected track): green when the part has one, amber without, off with no part / no target device. Saved while armed, the recording keeps it. |
| **CFG** (top 4, Gen AI elsewhere) | Opens / closes the MIDI Looper app. |
| **Song** (top 5) | The bars an empty pad records: **4** green → **8** amber → **16** red. A pad armed and still waiting for its first note takes them too. |
| **Page**, **Shift**, **Play**, **Panic**… | As on every page. |

With the Launchpad's **Live** layout the side and top buttons swap: the bar meter and Fill · Auto · Repeat · Q are on the top row, from the left.

## Timing

The looper plays on one grid, on the system clock:

- **Live**'s grid, when SY.CORE follows Live;
- else the **internal bar grid** of the sequences (Drum Machine, Chord Prog, Sequencer on CLK SYS): the looper joins it, so loops and patterns line up both ways;
- else the **transport**'s bars;
- else, with nothing playing, from **your first note**.

A note keeps the time it was played (MIDI time stamps), not the time it was processed.

## In MIDI Flow

The **MIDI Looper** node: its **IN** gets what you cable into it (for tracks whose Source is *MIDI Flow IN*; none cabled: every input), its **OUT** sends the tracks whose Target is *MIDI Flow OUT* along its cables. Tracks set to a device reach it directly, outside the cables.

## Saved

Tracks, names, parts, loops and their presets are saved with your work and are in the [Backup](./SYCORE_SESSION_MANAGER.md).
