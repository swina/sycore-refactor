# MIDI Diagnostics

When something sounds wrong — a tempo that runs double, a note cut on one channel, a controller that stops answering — the cause is often the **MIDI system** (a device stuck, two clocks, a loop), not SY.CORE. **MIDI Diagnostics** tests your real ports and tells which one it is, and exports a report to send for analysis.

Open it from the launcher: **MIDI Configuration → MIDI Diagnostics**.

## Run it while the problem is there

1. Leave the rig as it is when the problem shows (transport **playing** if it is about tempo).
2. Press **Run test**. It takes about 10 s; during the first 5 s **press a pad or key on each controller**. The first time the browser asks to allow **SysEx**: allow it, the device test needs it.
3. Read the checks (green / amber / red), then **Export JSON** to keep or send the report.

## What it tests

| Check | What it does | What a problem means |
|---|---|---|
| **Ports** | lists inputs and outputs | the same name twice, or a port not connected |
| **MIDI clock** | for 5 s counts the clock arriving on each input and the clock SY.CORE sends to each output, as BPM | **doubled**: two clocks reach a device, or the clock loops back — the tempo runs twice as fast |
| **Devices respond** | sends each output a SysEx *Identity Request* and waits for the answer | a device that answered in an earlier report and not now is **stuck**: restart it. Many devices never answer: that is normal |
| **Controllers touched** | during the first 5 s, notes whatever each input sends — press a pad or key on each controller then | a controller you touched that sent nothing is **stuck**: unplug it and plug it back |
| **Echo / loops** | sends each output a silent note (CH 16, note 0, velocity 1) and looks for it on every input | what is sent comes back: a device's MIDI Thru / Local echo or a cable loop — notes and clock can double |
| **Notes left on** | the notes SY.CORE sent that never got their Note Off | on for a minute or more: held (Latch) or stuck (a Note Off lost) |

**Outputs tested** lets you leave a port out of the tests that send (Identity Request, probe note) — remembered.

## The report

The JSON holds the results above, plus what is needed to read it without your screen: your MIDI device settings (in / out, clock, Thru, latch), the MIDI Flow cables (OUT channels), the last 300 MIDI Monitor messages and the browser. No account data, no presets.

## After a MIDI problem

Restart **every** device involved, not only the one that showed it: a device left in a bad state (e.g. after a controller stopped answering) can keep a doubled clock or cut notes until it is restarted. Run the test again to check.
