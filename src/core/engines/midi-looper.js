/**
 * midi-looper.js — the MIDI Looper engine (one per app, module singleton, started by SynthApp; plan:
 * docs/plans/midi-looper.md, phase 1). 8 tracks; one armed at a time records what its Source plays and loops
 * it to its Target. Each track has 8 parts (A–H, like clips): each its own mode / bars / loop; one plays at a
 * time per track — another one started takes over on the next bar. The pure parts (loop building, positions,
 * the bar meter): lib/midi-looper.ts. On the Launchpad: the Rig's Looper page (core/engines/rig.js).
 *
 * MIDI Flow app **MIDI Looper** (MidiSource.LOOPER): IN — a track whose Source is "MIDI Flow" records what is
 * cabled into it (none cabled: every input); OUT — a track whose Target is "MIDI Flow" plays to its cables.
 * Else a track names its own device (and channel) both ways, outside the cables (sendNoteTo).
 *
 * Thru (one track at a time, armed or not): what its Source plays sounds on its Target at once, unless a MIDI
 * Flow cable already takes it there. Only the Track button (nextTrack) and the panel's 👂 move it: arming or
 * selecting a part (a pad) leaves it where it is (user, 2026-12-10).
 * The recording starts with the first note, on that note's bar line:
 *  - Beats: it stops by itself after `bars` bars, and the loop plays on at once;
 *  - Free: arm again (or another track) stops it; the length is rounded to whole bars.
 * Notes keep their timing as played; the sustain pedal (CC64) is recorded too.
 *
 * Time: one grid (a StepScheduler on the system clock, Worker-timed) while anything plays or records — on
 * Live's grid when following it, else on the internal bar grid shared with the sequences (int-grid.ts: the
 * looper joins it, so they line up both ways), else on the transport's bars, else from the first note.
 * Play / Stop of a track: on Settings › Sync start (the next beat · bar · 4 bars). SY.CORE's Stop stops every track (the loops stay).
 * Selecting a part (panel, Launchpad, Track) puts the Virtual Device on its target
 * device / channel, with its preset.
 * Saved (configs + loops + settings): localStorage, in the Backup with the rest.
 */
import { reactive, watch } from 'vue'
import { getTransport } from 'tone'
import { midiService } from '@/core/midi/midi-service'
import { MidiSource } from '@/types/midi'
import { externalGrid } from '@/core/midi/external-grid'
import { intGrid } from '@/core/midi/int-grid'
import { StepScheduler, createWorkerTicker } from '@/core/midi/step-scheduler'
import { audioTimeToPerfMs } from '@/lib/audio-clock'
import { useMidiStore } from '@/stores/useMidiStore'
import { useArpStore } from '@/stores/useArpStore'
import { useTransportManager } from '@/composables/useTransportManager'
import { userKey } from '@/lib/userKey'
import { onStopAll } from '@/lib/stop-hooks'
import { presetMessages } from '@/lib/virtual-device'
import {
  LOOPER_TRACKS, PARTS, PART_LABELS, BAR, normalizeConfig, normalizeParts, normalizePart, loopStartOf, freeSteps,
  buildLoop, eventsInStep, loopPos, loopSummary, trackLabel, barMeter, partChannel, presetLabel,
  normalizeSettings, syncSteps, syncNext, nextLpBars, quantizeLoop, QUANT_DEFAULT, quantLabel,
} from '@/lib/midi-looper'
import { useVirtualDeviceStore } from '@/stores/useVirtualDeviceStore'

const SRC = MidiSource.LOOPER
const LS_KEY = 'SYCORE_MIDI_LOOPER'
const GRID_ID = 'looper'

function loadRaw() {
  try { return JSON.parse(localStorage.getItem(userKey(LS_KEY)) || 'null') } catch { return null }
}
/** The track with the Thru (one at a time), or null. */
function loadThru() {
  const t = loadRaw()?.thru
  return Number.isInteger(t) && t >= 0 && t < LOOPER_TRACKS ? t : null
}
function load() {
  const saved = Array.isArray(loadRaw()?.tracks) ? loadRaw().tracks : []
  return Array.from({ length: LOOPER_TRACKS }, (_, i) => ({
    config: normalizeConfig(saved[i]?.config, i),
    parts: normalizeParts(saved[i]),
    /** the part the panel's buttons act on (Rec, Play, Clear, Mode, Bars) */
    sel: Number.isInteger(saved[i]?.sel) && saved[i].sel >= 0 && saved[i].sel < PARTS ? saved[i].sel : 0,
    /** the part playing (null: none) · the one starting on the next bar · stop on the next bar */
    cur: null,
    next: null,
    stop: false,
    /** play once (a double press): the part queued plays its length once · the step it ends on, while it plays */
    once: false,
    onceEnd: null,
    origin: 0,
    /** idle | queued (a part starts on the next bar) | playing | stopping (stops on the next bar) — from cur / next / stop */
    play: 'idle',
    /** the beat now playing in the loop (0-based), for the panel */
    beat: 0,
  }))
}

let engine = null

export function useMidiLooper() {
  if (engine) return engine
  const midiStore = useMidiStore()
  const arpStore = useArpStore()
  const transportManager = useTransportManager()

  const state = reactive({
    tracks: load(),
    /** the track armed, or null — and the part it records into */
    armed: null,
    armedPart: 0,
    /** the track last played / armed: the one the bar meter follows */
    focus: null,
    /** the timeline at the last bar line reached (in real time, not the scheduler's 200 ms ahead); null: no grid */
    barSong: null,
    /** the bar now of the clock playing (transport, CLK SYS's sequences, Live), followed while asked (followClock); null: none */
    clockBar: null,
    /** who started the play the grid runs with: 'clock' (the transport's Play, a sequence, Live… ran before it)
     *  or 'looper' (a part started it) — the bar meter follows it; null: no grid */
    meterBy: null,
    /** the track with the Thru (one at a time, armed or not), or null */
    thru: loadThru(),
    /** Settings: sync (a part starts / stops on the next beat · bar · 4 bars), lpBars (the Launchpad's Song button) */
    settings: normalizeSettings(loadRaw()?.settings),
    /** the armed track's recording: waiting (for the first note) | recording | tail (Beats: its end handed
     *  out to the scheduler, the last notes before it still being taken in — the scheduler runs 200 ms ahead) */
    rec: null,
    /** the recording's bar line and (Beats) its end, on the timeline */
    recStart: null,
    recEnd: null,
    message: '',
  })

  function save() {
    try {
      localStorage.setItem(userKey(LS_KEY), JSON.stringify({ thru: state.thru, settings: state.settings, tracks: state.tracks.map(t => ({ config: t.config, sel: t.sel, parts: t.parts })) }))
    } catch {}
  }

  /** The loop playing on a track (its part `cur`), or null. */
  // the loop as it plays: quantized when its part asks (Q), memoized per recording and grid
  const quantized = new WeakMap()
  function playedLoop(part) {
    const loop = part?.loop
    if (!loop || !part.quant) return loop ?? null
    const m = quantized.get(loop)
    if (m && m.grid === part.quant) return m.loop
    const out = quantizeLoop(loop, part.quant)
    quantized.set(loop, { grid: part.quant, loop: out })
    return out
  }
  const loopOf = (tr) => (tr.cur != null ? playedLoop(tr.parts[tr.cur]) : null)
  function syncPlay(tr) {
    tr.play = tr.next != null ? 'queued' : tr.stop ? 'stopping' : tr.cur != null ? 'playing' : 'idle'
  }

  const bpm = () => (externalGrid.active && externalGrid.bpm) || arpStore.arpBpm || midiStore.currentBpm || 120
  const stepMs = () => 60000 / bpm() / 4

  // ── The timeline ───────────────────────────────────────────────────────
  let sched = null
  let stopTicker = null
  let offGrid = null
  let startSong = 0
  /** the last step handed out: { t, song, ms } — the timeline while the grid runs */
  let anchor = null
  /** the looper holds the transport while its grid runs: SY.CORE plays (Start + clock out, the transport's Play) */
  let holdsTransport = false
  /** the bar lines handed out ahead, set on state.barSong when they are reached */
  const barTimers = new Set()

  /** The timeline at `t` (sixteenths, float); null: no clock runs and no grid yet. */
  function songPos(t) {
    if (sched && anchor) return anchor.song + (t - anchor.t) / anchor.ms
    if (externalGrid.active && externalGrid.anchor && externalGrid.bpm > 0) {
      return externalGrid.anchor.sixteenth + (t - externalGrid.anchor.t) / (60000 / externalGrid.bpm / 4)
    }
    const g = intGrid.sixteenthAt(t)
    if (g != null) return g
    if (transportManager.isRunning.value) {
      const tr = getTransport()
      return tr.ticks / (tr.PPQ / 4) - (performance.now() - t) / stepMs()
    }
    return null
  }

  /** Start the grid: `firstAt` — at this time (the first note, nothing else running), else the next bar. */
  function startGrid(firstAt = null) {
    if (sched) return
    const now = performance.now()
    // a clock already playing (the transport's Play, CLK SYS, Live): it keeps the bar meter
    state.meterBy = (externalGrid.active || intGrid.sixteenthAt(now) != null || transportManager.isRunning.value) ? 'clock' : 'looper'
    let startMs = firstAt ?? now + 20
    let tempo = bpm()
    if (externalGrid.active && externalGrid.anchor) {
      const graceMs = Math.min(80, 15000 / (externalGrid.bpm || tempo) * 0.5)
      const bar = externalGrid.pointAtOrAfter(now, 16, graceMs)
      const t = bar != null ? externalGrid.timeOf(bar) : null
      if (t != null) { startMs = t; tempo = externalGrid.bpm || tempo; startSong = bar }
    } else if (intGrid.sixteenthAt(now) != null) {
      // the sequences' grid (CLK SYS): from its next bar line — what was recorded before is on the same timeline
      startMs = intGrid.join(GRID_ID, now, tempo, true, now + 20)
      startSong = Math.round(intGrid.sixteenthAt(startMs))
    } else if (transportManager.isRunning.value) {
      // the transport's next bar
      startMs = audioTimeToPerfMs(getTransport().nextSubdivision('1m'))
      startSong = Math.round(songPos(startMs))
      intGrid.join(GRID_ID, now, tempo, true, startMs)
    } else {
      // no clock: from the first note (or now) — the sequences started later join this grid
      startSong = 0
      intGrid.join(GRID_ID, now, tempo, true, startMs)
    }
    anchor = { t: startMs, song: startSong, ms: 60000 / tempo / 4 }
    sched = new StepScheduler((k, t, late) => onStep(startSong + k, t, late), { name: 'LOOPER', startToleranceMs: 150 })
    sched.start(startMs, tempo)
    offGrid = externalGrid.on(e => { if (e.type === 'beat' && sched) sched.anchorTo(e.sixteenth - startSong, e.t, e.bpm) })
    stopTicker = createWorkerTicker(() => sched?.tick(performance.now()))
    // after the grid's start is chosen (it reads whether the transport runs): the transport plays with the looper
    if (!holdsTransport) { holdsTransport = true; transportManager.acquireTransport() }
    sched.tick(performance.now())
  }
  function stopGrid() {
    stopTicker?.(); stopTicker = null
    offGrid?.(); offGrid = null
    sched?.stop(); sched = null
    anchor = null
    barTimers.forEach(clearTimeout); barTimers.clear()
    state.barSong = null
    state.meterBy = null
    intGrid.leave(GRID_ID)
    if (holdsTransport) { holdsTransport = false; transportManager.releaseTransport() }
  }
  watch(bpm, v => { if (sched && !externalGrid.active) { sched.setTempo(v); intGrid.setTempo(v, performance.now()) } })

  // ── Sending ────────────────────────────────────────────────────────────
  /** Per track: the notes sent and not yet ended — pitch → { off: the time its note-off is due (ms), ch }. */
  const sounding = Array.from({ length: LOOPER_TRACKS }, () => new Map())
  /** Per track: the channel its loop's pedal is down on, or null. */
  const pedalDown = Array(LOOPER_TRACKS).fill(null)

  /** The channel of a track's part (its own, else the track's). */
  const chanOf = (i, p) => partChannel(state.tracks[i].parts[p], state.tracks[i].config)
  /** The Thru's channel: the armed part's, else the selected part's. */
  const thruChan = (i) => chanOf(i, state.armed === i ? state.armedPart : state.tracks[i].sel)

  function sendNote(i, on, pitch, velocity, at, channel) {
    const { device } = state.tracks[i].config.target
    if (device) midiService.sendNoteTo(device, on ? 'noteon' : 'noteoff', pitch, on ? velocity : 0, channel, SRC, at)
    else if (on) midiStore.sendNoteOn(pitch, velocity, channel + 1, SRC, null, at)
    else midiStore.sendNoteOff(pitch, 0, channel + 1, SRC, null, at)
  }
  function sendPedal(i, value, at, channel) {
    const { device } = state.tracks[i].config.target
    if (device) { midiService.sendCCTo(device, 64, value, channel, at); return }
    const go = () => midiService.sendCC(64, value, channel, SRC)
    if (at != null && at - performance.now() > 1) midiService.scheduleOnWorker(at, go, undefined, 'looper'); else go()
  }
  /** Everything a track's loop sounds: off now (its clear, a target change) — or at `at` (a stop / another part on the bar). */
  function release(i, at) {
    const now = performance.now()
    const ahead = at != null && at > now
    const when = ahead ? at : now
    for (const [pitch, n] of sounding[i]) if (n.off > when) sendNote(i, false, pitch, 0, ahead ? at - 0.5 : undefined, n.ch)
    sounding[i].clear()
    if (pedalDown[i] != null) { sendPedal(i, 0, ahead ? at - 0.5 : undefined, pedalDown[i]); pedalDown[i] = null }
  }

  /**
   * A part starting on the bar at `at`: its preset (recorded with it) on its channel, just before its first
   * note — not when the channel has it already (no reload). Only a named target device (its Program Change
   * state is known); the Program Change panel / Virtual Device show it from that bar.
   */
  function sendPartPreset(i, p, at) {
    const tr = state.tracks[i], part = tr.parts[p]
    const device = tr.config.target.device
    if (!part.pc || !part.preset || !device) return
    const ch = chanOf(i, p)
    const reg = midiStore.routingConfig?.registrations?.[device]
    const now = reg?.pcChannels?.[ch]
    if (now && now.program === part.preset.program && (now.msb ?? 0) === (part.preset.msb ?? 0) && (now.lsb ?? 0) === (part.preset.lsb ?? 0)) return
    const msgs = presetMessages(part.preset, ch)
    if (!msgs.length) return
    const when = Math.max(performance.now(), at - 3)
    for (const m of msgs) midiService.sendRawToDeviceByName(device, m, when)
    setTimeout(() => {
      const r = midiStore.routingConfig?.registrations?.[device]
      if (r) midiStore.updateRegistration(device, 'pcChannels', { ...(r.pcChannels ?? {}), [ch]: { ...part.preset, msgs } })
    }, Math.max(0, at - performance.now()))
  }
  /** The preset the target channel of a track's part has now (the Program Change panel's), copied; null: unknown. */
  function presetNow(i, p) {
    const device = state.tracks[i].config.target.device
    const st = device ? midiStore.routingConfig?.registrations?.[device]?.pcChannels?.[chanOf(i, p)] : null
    return st && (st.program != null || st.engine) ? JSON.parse(JSON.stringify(st)) : null
  }

  // ── The steps ──────────────────────────────────────────────────────────
  function onStep(song, t, late) {
    const ms = stepMs()
    anchor = { t, song, ms }
    // Beats: the recording's end — the loop plays on from here
    if (state.rec === 'recording' && state.recEnd != null && song >= state.recEnd) finishRecording(state.recEnd, t)
    const bar = song % BAR === 0
    if (bar) {
      const id = setTimeout(() => { barTimers.delete(id); if (sched) state.barSong = song }, Math.max(0, t - performance.now()))
      barTimers.add(id)
    }
    // a part started / stopped: on the Sync start's grid (beat · bar · 4 bars)
    const launch = song % syncSteps(state.settings.sync) === 0
    for (let i = 0; i < LOOPER_TRACKS; i++) {
      const tr = state.tracks[i]
      // played once: it ends after its length (unless another part starts here)
      if (tr.onceEnd != null && song >= tr.onceEnd) {
        tr.onceEnd = null
        if (tr.next == null && tr.cur != null) { tr.cur = null; tr.stop = false; release(i, t); syncPlay(tr) }
      }
      if (launch && tr.stop) { tr.stop = false; tr.cur = null; tr.onceEnd = null; release(i, t) }
      if (launch && tr.next != null) {
        if (tr.cur != null) release(i, t)
        tr.cur = tr.parts[tr.next].loop ? tr.next : null
        tr.next = null; tr.origin = song
        tr.onceEnd = tr.once && tr.cur != null ? song + tr.parts[tr.cur].loop.steps : null
        tr.once = false
        if (tr.cur != null) sendPartPreset(i, tr.cur, t)
      }
      if (launch) syncPlay(tr)
      const loop = loopOf(tr)
      if (!loop) { if (tr.cur != null) { tr.cur = null; syncPlay(tr) } continue }
      const pos = loopPos(song, tr.origin, loop.steps)
      if (pos % 4 === 0) tr.beat = pos / 4
      if (late) continue
      const ev = eventsInStep(loop, pos)
      const ch = chanOf(i, tr.cur)
      for (const n of ev.notes) {
        const on = t + n.off * ms
        const off = on + n.len * ms * 0.98
        // the same pitch still sounding (a long note into a repeat): ended first
        const was = sounding[i].get(n.pitch)
        if (was && was.off > on) sendNote(i, false, n.pitch, 0, on - 0.5, was.ch)
        sendNote(i, true, n.pitch, n.velocity, on, ch)
        sendNote(i, false, n.pitch, 0, off, ch)
        sounding[i].set(n.pitch, { off, ch })
      }
      for (const e of ev.sustain) { sendPedal(i, e.value, t + e.off * ms, ch); pedalDown[i] = e.value >= 64 ? ch : null }
    }
    if (state.rec !== 'recording' && state.rec !== 'tail' && !state.tracks.some(x => x.cur != null || x.next != null)) stopGrid()
  }

  // ── Recording ──────────────────────────────────────────────────────────
  let recNotes = []
  let recSustain = []
  const recHeld = new Map()       // pitch → the note recording
  let pedalValue = 0              // the armed source's pedal now
  const thruHeld = new Map()      // pitches sent through to the Thru track's target → their channel
  let thruPedal = null            // the channel the pedal is down on through it, or null
  let thruBend = null             // { ch, value } the pitch bend sent through, off centre — or null
  let thruMod = null              // { ch, value } the mod wheel (CC 1) sent through, above 0 — or null

  const inputName = (inputId) => midiService.getInputs().find(i => i.id === inputId)?.name ?? ''
  const anyCabledIn = () => Object.values(midiStore.inputRouting || {}).some(es => (es || []).some(e => e.app === SRC))
  /** A device's note on `chan` (0-based) reaches a track's Source (name '': an app, its cable checked). */
  function fromSource(cfg, name, note, chan) {
    if (cfg.source.channel !== -1 && chan !== cfg.source.channel) return false
    if (cfg.source.device) return name === cfg.source.device
    if (name === '') return true    // an app cabled into the Looper (the caller checked its cable)
    if (!anyCabledIn()) return true
    return !!name && midiStore.hasExplicitInputRouting(name) && midiStore.isDeviceRoutedToApp(name, SRC, note, chan)
  }
  /**
   * The Thru track's: a named target — the Thru plays it on the track's channel; a MIDI Flow cable from the
   * source to that device is claimed meanwhile (thruClaim: its notes / pedal not forwarded, else they would
   * sound on the cable's channel too). MIDI Flow target: not when a cable already takes the source there.
   */
  function thruFor(cfg, name) {
    const target = cfg.target.device
    if (target) return true
    return !(name && midiService.isThruRouted(name, target))
  }
  /** A MIDI Flow Thru cable from input `from` to output `to` taken over by the Thru track (same device, its source). */
  function thruClaim(from, to, data) {
    const i = state.thru
    if (i == null) return false
    const cfg = state.tracks[i].config
    if (cfg.link || !cfg.target.device || !midiService.samePort(to, cfg.target.device)) return false
    const type = data[0] & 0xf0
    return fromSource(cfg, from, type === 0x90 ? data[1] : 64, data[0] & 0x0f)
  }
  function thruNote(on, note, velocity, chan, name) {
    const i = state.thru
    if (i == null) return
    const cfg = state.tracks[i].config
    if (!fromSource(cfg, name, note, chan) || !thruFor(cfg, name)) return
    if (on) { const ch = thruChan(i); thruHeld.set(note, ch); sendNote(i, true, note, velocity, undefined, ch) }
    else if (thruHeld.has(note)) { sendNote(i, false, note, 0, undefined, thruHeld.get(note)); thruHeld.delete(note) }
  }
  function thruPedalOf(value, chan, name) {
    const i = state.thru
    if (i == null) return
    const cfg = state.tracks[i].config
    if (!fromSource(cfg, name, 64, chan) || !thruFor(cfg, name)) return
    const ch = value >= 64 ? thruChan(i) : (thruPedal ?? thruChan(i))
    thruPedal = value >= 64 ? ch : null
    sendPedal(i, value, undefined, ch)
  }
  /** The source's pitch bend through to the Thru track's target, on its part's channel. */
  function thruBendOf(value, chan, name) {
    const i = state.thru
    if (i == null) return
    const cfg = state.tracks[i].config
    if (cfg.link || !fromSource(cfg, name, 64, chan) || !thruFor(cfg, name)) return
    const ch = thruBend?.ch ?? thruChan(i)
    sendBend(i, value, ch)
    thruBend = value === 8192 ? null : { ch, value }
  }
  /** The source's mod wheel (CC 1) through to the Thru track's target, on its part's channel. */
  function thruModOf(value, chan, name) {
    const i = state.thru
    if (i == null) return
    const cfg = state.tracks[i].config
    if (cfg.link || !fromSource(cfg, name, 64, chan) || !thruFor(cfg, name)) return
    const ch = thruMod?.ch ?? thruChan(i)
    sendCtl(i, 1, value, ch)
    thruMod = value === 0 ? null : { ch, value }
  }
  function sendBend(i, value, channel) {
    const { device } = state.tracks[i].config.target
    if (device) midiService.sendPitchBendTo(device, value, channel)
    else midiService.sendPitchBend(value, channel, SRC)
  }
  function sendCtl(i, cc, value, channel) {
    const { device } = state.tracks[i].config.target
    if (device) midiService.sendCCTo(device, cc, value, channel)
    else midiService.sendCC(cc, value, channel, SRC)
  }
  /** What the Thru holds: off (it moves, its track's source / target changes, Stop) — bend to centre, mod to 0. */
  function endThru() {
    const i = state.thru
    if (i == null) return
    for (const [p, ch] of thruHeld) sendNote(i, false, p, 0, undefined, ch)
    thruHeld.clear()
    if (thruPedal != null) { sendPedal(i, 0, undefined, thruPedal); thruPedal = null }
    if (thruBend) { sendBend(i, 8192, thruBend.ch); thruBend = null }
    if (thruMod) { sendCtl(i, 1, 0, thruMod.ch); thruMod = null }
  }
  /** The Thru onto track `i` (null: off). */
  function setThru(i) {
    if (state.thru === i) return
    endThru()
    state.thru = i
    save()
  }

  function beginRecording(t) {
    const i = state.armed
    const part = state.tracks[i].parts[state.armedPart]
    state.rec = 'recording'      // first: the grid's first step (at once) must not see nothing to do
    state.recStart = null; state.recEnd = null
    if (!sched) startGrid(t)
    const s = songPos(t) ?? 0
    state.recStart = loopStartOf(s)
    state.recEnd = part.mode === 'beats' ? state.recStart + part.bars * BAR : null
    if (state.barSong == null || state.barSong < state.recStart) state.barSong = state.recStart
    recNotes = []; recSustain = []; recHeld.clear()
    if (pedalValue >= 64) recSustain.push({ s, value: pedalValue })
    // the track's part playing stops: the new one takes its place
    const tr = state.tracks[i]
    if (tr.cur != null || tr.next != null) { tr.cur = null; tr.next = null; tr.stop = false; syncPlay(tr); release(i) }
    const name = `${trackLabel(tr.config, i)} ${PART_LABELS[state.armedPart]}`
    state.message = part.mode === 'beats' ? `${name}: recording ${part.bars} bar${part.bars === 1 ? '' : 's'}…` : `${name}: recording — arm again to stop`
  }

  function onNote(type, note, velocity, chan, name, t) {
    const i = state.armed
    if (i == null) return
    const cfg = state.tracks[i].config
    if (!fromSource(cfg, name, note, chan)) return
    const on = type === 'on' && velocity > 0
    if (on && state.rec === 'waiting') beginRecording(t)
    if (state.rec === 'tail') { onTailNote(on, note, velocity, t); return }
    if (state.rec !== 'recording') return
    const s = songPos(t)
    if (s == null) return
    if (on) {
      const n = { s, len: null, pitch: note, velocity }
      recNotes.push(n); recHeld.set(note, n)
    } else {
      const n = recHeld.get(note)
      if (n) { n.len = s - n.s; recHeld.delete(note) }
    }
  }
  function onPedal(value, chan, name, t) {
    const i = state.armed
    if (i == null) return
    const cfg = state.tracks[i].config
    if (!fromSource(cfg, name, 64, chan)) return
    pedalValue = value
    if (state.rec === 'recording') { const s = songPos(t); if (s != null) recSustain.push({ s, value }) }
  }

  /** The armed track disarmed: its recording state dropped (the Thru stays where it is). */
  function disarm() {
    state.armed = null; state.rec = null; state.recStart = null; state.recEnd = null
    pedalValue = 0
  }

  /**
   * The recording into its track: `steps` from its bar line; the loop plays on, in phase. `untilMs`: the
   * end's real time, still ahead (Beats, from the scheduler) — the notes played until then are added (tail).
   */
  let tailTimer = null
  const tailHeld = new Map()     // pitch → a tail note (its length when it ends)
  function finishRecording(endSong, untilMs = null) {
    const i = state.armed
    const start = state.recStart
    const steps = endSong - start
    const tr = state.tracks[i]
    tr.parts[state.armedPart].loop = buildLoop(recNotes, recSustain, start, steps) ?? { steps, notes: [], sustain: [] }
    tr.cur = state.armedPart; tr.next = null; tr.stop = false
    tr.origin = start
    syncPlay(tr)
    tr.beat = 0
    recNotes = []; recSustain = []; recHeld.clear()
    const wait = untilMs != null ? untilMs - performance.now() : 0
    if (wait > 1) { state.rec = 'tail'; tailTimer = setTimeout(endTail, wait + 30); return }
    endTail()
  }
  function onTailNote(on, note, velocity, t) {
    const loop = state.tracks[state.armed].parts[state.armedPart].loop
    const s = songPos(t)
    if (s == null || !loop) return
    const rel = s - state.recStart
    if (on) {
      if (rel < 0 || rel >= loop.steps) return
      const n = { s: rel, len: loop.steps - rel, pitch: note, velocity }
      loop.notes.push(n); tailHeld.set(note, n)
    } else {
      const n = tailHeld.get(note)
      if (n) { n.len = Math.max(0.05, Math.min(loop.steps - n.s, rel - n.s)); tailHeld.delete(note) }
    }
  }
  /** The recording done: disarm, its loop kept (none: no note played). */
  function endTail() {
    if (tailTimer) { clearTimeout(tailTimer); tailTimer = null }
    tailHeld.clear()
    const i = state.armed, p = state.armedPart
    disarm()
    if (i == null) return
    const tr = state.tracks[i]
    const part = tr.parts[p]
    const name = `${trackLabel(tr.config, i)} ${PART_LABELS[p]}`
    if (!part.loop?.notes.length) {
      soundPinned = false
      part.loop = null
      if (tr.cur === p) { tr.cur = null; syncPlay(tr) }
      release(i)
      state.message = `${name}: no notes played`
      save(); return
    }
    part.loop.notes.sort((a, b) => a.s - b.s || a.pitch - b.pitch)
    // the sound it was played with: the target channel's preset now (recalled when the part starts) —
    // unless Sound saved one while it was armed
    if (!soundPinned) part.preset = presetNow(i, p)
    soundPinned = false
    save()
    const snd = presetLabel(part.preset)
    state.message = `${name}: ${loopSummary(part.loop)}${snd ? ` · ${snd}` : ''} — playing`
  }

  /** Stop the recording now (Free, or Beats before its end): rounded to whole bars. */
  function stopRecording() {
    if (state.rec !== 'recording') return
    const s = songPos(performance.now()) ?? state.recStart
    finishRecording(state.recStart + freeSteps(state.recStart, s))
  }

  // ── The track's buttons ────────────────────────────────────────────────
  const okPart = (p) => Number.isInteger(p) && p >= 0 && p < PARTS
  /** The part the panel acts on. */
  function selectPart(i, p) {
    if (!okPart(p)) return
    if (state.tracks[i].sel !== p) { state.tracks[i].sel = p; save() }
    state.focus = i
    focusDevice(i, p)
  }

  /**
   * A track's part selected (panel, Launchpad): the Virtual Device (and the Program Change panel) on its
   * target device and channel, and the preset recorded with the part on that channel — not while another
   * loop plays on that channel (its sound would change under it). MIDI Flow targets / linked tracks: nothing.
   */
  function focusDevice(i, p) {
    const tr = state.tracks[i]
    const device = tr.config.target.device
    if (tr.config.link || !device) return
    const ch = chanOf(i, p)
    try {
      const vd = useVirtualDeviceStore()
      if (vd.selectedDevice !== device) vd.selectedDevice = device
      if (vd.channel(device) !== ch || midiStore.routingConfig?.registrations?.[device]?.pcChannel !== ch) vd.setChannel(device, ch)
    } catch {}
    const busy = state.tracks.some((t, j) => t.cur != null && !t.config.link && t.config.target.device === device
      && chanOf(j, t.cur) === ch && !(j === i && t.cur === p))
    if (!busy) sendPartPreset(i, p, performance.now())
  }

  /**
   * Sound (the Launchpad's Looper page): the preset the target channel has now saved into a part — the armed
   * one, else the selected part of the track last touched. Saved while armed, the recording's end keeps it.
   * Returns the part's name and the preset's text, or null (no part, no named target, no preset known).
   */
  /**
   * Q (the Launchpad's Looper page): quantize on playback, on / off, for one part — the armed one, else the
   * selected part of the track last touched. 1/16; the recording stays as played (off: heard as played again).
   * Returns the part's name and its grid now, or null (no part).
   */
  function toggleQuant() {
    const i = state.armed ?? state.focus
    if (i == null || state.tracks[i].config.link) return null
    const tr = state.tracks[i]
    const p = state.armed != null ? state.armedPart : tr.sel
    tr.parts[p].quant = tr.parts[p].quant ? 0 : QUANT_DEFAULT
    save()
    return { name: `${trackLabel(tr.config, i)} ${PART_LABELS[p]}`, quant: quantLabel(tr.parts[p].quant) }
  }
  /** The part Q acts on (the armed one, else the selected part of the track last touched), or null. */
  function quantPart() {
    const i = state.armed ?? state.focus
    if (i == null || state.tracks[i].config.link) return null
    return state.tracks[i].parts[state.armed != null ? state.armedPart : state.tracks[i].sel]
  }

  let soundPinned = false
  function saveSound() {
    const i = state.armed ?? state.focus
    if (i == null) return null
    const tr = state.tracks[i]
    const p = state.armed != null ? state.armedPart : tr.sel
    if (tr.config.link || !tr.config.target.device) return null
    const preset = presetNow(i, p)
    if (!preset) return null
    tr.parts[p].preset = preset
    tr.parts[p].pc = true
    if (state.armed === i && state.armedPart === p) soundPinned = true
    save()
    return { name: `${trackLabel(tr.config, i)} ${PART_LABELS[p]}`, sound: presetLabel(preset) }
  }
  /** The part Sound saves into (as saveSound picks it), or null. */
  function soundTarget() {
    const i = state.armed ?? state.focus
    if (i == null) return null
    const tr = state.tracks[i]
    if (tr.config.link || !tr.config.target.device) return null
    const p = state.armed != null ? state.armedPart : tr.sel
    return { i, p, part: tr.parts[p] }
  }

  /**
   * Track (the Launchpad's Looper page): the selection to the next looper track (wraps; linked tracks
   * skipped) — its selected part, so the Virtual Device follows. Returns the track's index, or null.
   */
  function nextTrack(dir = 1) {
    const from = state.focus ?? (dir > 0 ? -1 : 0)
    for (let k = 1; k <= LOOPER_TRACKS; k++) {
      const i = ((from + dir * k) % LOOPER_TRACKS + LOOPER_TRACKS) % LOOPER_TRACKS
      if (state.tracks[i].config.link) continue
      selectPart(i, state.tracks[i].sel)
      setThru(i)    // the Track button is the one that moves the Thru: what you play sounds on this track
      return i
    }
    return null
  }

  /** Settings: Sync start / the Launchpad's bars. */
  function setSettings(patch) {
    state.settings = normalizeSettings({ ...state.settings, ...patch })
    save()
  }
  /**
   * The Launchpad's Song button (Looper page): the bars of the next recording — 4 → 8 → 16. The part armed
   * and still waiting for its first note takes them too.
   */
  function cycleLpBars() {
    setSettings({ lpBars: nextLpBars(state.settings.lpBars) })
    const b = state.settings.lpBars
    if (state.armed != null && state.rec === 'waiting') {
      setPart(state.armed, state.armedPart, { mode: 'beats', bars: b })
      state.message = `${trackLabel(state.tracks[state.armed].config, state.armed)} ${PART_LABELS[state.armedPart]} armed — ${b} bars, play to record`
    }
    return b
  }

  /**
   * Arm a track's part `p` (default: its selected one; one track at a time) — or, armed on it, stop its
   * recording / disarm it. Its loop is replaced when the recording ends with notes.
   */
  function arm(i, p = state.tracks[i].sel) {
    if (!okPart(p) || state.tracks[i].config.link) return
    const same = state.armed === i && state.armedPart === p
    if (state.rec === 'tail') { endTail(); if (same) return }
    if (same && state.armed != null) {
      if (state.rec === 'recording') stopRecording()
      else { disarm(); state.message = '' }
      return
    }
    if (state.armed != null) {
      if (state.rec === 'recording') stopRecording()
      else disarm()
    }
    selectPart(i, p)
    state.armed = i
    state.armedPart = p
    state.focus = i
    state.rec = 'waiting'
    soundPinned = false
    state.message = `${trackLabel(state.tracks[i].config, i)} ${PART_LABELS[p]} armed — play to record`
  }

  /**
   * Play / stop a track's part `p` (default: its selected one), on the sync (Settings › Sync start): one part plays per track —
   * another one started takes over on that bar. Again while it waits: cancelled.
   */
  function toggle(i, p = state.tracks[i].sel) {
    const tr = state.tracks[i]
    if (!okPart(p) || !tr.parts[p].loop || tr.config.link) return
    if (tr.next === p) { tr.next = null; tr.once = false }  // queued: cancelled
    else if (tr.cur === p && !tr.stop && tr.next == null) tr.stop = true   // playing: stops on the bar
    else if (tr.cur === p && tr.stop) { tr.stop = false; tr.onceEnd = null }   // stopping: keeps playing (looping)
    else { tr.next = p; tr.stop = false; tr.once = false; startGrid() }   // starts on the sync (the part playing ends there)
    syncPlay(tr)
    state.focus = i
  }

  /**
   * Play part `p` once (a double press on its pad): it starts on the sync (from its start, also when it is the
   * part playing) and stops after its length — another part queued before its end takes over as usual.
   */
  function playOnce(i, p) {
    const tr = state.tracks[i]
    if (!okPart(p) || !tr.parts[p].loop || tr.config.link) return
    tr.next = p; tr.stop = false; tr.once = true
    startGrid()
    syncPlay(tr)
    state.focus = i
  }

  /** Clear a track's part `p` (default: its selected one). */
  function clear(i, p = state.tracks[i].sel) {
    const tr = state.tracks[i]
    if (!okPart(p)) return
    if (state.armed === i && state.armedPart === p) { if (state.rec === 'tail') endTail(); disarm() }
    if (tr.cur === p) { tr.cur = null; tr.stop = false; release(i) }
    if (tr.next === p) tr.next = null
    syncPlay(tr)
    tr.parts[p].loop = null
    tr.beat = 0
    save()
  }

  /**
   * A loop written into a part (a Sequencer lane's pattern copied from the Launchpad's Looper page):
   * it replaces what the part had. Armed there: disarmed first. Playing: its held notes end, it goes on
   * with the new loop. A track linked to a sequence: nothing (false).
   */
  function setLoop(i, p, loop) {
    const tr = state.tracks[i]
    if (!tr || !okPart(p) || tr.config.link || !loop) return false
    if (state.armed === i && state.armedPart === p) { if (state.rec === 'tail') endTail(); disarm() }
    if (tr.cur === p) release(i)
    tr.parts[p].loop = loop
    save()
    return true
  }

  /** A part's Mode / Bars. */
  function setPart(i, p, patch) {
    if (!okPart(p)) return
    const tr = state.tracks[i], part = tr.parts[p]
    const next = normalizePart({ ...part, ...patch, loop: null, preset: null })
    if ('channel' in patch && next.channel !== part.channel) {
      if (tr.cur === p) release(i)                      // the part playing moves: what it holds ends there
      if (state.thru === i) endThru()
    }
    part.mode = next.mode; part.bars = next.bars; part.channel = next.channel; part.pc = next.pc; part.quant = next.quant
    save()
    if ('channel' in patch) publishParts()
  }

  /**
   * The clock's bar, for the meter with no loop playing (a Drum Machine pattern started, the transport…):
   * polled while someone shows the meter (the Rig's Looper page) — written only when the bar changes.
   */
  let clockTimer = null
  function followClock(on) {
    if (on && !clockTimer) {
      const poll = () => {
        const p = sched ? null : songPos(performance.now())
        const bar = p == null ? null : Math.floor((p + 0.01) / BAR)
        if (state.clockBar !== bar) state.clockBar = bar
      }
      poll()
      clockTimer = setInterval(poll, 30)
    } else if (!on && clockTimer) {
      clearInterval(clockTimer); clockTimer = null
      state.clockBar = null
    }
  }

  /**
   * The bar meter (the Launchpad's side buttons, top to bottom): the recording (from its bar line; Beats of
   * its bars, Free the bars so far); else who started the play: the clock (the transport's Play, a sequence…:
   * from its start, in phrases of `leds` bars, loops playing or not) or the looper (the focused track's part
   * playing, else any part playing); all off with nothing. Updated on each bar line.
   */
  function meter(leds = 8) {
    const off = Array(leds).fill('off')
    const b = state.barSong
    const clock = () => (state.clockBar != null && state.clockBar >= 0 ? barMeter(state.clockBar * BAR, leds * BAR, leds) : off)
    if (b == null) return clock()
    if (state.armed != null && state.rec === 'recording' && state.recStart != null) {
      const part = state.tracks[state.armed].parts[state.armedPart]
      return barMeter(Math.max(0, b - state.recStart), part.mode === 'beats' ? part.bars * BAR : null, leds)
    }
    if (state.meterBy === 'clock') return barMeter(Math.floor(b / BAR) * BAR, leds * BAR, leds)
    const playing = (tr) => tr.cur != null && loopOf(tr)
    const tr = (state.focus != null && playing(state.tracks[state.focus])) ? state.tracks[state.focus] : state.tracks.find(playing)
    if (!tr) return clock()
    const loop = loopOf(tr)
    return barMeter(loopPos(b, tr.origin, loop.steps), loop.steps, leds)
  }

  /** The tracks' target channels, as the devices' parts (the Virtual Device / Program Change see them). */
  function publishParts() {
    const byDevice = {}
    for (const t of state.tracks) {
      if (t.config.link) continue
      const d = t.config.target.device
      if (!d) continue
      for (const ch of new Set([t.config.target.channel, ...t.parts.map(p => p.channel).filter(c => c != null)])) {
        if (!(byDevice[d] ??= []).includes(ch)) byDevice[d].push(ch)
      }
    }
    midiStore.setAppPartChannels?.(SRC, byDevice)
  }

  function setConfig(i, patch) {
    const tr = state.tracks[i]
    // linked to a Rig sequence: its loops stop (kept), it is no longer armed / the Thru
    if (patch.link) {
      if (state.armed === i) { if (state.rec === 'tail') endTail(); disarm() }
      if (state.thru === i) setThru(null)
      tr.cur = null; tr.next = null; tr.stop = false; syncPlay(tr); release(i)
    }
    const before = JSON.stringify(tr.config.target)
    if (patch.target && JSON.stringify({ ...tr.config.target, ...patch.target }) !== before) { release(i); if (state.thru === i) endThru() }
    if (patch.source && state.thru === i) endThru()
    tr.config = normalizeConfig({
      ...tr.config, ...patch,
      source: { ...tr.config.source, ...(patch.source || {}) },
      target: { ...tr.config.target, ...(patch.target || {}) },
    }, i)
    save()
    if (patch.target) publishParts()
  }

  /** Every track stopped now, the recording dropped (SY.CORE's Stop): the loops stay. */
  function stopAll() {
    if (tailTimer) { clearTimeout(tailTimer); tailTimer = null }
    tailHeld.clear()
    endThru()       // what it holds off; the Thru stays on its track
    disarm()
    recNotes = []; recSustain = []; recHeld.clear()
    for (let i = 0; i < LOOPER_TRACKS; i++) {
      const tr = state.tracks[i]
      tr.cur = null; tr.next = null; tr.stop = false; syncPlay(tr); release(i)
      for (const part of tr.parts) if (part.loop && !part.loop.notes.length) part.loop = null   // a recording stopped in its tail with no note
    }
    stopGrid()
  }

  publishParts()

  const offs = [
    midiService.addNoteListener((type, note, velocity, chan, inputId, ts) => {
      if (state.armed == null && state.thru == null) return
      const name = inputName(inputId)
      thruNote(type === 'on' && velocity > 0, note, velocity, chan, name)
      if (state.armed != null) onNote(type, note, velocity, chan, name, ts ?? performance.now())
    }),
    midiService.addCCListener((cc, value, chan, inputId, ts) => {
      if (cc === 1) { if (state.thru != null) thruModOf(value, chan, inputName(inputId)); return }
      if (cc !== 64 || (state.armed == null && state.thru == null)) return
      const name = inputName(inputId)
      thruPedalOf(value, chan, name)
      if (state.armed != null) onPedal(value, chan, name, ts ?? performance.now())
    }),
    midiService.addPitchBendListener((value, chan, inputId) => {
      if (state.thru != null) thruBendOf(value, chan, inputName(inputId))
    }),
    // an app cabled into the Looper (Chord Prog, Virtual Keyboard…): a track whose Source is "MIDI Flow"
    midiStore.addAppNoteListener((type, note, velocity, chan, sourceApp) => {
      if ((state.armed == null && state.thru == null) || sourceApp === SRC) return
      if (!(midiStore.hasExplicitInputRouting(sourceApp) && midiStore.isDeviceRoutedToApp(sourceApp, SRC, note))) return
      const on = type === 'on' && velocity > 0
      if (state.thru != null && !state.tracks[state.thru].config.source.device) thruNote(on, note, velocity, chan, '')
      if (state.armed != null && !state.tracks[state.armed].config.source.device) onNote(type, note, velocity, chan, '', performance.now())
    }),
    onStopAll(stopAll),
    (() => { midiService.setThruClaim?.(thruClaim); return () => midiService.setThruClaim?.(null) })(),
  ]

  engine = {
    state, arm, toggle, playOnce, clear, setLoop, selectPart, setPart, setConfig, setThru, setSettings, cycleLpBars, saveSound, toggleQuant, quantPart, soundTarget, nextTrack, stopAll, stopRecording, meter, loopOf, followClock,
    /** "the next bar" … (Settings › Sync start), for the messages */
    syncNext: () => syncNext(state.settings.sync),
    /** The timeline now (sixteenths) while the grid runs, else null — the panel's bar.beat.sixteenth. */
    posNow: () => (sched ? songPos(performance.now()) : null),
    dispose() { stopAll(); followClock(false); offs.forEach(f => f()); engine = null },
    /** the grid, for checks (guide-shots probes) */
    _debug: () => ({ grid: !!sched, anchor, startSong, rec: state.rec, recStart: state.recStart, recEnd: state.recEnd, recNotes: recNotes.length, transport: transportManager.isRunning.value, holds: holdsTransport }),
  }
  if (typeof window !== 'undefined') window.__syLooper = engine
  return engine
}

/** Tests. */
export function _resetMidiLooper() { engine?.dispose(); engine = null }
