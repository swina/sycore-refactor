# An Open & Extensible Architecture

**SY.CORE is not a closed box: it is a modular, MIT-licensed platform built to grow around your gear.**

Rather than forcing your setup into a rigid workflow, SY.CORE keeps its musical intelligence, its routing and its hardware communication apart. Whether you are a musician customizing your live rig without touching a line of code, or a developer adding SysEx support for a synth we've never touched, the architecture is designed to be extended.

## For musicians and performers — no code

You don't need to be a programmer to bring your own controllers and instruments into SY.CORE:

- **MIDI Learn almost everywhere.** Right-click almost any control — Rig Controller slots, generative parameters, synth editor knobs — and move a knob or press a pad on your controller: it is mapped. Controllers set to *Perform* or *Rig* get their **LEDs** back from SY.CORE, so the hardware shows what is playing.
- **Controller Designer and Rig templates.** Lay out your controllers on screen and decide what each control does — templates included for the MIDI Mix, Launchpad Mini and Launchkey 49, and you can build one for any other controller. A controller that drives the Rig Controller can be saved as a portable **`.sycore-rig.json`** template, with its **SysEx init strings** and **LED colour palette**, to back it up or share it. See [Controller Designer](./SYCORE_MIDI_CONTROLLER_DESIGNER.md).
- **Routing you draw.** In [MIDI Flow](./SYCORE_MIDI_FLOW.md), plug in any USB / MIDI device and cable it freely between the generative engines, the MIDI Looper and your synths. **Control sets** switch a controller's role on the fly: **Perform** (SY.CORE plays with it), **Rig** (it drives the Rig Controller) or **Live** (it controls Ableton Live, SY.CORE ignores it).

## For developers and makers — open source

SY.CORE's code is **MIT-licensed** ([LICENSE](https://github.com/swina/sycore-refactor/blob/master/LICENSE)), local-first, and built on standard web technologies — **Web MIDI**, **SysEx** and **IndexedDB**:

- **Add hardware editors.** SY.CORE grew from a Roland S-1 companion into a real-time SysEx editor for the Arturia MicroFreak (its Mod Matrix, Assign destinations, presets and sequences). Fork the repository and build a panel for your own synth or multitimbral module the same way.
- **Contribute what's missing, not a whole integration.** A Program Change catalog for a rack module, a CC map, a SysEx bridge: small, targeted pieces plug straight into SY.CORE's shared clock, its harmonic conductor (the Chord Prog's key and chords) and its generative engines.
- **No backend, no proprietary SDK.** Your work stays in your browser; there is no server or account to maintain, which makes new instrument modules quick to prototype, test and ship. The online services are optional and yours to set up: [Freesound](./SYCORE_FREESOUND_BROWSER.md) and the [AI Agent](./SYCORE_MODULE_MANAGER.md) use your own keys. Web MIDI itself needs no driver beyond the one your instrument may need from its maker; Ableton Live connects through the SY.CORE Link bridge.

## Join in

The [GitHub Discussions](https://github.com/swina/sycore-refactor/discussions) are where SY.CORE is talked about, tested and extended:

- [SY.CORE Beta Tester](https://github.com/swina/sycore-refactor/discussions/2) — what it takes to become a beta tester, and how to apply.
- [Welcome to the MicroFreak Editor](https://github.com/swina/sycore-refactor/discussions/3) — hardware setup, features and your test feedback for the MicroFreak Editor.

> *"An instrument you can't look inside of is just a black box wearing a nicer UI. […] Open source means the platform can be checked, learned from, forked when it's wrong for someone's rig, and extended toward instruments I'll never personally own."* — [SY.CORE Manifesto](./MANIFESTO.md)
