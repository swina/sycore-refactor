/**
 * chord-root.js — the Chord Root engine (one per app, module singleton, started by SynthApp):
 * MIDI Flow app CHORD_ROOT. IN — a device or an app (Chord Prog, Virtual Keyboard…) cabled into it;
 * OUT — its cables: the root of the chord held, as one bass note (lib/chord-root.ts), on the channel
 * the chord came in on (the cable's / device's OUT channels apply). A new root: the old bass off, the
 * new one on, once the chord settles (SETTLE_MS: a strum arrives a note at a time). Chord released:
 * the bass off — with Hold, it sounds on until the next chord.
 */
import { watch } from 'vue'
import { midiService } from '@/core/midi/midi-service'
import { MidiSource } from '@/types/midi'
import { useMidiStore } from '@/stores/useMidiStore'
import { useChordRootStore } from '@/stores/useChordRootStore'
import { chordRoot, bassNote, SETTLE_MS } from '@/lib/chord-root'

const SRC = MidiSource.CHORD_ROOT
let _engine = null

export function useChordRootEngine() {
  if (_engine) return _engine
  const midiStore = useMidiStore()
  const store = useChordRootStore()
  const held = new Map()          // note → velocity (every channel)
  let firstVelocity = 100         // the velocity of the chord's first note
  let inChannel = 0               // the channel the chord came in on (0-based)
  let sounding = null             // { note, channel } of the bass playing
  let newChord = true             // nothing held before: the next note starts a chord (the bass retriggers)
  let timer = null

  const routed = (from, note) =>
    !!from && from !== SRC && midiStore.hasExplicitInputRouting(from) && midiStore.isDeviceRoutedToApp(from, SRC, note)
  const inputName = (inputId) => midiService.getInputs().find(i => i.id === inputId)?.name

  function bassOff() {
    if (!sounding) return
    midiStore.sendNoteOff(sounding.note, 0, sounding.channel + 1, SRC)
    sounding = null
    store.bass = null
  }
  function bassOn(note, velocity) {
    sounding = { note, channel: inChannel }
    store.bass = note
    midiStore.sendNoteOn(note, velocity, inChannel + 1, SRC)
  }

  /** The chord held now → the root (shown) and the bass (sent when on). */
  function settle(retrigger) {
    timer = null
    const r = chordRoot([...held.keys()])
    if (!r) {
      store.chord = null
      if (!store.settings.hold) { bassOff(); store.rootPc = null }
      return
    }
    store.chord = r.chord
    store.rootPc = r.rootPc
    if (!store.settings.on) { bassOff(); return }
    const note = bassNote(r.rootPc, store.settings.octave)
    if (sounding && sounding.note === note && !retrigger) return
    bassOff()
    bassOn(note, store.settings.velocity ?? firstVelocity)
  }
  let pendingRetrigger = false
  function schedule(retrigger) {
    pendingRetrigger = pendingRetrigger || retrigger
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { const r = pendingRetrigger; pendingRetrigger = false; settle(r) }, SETTLE_MS)
  }

  function noteOn(note, velocity, ch) {
    const starts = newChord
    if (starts) { firstVelocity = velocity; inChannel = ch; newChord = false }
    held.set(note, velocity)
    schedule(starts)
  }
  function noteOff(note) {
    if (!held.delete(note)) return
    if (!held.size) newChord = true
    schedule(false)
  }

  /** Every note off (the app turned off, the octave changed…): the next chord starts anew. */
  function releaseAll() {
    if (timer) { clearTimeout(timer); timer = null }
    pendingRetrigger = false
    bassOff()
  }

  const offs = [
    midiService.addNoteListener((type, note, velocity, chan, inputId) => {
      if (!routed(inputName(inputId), note)) return
      if (type === 'on' && velocity > 0) noteOn(note, velocity, chan); else noteOff(note)
    }),
    // app → Chord Root (the Chord Prog, the Virtual Keyboard… cabled into it)
    midiStore.addAppNoteListener((type, note, velocity, chan, sourceApp) => {
      if (!routed(sourceApp, note)) return
      if (type === 'on' && velocity > 0) noteOn(note, velocity, chan); else noteOff(note)
    }),
  ]

  /** The settings changed (octave, on, hold): the bass follows at once. */
  function refresh() {
    if (!store.settings.on || (!held.size && !store.settings.hold)) { releaseAll(); if (!held.size) { store.rootPc = null; store.chord = null } return }
    if (held.size) { bassOff(); settle(true) }
    else if (sounding && store.rootPc != null) {     // Hold: the held bass moves to the new octave
      const note = bassNote(store.rootPc, store.settings.octave)
      if (note !== sounding.note) { const v = store.settings.velocity ?? firstVelocity; bassOff(); bassOn(note, v) }
    }
  }
  // whichever UI changes them (the panel, Studio's Performance box)
  const stopWatch = watch(() => [store.settings.on, store.settings.octave, store.settings.hold], refresh)

  _engine = {
    releaseAll,
    refresh,
    dispose: () => { releaseAll(); stopWatch(); offs.forEach(f => f()); held.clear(); _engine = null },
  }
  return _engine
}
