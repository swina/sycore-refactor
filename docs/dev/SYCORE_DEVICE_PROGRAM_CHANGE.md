# Multi Sound — developer notes

Moved out of the user guide [Multi Sound](../guides/SYCORE_DEVICE_PROGRAM_CHANGE.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

### 2. Make a Program Change Template (built into SY.CORE)

For a device every user may have: its presets ship with the app and the device gets its own **PC Template** in MIDI Devices.

1. **The presets file** in `public/data/program_change/<folder>/` — e.g. `public/data/program_change/nux_mighty/presets.json`. It must be under `public/` (the panel downloads it from there); a copy under `src/data` alone is not seen.
2. **The entry** in `src/data/program_change/program_change.json`: the device's name, its banks, each bank's file and how its fields read:

```json
"NUX Mighty": {
    "Factory": {
        "data": "./nux_mighty/presets.json",
        "msb": false,
        "lsb": false,
        "category_field": "category",
        "program_field": "pc",
        "program_base": -1,
        "offset": false,
        "bank_size": false
    }
}
```

| Key | |
|---|---|
| the device's name (`"NUX Mighty"`) | The template's name in MIDI Devices. |
| the bank's name (`"Factory"`) | One per bank (a device can have several: SEQTRAK's AWM2, DX, Drums, Sampler). |
| `data` | `./<folder>/<file>.json`, under `public/data/program_change/`. |
| `program_field` | The field holding the program: `"pc"` for files as in way 1, `"program"` for others. |
| `program_base` | Added to it to get the 0-based Program Change: **-1** when it counts from 1 (`pc` 1–128), **0** when from 0. |
| `msb` / `lsb` | `true`: send the preset's own `msb` / `lsb` fields as Bank Select; `false`: MSB = program ÷ 128, LSB 0. |
| `category_field` | The field with the category (`"category"`). |

3. **Run the app again** (dev server: it reloads by itself; deployed: a new build). The device appears in **MIDI Devices › PC Template** under **Built-in catalog**. Pick it on your device (whatever its port is called — e.g. "NUX NMP-03"): Multi Sound and the Virtual Device show its banks.

Without a template picked (*Auto*), a catalog device is found only when the port's name contains its name (or the other way round): "NUX NMP-03" is not "NUX Mighty", so pick the template.

## Architecture & Data Flow

<img src="../../help/guides/multi-program-change.png" width="640"/>

## MIDI Message Dispatch

### Catalog / user-bank send (`sendCatalogSound`)

```
CC 0  (Bank Select MSB): value from sound.msb  OR derived from program number (prog / 128)
CC 32 (Bank Select LSB): value from sound.lsb  OR 0
PC    (0xC0 | ch):       sound[program_field] clamped to 0–127 after applying program_base
```

### Manual fallback send

- MSB / LSB are optional (checkbox-gated).
- Program is entered as 1–128 (converted internally to 0-based MIDI value).

### State persistence (`recordChannelState`)

After every send, the component calls `midiStore.updateRegistration()` to write:
- `pcChannels[ch]` → `{ program, bank, soundName }`
- `pcProgram` → last sent program number
- `pcBank` → last selected bank name

This state survives panel close/reopen and is the source of truth for the "Current Program Change" display.

### Parse pipeline (.mfprojz)

1. Open `.mfprojz` as a ZIP (via JSZip).
2. Iterate entries matching `*.mbp` (excludes `test_empty`, directories).
3. Extract slot number from filename using three pattern strategies.
4. Parse the MBP binary header with a fixed-width regex to extract preset name and category ID.
5. Map category ID to string via `CATEGORY_MAP` (12 categories: Bass → Vocoder).
6. Sort by slot, then map to the standard preset schema: `{ category, no, name, msb, lsb, bank, program }`.

### Scan synth (MicroFreak)

1. Shown when the device is a MicroFreak (template **Arturia MicroFreak**, or a device whose name matches it).
2. For each slot 1–512: a name request, then the first 2 data chunks (enough for the oscillator) — `lib/microfreak/reader.ts`.
3. `bankFromScan` (`lib/microfreak/sysex.ts`) turns the result into the preset schema, with `program` = the number on the synth (bank = (program − 1) / 128).
4. The rename dialog opens with `MicroFreak synth <date>`; the bank is a user bank like an import.

### In-component flow (all formats)

1. On parse success → inline rename dialog pre-filled with filename (extension stripped).
2. On confirm → `userBanksStore.addBank(deviceName, bankName, presets)`.
3. Bank immediately selected and available for sending.

## Limitations & Known Constraints

- Catalog sound files are loaded via `fetch('/src/data/program_change/...')` — requires a Vite dev server or correct static asset serving in production.
- Device catalog matching uses a substring strategy; ambiguous device names (e.g. two devices whose names partially overlap) may resolve to the wrong catalog entry.
- Performance Sets store `pcChannels` as a snapshot at save time; if the routing matrix changes after saving (device added/removed), the set may reference devices that no longer exist — stale entries are silently skipped on recall.
- `.mfprojz` parsing depends on the binary MBP header format produced by Arturia MIDI Control Center; format changes in future Arturia software versions may break the parser regex.
- MIDI CC scroll uses relative delta (value change per message), which works correctly with endless encoders but may behave unexpectedly with absolute pot controllers.
