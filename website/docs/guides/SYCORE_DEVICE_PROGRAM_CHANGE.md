# Multi Sound 

**Module:** SY.CORE — Program Change Browser  
**Version context:** release/0.0.6

---

## Overview

**Multi Sound** is a per-device MIDI Program Change (PC) browser: pick a device, a bank and a sound, and SY.CORE sends it. It provides three distinct interaction modes:

| Mode | Trigger condition | Description |
|---|---|---|
| **Catalog mode** | Device name matches a key in `program_change.json` | Browse built-in sound banks with search/filter; one-click send. |
| **PC Template mode** | Device has an assigned PC Template | Shows only that template's relevant catalog/import UI for the device. Templates include: Arturia MicroFreak, Roland S-1 Sound Engine, E-MU Emulator X3, Yamaha SEQTRAK, Kawai K1, Access Virus, Standard JSON, and every other device of the built-in catalog (e.g. NUX Mighty). Devices with no template keep the default behavior. |
| **User-bank mode** | A user-imported bank is active | Same UX as catalog, but populated from local user data from any supported import format. |
| **UI Device mode** | Device is routed from `MidiSource.UI` | Shows the app's internal Sound Library (preset history) instead of external catalogs. |
| **Manual fallback** | No template assigned, no catalog match, no user banks | Raw MSB/LSB/PC number inputs with a Send button. |

---

## Your device's presets — two ways

### 1. Import a JSON bank (in the app, no files to place)

For one device (a synth, a virtual instrument, a multi-effect): the list stays in this browser.

1. **MIDI Devices** › the device › **PC Template: Standard JSON**.
2. Open **Multi Sound** on it (the **↗** on its card in MIDI Flow, or pick it in the panel's device list).
3. **Import JSON** › the file › name the bank (the file's name by default) › Save.
4. Its presets are in Multi Sound and in the **Virtual Device** of that device, with their categories.

The Virtual Device's device picker (and its ▼▲) lists only the virtual instruments **in MIDI Flow** (with a cable into or out of them); one not cabled doesn't show up there.

The file:

```json
[
  { "pc": 1, "name": "Classic Lead", "category": "Lead" },
  { "pc": 2, "name": "Warm Pad", "category": "Pad", "bankmsb": 1 }
]
```

| Field | |
|---|---|
| `pc` | **1–128** — 1 is Program Change 0 on the wire. If any preset has `pc: 0`, the whole file is read as **0–127** (0 = Program Change 0). |
| `name` | Required. |
| `category` | Optional: the categories of the Virtual Device and the filter. |
| `bankmsb` | Optional: Bank Select MSB (CC 0). The LSB (CC 32) is 0. |

**A device's own export works as is**: the list can also be inside `presets` — `{ "device": "HYBRID-12", "presets": [ { "name": "01_Analog_Synth_Kit", "category": "DRUM KIT", "pc": 0 } ] }` — other fields are ignored.

Entries without a valid `pc` or `name` are left out. **One bank goes to every device with the same PC Template**: two virtual instruments on "Standard JSON" get the same banks — leave the other one on *Auto*.

### 2. A template built into SY.CORE

A device can also get a built-in template, added to SY.CORE itself: ask for it (or see `docs/dev/SYCORE_DEVICE_PROGRAM_CHANGE.md` if you build SY.CORE yourself).

**Update a built-in bank — Load Bank.** On a device with a built-in catalog (e.g. the RS-802), **Load Bank** in Multi Sound reads a bank file in that catalog's own format (the RS-802: its preset export, `{ presets: [ { name, pc, category… } ] }`). The name it proposes is the built-in bank's (*Factory*): saved under it, the file **replaces** that bank on the device (and on the devices with the same template); another name keeps both. The trash on the bank brings the built-in one back. A file without a name and a program number (`pc` for the RS-802) on its presets is refused: not that device's format.

---



## Component Structure

### Left Column — PC Device List

- Lists the devices registered in **MIDI Devices** with both **OUT** and **PC** on.
- Devices are sorted: online first, then alphabetically.
- Each row shows:
  - Online/offline indicator (green dot / grey dot)
  - Device name
  - Context badge: `UI` (sky), `Multi` (purple), or channel + last PC number
- Opens on the first online device.

### Left Column — Performance Sets


Each set snapshot contains, per device:

```ts
{
  deviceName:     string
  pcChannel:      number      // 0-based
  pcBank:         string
  pcProgram:      number
  pcChannels:     Record<string, { program, bank, soundName }>
  isUiDevice:     boolean
  lastPresetId:   string | null
  lastPresetName: string | null
}
```

Operations: **Save** (new set), **Recall** (restore all devices + re-send MIDI), **Update** (overwrite existing), **Delete**.

On recall, a device with several channels gets every channel's sound again; a single-channel device gets its one Program Change.

### Solo Sets

- 8 assignable pads (A-H) in the Device PC panel's Solo Sets tab. Each pad stores a device name, MSB/LSB, PC number, and patch name. 

Two modes: 
- **Recall** click to send PC, red highlight 
- **Assign** select a pad, then pick a patch from the browser. 

> MIDI Learn per slot (`solo_slot_A`..`solo_slot_H`). 
> Named sets save/recall all 8 pads. 
> Deck summary card shows device+patch and instant recall. 

---

## Catalog System


Top-level keys are device name fragments matched case-insensitively with partial substring matching (`includes`).


### Currently indexed devices

| Device key | Banks |
|---|---|
| `Arturia MicroFreak` | New Presets 4 |
| `SEQTRAK-1` | AWM2, DX, Drums, Sampler |
| `SY.CORE FMOS` | Factory |
| `NUX Mighty` | Factory |

A catalog device without a template of its own is also a **PC Template** (`catalog:<key>`, under *Built-in catalog* in MIDI Devices) — see *Make a Program Change Template* above.

User-imported banks are device-scoped and stored client-side; they are visually distinguished with a teal color scheme and a `FolderOpen` icon.

---
## MIDI CC Scroll / MIDI Learn

Allows a physical knob/encoder to scroll the preset list without touching the UI.

---

## Import Formats

SY.CORE supports multiple import formats for loading preset banks into the Program Change panel:

| Format | Source | Description |
|--------|--------|-------------|
| **.mfprojz** | Arturia MIDI Control Center | ZIP archive containing MBP preset files. Parsed to extract preset names, categories, and slot numbers. |
| **.db.db3** | Arturia Analog Lab | SQLite database from Arturia Analog Lab. Every playlist becomes its own bank, with each preset's playlist position preserved as the bank-select value. |
| **.syx (Kawai K1)** | Kawai K1 | SysEx dump from a Kawai K1 synthesizer. Parsed into a named bank. |
| **.syx (OsTirus-Access Virus Emulation)** | OsTirus | SysEx bank dump containing up to 128 single-program dumps. Names extracted from the @-prefixed field at offset 248. |
| **Scan synth (MicroFreak)** | The MicroFreak itself, over USB | No file: **Scan synth** reads every slot's name, category and oscillator over SysEx (about a minute, **Stop** any time) — 4 banks of 128, the trailing empty "Init" slots left out, presets numbered as on the synth. Needs the browser's SysEx permission. |
| **Standard JSON** | Any | Simple JSON file — an array of `{ pc, name }` entries, or a device export `{ presets: [...] }`; `pc` 1–128, or 0–127 when a preset has `pc: 0`. |





---

## Opportunities

### For live performers

**Performance Sets** allow complete multi-device snapshots to be saved, named, and recalled with a single click. One recall restores the correct sound on every connected device simultaneously, replaying the exact MIDI Bank Select + Program Change sequence that was previously dialed in. This eliminates per-device recall during set transitions.

### For producers and studio users

The **catalog browser** maps device name to a pre-indexed sound library. The user never needs to remember bank MSB/LSB combinations or consult the hardware manual. Category filtering and text search reduce time-to-sound significantly, especially on instruments with 500+ factory programs.

### For Arturia hardware owners

The **.mfprojz import** directly ingests project exports from Arturia MIDI Control Center without any intermediate steps. A full preset bank is available in the browser within seconds of export, named as a user bank and instantly accessible for live use. **Analog Lab db.db3 import** makes every playlist a named bank.

### For OsTirus (Access Virus emulation) owners

The **.syx import** for OsTirus (Access Virus emulator) reads 128-program SysEx bank dumps, extracting preset names from the @-prefixed field, so the entire Virus library is browsable by name rather than by program number.

### For Kawai K1 owners

The **.syx import** for Kawai K1 loads SysEx dumps into named banks, browsable through the standard Program Change interface.

### For complex rigs

The **MIDI CC Scroll** feature allows preset navigation from a physical encoder, keeping hands on hardware. The MIDI Learn workflow requires a single knob movement to configure and persists across sessions.

The **multi-timbral display** renders the current program state per channel, giving a clear at-a-glance picture of a multi-timbral setup without needing to inspect each MIDI channel individually.

### Differentiators vs. standalone patch librarians

| Capability | SY.CORE Panel | Standalone librarians |
|---|---|---|
| Integrated routing context | Yes — aware of online/offline state, UI device routing | No |
| Performance Sets (multi-device recall) | Yes | Rarely |
| MIDI CC scroll with learn | Yes | No |
| PC Template assignment | Yes (MicroFreak, S-1, Emulator X3, SEQTRAK, K1, Access Virus, Standard) | No |
| Arturia .mfprojz import | Yes | Vendor-specific tools only |
| Arturia Analog Lab db.db3 import | Yes | No |
| Access Virus .syx import | Yes | No |
| Kawai K1 .syx import | Yes | No |
| Standard JSON import | Yes | Varies |
| Copy Map (clone 16-channel mapping) | Yes | No |
| Virtual instruments always show 16 channels | Yes | No |
| Sound Library integration (UI device) | Yes | No |
| Manual PC fallback | Yes | Sometimes |
| Zero install / browser-native | Yes | No |

---
