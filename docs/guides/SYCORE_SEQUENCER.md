# Sequencer 

The **Sequencer** is a powerful algorithmic composition and MIDI sequencing engine integrated into SY.CORE. It allows you to create complex patterns, chord progressions, and automations quickly and intuitively, with a particular focus on live performance and creative generation.


<img src="../../help/guides/sycore-sequencer.png"/>


---

## 1. Intelligent Generation (Algorithmic Engine)
At the heart of the sequencer is its style- and scale-based generation engine, which allows you to create musical patterns instantly.

- **Style-Based Generation**: Generates sequences optimized for specific genres:
  - *Electronic*: House, Techno, Acid, Minimal, Industrial, Drum&Bass.
  - *Groove*: Funk, HipHop, Latin, Reggae.
  - *Atmospheric*: Jazz, Ambient.
- **Scale & Key Engine**: Forces all generated notes within a selected musical scale (Major, Minor, Pentatonic, Dorian, Phrygian, Lydian, Mixolydian, etc.) and in a specific key.

## 2. Sequencer Architecture
- **16th Note Resolution**: Each pattern can extend up to 64 steps (the Length slider, or ×2 from 16 → 32 → 64).
- **Native Polyphony**: Each step can contain multiple notes simultaneously, allowing for the creation of chords or melodic layering.
- **Parameter Locks (P1–P8)**: Each step stores eight parameter values (P1–P8). P1 / P2 go out as the bank's two CCs; with **P1–P8 → Targets** all eight go to the devices you pick, each on its own MIDI channel and CCs (§5.5). This allows you to automate parameters like Cutoff, Resonance, or effect intensity on a per-step basis.
- **Gate & Tie (Slide)**:
  - **Gate**: Precise control of the note duration within the step (0-100%).
  - **Tie Steps**: Allows you to tie notes between consecutive steps, essential for creating TB-303 style "slides" (Acid).

## 3. Workflow & Performance
- **Real-time Recording**: Record notes in real-time from external MIDI keyboards or the integrated virtual keyboard directly into the steps.
- **Global Transpose**: Transpose the entire sequence in real-time without stopping playback.
- **Follows the Chord Prog**: with MIDI Flow cabling Chord Prog → Sequencer, or with **Key: CP** on (no cable needed; each lane — Main, Bass, Arp — has its own Key: **CP** the Chord Prog's key and chords · **Own** its bank's key, it follows the notes routed to it (a chord played into it as on Key: the lowest note held moves it, three or more held are the chord Fit CHD fits to) · **Key** only a note or chord played into it: the lowest note held moves it, three or more held are the chord Fit CHD fits to, the Chord Prog ignored · **Stay** the pattern as written, it follows nothing), while the Sequencer plays the chord's root transposes the pattern (and with *Drums + Sequencer follow* the Chord Prog's sections switch its bank). **Play / Stop stay independent**: a Chord Prog chord or slot never starts the Sequencer, and the Chord Prog's stop never stops it — start it with its Play, its Rig pad or an external clock's Start. With **Auto On** (the button next to Follow), a routed **keyboard** still starts it; **stopped by you** (its Stop button, its Rig pad, or a MIDI-learned `seq_play`) it stays off until you start it again. Stop All and Live's Stop don't hold it off.
- **Follow: Degree / Chrom** (the generation row, remembered per user) — how the pattern moves on the chords or notes it receives. **Degree** (default): by **scale degree**, inside the Sequencer's Key / Scale, so it stays in key — in C major, a Dm moves C-E-G to D-F-A (a chromatic shift would give D-F♯-A), an Am moves it two degrees down (the nearest way, the line keeps its register). The Chord Prog's chord moves it by its **root, read from the chord's name** (an inversion such as F-A-D is still D), not by each note of the voicing. Set the Sequencer's Key / Scale to the chords' key (the Rig's GEN does it from the Chord Prog's key). **Chrom**: by semitones from the pattern's first note, as before.
- **Auto On / Off** (next to Follow, remembered per user) — **On** (default): a note played on the Sequencer's input starts it. **Off**: only Play (its button, its Rig pad, a clock's Start) starts it.
- **Fit: SCL / CHD** (per lane, on its card in the lanes strip; with Follow: Degree) — **SCL**: the pattern moves by degree in its scale only. **CHD**: then each note is **fitted onto the Chord Prog's chord sounding**: a step on the beat lands on the nearest chord tone, a step off the beat stays unless it's a half step above a chord tone (moved down onto it) or outside the scale (to the nearest chord tone). So a **borrowed chord** (a bVII, a major IV in minor, F in A Dorian) doesn't clash with the line. Default: Bass and Arp on CHD, Main on SCL.
- **A bank switched while following the Chord Prog** moves onto the chord held at once, by its own Key / Scale (not by the last bank's until the next chord). With **Key: CP** on, a bank written in another key than the progression's plays **aligned into it** (transposed −6…+5 semitones by the shift that keeps the most of its notes in the progression's scale — an A minor bank on C major stays put, the relative key — the nearest way on a tie, and moved by degree in the progression's mode) — the pattern itself isn't rewritten. Only while following the Chord Prog (playing, or a chord held), with Follow: Degree.
- **Backing Track Sync**: Automatic synchronization with the Backing Track Player to start/stop sequences in sync with the backing tracks.
- **MIDI Export**: Export your patterns as standard MIDI files (.mid) for use in your favorite DAW.
- **Performance workspace**: a play view — banks A–H (library Load / Save on their right), the three lanes (Main · Bass · Arp), the pattern (Notes, or the lanes view at 4 / 8 / 16 steps), then the controls: Steps, Time, Direction; Style, Oct / Range, View, Key (CP / Own) and Generate's settings; on the right the **Vary**, **P1**, **P2** dials (↻ regenerates P1 or P2 only) and **GEN**. Its header has **EDIT** (the full panel; **Play view** goes back).
  **View 4 / 8 / 16** is the window of steps shown (the lanes view), not the pattern's length: **Steps** goes up to **64** there too, and a longer pattern scrolls a page at a time — the playhead's page while it plays; stopped, click a page (1, 2, 3…) above the steps. **Density** (Generate's) can be MIDI-learned (right-click, here and in EDIT: `seq_density`, `seqbass_density`, `seqarp_density`; a knob 0–127 = 0–100 %).

## 4. Interface & UX
- **Step Visualizer**: Immediate visual feedback of the current transport position.
- **Contextual Editor**: Selecting a step brings up a dedicated editor to refine velocity, gate, notes, and parameters.
- **Quick Randomize**: Fast randomization functions for individual parameters (Velocity, Gate, CCs) to add organic variations on the fly.
- **Clear & Safety**: Confirmation-based clear system to prevent accidental pattern loss during live sets.

### 5.1 — Opening the Sequencer

Click the **Sequencer** button.

---

### 5.2 — Interface at a Glance


<img src="../../help/guides/sycore-sequencer.png"/>

Each step is a vertical stack of 12 clickable note bars (C–B, chromatic) with its own:
- Octave (0–8) 
- Accent on/off 
- Probability (0–100%)
- Chords/Notes can be programmed by clicking directly instead of only live-recording from a keyboard. 
- Lenght of each bar indicates the gate value (0-100)
- A cyan dot if P1 is locked on that step
- An indigo dot if P2 is locked on that step
- An amber glow on the currently playing step

Runs as an independent MIDI FLOW app (own IN/OUT, own local pattern storage).

---

### 5.3 — Generating a Pattern

The fastest way to get a pattern is to use the algorithmic generator.

1. Choose a **Style** from the dropdown — picking one sets its **Density** and **octaves** (Base Octave, Range) as a starting point, and gives Generate its velocity profile, gate character and **accent grid** (the steps it favours in *Weighted* rhythm); a bank loaded keeps its own Density and octaves: **Right-click** the Style (play view or EDIT): MIDI Learn `seq_style` (Bass / Arp lanes: `seqbass_style` / `seqarp_style`) — a knob sweeps the styles, a note or pad steps to the next one, each lane its own; Generate and the Rig's GEN then write in it.

**Scale: Own / Seq** (EDIT next to Scale; the play view next to Key; the Launchpad's Studio page, pad 5): each lane has its own key / scale (**Own**) or follows the **Sequencer Scale** (**Seq**), one key + scale shared by every lane on Seq — the Key / Scale of any lane on Seq change it for all of them, so the lanes move together without the Chord Prog. Back on **Own** the lane gets the key / scale it had before. A lane on **Key: CP** still follows the Chord Prog while it's ON.

**Key / Scale — the priorities.** In the play view's header (EDIT: over the three lanes) sit **Chord Prog ON / OFF** and **Seq Scale** (the Sequencer Scale's key and scale); each lane shows where its key comes from now — **CP** (purple), **SEQ** (green), **OWN** — click it to switch its Scale Own ⇄ Seq. Top first:

1. **Chord Prog ON** and the lane on **Key: CP** → the Chord Prog's key and chords (its GEN writes in the progression's key). **OFF** (= the Rig's *Seq Free*): no lane follows it, a lane on CP plays as on Own.
2. The lane's **Scale on Seq** → the **Sequencer Scale** (set over the lanes, or from any lane on Seq).
3. Otherwise → the lane's **own** key / scale (its bank's).

**Key** and **Stay** say what moves the pattern (a note played into it / nothing), not its scale: on them it is the Sequencer Scale or the lane's own. The Rig's GEN on a lane writes in that key — the Chord Prog's only for a lane on CP with the Chord Prog ON (the display says which).

| Style | Character | Steps | Notes |
|-------|-----------|-------|-------|
| House | Driving four-on-the-floor | 16 | Mid velocity, short gate |
| Techno | Hard and accented | 16 | High velocity, accent grid |
| Acid | TB-303 slides | 16 | Dense, high resonance, auto-slide |
| Ambient | Sparse and sustained | 16 | Low velocity, long gate |
| Jazz | Swung melodic | 16 | Wide velocity range, varied gate |
| Funk | Syncopated accents | 16 | Tight gate, groove grid |
| Drum&Bass | Rapid 32nd-note runs | 32 | High velocity, short gate |
| HipHop | Laid-back groove | 16 | Mid density, swung |
| Latin | Rhythmic accents | 16 | Syncopated accent grid |
| Industrial | Heavy and driving | 16 | Max velocity, low octaves |
| Minimal | Very sparse | 16 | Low density, restrained |
| Reggae | Offbeat pattern | 16 | Accent grid, mid velocity |
| Pop | Balanced melodic | 16 | Accent grid, mid density |
| Rock | Energetic | 16 | High velocity, accent grid |
| Electronic | General purpose | 16 | Accent grid, mid gate |
| Arpeggio | Arpeggiator | 16 | Every step, in the **Arp** mode's order (Up, Down…); its notes: **1-3-5** (default: the key's chord — following the Chord Prog moves it onto each chord as it plays), **+7** (with its 7th), **Scale** (every note of the scale, as before) |

2. Set **Scale** and **Key** — all generated notes are constrained to the scale. Available scales: Major, Minor, Harmonic Minor, Pentatonic Major, Pentatonic Minor, Blues, Dorian, Phrygian, Lydian, Mixolydian, Locrian, Whole Tone, Hungarian Minor, Chromatic.

3. Set **Base Octave** and **Range** (±3 octaves span).

4. Adjust **Density** (0–100 %) — how many of the available steps are activated.

5. Pick the **Rhythm** — *which* steps play (melodic mode; saved with the bank):
   - **Wgt** (Weighted, default): the strong steps first — the bar's 1, then the half bar, the beats, the 8ths, the 16ths — plus the style's accents. **Sync** (0–100) moves the weight to the weak steps: **0** = on the beats, **30–60** = groove (the bar's 1 stays, the rest syncopates), **100** = off the beat. With Sync under 50 and Density at least 25 %, the 1 is always played.
   - **Eucl** (Euclid): Density's onsets spread as evenly as possible over the steps (`k/n` shown: 4/16 = four on the floor, 3/8 = tresillo, 5/16…); **Rot** turns the pattern a step at a time.
   - **Rnd** (Random): any step, every one as likely (the generator before).

   And the **Melody** — the notes (melodic mode; saved with the bank):
   - **Line** (default): a **motif** — half a bar at 16 steps, a bar at 32+ — whose rhythm and notes repeat, the last block (and every other one) **varied** in its last notes (A A′, A A′ A A″). The line moves **mostly by step**; a leap is followed by a step back the other way; it keeps to the middle of the range; the **tonic chord's notes (1-3-5) fall on the strong steps** and the phrase **ends on the tonic**. A low range (top octave 3 or below) plays as a **bass**: on the root more, octave jumps allowed. Following the Chord Prog (Follow: Degree) moves those notes onto each chord's as it plays.
   - **Classic**: a random note of the scale on each step, in a random octave of the range (the generator before).

6. Set **Vary** (next to Generate; right-click: MIDI Learn `seq_vary`) — the share of the pattern Generate replaces: **100** = a new pattern (default), **25** = a quarter of it, the rest kept, so the phrase changes a little at a time (a Turing Machine's lock). Positions are counted within the motif, so its repeats change together. The Rig's **Shift + GEN** on the Seq row (**Mutate**) uses Vary, or 25 % when Vary is at 100.

7. Click **Generate**. A new pattern fills the grid immediately and playback starts if the transport is already running.

> Set **Chords** in the generation row (after Style) to **Chords** or **Alt** and set **Poly** (Max Polyphony, 1–4) before generating to get multi-note steps. The generator builds chord voicings from the selected scale, following progressions typical of the Style; **Density** sets how many steps play and **Rhythm** which. **Alt** alternates chords and single notes (tones of the same chord). Not available with Arpeggio, Berlin School and the bass styles.

---

### 5.4 — Editing Steps Manually

**Activate / deactivate a step:** Click any dim step cell to toggle it on; click an active (lit) cell to turn it off.

**Select a step for editing:** Click the step number at the top of the cell. The **Step Editor** row appears below the grid showing:

<img src="../../help/guides/sycore-sequencer-steps-ui.png"/>

| Control | Range | Action |
|---------|-------|--------|
| ACTIVE toggle | On / Off | Enable or silence this step |
| Notes | text display | Shows all notes in the step |
| Velocity | 1–127 | Drag slider or use ↑↓ arrow keys (Shift = ×10) |
| Gate | 0–100 % | Duration of the note within the step |
| Tie | 0–16 steps | Extends the note across subsequent steps (TB-303 slide) |
| P1 | 0–127 | Value for the first parameter lock CC |
| P2 | 0–127 | Value for the second parameter lock CC |
| P3–P8 | 0–127 | Shown when the lane has **P1–P8 → Targets** (§5.5): the values for the table's CCs |

Each slider has two quick-action buttons:
- **ALL** — copies this step's value to every step in the pattern
- **RND** — randomises all steps for that parameter

**Entering notes:** With a MIDI keyboard connected, select a step and play a key — the note is written to that step. Play multiple keys simultaneously to build a chord. Release all keys and the editor advances to the next step automatically.

---

### 5.5 — Parameter Locks (P1–P8)

Parameter locks let each step send a different CC value — the classic "per-step automation" technique. By default P1 is mapped to **Cutoff (CC 74)** and P2 to **Resonance (CC 71)**. Both can be reassigned to any of the 36 Roland S-1 parameters via the dropdowns in the generation row.

**Generated values:** Generate writes P1 / P2 on every step it makes, in every mode (melodic, chords, Arpeggio): the instrument preset's value for that CC, moved at random by **RND%** — positive up to that share of the way to 127, negative down to that share of the way to 0 (RND 0 = the preset's value on every step). RND% is also in the Play View.

**Regenerating P1 / P2 alone:** **↻ P1**, **↻ P2** and **↻ P1+P2** (next to the RND% sliders; **↻** by each P in the Play View) write new P1 / P2 values on every step the same way, without touching the notes, the rhythm or the other parameter — to try a new movement on a pattern you keep. Undo it from the session journal like a Generate. RND% and the ↻ buttons work while the Sequencer plays, so P1 / P2 can be regenerated on the fly.

**P1–P8 → Targets — eight parameters to several devices:** the **P1–P8 → Targets** button in the EDIT panel (on every lane) opens a table for each lane — **Sequencer**, **Bass**, **Arp** — kept for every bank of that lane. A row per target:

| Column | What it is |
|---|---|
| **Target** | any device of MIDI Flow with an output — the lane doesn't need a cable to it |
| **CH** | the MIDI channel the CCs go out on (1–16), as is |
| **P1 … P8** | the CC that parameter moves on this device; **0** = not sent to it. The name from the device's CC table shows under it |

For example:

| Lane | Target | CH | P1 | P2 | … | P8 |
|---|---|---|---|---|---|---|
| Sequencer | EMU X3 | 3 | 21 | 22 | … | 71 |
| Sequencer | MicroFreak | 1 | 24 | 22 | … | 0 |
| Bass | EMU X3 | 2 | 21 | 22 | … | 33 |

**+ Target** adds a row, ✕ removes it; the button shows how many targets the lane has. Each step then sends, to every row, the value of each parameter that has a CC there — straight to that device (its port, or its virtual instrument), never along the device's own Thru cables. A parameter with 0 everywhere isn't sent, but the steps still have it and Generate makes it.

- **A lane with targets** sends only what its table says: the bank's P1 / P2 CC (dimmed in the row) and the lane's cables are no longer used for the parameters. The notes go out as before.
- **A lane without targets** works as before: P1 / P2 = the bank's CC, on the lane's channel, to its cables.
- **P3–P8** each have their own **RND%** (saved with the bank) and **↻**, next to P1 / P2; **↻ P1–P8** regenerates all eight. Generate writes P1–P8 on every step it makes: the base value of a parameter is the preset's value for the first CC the table gives it (P1 / P2 without one: the bank's CC; else 64), moved by its RND%.
- **Step editor**: the P3–P8 sliders (ALL, RND, ↑↓) appear when the lane has targets.
- **REC**: an incoming CC that is one of the table's CCs records into that parameter.
- **Mod ON / OFF** (Rig Controller) and the lane's **M** apply to the targets too. P1 / P2 → Map (below) is unchanged and uses P1 / P2 only.
- The per-device P1 / P2 CCs that were once in the **→ Map** modal were moved into the Sequencer lane's table.

**In Ableton Live — P1 / P2 → Map:** Live can't MIDI-map the CCs that arrive in a track's own MIDI, so P1 / P2 can't move a Live parameter directly. With SY.CORE Link connected the row shows **→ Map** (also the **→ MAP** badge in the Play View): a click opens the routing table, **a row per track** in Live — *target track → P1 → Map slot → P2 → Map slot* (**+ Track** adds one, ✕ removes it; the Sequencer can feed several tracks, each instrument with its own slots). The slot names show once the Map has seen that track's instrument. Each step's value then also moves those slots; the CC still goes out, for other devices. With **SY.CORE Link 1.8** every row is sent wherever the Map is (FOLLOW stays free); with an older bridge only the row of the track the Map drives. When nothing is sent an amber line says why (the Map on a track without a row with an older bridge, an empty slot on the instrument in focus, no Map device) — in EDIT and in the Play View (green while sending, amber ⚠ when not). The same value isn't resent; on the instrument in focus an encoder on that slot picks the new value up again (pickup).

**Setting a lock on a specific step:**

1. Select the step.
2. Drag the P1 or P2 slider (P3–P8 with targets) in the step editor to the desired value.
3. A cyan (P1) or indigo (P2) dot appears on the cell — the lock is active.

**Recording locks live from hardware:**

1. Start playback and enable **REC**.
2. Turn the physical knob mapped to the P1 or P2 CC (with targets: any CC of the lane's table) on your controller.
3. The current playing step captures the CC value automatically.

**Randomising all locks:** Click **RND** next to a P in the step editor. Each step receives a random value within the ±variation range set in the generation controls.

---

### 5.6 — Playback and Transport

| Control | Behaviour |
|---------|-----------|
| **▶ Play** | Starts the Sequencer; the amber step cursor begins moving |
| **■ Stop** | Stops transport, sends Note Off to all active notes, restores Expression (CC 11) to 127 |
| **BPM** | Numeric input — changes tempo immediately; syncs to incoming MIDI clock if a clock source is configured |
| **Steps** | 2–64 — shrink or extend the loop length without clearing existing steps |
| **Transpose** | −24 to +24 semitones — shifts all notes in real time without rewriting the pattern |
| **Transport position** | Displays as `BAR : BEAT : 16TH` |

**With the other apps:** the Sequencer starts and stops with the transport — see [Global Transport](./SYCORE_GLOBAL_TRANSPORT.md) (Clock & sync).

**TIMING MIDI / AUDIO** (button in the header): how the app times its steps. **MIDI** (recommended): each note sent at its exact time, in time even when the audio is busy; it also runs with Live as the clock. **AUDIO**: the browser's audio engine. It is not the clock source (that is SYNC › CLOCK › SOURCE).

**Slot names**: each slot A–H can have a name (up to 16 characters), shown as `Verse-A` in the app, the Songs view and on the Launchpad. A GEN names the slot with its style; a name you write stays. Rename: double-click the slot (a pattern A–H).

**History**: every Generate on a lane keeps its take — filters **Seq · Bass · Arp**, one per lane; Preview / Load put a take back into its lane, and the MIDI export has a folder per lane.

---

### 5.7 — Live Recording

**Step record (sequencer stopped):**

1. Click **⏺ REC** — the button glows red.
2. Click a step cell to select it.
3. Play a note (or chord) on your MIDI keyboard → the note writes to that step.
4. Release all keys → the editor auto-advances to the next step.
5. Repeat until the pattern is filled. Click REC again to exit.

**Overdub record (sequencer playing):**

1. Start playback, then click **⏺ REC**.
2. Play notes on your keyboard — they record into whichever step is currently playing.
3. Playing a new step overwrites its notes; playing additional notes on the same step builds a chord.
4. Turn a knob assigned to P1/P2 to record parameter locks simultaneously.
5. Click **⏺ REC** again or press Stop to exit.

**Step REC from the controllers (no screen needed):** the **Step REC** bar in the play view (under the lanes) has every control of step recording; right-click each once to **MIDI Learn** it onto a pad / button / knob of your controllers, then record with the screen off. It works with the Sequencer's panel closed, on **one lane at a time** (Main, Bass or Arp), on the bank that lane has selected.

| Control | MIDI Learn | What it does |
|---|---|---|
| **● REC** | `srec_rec` | REC on the lane / slot picked, the cursor on **step 1** / off. Playing: overdub on the step playing (as above) |
| **MAIN / BAS / ARP + slot** | — | shows the lane and slot REC records on: the one picked on the Rig page (a lane's slot), or the Sequencer's lane tab |
| *(the keyboard)* | — | a note or chord held is one step (velocity as played); all keys released → the next step |
| **Rest** | `srec_rest` | the step left empty, next |
| **Tie** | `srec_tie` | the note before lasts one step more (its gate +100 %), the step empty, next |
| **◀ Back** | `srec_back` | one step back, that step emptied |
| **Clear** | `srec_clear` | every step of the pattern emptied, the cursor on step 1 |
| **Hear** | `srec_hear` | on (default): the notes recorded sound on the lane's OUT. Off when your keyboard already reaches the synth by itself (it would sound twice). REC brings the lane's channels back to their volume (CC 7) if the Rig's Fade Out at the last Stop left them at 0 |
| **Scale** | `srec_snap` | off (default): the notes recorded as played. On: every note recorded — step and overdub — goes onto the nearest note of the lane's **Key / Scale** (down on a tie: in C major C# → C, F# → F); Hear plays the corrected note. The button shows the key / scale used |
| **Gate** | `srec_gate` (a knob) | the length of the notes recorded next, 5–100 % of a step (Tie for longer) |

The pattern keeps its length (**Steps**): after the last step the cursor goes back to step 1. The step being recorded blinks red in the play view; the bar shows *step N / Steps*. The keyboard must reach the lane (MIDI Flow: cabled into the Sequencer, or the lane's IN). The Chord Prog's chords are not recorded. While REC is on, the notes played **don't auto-start** any Sequencer lane (AUTO): Play only from Play (then REC is overdub).

**On the Launchpad:** its **Step page** (top Page → Step, red) has the same controls and shows the steps — filled, the cursor, the step playing — so no MIDI Learn is needed (see the Ableton Live guide, *The Step page*).

---

### 5.8 Chain Mode

Chain mode lets you sequence up to 16 pattern slots in order for continuous playback (each slot one of the banks A–H: a bank can appear more than once).

Enable chain mode by clicking the **Chain** toggle in the transport bar. When active, a chain editor row appears below the transport bar showing 16 clickable slots (a chain saved with 8 keeps them, the other 8 empty).

| Action | Result |
|--------|--------|
| **Click a slot** | Cycles through `null → A → B → C → D → E → F → null` |
| **Right-click a slot** | Clears the slot to null |
| **Clear all button** | Empties all 16 slots |

While chain mode is active and the sequencer is playing, each slot is played for one bar before advancing to the next filled slot. Empty slots are skipped. A blue highlight on the slot indicates the currently playing position.

Chain configuration (slots and autofill settings) is saved and restored with presets.

**Save to Library → All Slots:** in the Save dialog (header's save icon), tick **All Slots** to store the 8 banks A–H with the chain and the active bank in one library entry (as the Chord Prog's). Unticked it saves the active bank's pattern, as before. In the Load dialog an all-slots entry is tagged **ALL SLOTS** and replaces every bank and the chain.

---

### 6.0 — Exporting as MIDI

Click the **⬇ MIDI** export button in the toolbar. SY.CORE generates a standard `.mid` file (Format 0, 480 PPQ) containing:

- All active steps with their note(s), velocity, and gate duration
- Tie extensions applied to note lengths
- Global transpose baked into the note pitches
- A tempo meta event matching the current BPM

The file is named `S1_Sequence_[SoundName].mid` and downloads immediately. Import it into any DAW to continue editing or to layer it with other tracks.

---

### 6.1 — Sequencer Workflow Recipes

**Acid bassline in 60 seconds**

1. Set Style → **Acid**, Scale → **Minor**, Key → **A**, Octave → **2**
2. Click **Generate** — dense pattern with auto-slides appears
3. Open FILTER tab → pull Cutoff down to 40, Resonance up to 90
4. Map P1 to **Cutoff** (CC 74), enable REC, turn the cutoff knob while playing → per-step filter motion recorded
5. LINK → Save

**Live transpose performance**

1. Load a sound with a linked pattern and AUTO enabled
2. Play single notes on your keyboard — each note re-roots the sequence
3. Use the **Transpose** control (±24) for coarser shifts mid-performance
4. Switch A/B variant for an instant tonal change without stopping

---



---
*SY.CORE LABS · Sequencer Pro v2.5*
