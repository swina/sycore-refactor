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
- **CC Table** — names for the CCs it answers (e.g. `74` → `Cutoff`): **Add CC**, a number 0–127 and a name; the trash removes a row. **Import** reads a CC mapping file (.json — e.g. the RS-802's `sycore-rs802-midi-cc.json`, or a `ccTable` / `ccMap` / array of `{ cc, name }`): its CCs come first with their names, rows for other CCs are kept; bank select and channel mode CCs (0, 32, 120–127) are skipped. The named CCs show up in the [MIDI Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md) under `Virtual: <name>`, to put on a knob or fader, and in the Virtual Device.
- **Build CC tables from model (n)** — appears when some virtual instruments have a model but no CC table yet: fills them all.
- **Remove** — deletes it.

**One app, several parts:** only the name has to be unique. Add one virtual instrument per part (`Synth — Lead`, `Synth — Bass`, `Synth — Pad`), all on the same Output port, each with its own channel, presets and CC table: each is its own row in MIDI Flow. To send the same notes to several channels at once, use **MULTI-CH OUT** on its card in [MIDI Flow](./SYCORE_MIDI_FLOW.md#virtual-instruments).

## Synths with MIDI DIN (5-pin or TRS)

The browser sees only the MIDI ports your computer has. A synth with only a MIDI DIN socket (5-pin, or a 3.5 mm TRS jack with its adapter) has none until something gives it one.

### Give it a port

- **One synth**: a USB-MIDI interface cable from a known maker (e.g. Roland UM-ONE mk2). Unbranded cheap cables often lose SysEx and clock without telling you.
- **Three synths or more**: a multi-port interface (e.g. iConnectivity mioXM / mioXL, ESI M4U eX, MOTU micro lite). Each DIN port is a port of its own on the computer: each synth gets its own card in MIDI Flow, its own cable, its own clock setting. Some (iConnectivity, Conductive Labs MRCC) are also USB hosts: USB and DIN synths on one box, routed even with the computer off.
- **Many synths on one DIN port**: an output carries 16 channels. Set each synth to its own channel and chain them with **MIDI THRU** (OUT → IN, THRU → IN of the next). It works, with limits: the bandwidth is shared (31.25 kbit/s: clock, dense chords and CCs together can be heard), and every THRU adds a little delay.
- **Wireless**: a Bluetooth MIDI adapter on the synth's DIN socket (e.g. CME WIDI). Well supported on macOS; on Windows it depends on Windows MIDI Services: try it before a gig. Network MIDI (rtpMIDI) is fine across rooms, but its latency is less steady for the clock.
- **A controller with a DIN / TRS out** (some Launchkey, Launchpad Pro, KeyStep): it can pass on to the DIN what SY.CORE sends to its port — handy if you have one, but each model behaves its own way.

### Name it: a virtual instrument on the port

The computer names the port after the interface (`UM-ONE`, `mioXM Port 3`), not after the synth, and a real port cannot be renamed. Give it the synth's name with a **[virtual instrument](#virtual-instruments)**:

1. **Add Virtual Instrument**, named after the synth (`Juno-106`).
2. **OUTPUT PORT**: the interface's port the synth is plugged into.
3. Its **channel**, **PC TEMPLATE** (its presets by name in Multi Sounds) and **CC Table** (its knobs by name in the Controller Designer and the Virtual Device).

From then on the synth is `Juno-106` in MIDI Flow, Multi Sounds, the Mixer and everywhere else. **Several synths chained on one DIN port**: one virtual instrument each, all on that port, each on its own channel.

### Clock, SysEx, reliability

- **Clock**: SYNC on the virtual instruments, or on the port — not both: the port and a virtual instrument on it both with SYNC send the clock twice, and the synth runs at double tempo ([Clock & sync](./SYCORE_GLOBAL_TRANSPORT.md) shows *Clock twice* in its table). Several virtual instruments on one port are fine: the clock goes to that port once.
- **A dedicated port for the clock**: on a multi-port interface, keep the synths that follow the clock off the port that carries heavy note and CC streams.
- **SysEx** (preset dumps, editors): the interface must pass it whole. Multi-port interfaces from known makers do; cheap cables often don't.
- **What you play on it**: the synth's keys come in on the interface's **input** port, under the interface's name — that one has no alias. It is the port to pick as a source in MIDI Flow.

## If a device is not listed

- **Refresh**.
- Unplug it, wait 3 seconds, plug it in, **Refresh**.
- Another program (a DAW, the maker's editor) may be holding the port: close it.
- Windows: a USB device not seen at all often wants its own driver, or a port of Windows MIDI Services.
- Still nothing: the **MIDI Diagnostics** module (Main Page) makes a report of what the browser sees — send it with your question.

---

Next: connect your devices.

[<button class="border px-8 py-2 border-neutral-700 rounded m-auto hover:bg-synth-neon bg-synth-neon/50">Next MIDI FLOW</button>](./SYCORE_MIDI_FLOW.md)
