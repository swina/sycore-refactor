# Live Timeline

**Live Timeline** is a draggable/resizable panel component that provides a visual arrangement
timeline for live performance. It sequences backing track segments, fires MIDI/UI events at
specific time positions (markers), and controls MIDI transport sync independently of the
Backing Track Player's own sync logic. Timeline position is displayed in bars:beats format
with bar-number rulers, driven by an editable per-session BPM. Tempo markers change the
effective BPM mid-playback.

<img src="../../help/guides/sycore-timeline.png"/>
---

## UI Structure

### Header Bar

- **Title + Tabs**: Timeline | Arrange
- **BPM display**: live `midiStore.currentBpm`
- **Active segment name**: shown while a segment is playing
- **Transport controls**: Stop (■) | Play/Pause (▶/⏸) buttons
- **Position counter**: `bars:beats` format (e.g. `9:3`) — shows the current bar and beat at the timeline's BPM
- **Close button**

### Toolbar (Timeline tab only)

| Control | Description |
|---|---|
| Zoom slider + ± buttons | Pixels per second (5–200 px/s) |
| Reset (⏮) | Resets playhead to 0, sends MIDI STOP |
| Loop toggle | When active, loops back to start at end of timeline |
| Xfade toggle | Enables crossfade between segment transitions |
| Xfade ms input | Sets crossfade duration (synced to BTP via `playlist-mutate`) |
| + Segment | Opens Add Segment dialog |
| + Marker | Opens Add Marker dialog |

### Canvas (Timeline tab)

- **BPM badge** (fixed overlay, top-left): shows live global BPM, does not scroll with canvas
- **Time ruler** (top, 28px) with bar numbers: click anywhere to seek the playhead
- **Marker label cards** (28–90px): per-marker mini-card showing icon + type badge, label, value
- **Segment lane** (90px–bottom): colored segment blocks with label and per-track BPM badge
- **Marker vertical lines**: colored lines extending through the segment lane
- **Playhead**: white vertical line with dot; auto-scrolls to stay visible during playback

### Arrange Tab

Two columns: **Segments** (ordered list with move up/down, delete) and **Markers** (sorted by position, delete).  
Both columns show BPM, labels, values, and position timestamps.

---

## Segments

Segments play in their defined order — when the playhead enters a segment's bounds, that track begins playing from the segment's start offset.

### Adding a Segment

The Add Segment dialog has two source tabs:

**Playlist tab**: selects from Playlist tracks already loaded in the Backing Track Player. Shows label, BPM, and duration.

**Library tab**: live-searches the `backing_tracks` collection (same source as BTP library).
- If the selected library track is already in the playlist → reuses its existing index
- If not → auto-appends to `livePadStore.playlist` before creating the segment (index = `newPlaylist.length - 1`)

### BPM Propagation

When a segment starts playing, the track's BPM is promoted to the global tempo.

The fallback handles tracks that were added to the playlist before BPM was part of the data model.

---

## Markers

Markers fire as the playhead passes them, once per pass. When the timeline loops, every marker fires again.

### Marker Types

| Marker | Value | What it does |
|---|---|---|
| **Change Tempo** | BPM (20–300) | Sets the global BPM |
| **Select Perf Set Pad** | Pad 1–16 | Triggers that pad of the Live Set, as if you pressed it |
| **Load Performance Set** | A saved set | Loads that Performance Set directly (no pad needed) |
| **CrossFade** | Duration (ms) | Sets the Backing Track Player's crossfade |
| **Program Change (PC)** | PC 0–127 + device + channel | Sends Bank Select + Program Change to the device |
| **Start / Stop Sequencer** | — | Starts / stops the Sequencer |
| **MIDI Sync Start / Stop** | — | Sends MIDI Start (with clock) / Stop to your devices |
| **Start / Stop Clock (ticks only)** | — | Sends / stops the MIDI clock, without Start / Stop |
| **Start Chord Prog** | Slot (A–H) + Chain | Starts the Chord Prog, from that slot, chained or not |
| **Stop Chord Prog** | — | Stops the Chord Prog |
| **Select Chord Prog Slot** | Slot (A–H) | Selects the Chord Prog's slot |


### Program Change Browser

When you add a **Program Change** marker for a device with a preset catalog, a **Browse** button appears.

It lists the device's banks: pick a sound by name, and the marker gets its bank and program number.

---

## MIDI Transport Behavior

### Rules

1. **Stop** and **Pause** always send MIDI Stop.
2. **Resume after Pause** sends MIDI Start again, if a *MIDI Sync Start* marker had fired before the pause.
3. **The timeline's end** (not looping) sends MIDI Stop.
4. **A loop restart** sends nothing: put *MIDI Sync Stop / Start* markers near the loop's edges if your devices need to restart.
5. **MIDI Sync Start / Stop markers are the only way** to send MIDI Start during playback.




---
