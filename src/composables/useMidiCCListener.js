import { onMounted, onUnmounted } from 'vue'
import { midiService, MidiSource } from '@/core/midi/midi-service'
import { rigDensity } from '@/lib/rig-density'
import { drumPerform } from '@/lib/drum-perform'
import { parseLaneLearn, laneEvent, seqLanePlaying, SEQ_LANE_CFG } from '@/lib/seq-lanes'
import { setDrumCc } from '@/lib/drum-perform-send'
import { parseRigAction, isContinuousRigAction } from '@/lib/rig-actions'
import { parseMapSlot, parseMapButton, MAP_TRACK_KNOB } from '@/lib/live-map'
import { useMidiStore } from '@/stores/useMidiStore'
import { useMappingStore } from '@/stores/useMappingStore'
import { useUiStore } from '@/stores/useUiStore'
import { usePresetStore } from '@/stores/usePresetStore'
import { useConfigStore } from '@/stores/useConfigStore'
import { useLfoStore } from '@/stores/useLfoStore'
import { useArpStore, ARP_SUBDIVISIONS } from '@/stores/useArpStore'
import { ARP_MODES } from '@/lib/arp-patterns'
import { useNoteLatchStore } from '@/stores/useNoteLatchStore'
import { useKeyboardSplitStore } from '@/stores/useKeyboardSplitStore'
import { parseSplitLatchParam } from '@/lib/keyboard-split'
import { useDrumMachineStore } from '@/stores/useDrumMachineStore'
import { useChordProgStore } from '@/stores/useChordProgStore'
import { useAudioMixerStore } from '@/stores/useAudioMixerStore'
import { applyMixerChannelParam } from '@/composables/useAudioMixerChannels'
import { FIELD_TO_CC, S1_CC_MAP } from '@/constants/s1-config'
import { dispatch } from '@/types/events'
import { useVirtualDeviceStore } from '@/stores/useVirtualDeviceStore'
import { deviceRegistry } from '@/core/midi/DeviceRegistry'
import { parseVdpParam, ButtonEdge, CategoryControlMode } from '@/lib/virtual-device'

// CC buttons that step / switch something: momentary vs toggle detection (lib/virtual-device.ts)
const buttonEdges = new ButtonEdge()
// CATEGORY (vdp_category) on a CC: knob (picks by value) or button (steps), from how the value moves
const categoryMode = new CategoryControlMode()


function isS1Device(name) {
  if (!name) return false
  const upper = name.toUpperCase()
  return upper.includes('S-1') || upper.includes('ROLAND S-1')
}

// Module-level transport running flag — mirrors transportManager.isRunning so
// the MIDI learn path can toggle Play All without needing the composable.
let _transportRunning = false

// Standalone export so components like MidiControllerDesigner can call applyParam
// without registering duplicate MIDI listeners.
export function applyParamValue(fieldName, val, fromNote = false, stores = {}) {
  const {
    lfoStore     = useLfoStore(),
    mappingStore = useMappingStore(),
    uiStore      = useUiStore(),
    presetStore  = usePresetStore(),
    midiStore    = useMidiStore(),
    arpStore     = useArpStore(),
    noteLatchStore = useNoteLatchStore(),
    drumStore    = useDrumMachineStore(),
    cpStore      = useChordProgStore(),
    mixerStore   = useAudioMixerStore(),
    configStore  = useConfigStore(),
  } = stores

  const on = fromNote ? null : val >= 64

  if (fieldName === 'lfo1_active') {
    const target = fromNote ? !lfoStore.lfo1.active : on
    if (target !== lfoStore.lfo1.active) lfoStore.toggleLfo(1)
    return
  }
  if (fieldName === 'lfo2_active') {
    const target = fromNote ? !lfoStore.lfo2.active : on
    if (target !== lfoStore.lfo2.active) lfoStore.toggleLfo(2)
    return
  }
  if (fieldName === 'lfo1_rate') {
    lfoStore.lfo1.rate = parseFloat((0.01 + (val / 127) * (20 - 0.01)).toFixed(2))
    return
  }
  if (fieldName === 'lfo2_rate') {
    lfoStore.lfo2.rate = parseFloat((0.01 + (val / 127) * (20 - 0.01)).toFixed(2))
    return
  }
  if (fieldName === 'lfo1_depth') {
    lfoStore.lfo1.depth = Math.round((val / 127) * 100)
    return
  }
  if (fieldName === 'lfo2_depth') {
    lfoStore.lfo2.depth = Math.round((val / 127) * 100)
    return
  }
  if (fieldName === 'vel_amount') {
    mappingStore.velocityConfig.amount = Math.round((val / 127) * 200 - 100)
    return
  }
  if (fieldName === 'vel_active') {
    const target = fromNote ? !mappingStore.velocityConfig.active : on
    mappingStore.velocityConfig.active = target
    if (!target) mappingStore.restoreOriginalValues()
    return
  }
  if (fieldName === 'arp_active') {
    arpStore.arpEnabled = fromNote ? !arpStore.arpEnabled : on
    return
  }
  if (fieldName === 'arp_hold') {
    arpStore.arpHold = fromNote ? !arpStore.arpHold : on
    return
  }
  if (fieldName === 'arp_ignore_off') {
    arpStore.arpIgnoreWhenOff = fromNote ? !arpStore.arpIgnoreWhenOff : on
    return
  }
  // Continuous arp controls — map 0–127 onto the panel's own ranges so the
  // learned knob drives arpStore (and the panel's sliders follow).
  if (fieldName === 'arp_rate') {
    arpStore.arpSubdivision = ARP_SUBDIVISIONS[Math.round((val / 127) * (ARP_SUBDIVISIONS.length - 1))]
    return
  }
  if (fieldName === 'arp_mode') {
    arpStore.arpMode = ARP_MODES[Math.round((val / 127) * (ARP_MODES.length - 1))]
    return
  }
  if (fieldName === 'arp_bpm') {
    arpStore.arpBpm = Math.round(40 + (val / 127) * (250 - 40))
    return
  }
  if (fieldName === 'arp_octave') {
    arpStore.arpOctave = Math.round((val / 127) * 6) - 3
    return
  }
  if (fieldName === 'engine_ab') {
    const useB = fromNote ? !presetStore.useAlternativeEngine : on
    presetStore.selectEngine(useB ? 'B' : 'A')
    return
  }
  if (fieldName === 'seq_play_stop') {
    const shouldPlay = fromNote ? !uiStore.isSequencerPlaying : on
    window.dispatchEvent(new CustomEvent('toggle-sequencer', { detail: { play: shouldPlay } }))
    return
  }
  if (fieldName === 'save_preset') {
    if (fromNote || val > 0) presetStore.savePreset()
    return
  }
  if (fieldName === 'regenerate') {
    if (fromNote || val > 0) presetStore.generate(true)
    return
  }
  if (fieldName === 'toggle_sequencer') {
    if (fromNote || val > 0) uiStore.isSequencerOpen = !uiStore.isSequencerOpen
    return
  }
  // ── Rig Controller: Density of the real apps (an encoder or fader, 0–127) ─────
  if (fieldName === 'rig_density_drum' || fieldName === 'rig_density_seq' || fieldName === 'rig_density_bass') {
    rigDensity[fieldName.slice(12)] = val
    return
  }
  // ── SY.CORE Map (live-map.ts): encoder n → slot n of the instrument in Live (useLiveMapStore) ─────
  const mapSlot = parseMapSlot(fieldName)
  if (mapSlot !== null) {
    window.dispatchEvent(new CustomEvent('live-map-slot', { detail: { slot: mapSlot, value: val / 127 } }))
    return
  }
  if (fieldName === MAP_TRACK_KNOB) {
    window.dispatchEvent(new CustomEvent('live-map-track', { detail: { value: val / 127 } }))
    return
  }
  const mapButton = parseMapButton(fieldName)
  if (mapButton) {
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) window.dispatchEvent(new CustomEvent('live-map-button', { detail: mapButton }))
    return
  }
  // ── Rig Controller actions (rig-actions.ts): to the panel, which acts while open ─────
  const rigAction = parseRigAction(fieldName)
  if (rigAction) {
    if (isContinuousRigAction(rigAction)) window.dispatchEvent(new CustomEvent('rig-action', { detail: { action: rigAction, value: val } }))
    else if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) window.dispatchEvent(new CustomEvent('rig-action', { detail: { action: rigAction } }))
    return
  }
  // ── Sequencer Step REC (core/engines/seq-step-rec.js): srec_rec / _rest / _tie / _back / _clear /
  //    _hear / _snap — a press each (momentary or toggle buttons, notes); srec_gate — a knob (0–127 → 5–100 %)
  if (fieldName.startsWith('srec_')) {
    const action = fieldName.slice(5)
    if (action === 'gate') { if (!fromNote) window.dispatchEvent(new CustomEvent('seq-srec', { detail: { action, value: val } })); return }
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) window.dispatchEvent(new CustomEvent('seq-srec', { detail: { action } }))
    return
  }
  // ── Drum Machine ─────────────────────────────────────────────────────────────
  if (fieldName === 'dm_play_stop') {
    // A switch (momentary and toggle buttons alike: each press flips it, a pad's release
    // doesn't stop it), through the panel: Start@bar / Stop@end apply.
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) window.dispatchEvent(new CustomEvent('dm-play-stop'))
    return
  }
  if (fieldName === 'dm_midi_out_only') {
    // a switch: each press flips it (momentary and toggle buttons alike)
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) drumStore.midiOutOnly = !drumStore.midiOutOnly
    return
  }
  if (fieldName === 'dm_repeat') {
    drumStore.repeaterActive = fromNote ? !drumStore.repeaterActive : on
    return
  }
  if (fieldName === 'dm_fill') {
    if (fromNote || val > 0) window.dispatchEvent(new CustomEvent('dm-trigger-fill'))
    return
  }
  // the Drum Machine's Style: a CC sweeps the styles, a note steps to the next (lib/midi-pick.ts)
  if (fieldName === 'dm_style') {
    window.dispatchEvent(new CustomEvent('dm-style-set', { detail: { value: val, fromNote } }))
    return
  }
  if (fieldName === 'dm_generate') {
    if (fromNote || val > 0) window.dispatchEvent(new CustomEvent('dm-generate'))
    return
  }
  if (fieldName.startsWith('dm_seq_')) {
    const seq = fieldName.slice(7).toUpperCase()
    if (fromNote || val > 0) window.dispatchEvent(new CustomEvent('dm-seq-switch', { detail: { seq } }))
    return
  }
  if (fieldName.startsWith('dm_pad_')) {
    const idx = parseInt(fieldName.slice(7))
    if (!isNaN(idx)) window.dispatchEvent(new CustomEvent('dm-pad-trigger', { detail: { trackIdx: idx, velocity: val } }))
    return
  }
  // Drum Machine performance (lib/drum-perform.ts): Drum CC 1–4, Dyn (0–200 %), Density, Humanize, Swing (0–80 %)
  if (fieldName.startsWith('dm_cc_')) {
    const idx = parseInt(fieldName.slice(6))
    if (!isNaN(idx)) setDrumCc(idx, val)
    return
  }
  if (fieldName === 'dm_dyn')      { drumPerform.dynamics = Math.round((val / 127) * 200); return }
  if (fieldName === 'dm_density')  { drumPerform.density = val; return }
  if (fieldName === 'dm_humanize') { drumPerform.humanize = Math.round((val / 127) * 100); return }
  if (fieldName === 'dm_swing')    { drumStore.swing = Math.round((val / 127) * 80); return }
  if (fieldName.startsWith('dm_vol_')) {
    const idx = parseInt(fieldName.slice(7))
    if (!isNaN(idx)) drumStore.setTrackVolume(idx, val / 127)
    return
  }
  // ── Chord Prog ───────────────────────────────────────────────────────────────
  if (fieldName === 'cp_play') {
    if (fromNote) {
      if (cpStore.isPlaying) window.dispatchEvent(new CustomEvent('cp-stop'))
      else window.dispatchEvent(new CustomEvent('cp-start'))
    } else {
      if (on) window.dispatchEvent(new CustomEvent('cp-start'))
      else window.dispatchEvent(new CustomEvent('cp-stop'))
    }
    return
  }
  if (fieldName === 'cp_capture') {
    if (fromNote || val > 0) cpStore.captureChord()
    return
  }
  // CHORD / ARP and Chain ON/OFF (DECK Chord Prog): a CC button (momentary or toggle, auto-detected) or a note flips them
  if (fieldName === 'cp_mode' || fieldName === 'cp_chain') {
    if (!buttonEdges.fires(fieldName, val, fromNote, performance.now())) return
    if (fieldName === 'cp_mode') cpStore.playMode = cpStore.playMode === 'chord' ? 'arp' : 'chord'
    else cpStore.chainEnabled = !cpStore.chainEnabled
    return
  }
  if (fieldName.startsWith('cp_slot_')) {
    const idx = parseInt(fieldName.slice(8))
    if (!isNaN(idx) && (fromNote || val > 0)) window.dispatchEvent(new CustomEvent('cp-slot-select', { detail: { idx } }))
    return
  }
  // ── Sequencer lanes Bass / Arp (lib/seq-lanes.ts): seqbass_… / seqarp_…, as the Main's seq_… ──
  const laneLearn = parseLaneLearn(fieldName)
  // M (every lane, Main too: seq_mute): each press toggles it (a CC button: momentary or toggle, auto-detected)
  if (laneLearn?.rest === 'mute') {
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) {
      window.dispatchEvent(new CustomEvent(laneEvent(laneLearn.lane, 'mute-set'), { detail: { fromNote: true } }))
    }
    return
  }
  if (laneLearn && laneLearn.lane !== 'main') {
    const { lane, rest } = laneLearn
    const fire = (name, detail) => window.dispatchEvent(new CustomEvent(laneEvent(lane, name), { detail }))
    if (rest === 'play') {
      const shouldPlay = fromNote ? !seqLanePlaying[lane] : on
      window.dispatchEvent(new CustomEvent(SEQ_LANE_CFG[lane].toggle, { detail: { play: shouldPlay, user: true } }))
    } else if (rest === 'time' || rest === 'direction' || rest === 'steps' || rest === 'style') {
      fire(`${rest}-set`, { value: val, fromNote })
    } else if (rest === 'vary' || rest === 'density') {
      fire(`${rest}-set`, { value: val })
    } else if (rest.startsWith('bank_')) {
      const idx = parseInt(rest.slice(5))
      if (!isNaN(idx) && (fromNote || val > 0)) fire('bank-select', { idx })
    }
    return
  }
  // ── Sequencer (Step Sequencer) ──────────────────────────────────────────────────
  if (fieldName === 'seq_play') {
    const shouldPlay = fromNote ? !uiStore.isSequencerPlaying : on
    window.dispatchEvent(new CustomEvent('toggle-sequencer2', { detail: { play: shouldPlay, user: true } })) // a Stop: held off the chords' auto-start
    return
  }
  // ── MicroFreak Editor: Category (a button / note steps, a knob picks by value; the open editor acts)
  if (fieldName === 'mf_category') {
    const mode = fromNote ? 'button' : categoryMode.classify(fieldName, val)
    if (mode === 'skip') return
    if (mode === 'knob') { window.dispatchEvent(new CustomEvent('mf-category', { detail: { value: val } })); return }
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) window.dispatchEvent(new CustomEvent('mf-category', { detail: { step: 1 } }))
    return
  }
  // ── MicroFreak Editor: Preset − / + (a press steps) and its knobs (mf_knob:<id>: the value; the open editor acts)
  if (fieldName === 'mf_preset_prev' || fieldName === 'mf_preset_next') {
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now()))
      window.dispatchEvent(new CustomEvent('mf-preset', { detail: { step: fieldName === 'mf_preset_next' ? 1 : -1 } }))
    return
  }
  if (fieldName.startsWith('mf_knob:')) {
    if (fromNote) return
    window.dispatchEvent(new CustomEvent('mf-knob', { detail: { id: fieldName.slice(8), value: val } }))
    return
  }
  // ── Virtual Device Panel controls (lib/virtual-device.ts: vdp_cc:<device>:<cc>, vdp_slot_<n>:<device>;
  //    vdp_<action>: the instance's browsing controls, on the active virtual instrument)
  if (fieldName.startsWith('vdp_')) {
    const p = parseVdpParam(fieldName)
    if (!p) return
    const vd = stores.vdStore ?? useVirtualDeviceStore()
    if (p.kind === 'cc') { vd.setCc(p.device, p.cc, val); return }
    // the combo learned itself: a button / note steps to the next instrument, a knob picks by value
    if (p.kind === 'device') {
      const mode = fromNote ? 'button' : categoryMode.classify(fieldName, val)
      if (mode === 'knob') vd.setDeviceFromCc(val)
      else if (mode === 'button' && buttonEdges.fires(fieldName, val, fromNote, performance.now())) vd.stepDevice(1)
      return
    }
    // the combo's virtual instrument: a press steps (momentary fires on its press only)
    if (p.kind === 'device_next' || p.kind === 'device_prev') {
      if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) vd.stepDevice(p.kind === 'device_next' ? 1 : -1)
      return
    }
    const device = p.kind === 'slot' ? p.device : vd.activeDevice
    if (!device && p.kind !== 'type') return
    if (p.kind === 'category') {
      const mode = fromNote ? 'button' : categoryMode.classify(fieldName, val)
      if (mode === 'knob') { vd.setCategoryFromCc(device, val); return }
      if (mode === 'skip') return
      // a button or note: every press goes to the next category (wraps)
      if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) vd.stepCategory(device, 1)
      return
    }
    // SOUNDS (one control for the 8 pads): a knob picks a pad with a sound by value, a button / note steps
    if (p.kind === 'sound') {
      const mode = fromNote ? 'button' : categoryMode.classify(fieldName, val)
      if (mode === 'knob') { vd.setSoundFromCc(device, val); return }
      if (mode === 'skip') return
      if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) vd.stepSound(device, 1)
      return
    }
    // a CC button: momentary fires on its press only, toggle on every press (auto-detected)
    if (!buttonEdges.fires(fieldName, val, fromNote, performance.now())) return
    if (p.kind === 'slot') vd.recallSlot(device, p.slot)
    else if (p.kind === 'preset_next' || p.kind === 'preset_prev') vd.stepPreset(device, p.kind === 'preset_next' ? 1 : -1)
    else if (p.kind === 'type') vd.toggleBrowseScope()
    else vd.stepChannel(device, p.kind === 'ch_next' ? 1 : -1)
    return
  }
  if (fieldName === 'seq_time' || fieldName === 'seq_direction' || fieldName === 'seq_steps' || fieldName === 'seq_style') {
    const event = `seq-${fieldName.slice(4)}-set`
    window.dispatchEvent(new CustomEvent(event, { detail: { value: val, fromNote } }))
    return
  }
  // the Sequencer's Generate Lock / Vary (0–127 → 0–100 %)
  if (fieldName === 'seq_vary') {
    window.dispatchEvent(new CustomEvent('seq-vary-set', { detail: { value: val } }))
    return
  }
  // the Sequencer's Generate Density (0–127 → 0–100 %)
  if (fieldName === 'seq_density') {
    window.dispatchEvent(new CustomEvent('seq-density-set', { detail: { value: val } }))
    return
  }
  if (fieldName.startsWith('seq_bank_')) {
    const idx = parseInt(fieldName.slice(9))
    if (!isNaN(idx) && (fromNote || val > 0)) window.dispatchEvent(new CustomEvent('seq-bank-select', { detail: { idx } }))
    return
  }
  if (fieldName === 'dm_master_vol') {
    window.dispatchEvent(new CustomEvent('dm-master-volume', { detail: val / 127 }))
    return
  }
  if (fieldName === 'dm_level_master') {
    mixerStore.setDrumsLevelVol(val / 127)
    return
  }
  // ── Audio Mixer channel volumes ───────────────────────────────────────────────
  if (fieldName === 'mix_master_vol')       { mixerStore.setMasterVol(val / 127); return }
  {
    // Mixer channel N (any assignment: an instrument, one of its MIDI channels, an app source)
    const m = /^mix_ch(\d+)_(vol|mute)$/.exec(fieldName)
    if (m) { applyMixerChannelParam(Number(m[1]) - 1, m[2], val, fromNote, mixerStore); return }
  }
  if (fieldName === 'mix_backing_vol')      { mixerStore.setBackingVol(val / 127); return }
  if (fieldName === 'mix_tracks_vol')       { mixerStore.setTracksVol(val / 127); return }
  if (fieldName === 'mix_looper_vol')       { mixerStore.setLooperVol(val / 127); return }
  if (fieldName === 'mix_lm_vol')           { mixerStore.setLMVol(val / 127); return }
  if (fieldName === 'mix_drums_vol')        { mixerStore.setDrumsVol(val / 127); return }
  if (fieldName === 'mix_drums_level_vol')  { mixerStore.setDrumsLevelVol(val / 127); return }
  if (fieldName === 'mix_sampler_vol')      { mixerStore.setSamplerVol(val / 127); return }
  if (fieldName === 'mix_liveperf_vol')     { mixerStore.setLiveperfVol(val / 127); return }
  if (fieldName === 'mix_backing_mute')     { if (fromNote || val > 63) mixerStore.toggleBackingMute(); return }
  if (fieldName === 'mix_tracks_mute')      { if (fromNote || val > 63) mixerStore.toggleTracksMute(); return }
  if (fieldName === 'mix_looper_mute')      { if (fromNote || val > 63) mixerStore.toggleLooperMute(); return }
  if (fieldName === 'mix_lm_mute')          { if (fromNote || val > 63) mixerStore.toggleLMMute(); return }
  if (fieldName === 'mix_drums_mute')       { if (fromNote || val > 63) mixerStore.toggleDrumsMute(); return }
  if (fieldName === 'mix_drums_level_mute') { if (fromNote || val > 63) mixerStore.toggleDrumsLevelMute(); return }
  if (fieldName === 'mix_sampler_mute')     { if (fromNote || val > 63) mixerStore.toggleSamplerMute(); return }
  if (fieldName === 'mix_liveperf_mute')    { if (fromNote || val > 63) mixerStore.toggleLiveperfMute(); return }
  // ─────────────────────────────────────────────────────────────────────────────
  // ── Per-device latch controls ─────────────────────────────────────────────
  if (fieldName.startsWith('latch_enable_')) {
    const dev = fieldName.slice('latch_enable_'.length)
    midiStore.updateRegistration(dev, 'latchEnabled', val > 63)
    return
  }
  if (fieldName.startsWith('latch_maxnotes_')) {
    const dev = fieldName.slice('latch_maxnotes_'.length)
    midiStore.updateRegistration(dev, 'latchMaxNotes', Math.max(1, Math.min(16, Math.round(val / 127 * 15) + 1)))
    return
  }
  if (fieldName.startsWith('latch_replace_')) {
    const dev = fieldName.slice('latch_replace_'.length)
    midiStore.updateRegistration(dev, 'latchReplace', val > 63)
    return
  }
  // ── Note Latch app (NoteLatchPanel.vue) — supports suffixed param names
  // for multi-instance latches (e.g. note_latch_enabled:1, note_latch_maxnotes:1).
  {
    const latchMatch = fieldName.match(/^note_latch_(enabled|maxnotes|replace)(?::(\d+))?$/)
    if (latchMatch) {
      const control = latchMatch[1]
      const suffix = latchMatch[2] ? `:${latchMatch[2]}` : ''
      const sourceKey = suffix ? `NOTE_LATCH${suffix}` : 'NOTE_LATCH'
      const inst = noteLatchStore.ensureInstance(sourceKey)
      if (control === 'enabled') {
        inst.enabled = fromNote ? !inst.enabled : on
      } else if (control === 'maxnotes') {
        inst.maxNotes = Math.max(1, Math.min(16, Math.round(val / 127 * 15) + 1))
      } else if (control === 'replace') {
        inst.replace = val > 63
      }
      return
    }
  }
  // ── Keyboard Split: a split's Latch (kbsplit_latch_<id>@<instance>) — each press flips it
  //    (a CC button: momentary or toggle, auto-detected; a note: each press) ──
  {
    const sl = parseSplitLatchParam(fieldName)
    if (sl) {
      const ks = useKeyboardSplitStore()
      const split = ks.get(sl.key)?.splits.find(x => x.id === sl.id)
      if (split && buttonEdges.fires(fieldName, val, fromNote, performance.now())) ks.update(sl.id, { latch: !split.latch }, sl.key)
      return
    }
  }
  // ── Virtual instrument Multi-CH out toggle (MIDI FLOW card) ──────────────
  if (fieldName.startsWith('vi_multich_')) {
    const m = fieldName.match(/^vi_multich_(\d+)_(.+)$/)
    if (m) {
      const ch = parseInt(m[1], 10)
      const name = m[2]
      const current = midiStore.routingConfig?.registrations?.[name]?.outChannels ?? []
      const isOn = current.includes(ch)
      const shouldBeOn = fromNote ? !isOn : on
      if (shouldBeOn !== isOn) {
        midiStore.updateRegistration(name, 'outChannels', shouldBeOn ? [...current, ch] : current.filter(c => c !== ch))
      }
    }
    return
  }
  // ─────────────────────────────────────────────────────────────────────────
  if (fieldName === 'ui_panel_collapse') {
    uiStore.isPanelCollapsed = fromNote ? !uiStore.isPanelCollapsed : on
    return
  }
  if (fieldName === 'ui_cat_grid') {
    if (fromNote || on) uiStore.activeVisualizerCategory = null
    return
  }
  if (fieldName.startsWith('ui_cat_')) {
    if (fromNote || on) uiStore.activeVisualizerCategory = fieldName.slice(7)
    return
  }

  // ── Global transport actions (Play All / Stop All — value-driven) ────────
  if (fieldName === 'transport_play_all' || fieldName === 'transport_stop_all') {
    // CC 127 → play all, CC 0 → stop all. Value-driven so momentary buttons
    // (which send 127 on press and 0 on release) trigger a single play/stop
    // instead of double-toggling. Works for any learned CC number.
    const shouldPlay = fieldName !== 'transport_stop_all' && val >= 64
    _transportRunning = shouldPlay
    window.dispatchEvent(new CustomEvent(shouldPlay ? 'transport-play-all' : 'transport-stop-all'))
    return
  }

  // ── Playlist navigation (momentary-safe) ────────────────────────────────
  if (fieldName === 'prev_track' && (fromNote || val > 0)) {
    window.dispatchEvent(new CustomEvent('playlist-prev'))
    return
  }
  if (fieldName === 'next_track' && (fromNote || val > 0)) {
    window.dispatchEvent(new CustomEvent('playlist-next'))
    return
  }
  // DECK instrument pads, one learn for the row: each press (a CC's 127 / any value > 0, a Note On)
  // shows the next pad's view, the first one after the last. The 0 never steps: with momentary /
  // toggle auto-detection a release held past RELEASE_MS made the button a toggle, so its 0 stepped
  // again (with two pads: straight back to the current one). Duplicates within REPEAT_MS dropped.
  if (fieldName === 'deck_view_next') {
    // (the 0 still goes through the edge detector: it ends the repeat window of the press)
    const fires = buttonEdges.fires(fieldName, val, fromNote, performance.now())
    if (fires && (fromNote || val > 0))
      window.dispatchEvent(new CustomEvent('deck-view-step', { detail: { dir: 1 } }))
    return
  }
  // DECK instrument pads learned one by one before: show that instrument's view
  if (fieldName.startsWith('deck_view:')) {
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now()))
      window.dispatchEvent(new CustomEvent('deck-view-select', { detail: { name: fieldName.slice('deck_view:'.length) } }))
    return
  }
  // play / pause: each press flips it (momentary and toggle buttons alike)
  if (fieldName === 'playlist_play_stop') {
    if (buttonEdges.fires(fieldName, val, fromNote, performance.now())) window.dispatchEvent(new CustomEvent('playlist-play-stop'))
    return
  }

  if (!presetStore.lastPreset) return
  presetStore.updateFieldValue(fieldName, val)

  const cc = FIELD_TO_CC[fieldName] ?? configStore.midiConfig.find(m => m.name === fieldName)?.cc
  if (cc !== undefined) {
    midiStore.sendCC(cc, val, null, MidiSource.UI)
  }
}

/**
 * The MIDI Learn mapping (mappingStore.midiMappings) a CC or note from `deviceName` on `chan`
 * (0-based) triggers, most specific key first: Device:CH#:CC# / CH#:CC#, Device:CC#, CC#
 * (notes: …:NOTE#). Returns the param name, or null.
 */
export function mappedParamFor(mappings, deviceName, chan, kind, number, { withPlain = true } = {}) {
  for (const key of mappingKeysFor(deviceName, chan, kind, number, { withPlain })) {
    const m = mappings?.[key]
    if (m) return typeof m === 'object' ? m.paramName ?? null : m
  }
  return null
}

/**
 * Whether a CC / note is learned (right-click MIDI Learn) on a Virtual Device control (vdp_*).
 * Such a control is consumed: kept out of Thru and ignored by the other learn systems (MIDI
 * Actions, the Program Change panel's buttons) — one knob on a dial and on a channel step
 * otherwise changed the channel at every turn.
 */
export function isVirtualDeviceControl(mappings, deviceName, chan, kind, number) {
  return !!mappedParamFor(mappings, deviceName || null, chan, kind, number)?.startsWith('vdp_')
}

/**
 * Whether a CC / note is learned on this device (a device-bound MIDI Learn mapping): it is a
 * control, so it is consumed — kept out of Thru. A knob learned on a controller that is also
 * cabled in MIDI Flow moved its parameter and reached the cabled instrument as a CC too.
 * Device-less (legacy "any device") mappings are left out: they would block that CC / note
 * from every input's Thru.
 */
export function isLearnedOnDevice(mappings, deviceName, chan, kind, number) {
  if (!deviceName) return false
  return mappedParamFor(mappings, deviceName, chan, kind, number, { withPlain: false }) != null
}

/** A MIDI Learn parameter as the MIDI Monitor shows it (who took the message). */
export function paramOwnerLabel(name) {
  const vd = /^vdp_cc:(.+):(\d+)$/.exec(name ?? '')
  if (vd) return `${vd[1]} · CC ${vd[2]} (Virtual Device)`
  const vdo = /^vdp_([a-z_]+\d*):(.+)$/.exec(name ?? '')
  if (vdo) return `${vdo[2]} · ${vdo[1].replace(/_/g, ' ')} (Virtual Device)`
  const mix = /^mix_ch(\d+)_(vol|mute)$/.exec(name ?? '')
  if (mix) return `Mixer ch ${mix[1]} ${mix[2] === 'vol' ? 'volume' : 'mute'}`
  return String(name ?? '').replace(/_/g, ' ')
}

/** Kept out of Thru: Virtual Device controls (any key) and controls learned on this device. */
export function isThruExcludedControl(mappings, deviceName, chan, kind, number) {
  return isVirtualDeviceControl(mappings, deviceName, chan, kind, number)
    || isLearnedOnDevice(mappings, deviceName, chan, kind, number)
}

/** The mapping keys a CC/note can be stored under, most specific first (withPlain: the legacy device-less CC#/NOTE# key too). */
export function mappingKeysFor(deviceName, chan, kind, number, { withPlain = true } = {}) {
  const frag = kind === 'note' ? `NOTE${number}` : `CC${number}`
  const keys = [deviceName ? `${deviceName}:CH${chan + 1}:${frag}` : `CH${chan + 1}:${frag}`]
  if (deviceName) keys.push(`${deviceName}:${kind === 'note' ? frag : number}`)
  if (withPlain) keys.push(kind === 'note' ? frag : `${number}`)
  return keys
}

/**
 * Whether notes from input `name` are played notes for Chord Capture: an input wired as one in
 * MIDI Flow (registration inEnabled) or registered as a controller; never a port flagged as a
 * loopback of our output, nor the input side of a port a virtual instrument sends to (its echo
 * of Drum Machine / Arp / Chord Progression notes replaced the chord just played). With nothing
 * wired as an input, any other input counts.
 */
export function isCaptureInput(name, { loopbacks = [], outputPorts = [], registrations = {}, controllers = [] } = {}) {
  if (!name) return false
  const norm = (n) => n.toLowerCase().replace(/^(\d+-|midi\s+|usb\s+)/i, '').replace(/\s*\((a|b)\)\s*$/i, '').trim()
  if (loopbacks.includes(name)) return false
  if (outputPorts.some(p => p === name || norm(p) === norm(name))) return false
  if (registrations[name]?.inEnabled || controllers.includes(name)) return true
  return !Object.values(registrations).some(r => r?.inEnabled)
}

export function useMidiCCListener() {
  const midiStore = useMidiStore()
  const mappingStore = useMappingStore()
  const uiStore = useUiStore()
  const presetStore = usePresetStore()
  const configStore = useConfigStore()
  const lfoStore = useLfoStore()
  const arpStore = useArpStore()
  const noteLatchStore = useNoteLatchStore()
  const drumStore = useDrumMachineStore()
  const cpStore = useChordProgStore()
  const mixerStore = useAudioMixerStore()

  const originalModValueMap = {}

  // NRPN assembly state keyed by "deviceName:channel"
  const nrpnState = {}

  function onCC(cc, val, chan, inputId) {
    const midiCh = midiStore.midiChannel - 1
    const inputCh = midiStore.midiInputChannel
    // Find device name for mapping lookup - using service directly for latest list
    const inputs = midiService.getInputs()
    const inputDevice = inputs.find(i => i.id === inputId)
    const deviceName = inputDevice?.name || null

    // ── NRPN assembly (CC 99 / 98 / 6) ──────────────────────────────────────
    const nrpnKey = `${deviceName ?? ''}:${chan}`
    if (cc === 99) { // NRPN Parameter Number MSB
      nrpnState[nrpnKey] = { msb: val, lsb: null }
      return
    }
    if (cc === 98) { // NRPN Parameter Number LSB
      if (nrpnState[nrpnKey]) nrpnState[nrpnKey].lsb = val
      return
    }
    if (cc === 6) { // Data Entry MSB — completes an assembled NRPN
      const nrpn = nrpnState[nrpnKey]
      if (nrpn && nrpn.msb !== null && nrpn.lsb !== null) {
        const nrpnFragment = `NRPN:${nrpn.msb}:${nrpn.lsb}`
        delete nrpnState[nrpnKey]

        if (mappingStore.isMidiLearning) {
          mappingStore.incomingNRPN(nrpn.msb, nrpn.lsb, deviceName, chan)
          return
        }

        // Lookup: Device:CH:NRPN:MSB:LSB → Device:NRPN:MSB:LSB → NRPN:MSB:LSB
        const preciseNrpnKey = deviceName
          ? `${deviceName}:CH${chan + 1}:${nrpnFragment}`
          : `CH${chan + 1}:${nrpnFragment}`
        const deviceNrpnKey = deviceName ? `${deviceName}:${nrpnFragment}` : null
        const nrpnMapping =
          mappingStore.midiMappings[preciseNrpnKey] ||
          (deviceNrpnKey ? mappingStore.midiMappings[deviceNrpnKey] : null) ||
          mappingStore.midiMappings[nrpnFragment]

        if (nrpnMapping) {
          const paramName = typeof nrpnMapping === 'object' ? nrpnMapping.paramName : nrpnMapping
          console.log(`[MIDI Listener] NRPN mapped: ${nrpnFragment} -> ${paramName} (${val})`)
          applyParam(paramName, val)
          return
        }
        // No NRPN mapping found — fall through to let CC 6 be handled as a regular CC
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    if (mappingStore.isMidiLearning) {
      mappingStore.incomingCC(cc, deviceName, chan)
      return
    }

    // 1. Check for User Mapping with high specificity (Device + Channel + CC)
    // New format: "Device:CH#:CC#"
    const preciseKey = deviceName
      ? `${deviceName}:CH${chan + 1}:CC${cc}`
      : `CH${chan + 1}:CC${cc}`

    // Fallback formats for backward compatibility
    const deviceCCKey = deviceName ? `${deviceName}:${cc}` : null
    const plainCCKey  = `${cc}`

    const mapping = mappingStore.midiMappings[preciseKey] ||
                    (deviceCCKey ? mappingStore.midiMappings[deviceCCKey] : null) ||
                    mappingStore.midiMappings[plainCCKey]

    if (mapping) {
      const paramName = typeof mapping === 'object' ? mapping.paramName : mapping
      applyParam(paramName, val)
      return
    }

    // Filter out messages that do not come from S-1 or a device mapped to S-1
    const isS1 = isS1Device(deviceName)
    const targets = deviceName ? (midiService.getRouting(deviceName) || []) : []
    const isMappedToS1 = targets.some(target => isS1Device(target))

    if (!isS1 && !isMappedToS1) {
      return
    }

    // 2. Standard Channel Filtering for non-mapped messages
    const isControl = chan === midiCh
    const isInput = inputCh === -1 || chan === inputCh
    
    // Check if this device has a fixed input channel in the matrix that matches the incoming channel
    const registration = midiStore.routingConfig.registrations[deviceName]
    const isDeviceMatch = registration && (registration.inChannel === -1 || registration.inChannel === chan)

    if (!isControl && !isInput && !isDeviceMatch) {
       // Only log if it's not a noise/clock message
       if (cc !== undefined) {
         console.log(`[MIDI Listener] Filtered CC ${cc} from ${deviceName || 'Unknown'} (CH ${chan+1}). Active PART: CH ${midiCh+1}, Input: ${inputCh === -1 ? 'OMNI' : inputCh+1}`)
       }
       return
     }

    let effectiveCC = cc
    
    // Legacy mapping (CC only) - Check both string and number keys for safety
    const legacyMapping = mappingStore.midiMappings[cc] || mappingStore.midiMappings[String(cc)]
    if (isInput && !isControl && legacyMapping) {
      const mappedName = typeof legacyMapping === 'object' ? legacyMapping.paramName : legacyMapping
      const cfg = configStore.midiConfig.find(m => m.name === mappedName)
      if (cfg) effectiveCC = cfg.cc
    }

    // Modulation Wheel remapping
    if (effectiveCC === 1 && uiStore.globalModCC !== 1) {
      const targetCfg = configStore.midiConfig.find(m => m.cc === uiStore.globalModCC)
      if (targetCfg) {
        if (val > 3) {
          if (!(uiStore.globalModCC in originalModValueMap)) {
            originalModValueMap[uiStore.globalModCC] =
              presetStore.lastPreset?.data?.[targetCfg.name] ?? 0
          }
          applyParam(targetCfg.name, val)
        } else {
          const base = originalModValueMap[uiStore.globalModCC] ?? 0
          delete originalModValueMap[uiStore.globalModCC]
          applyParam(targetCfg.name, base)
        }
      }
      return
    }

    // Standard Config lookup
    const paramCfg = configStore.midiConfig.find(m => m.cc === effectiveCC)
    if (paramCfg) {
      applyParam(paramCfg.name, val)
      return
    }

    // S-1 Hardware lookup
    const s1Field = S1_CC_MAP[effectiveCC]
    if (s1Field) {
      applyParam(s1Field, val)
      return
    }
  }

  function applyParam(fieldName, val, fromNote = false) {
    midiService.claimIngress('param', paramOwnerLabel(fieldName))
    return applyParamValue(fieldName, val, fromNote, { lfoStore, mappingStore, uiStore, presetStore, midiStore, arpStore, noteLatchStore, drumStore, cpStore, mixerStore, configStore })
  }

  let unsubCC, unsubNote, unsubPitch

  onMounted(() => {
    unsubCC = midiService.addCCListener(onCC)
    unsubNote = midiService.addNoteListener(onNote)
    unsubPitch = midiService.addPitchBendListener(onPitchBend)
    // Learned controls are consumed: kept out of Thru (see midiService.setThruExclude)
    midiService.setThruExclude((deviceName, chan, kind, number) => {
      const out = isThruExcludedControl(mappingStore.midiMappings, deviceName, chan, kind, number)
      // Diagnosis from the console: sycoreThru(true) logs each CC / note reaching Thru.
      if (globalThis.__sycoreThruLog) {
        const keys = mappingKeysFor(deviceName || null, chan, kind, number)
        console.log(`[thru] ${deviceName} ch${chan + 1} ${kind}${number} →`, out ? 'kept out (learned)' : 'PLAYED',
          '· keys tried:', keys, '· found:', keys.filter(k => mappingStore.midiMappings[k]))
      }
      return out
    })
    globalThis.sycoreThru = (on = true) => { globalThis.__sycoreThruLog = !!on; return on ? 'logging Thru decisions' : 'off' }
  })

  onUnmounted(() => {
    midiService.setThruExclude(null)
    unsubCC?.()
    unsubNote?.()
    unsubPitch?.()
  })

  function onNote(type, note, velocity, chan, inputId) {
    const midiCh = midiStore.midiChannel - 1
    const inputCh = midiStore.midiInputChannel
    const isControl = chan === midiCh
    const isInput = inputCh === -1 || chan === inputCh

    if (mappingStore.isMidiLearning) return // raw listener in MidiMapContextMenu handles this

    const isOn = type === 'on' && velocity > 0
    const inputs = midiService.getInputs()
    const inputDevice = inputs.find(i => i.id === inputId)
    const deviceName = inputDevice?.name || null

    const noteFragment = `NOTE${note}`
    const preciseKey = deviceName
      ? `${deviceName}:CH${chan + 1}:${noteFragment}`
      : `CH${chan + 1}:${noteFragment}`
    const deviceKey = deviceName ? `${deviceName}:${noteFragment}` : null

    // A mapping learned on this device (+ channel) is explicit: it applies whatever the global
    // control / input channel — pads usually send on their own channel (often 10), which the
    // filter below dropped before the mapping was even looked up (CCs already worked this way).
    // The legacy device-less NOTE# key stays behind the channel filter.
    const explicit = mappingStore.midiMappings[preciseKey] ||
      (deviceKey ? mappingStore.midiMappings[deviceKey] : null)

    if (!explicit && !isControl && !isInput) return

    const mapping = explicit || mappingStore.midiMappings[noteFragment]

    if (!mapping) {
      // Unmapped notes are played notes — feed the Chord Capture held-note set, from a real
      // controller only (not SY.CORE's own MIDI coming back through a loopback port).
      if (isCaptureInput(deviceName, {
        loopbacks: midiService.getLoopbackInputNames(),
        outputPorts: midiStore.virtualInstruments.map(v => v.midiOutputPort).filter(Boolean),
        registrations: midiStore.routingConfig?.registrations ?? {},
        controllers: deviceRegistry.getAll().filter(d => d.type === 'controller').map(d => d.name),
      })) cpStore.trackCaptureNote(isOn, note)
      return
    }
    if (isOn) {
      const paramName = typeof mapping === 'object' ? mapping.paramName : mapping
      applyParam(paramName, velocity, true)
    }
  }

  function applyParam(fieldName, val, fromNote = false) {
    midiService.claimIngress('param', paramOwnerLabel(fieldName))
    return applyParamValue(fieldName, val, fromNote, { lfoStore, mappingStore, uiStore, presetStore, midiStore, arpStore, noteLatchStore, drumStore, cpStore, mixerStore, configStore })
  }

  function onPitchBend(val, chan, inputId) {
    const midiCh = midiStore.midiChannel - 1
    const inputCh = midiStore.midiInputChannel
    const isControl = chan === midiCh
    const isInput = inputCh === -1 || chan === inputCh
    if (!isControl && !isInput) return

    // Pitch bend logic (already handled by thru in MidiService if enabled)
  }

  return {}
}
