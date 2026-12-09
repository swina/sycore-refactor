# Roland S-1 Sound Engine

The **Sound Engine** is SY.CORE's editor for the **Roland S-1 Tweak Synth**. It shows every parameter of the sound on screen, sends each change to the S-1 as a MIDI CC as you make it, and **generates** new sounds by type (pad, bass, acid…) or from a sentence you write. Your sounds are kept in the S-1's **Sound Library** bank, in **Multi Sound**.

It opens in the **Sound Design** workspace when you pick the S-1 in **Sound Devices** (left pane). It also opens from the launcher, *Sound Design › Sound Engine*.

<img src="../../public/help/guides/sound-design/s1-workspace.webp"/>

## Quick start — a sound in a minute

1. Connect the S-1 over USB and register it in **MIDI Devices** (template *Roland S-1*).
2. In **MIDI Flow**, cable the **Sound Engine** app to the S-1. Without this cable the panel's changes go nowhere.
3. Open **Sound Design** and click the S-1 in **Sound Devices**: the Sound Engine opens in the middle.
4. Click **Current Type** and pick a type (e.g. *Bass*), then **Generate**. The new sound is sent to the S-1 at once.
5. Turn the controls; **Save** keeps the sound in the Sound Library (Multi Sound, right pane).

## Setup

- **MIDI Devices**: the S-1 is registered with the *Roland S-1* template (or with a name containing "S-1"). That is how Sound Devices knows it opens the Sound Engine, and not the Virtual Device.
- **MIDI Flow**: a cable from the **Sound Engine** app to the S-1, on the S-1's MIDI channel. The panel's controls, its LFOs, the velocity map and the arpeggiator all go out on that cable. See [MIDI Flow](./SYCORE_MIDI_FLOW.md).
- The right pane of Sound Design, **Multi Sound**, holds the S-1's banks; its **Sound Library** bank is your sounds. See [Your sounds: the Sound Library](#your-sounds-the-sound-library).

## The header

<img src="../../public/help/guides/sound-design/s1-header.webp"/>

### The display

On the left, styled as a hardware screen:

- **#20 FAT ANALOG ANALOGBASS**: the sound's number in the Sound Library (as in Multi Sound) and its name. **Click the name** to rename it (Enter to keep, Esc to cancel). A `*` before the name means unsaved changes.
- **BASS**: the sound's type.
- **Mono / Unison / Poly / Chord**: the S-1's poly mode for this sound.

Next to it, a small live picture of the sound (filter, envelope, oscillators…).

### Actions

| Button | What it does |
|---|---|
| **✦ AI Generate** | Describe a sound in words ("dark atmospheric pad with long release"): the AI Agent sets the parameters. Needs the [AI Agent](./SYCORE_MODULE_MANAGER.md) set up. |
| **A / B** | Every generated sound has two variants, A and B: switch between them, live. Greyed out when the sound has no B. |
| **Save** | Keeps the sound (with your changes) in the Sound Library. |
| **Copy** | Copies the sound's parameters to the clipboard (JSON). |
| **♥ Favorite** | Marks the sound as a favorite. |
| **↻ Regenerate** | A new sound of the same type, in place of this one. Then **Undo** brings the previous one back, **Save New** keeps the new one under a name of its own. |

### Modulation

The second row turns on modulation that SY.CORE adds to the sound, sent as CCs to the S-1:

- **LFO 1**, **LFO 2**: two extra LFOs. The ⚙ next to each opens its settings (target, wave, rate, sync).
- **VEL**: the velocity map, so how hard you play changes chosen parameters. ⚙ opens the map; turning VEL off puts the parameters back as they were.
- **ARP**: the arpeggiator. ⚙ opens it. See [Arpeggiator](./SYCORE_ARPEGGIATOR.md).

## Generate

<img src="../../public/help/guides/sound-design/s1-generate.webp"/>

With the controls hidden (**Hide Controls**, or the **Controls / Generate** button in the tab row), the panel shows a large **Generate** button and the **Current Type**.

Click **Current Type** to choose what Generate makes:

<img src="../../public/help/guides/sound-design/s1-types.webp"/>

- **19 types**: Pad, Lead, Key, Bass, Drone, Ambient, Texture, Bell, Arp, Percussion, Strings, Organ, Brass, Piano, Synth, Pluck, Acid, Experimental, AI.
- Each type keeps the parameters in a range that suits it: a Pad gets a slow attack, long sustain and reverb; a Bass a low cutoff and few effects; **Experimental** opens every range wide; **AI** has no limits at all.
- **Refine with Keywords**: some types offer variations (for Bass: *Deep Sub*, *Fat Analog*) that narrow the sound further.
- **Generate** at the bottom makes a sound of that type and closes the panel.

Every sound generated gets a name (type + character, e.g. *Fat Analog AnalogBass*) and its two variants A and B.

## The controls

The tab row picks what the panel shows:

- **◁ ▷**: the previous / next sound of the Sound Library (shown when there are no unsaved changes).
- **Grid**: every section at once, side by side.
- **Flow, LFO, Oscillator, Env, Filter, EFX, Poly, Advanced, Dynamic**: one section, large.

### Grid

<img src="../../public/help/guides/sound-design/s1-grid.webp"/>

Each section has its own colour and, on top, its picture: the LFO wave, the oscillator mix, the envelope curve, the filter curve. Below, its controls.

### One section

<img src="../../public/help/guides/sound-design/s1-filter.webp"/>

A section shows its picture large on the left and its controls on the right. The picture follows the controls as you move them.

### Flow

<img src="../../public/help/guides/sound-design/s1-flow.webp"/>

**Flow** is a summary: the main controls of the sound, from every section, and the signal path (oscillator → filter → amp → effects, with the LFO). Under it, the **Engineering Notes**: click to write notes about the sound (Ctrl/⌘+Enter to keep, Esc to cancel); they are saved with the sound.

### Using a control

- **Knobs**: drag up / down; the arrow keys move them by one.
- **Switches**: click to turn on / off.
- **Choices** (LFO wave, oscillator range, chorus…): click an option.
- The control you touched last has a green ring; one moved by an incoming MIDI CC lights up too, so you see what your hardware is doing.

### MIDI Learn

**Right-click** any control, tab or action button (A/B, Save, Regenerate, LFO 1/2, VEL, ARP, ◁ ▷, the tabs…) and move a knob or press a pad on your controller: it is mapped. An orange dot shows the control waiting for MIDI.

## Your sounds: the Sound Library

<img src="../../public/help/guides/sound-design/s1-sound-library.webp"/>

All your saved and generated S-1 sounds are the **Sound Library** bank of the S-1 in **Multi Sound** (the right pane of Sound Design). It is the list itself, not a copy: what you Save, Generate or delete in the Sound Engine shows there at once.

- **Click** a sound to load it: it opens in the Sound Engine and is sent to the S-1.
- **Search**, **category** and **★ favorites** narrow the list.
- **Delete All** empties the Sound Library (it asks first); when it is empty, **Restore Defaults** brings back the factory sounds.
- **Snapshot**: a copy of the Sound Library as it is now, as a bank of its own (it no longer changes).
- **Import / Export**: a bank as a file, to keep or to move to another computer.
- The **Virtual Device** steps through the same banks, so you can change S-1 sounds from your controller.

The Sound Library lives in this browser, with the rest of your work: [Backup & Restore](./SYCORE_SESSION_MANAGER.md) saves it too. See also [Multi Sound](./SYCORE_DEVICE_PROGRAM_CHANGE.md).

## Workflows

**A new sound**

1. **Current Type** → *Acid*, then **Generate** until you like one.
2. Open **Filter**: lower the cutoff, raise the resonance.
3. Right-click the cutoff and turn a knob on your controller: now it is yours to play.
4. Try **B**; keep the variant you like and **Save**.

**On stage**

1. Map **◁ ▷** (or the tabs) to pads of your controller (right-click → MIDI Learn).
2. In Multi Sound, filter the Sound Library to the category you need, or step through it with the Virtual Device.
3. Change sounds from the pads; **A / B** for a quick change of colour without loading another sound; **LFO 1** for movement.

## The S-1's CCs

What the panel sends (the S-1's MIDI implementation):

| Section | Parameter | CC |
|---|---|---|
| LFO | Rate · Wave · Mod depth · LFO → Filter · Mode · Sync | 3 · 12 · 17 · 25 · 79 · 106 |
| Oscillator | LFO → Pitch · Range · Pulse width · PWM source | 13 · 14 · 15 · 16 |
| Oscillator | Square · Saw · Sub · Noise | 19 · 20 · 21 · 23 |
| Oscillator | Chop / Draw mode · Multiply · Overtone · Comb | 107 · 102 · 103 · 104 |
| Filter | Cutoff · Resonance · Envelope amount | 74 · 71 · 24 |
| Env | Attack · Decay · Sustain · Release | 73 · 75 · 30 · 72 |
| EFX | Reverb type · Reverb · Delay time · Delay level · Chorus | 89 · 91 · 90 · 92 · 93 |
| Other | Expression · Key trigger · Transpose (64 = centre) | 11 · 105 · 77 |
