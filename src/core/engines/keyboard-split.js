/**
 * keyboard-split.js — the Keyboard Split engine (one per app, module singleton, started by SynthApp):
 * MIDI Flow app KEYBOARD_SPLIT, and its other instances KEYBOARD_SPLIT:1, ... (lib/midi-apps.js), each
 * with its own splits (useKeyboardSplitStore). IN — a device (or an app) cabled into an instance (an
 * explicit cable is needed: nothing reaches it otherwise); OUT — that instance's cables. Each note goes
 * to the instance's splits whose range holds it, on exactly the split's channels (one or more; the cable
 * / device OUT ch don't remap them), transposed; Pitch wheel and Mod wheel (CC 1) to the split picked for
 * each (all its channels); the other CCs to every split's. A note-off releases what its note-on sent.
 * Latch (a split): its notes held after the key is released — up to its Max keys (FIFO: the oldest goes,
 * BLOCK: a new key refused); turned off (here or by MIDI Learn: kbsplit_latch_<id>@<key>), they all end.
 * Learn (a split): the next two keys played into its instance set its range (not forwarded).
 * Each instance publishes its splits' channels as parts of the devices its OUT is cabled to
 * (midiStore.setAppPartChannels), so the Virtual Device / Multi Sound list those channels.
 */
import { watch } from 'vue'
import { midiService } from '@/core/midi/midi-service'
import { useMidiStore } from '@/stores/useMidiStore'
import { useKeyboardSplitStore } from '@/stores/useKeyboardSplitStore'
import { splitTargetsBySplit, wheelChannels, allSplitChannels, SplitNoteTracker, SplitLatch } from '@/lib/keyboard-split'

const EXACT = { exactChannel: true }
let _engine = null

export function useKeyboardSplitEngine() {
  if (_engine) return _engine
  const midiStore = useMidiStore()
  const store = useKeyboardSplitStore()
  /** per instance (its source key): the notes sounding */
  const trackers = new Map()
  const trackerOf = (key) => {
    let t = trackers.get(key)
    if (!t) { t = new SplitNoteTracker(); trackers.set(key, t) }
    return t
  }
  let learnFirst = null
  /** per instance and split (`${key}|${id}`): its Latch */
  const latches = new Map()
  const latchOf = (key, id) => {
    const k = `${key}|${id}`
    let l = latches.get(k)
    if (!l) { l = new SplitLatch(); latches.set(k, l) }
    return l
  }
  const showHeld = (key, id) => { store.latchHeld[`${key}|${id}`] = latches.get(`${key}|${id}`)?.size ?? 0 }
  /** A split's latched notes off (its Latch turned off, the split removed / off): one split, an instance, or all. */
  function releaseLatch(key, id) {
    for (const [k, l] of latches) {
      const [lk, lid] = k.split('|')
      if ((key && lk !== key) || (id && lid !== id)) continue
      for (const t of l.release()) off(lk, t)
      store.latchHeld[k] = 0
    }
  }

  const routed = (from, key, note) =>
    !!from && from !== key && midiStore.hasExplicitInputRouting(from) && midiStore.isDeviceRoutedToApp(from, key, note)
  const inputName = (inputId) => midiService.getInputs().find(i => i.id === inputId)?.name
  const off = (key, t) => midiStore.sendNoteOff(t.note, 0, t.channel + 1, key, null, undefined, EXACT)

  function noteOn(key, note, velocity, inCh) {
    if (store.learning?.key === key) {
      if (learnFirst === null) { learnFirst = note; return }
      store.update(store.learning.id, { low: Math.min(learnFirst, note), high: Math.max(learnFirst, note) }, key)
      store.learning = null; learnFirst = null
      return
    }
    const tracker = trackerOf(key)
    // a key retriggered before its release: the old notes off first
    for (const t of tracker.off(inCh, note)) off(key, t)
    const free = []
    for (const [split, targets] of splitTargetsBySplit(store.state(key).splits, note)) {
      if (!split.latch) { free.push(...targets); continue }
      // a latched split: held after the release (its key's note-off swallowed)
      const r = latchOf(key, split.id).on(note, targets, split.latchMax, split.latchMode)
      for (const t of r.off) off(key, t)
      if (r.send) for (const t of targets) midiStore.sendNoteOn(t.note, velocity, t.channel + 1, key, null, undefined, EXACT)
      showHeld(key, split.id)
    }
    tracker.on(inCh, note, free)
    for (const t of free) midiStore.sendNoteOn(t.note, velocity, t.channel + 1, key, null, undefined, EXACT)
  }
  function noteOff(key, note, inCh) {
    for (const t of trackerOf(key).off(inCh, note)) off(key, t)
  }
  function cc(key, num, value) {
    const st = store.state(key)
    const chs = num === 1 ? wheelChannels(st, 'mod') : allSplitChannels(st.splits)
    for (const ch of chs) midiService.sendCC(num, value, ch, key, null, EXACT)
  }
  function pitch(key, value) {
    for (const ch of wheelChannels(store.state(key), 'pitch')) midiService.sendPitchBend(value, ch, key, null, EXACT)
  }
  /** Every note sounding off (the app closed, a split removed while held…); one instance, or all. */
  function releaseAll(key) {
    for (const [k, tracker] of trackers) {
      if (key && k !== key) continue
      for (const t of tracker.drain()) off(k, t)
    }
    releaseLatch(key)
  }

  /** Each instance's split channels (on splits) → the devices cabled from its OUT: their parts. */
  let published = new Set()
  function publishParts() {
    const now = new Set()
    for (const key of store.keys) {
      const chs = allSplitChannels(store.state(key).splits)
      const byDevice = {}
      for (const d of midiStore.routingMatrix?.[key] ?? []) byDevice[d] = chs
      midiStore.setAppPartChannels?.(key, byDevice)
      now.add(key)
    }
    for (const key of published) if (!now.has(key)) midiStore.setAppPartChannels?.(key, {})
    published = now
  }
  const stopParts = watch(
    () => JSON.stringify([store.instances, store.keys.map(k => midiStore.routingMatrix?.[k] ?? [])]),
    publishParts, { immediate: true },
  )

  // a Latch turned off, a split off or removed, an instance gone: what it held ends
  const stopLatch = watch(
    () => store.keys.flatMap(k => store.state(k).splits.filter(sp => sp.on && sp.latch).map(sp => `${k}|${sp.id}`)).join(','),
    (now) => {
      const keep = new Set(now ? now.split(',') : [])
      for (const k of [...latches.keys()]) {
        if (keep.has(k)) continue
        const [lk, lid] = k.split('|')
        releaseLatch(lk, lid)
        latches.delete(k)
      }
    },
    { flush: 'sync' },
  )

  const offs = [
    midiService.addNoteListener((type, note, velocity, chan, inputId) => {
      const from = inputName(inputId)
      // a key learned for the app (e.g. a split's Latch): not played
      if (from && midiService.isThruExcluded(from, chan, 'note', note)) return
      for (const key of store.keys) {
        if (!routed(from, key, note)) continue
        if (type === 'on' && velocity > 0) {
          // the MIDI Looper's Thru plays this key on its track's channel (same device): not here too
          if (midiService.isAppInputClaimed(from, key, [0x90 | chan, note, velocity])) continue
          noteOn(key, note, velocity, chan)
        } else noteOff(key, note, chan)
      }
    }),
    midiService.addCCListener((num, value, chan, inputId) => {
      const from = inputName(inputId)
      if (from && midiService.isThruExcluded(from, chan, 'cc', num)) return
      for (const key of store.keys) {
        if (!routed(from, key)) continue
        if (num === 64 && midiService.isAppInputClaimed(from, key, [0xb0 | chan, 64, value])) continue
        cc(key, num, value)
      }
    }),
    midiService.addPitchBendListener((value, chan, inputId) => {
      const from = inputName(inputId)
      for (const key of store.keys) if (routed(from, key)) pitch(key, value)
    }),
    // app → Keyboard Split (e.g. the Virtual Keyboard cabled into it)
    midiStore.addAppNoteListener((type, note, velocity, chan, sourceApp) => {
      for (const key of store.keys) {
        if (!routed(sourceApp, key, note)) continue
        if (type === 'on' && velocity > 0) noteOn(key, note, velocity, chan); else noteOff(key, note, chan)
      }
    }),
  ]

  _engine = {
    releaseAll,
    cancelLearn: () => { store.learning = null; learnFirst = null },
    startLearn: (id, key = 'KEYBOARD_SPLIT') => { store.learning = { key, id }; learnFirst = null },
    dispose: () => { releaseAll(); offs.forEach(f => f()); stopParts(); stopLatch(); _engine = null },
  }
  return _engine
}
