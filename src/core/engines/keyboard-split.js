/**
 * keyboard-split.js — the Keyboard Split engine (one per app, module singleton, started by SynthApp):
 * MIDI Flow app KEYBOARD_SPLIT. IN — a device (or an app) cabled into it (an explicit cable is needed:
 * nothing reaches it otherwise); OUT — its cables. Each note goes to the splits whose range holds it, on
 * exactly the split's channels (one or more; the cable / device OUT ch don't remap them), transposed; Pitch
 * wheel and Mod wheel (CC 1) to the split picked for each (all its channels); the other CCs to every split's. A note-off releases
 * what its note-on sent. Learn (a split): the next two keys played set its range (not forwarded).
 */
import { midiService } from '@/core/midi/midi-service'
import { MidiSource } from '@/types/midi'
import { useMidiStore } from '@/stores/useMidiStore'
import { useKeyboardSplitStore } from '@/stores/useKeyboardSplitStore'
import { splitTargets, wheelChannels, allSplitChannels, SplitNoteTracker } from '@/lib/keyboard-split'

const SRC = MidiSource.KEYBOARD_SPLIT
const EXACT = { exactChannel: true }
let _engine = null

export function useKeyboardSplitEngine() {
  if (_engine) return _engine
  const midiStore = useMidiStore()
  const store = useKeyboardSplitStore()
  const tracker = new SplitNoteTracker()
  let learnFirst = null

  const routed = (from, note) =>
    !!from && from !== SRC && midiStore.hasExplicitInputRouting(from) && midiStore.isDeviceRoutedToApp(from, SRC, note)
  const inputName = (inputId) => midiService.getInputs().find(i => i.id === inputId)?.name

  function noteOn(note, velocity, inCh) {
    if (store.learning) {
      if (learnFirst === null) { learnFirst = note; return }
      store.update(store.learning, { low: Math.min(learnFirst, note), high: Math.max(learnFirst, note) })
      store.learning = null; learnFirst = null
      return
    }
    // a key retriggered before its release: the old notes off first
    for (const t of tracker.off(inCh, note)) midiStore.sendNoteOff(t.note, 0, t.channel + 1, SRC, null, undefined, EXACT)
    const targets = splitTargets(store.splits, note)
    tracker.on(inCh, note, targets)
    for (const t of targets) midiStore.sendNoteOn(t.note, velocity, t.channel + 1, SRC, null, undefined, EXACT)
  }
  function noteOff(note, inCh) {
    for (const t of tracker.off(inCh, note)) midiStore.sendNoteOff(t.note, 0, t.channel + 1, SRC, null, undefined, EXACT)
  }
  function cc(num, value) {
    const chs = num === 1 ? wheelChannels(store.state(), 'mod') : allSplitChannels(store.splits)
    for (const ch of chs) midiService.sendCC(num, value, ch, SRC, null, EXACT)
  }
  function pitch(value) {
    for (const ch of wheelChannels(store.state(), 'pitch')) midiService.sendPitchBend(value, ch, SRC, null, EXACT)
  }
  /** Every note sounding off (the app closed, a split removed while held…). */
  function releaseAll() {
    for (const t of tracker.drain()) midiStore.sendNoteOff(t.note, 0, t.channel + 1, SRC, null, undefined, EXACT)
  }

  const offs = [
    midiService.addNoteListener((type, note, velocity, chan, inputId) => {
      const from = inputName(inputId)
      if (!routed(from, note)) return
      if (type === 'on' && velocity > 0) {
        // the MIDI Looper's Thru plays this key on its track's channel (same device): not here too
        if (midiService.isAppInputClaimed(from, SRC, [0x90 | chan, note, velocity])) return
        noteOn(note, velocity, chan)
      } else noteOff(note, chan)
    }),
    midiService.addCCListener((num, value, chan, inputId) => {
      const from = inputName(inputId)
      if (!routed(from)) return
      if (num === 64 && midiService.isAppInputClaimed(from, SRC, [0xb0 | chan, 64, value])) return
      cc(num, value)
    }),
    midiService.addPitchBendListener((value, chan, inputId) => { if (routed(inputName(inputId))) pitch(value) }),
    // app → Keyboard Split (e.g. the Virtual Keyboard cabled into it)
    midiStore.addAppNoteListener((type, note, velocity, chan, sourceApp) => {
      if (!routed(sourceApp, note)) return
      if (type === 'on' && velocity > 0) noteOn(note, velocity, chan); else noteOff(note, chan)
    }),
  ]

  _engine = {
    releaseAll,
    cancelLearn: () => { store.learning = null; learnFirst = null },
    startLearn: (id) => { store.learning = id; learnFirst = null },
    dispose: () => { releaseAll(); offs.forEach(f => f()); _engine = null },
  }
  return _engine
}
