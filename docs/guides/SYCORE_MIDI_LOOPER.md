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
| **Parts** | **A–H**. Click: select it (the next settings and buttons act on it); double-click: play / stop it. Amber: recorded · green: playing · blinking: starting / stopping on the next bar · red: recording. |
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
2. Press **●**: the part is armed (red, blinking). Thru moves to its track: you hear what you play.
3. Play. The recording starts with **the first note**, on the bar line of that note (a note played just ahead of the bar counts as on it).
4. **Beats**: at the end of its bars the recording stops and the part plays on at once, in time. **Free**: press **●** again; the length is rounded to whole bars.

<img src="../../public/help/guides/midi-looper/midi-looper-recording.webp" width="900"/>

While it records, the meter is red and counts the bars (*of 8*, or *free*). Recording a part again replaces its loop; the part playing on its track stops meanwhile.

## Play the parts

- A recorded part starts on **the next bar** (▶, a double-click, or its pad) and loops until you stop it — again on the next bar.
- **One part per track** plays at a time: start B while A plays and B takes over on the next bar, A's last notes ending there.
- Different tracks play together, all on the same bars.

## Thru

The Thru lets you hear what you play through a track's target — **one track at a time**, armed or not. Click 👂 to move it to a track (again: off); arming a track moves it there.

If a MIDI Flow cable already takes the source to the same target, the Thru does not double it.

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
| Off — empty | Records into it (armed, from the first note). |
| Amber — recorded | Plays on the next bar. |
| Green — playing | Stops on the next bar. |
| Green blinking — starting | Cancels. |
| Amber blinking — stopping | Keeps it playing. |
| Red blinking — armed | Disarms. |
| Red — recording | Stops it (Free; Beats: before its end). |
| **Shift** + a recorded pad | Clears it (recorded pads dim red while Shift is on). |

The **Thru's column** has its empty pads dim red: that is the channel you hear when you play. The Rig display names it (track → device, channel).

**Round buttons**

| | |
|---|---|
| **1–4** (side) | The **bar meter**: the bars played lit green, the bar now blinking green, the last one blinking amber; all off when the loop starts again. 8 bars: an LED per 2. It follows the recording, else the track you touched last, else whatever plays (a Drum Machine pattern, the sequences, the transport, Live) in phrases of 4 bars. |
| **5–8** (side) | **Fill**, **Auto** Fill, **Repeat** (hold), **DJ** filter (hold) — as on the Rig page. |
| **CFG** (top 4, Gen AI elsewhere) | Opens / closes the MIDI Looper app. |
| **Page**, **Shift**, **Play**, **Panic**… | As on every page. |

With the Launchpad's **Live** layout the side and top buttons swap: the bar meter and Fill · Auto · Repeat · DJ are on the top row, from the left.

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
