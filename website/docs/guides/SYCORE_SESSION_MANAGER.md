# Backup & Restore

All your SY.CORE work on this computer in one file — and back, here or on another computer.

## Where it is

The **Backup** button (a database with an arrow) in the footer, on the right, next to History and Guides.

<img src="../../public/help/guides/session-manager/session-manager-backup.webp" width="560"/>

## Backup

Click **Backup**: `SYCORE_Backup_<date>.json` is downloaded. The message under it says how many settings and records it holds.

**In the file** — everything you made and set up:

- MIDI Flow: devices, virtual instruments, cables, setups, the Control tab.
- Program Change: imported banks, PC Templates, Performance Sets.
- Sequencer (lanes, banks, chains), Drum Machine, Chord Progressions, songs, the Rig.
- Projects, History takes, MIDI mappings and MIDI Learn, controller layouts, Audio Mixer.
- Desktops and workspaces, panel positions, settings, device pictures.

**Not in the file:** your profile, AI keys and prompts, the Freesound key, linked sound folders, cached and backing audio. A device picture larger than 2 MB is left out.

Make one before a big change (a new setup, an update, another computer), and from time to time: your work lives in this browser only — clearing the browser's data deletes it.

## Restore

1. **Restore** › choose a backup file.
2. SY.CORE shows what it is: its name, when it was made, how much it holds.
3. **Download a backup of the current work first** is ticked: what you have now is saved before it is replaced (`SYCORE_Backup_before-restore_<date>.json`). Leave it ticked unless you are sure.
4. **Restore**: the work on this computer is **replaced** by the file's — what you made after that backup is gone — and the page reloads.

<img src="../../public/help/guides/session-manager/session-manager-restore.webp" width="560"/>

Your profile and keys stay as they are: Restore does not touch them.

**On another computer:** the MIDI ports may have other names there. Devices are matched by name; check [MIDI Devices](./SYCORE_MIDI_DEVICES.md) and [MIDI Flow](./SYCORE_MIDI_FLOW.md) after restoring.

**Old files:** a file made with the old *User Session* (`SYCORE_Session_<date>.json`) is still restored. It holds less: presets, MIDI Flow, mappings, Chord Progressions, controller layouts, Audio Mixer.

A file that is not a SY.CORE backup is refused and nothing changes.
