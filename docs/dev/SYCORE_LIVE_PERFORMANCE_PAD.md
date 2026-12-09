# LIVE SET — developer notes

Moved out of the user guide [LIVE SET](../guides/SYCORE_LIVE_PERFORMANCE_PAD.md) (docs/plans/guides-revision.md, G4): how it is built, not how to use it.

## MIDI Listener

A dedicated raw MIDI listener runs independently of the main CC listener. It monitors all inputs and resolves mapped param names:

| Param pattern | Trigger |
|--------------|---------|
| `lpp_set_N` | Triggers Performance Set pad N (fires on note-on or CC > 0) |
| `lpp_loop_N` | Toggles Loop Pad N (play/stop) |
| `lpp_bt_N` | Plays backing track N |
| `lpp_mix_DeviceName` | Sets device volume to the CC value |
| `lpp_playstop` | Toggles playlist play/stop |

LED feedback is sent for all `lpp_set_N` and `lpp_loop_N` mappings: **green** = active/playing, **amber** = inactive/stopped. The active state for loop pads is tracked in `livePadStore.loopActivePads` and watched by the controller manager.
