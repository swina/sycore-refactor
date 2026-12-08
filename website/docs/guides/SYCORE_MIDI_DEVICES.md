# MIDI DEVICES

Every MIDI port SY.CORE sees, and how each one takes part: which channels it listens on and sends to, what kind of messages go through it, which presets it has. Here you **register** a device once; you connect it in [MIDI Flow](./SYCORE_MIDI_FLOW.md).

<img src="../../public/help/guides/midi-devices/midi-devices-panel.webp" width="420"/>

## Where it is

- **MIDI Flow** › the **MIDI Devices** button in its header.
- The **Devices** module on the Main Page.

It is a window: drag it by its title, resize it from its edges.

## The panel

- **Header** — how many devices are online, how many are known (every port seen at least once).
- **Flow** — opens MIDI Flow, to connect what you registered.
- **Refresh** — reads the ports again, without reloading the page.
- **Clear offline** — drops the disconnected devices from the list (their settings stay: plug one in again and it comes back as it was).

## A device card

<img src="../../public/help/guides/midi-devices/midi-devices-device.webp" width="500"/>

| | |
|---|---|
| **Picture** | Click it to upload one (it is shown in MIDI Flow too); **×** removes it. |
| **Name** | The port's name, as the system gives it. |
| **ONLINE · IN/OUT** | Connected or not; which directions the port has. |
| **Type** | Controller · Instrument (Single) · Instrument (Multi) · Audio Interface. Guessed from the name; change it here (shown as *custom type*). |

**Add to routing** registers the device: it then appears in MIDI Flow and everywhere a device is chosen. You do it once; it is remembered. A registered card has a cyan ring and these settings:

| Setting | |
|---|---|
| **IN CH** | The channel it is listened to on: **OMNI** (all) or 1–16. |
| **OUT CH** | The channel it is sent on: **Pass** (the one of the message) or 1–16. |
| **PC TEMPLATE** | Its presets, for Program Change: a model (Arturia MicroFreak, Roland S-1, E-MU Emulator X3, SEQTRAK, Kawai K1, Access Virus, SY.CORE FMOS…), **Standard JSON** (a bank you import), or a device of the **Built-in catalog**. *Auto*: found by its name. See [Multi Sound › Your device's presets](./SYCORE_DEVICE_PROGRAM_CHANGE.md). |
| **NOTES · CC** | Notes / controllers go through it. |
| **CLOCK** | It gets SY.CORE's MIDI clock (its tempo follows). |
| **TRANSP** | It gets Start / Stop (its sequencer or arpeggio starts and stops with SY.CORE's Play). |
| **THRU** | What you play on a controller is passed to it directly. Off: it gets only what SY.CORE's apps send. |
| **UNREGISTER** | Takes it out of the routing (the port stays in the list). |

A green button is on. **CLOCK** and **TRANSP** are the same as **SYNC** and **TRSP** on the device's card in MIDI Flow; which devices get them is listed in [Clock & sync](./SYCORE_GLOBAL_TRANSPORT.md).

> **A device with its own sequencer** (MicroFreak, drum machines): with TRANSP on its sequences start at Play. To play them from its keys, in time, keep **CLOCK** on and turn **TRANSP** off.

An offline device has a **trash** button: it forgets the device for good — settings, presets and picture. (*Clear offline* and *Unregister* keep them.)

## Virtual instruments

A sound that is not a MIDI port of its own — a software synth, one part of a multitimbral module, an app on another computer — reached through a real port.

<img src="../../public/help/guides/midi-devices/midi-devices-virtual.webp" width="500"/>

- **Add Virtual Instrument** (at the bottom) asks for a name. It is registered at once.
- **The name** — click it to rename.
- **OUTPUT PORT** — the real MIDI port that carries it (a loopMIDI / IAC port, the module's USB port…). **None**: its messages go nowhere. The same setting is on its card in MIDI Flow.
- **PC TEMPLATE** — as for a device. For a model with known controls (e.g. E-MU Emulator X3), picking it also fills the CC Table.
- **CC Table** — names for the CCs it answers (e.g. `74` → `Cutoff`): **Add CC**, a number 0–127 and a name; the trash removes a row. The named CCs show up in the [MIDI Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md) under `Virtual: <name>`, to put on a knob or fader, and in the Virtual Device.
- **Build CC tables from model (n)** — appears when some virtual instruments have a model but no CC table yet: fills them all.
- **Remove** — deletes it.

**One app, several parts:** only the name has to be unique. Add one virtual instrument per part (`Synth — Lead`, `Synth — Bass`, `Synth — Pad`), all on the same Output port, each with its own channel, presets and CC table: each is its own row in MIDI Flow. To send the same notes to several channels at once, use **MULTI-CH OUT** on its card in [MIDI Flow](./SYCORE_MIDI_FLOW.md#virtual-instruments).

## If a device is not listed

- **Refresh**.
- Unplug it, wait 3 seconds, plug it in, **Refresh**.
- Another program (a DAW, the maker's editor) may be holding the port: close it.
- Windows: a USB device not seen at all often wants its own driver, or a port of Windows MIDI Services.
- Still nothing: the **MIDI Diagnostics** module (Main Page) makes a report of what the browser sees — send it with your question.

---

Next: connect your devices.

[<button class="border px-8 py-2 border-neutral-700 rounded m-auto hover:bg-synth-neon bg-synth-neon/50">Next MIDI FLOW</button>](./SYCORE_MIDI_FLOW.md)
