<script setup>
import PanelHeader from '@/components/ui/PanelHeader.vue'
// MicroFreak Editor — the synth's CC controls by section, loaded from a preset
// read over SysEx, a sound generator (random by character, mutate) and
// snapshots kept in SY.CORE. Write to slot: a read preset with its Mod Matrix
// edited, written over SysEx to a free slot (the bank's Init slots from its Sync; 449..512 without one).
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { SlidersHorizontal, Download, Loader2, Shuffle, Dices, Undo2, Save, Trash2, Send, Lock, ChevronDown, AlertTriangle, X, Upload, Library, Eraser, ScanSearch, Zap, Archive, Info, Plus, AudioWaveform } from 'lucide-vue-next'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import MacOsButtons from '@/components/ui/MacOsButtons.vue'
import MicroFreakHardwarePanel from '@/components/MicroFreakHardwarePanel.vue'
import MicroFreakProbePanel from '@/components/MicroFreakProbePanel.vue'
import MicroFreakSequenceView from '@/components/MicroFreakSequenceView.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { midiService } from '@/core/midi/midi-service'
import { userKey } from '@/lib/userKey'
import { soundDesignPort } from '@/lib/sound-design'
import { isEmptyDump, unpack7, parsePresetStream, decodeRows, CHUNKS_PARAMS, CHUNKS_FULL, PRESET_SLOTS, NAME_MAX, modMatrix, rowsWithMatrix, rowsWithSelectors, selectorIndices, assignCodes, assignDestinations, rowsWithAssigns, ASSIGN_KEYS, cleanName, isWritableSlot as writableIn, firstWritableSlot, writableLabel, findParam, bankEntry, bankWithPreset, CATEGORIES, slotLayoutFromScan, bankFromScan, oscTypeName } from '@/lib/microfreak/sysex'
import { useUserBanksStore } from '@/stores/useUserBanksStore'
import { mfSlotLayout } from '@/lib/microfreak/layout'
import { BUNDLED_INIT_TEMPLATE } from '@/lib/microfreak/init-template'
import { createBgScan } from '@/lib/microfreak/bg-scan'
import ModalShell from '@/components/ui/ModalShell.vue'
import MicroFreakBackupDialog from '@/components/MicroFreakBackupDialog.vue'
import MicroFreakAudioDialog from '@/components/MicroFreakAudioDialog.vue'
import { auditionMessages, AUDITION_MS, auditionRows, AUDITION_NAME, AUDITION_CATEGORY, SAMPLE_OSC_TYPE, CHUNKS_HASH, audioUseFromRows, smpValue, smpHash, rowsWithSample, presetSample, engineKnobs, parseAudioScan, audioKindOf } from '@/lib/microfreak/audio-slots'
import { SAMPLE_KINDS, KIND_FOR_CHARACTER, pickSample, pickEngine } from '@/lib/microfreak/sample-gen'
import MicroFreakWelcome from '@/components/MicroFreakWelcome.vue'
import { presetName } from '@/lib/microfreak/names'
import { rememberMySlot, mySlots, layoutWithInit } from '@/lib/microfreak/backup'
import { hasOwnMark } from '@/lib/microfreak/own-mark'
import { presetSeqsForDraft } from '@/lib/microfreak/seq-draft'
import { dispatch } from '@/types/events'
import { createMicroFreakReader, microFreakOutput } from '@/lib/microfreak/reader'
import { stepsFromSequencer, rowsWithSequence, lengthIndex, syncDivIndex, sequencesSummary } from '@/lib/microfreak/sequence'
import { useSequencerEngine } from '@/core/engines/sequencer'
import { useSeqLaneStore, BANK_NAMES } from '@/stores/useStepSequencerStore'
import { SEQ_LANES, SEQ_LANE_CFG } from '@/lib/seq-lanes'
import {
  ED_PARAMS, CHARACTERS, defaultValues, valuesFromPreset, synthOnlyInfo, categoryOf,
  randomSound, mutate, randomMatrix, mutateMatrix, randomSelectors, ccMessages, presetFromPcState, rowsWithValues, WRITABLE_PARAMS,
  bankCategories, firstOfCategory, categoryFromValue, categoryForCharacter, typeToCc, ccToType,
} from '@/lib/microfreak/editor'

const uiStore = useUiStore()
const midiStore = useMidiStore()
// the unit's port as registered: SYNC (clock) / TRSP (Start / Stop) — what its own sequences follow (the Synth menu)
const syncState = computed(() => {
  const reg = midiStore.routingConfig?.registrations?.[device.value]
  return reg ? { known: true, clock: !!(reg.outEnabled && reg.clock), transport: !!(reg.outEnabled && reg.transport) } : { known: false, clock: false, transport: false }
})
const userBanksStore = useUserBanksStore()

const { panelStyle, onDragStart, onResizeStart, isMinimized, toggleMinimize, bringToFront, maximize } = useDraggableResizable({
  storageKey: 'SYCORE_POS_MICROFREAK_EDITOR',
  minimizeLabel: 'MicroFreak Editor',
  openRef: () => uiStore.isMicroFreakEditorOpen,
  initialWidth: 980,
  initialHeight: 640,
  minWidth: 640,
  minHeight: 360,
  zIndex: 100,
  panelId: 'microfreak-editor',
})
watch(() => uiStore.isMicroFreakEditorOpen, v => { if (v) bringToFront() })

// ── Device ─────────────────────────────────────────────────────────────────
const LS_DEVICE = 'SYCORE_MF_EDITOR_DEVICE'
// The device is the MicroFreak's real MIDI output port (SysEx and CCs go there). A virtual
// instrument (the Virtual Device's) that plays through that port is followed too: its Program
// Changes are recorded under its own name.
const isMf = (name) => {
  const r = midiStore.routingConfig?.registrations?.[name]
  return r?.pcTemplate === 'mfprojz' || /microfreak/i.test(name ?? '')
}
const devices = computed(() => {
  const ports = midiStore.outputs.map(o => o.name)
  const fromPorts = ports.filter(isMf)
  const viaVirtual = midiStore.virtualInstruments.filter(v => isMf(v.name) && ports.includes(v.midiOutputPort)).map(v => v.midiOutputPort)
  return [...new Set([...fromPorts, ...viaVirtual])]
})
const device = ref((() => { try { return localStorage.getItem(userKey(LS_DEVICE)) ?? '' } catch { return '' } })())
watch(devices, list => { if (!list.includes(device.value)) device.value = list[0] ?? '' }, { immediate: true })
watch(device, d => { try { localStorage.setItem(userKey(LS_DEVICE), d) } catch {} })
// Sound Design: the MicroFreak picked there (its port: its own, or the one its virtual instrument plays through)
watch(soundDesignPort, p => { if (p && devices.value.includes(p)) device.value = p }, { immediate: true })

const regCh = (name, fallback = 0) => Math.max(0, midiStore.routingConfig?.registrations?.[name]?.pcChannel ?? fallback)
/** Where this MicroFreak's Program Changes are recorded: the port, and the virtual instruments on it. */
const pcSources = computed(() => [
  { name: device.value, ch: regCh(device.value) },
  ...midiStore.virtualInstruments.filter(v => v.midiOutputPort === device.value).map(v => ({ name: v.name, ch: regCh(v.name, v.channel ?? 0) })),
])
const lastSource = ref(null)        // the source that sent the last Program Change { name, ch }
const channel = computed(() => (lastSource.value && pcSources.value.some(s => s.name === lastSource.value.name) ? lastSource.value.ch : pcSources.value[0].ch))

// ── Values + sending ───────────────────────────────────────────────────────
const values = ref(defaultValues())
const history = ref([])            // previous values (undo)
const locked = ref(new Set())
const fromDump = ref(new Set())    // ids the last read set
const status = ref('')

function send(msgs) {
  if (!device.value) { status.value = 'No MicroFreak device: register it in MIDI Devices.'; return }
  for (const m of msgs) midiService.sendRawToDeviceByName(device.value, m)
}

// knob drags: one CC per control per frame
const pendingCc = new Map()
let raf = 0
function flush() {
  raf = 0
  const ch = channel.value
  send([...pendingCc].map(([cc, v]) => [0xb0 | ch, cc, v]))
  pendingCc.clear()
}
function setParam(p, v) {
  values.value = { ...values.value, [p.id]: Math.round(v) }
  if (fromDump.value.has(p.id)) { const s = new Set(fromDump.value); s.delete(p.id); fromDump.value = s }
  pendingCc.set(p.cc, Math.round(v))
  if (!raf) raf = requestAnimationFrame(flush)
}

/** A whole sound: kept for undo, then the CCs that change. */
/** The knobs whose value differs between two sounds are no longer "as stored". */
function unmarkChanged(prev, next) {
  const s = new Set(fromDump.value)
  for (const p of ED_PARAMS) if (prev[p.id] !== next[p.id]) s.delete(p.id)
  fromDump.value = s
}
function apply(next, label) {
  history.value = [...history.value.slice(-49), values.value]
  unmarkChanged(values.value, next)
  const msgs = ccMessages(next, channel.value, values.value)
  values.value = next
  send(msgs)
  status.value = `${label} — ${msgs.length} CC sent.`
}
function sendAll() {
  send(ccMessages(values.value, channel.value))
  status.value = `All ${ED_PARAMS.length} CC sent.`
}
function undo() {
  const prev = history.value.at(-1)
  if (!prev) return
  // a Generate / Mutate that also changed the Matrix (and Assign destinations): that back too
  const m = matrixUndo.at(-1)
  if (m && m.at === history.value.length) {
    matrixUndo = matrixUndo.slice(0, -1)
    if (writeMatrix.value) writeMatrix.value = m.matrix
    if (writeAssign.value && m.assigns) writeAssign.value = m.assigns
    if (writeSel.value && m.sel) writeSel.value = m.sel
  }
  history.value = history.value.slice(0, -1)
  unmarkChanged(values.value, prev)
  const msgs = ccMessages(prev, channel.value, values.value)
  values.value = prev
  send(msgs)
  status.value = `Undo — ${msgs.length} CC sent.`
}
// ── Octave ─────────────────────────────────────────────────────────────────
// The unit's Octave buttons move only its own keyboard: notes arriving over MIDI play as sent.
// Here the notes leaving SY.CORE for this MicroFreak's port are moved (every app, every path);
// a note sounding when it changes ends on its own pitch. Held by the MIDI service (stays when the
// editor is closed), until the app reloads.
const OCT_MAX = 3
const octave = ref(0)
watch(device, d => { octave.value = d ? Math.round(midiService.getPortNoteShift(d) / 12) : 0 }, { immediate: true })
function setOctave(n) {
  if (!device.value) return
  octave.value = Math.max(-OCT_MAX, Math.min(OCT_MAX, n))
  midiService.setPortNoteShift(device.value, octave.value * 12)
  status.value = octave.value ? `Octave ${octave.value > 0 ? '+' : ''}${octave.value}: the notes sent to "${device.value}" move by ${octave.value * 12} semitones.` : 'Octave 0: notes go out as played.'
}

function toggleLock(id) {
  const s = new Set(locked.value)
  s.has(id) ? s.delete(id) : s.add(id)
  locked.value = s
}

// ── Load from the synth (SysEx) ────────────────────────────────────────────
const presetNo = ref(1)
const loaded = ref(null)            // { preset, name, category, info }
const reading = ref(false)
let activeReader = null
let queued = null                   // a preset asked for while reading: read next
let readGen = 0                     // the read in flight; a reset makes the old one's end a no-op
let readStartedAt = 0
const READ_STUCK_MS = 8000          // a read can't take this long (48 chunks ≈ 1 s): reset

const trace = (s) => { status.value = s; if (window.SY_LOG) window.SY_LOG(`[MF Editor] ${s}`); else console.log(`[MF Editor] ${s}`) }

/** Reads preset `no` (1..512) and sets the controls; a newer call stops the one in flight. */
async function loadFromSynth(no = presetNo.value) { return withScanPaused(() => loadFromSynthNow(no)) }
async function loadFromSynthNow(no) {
  if (!device.value) { trace('No MicroFreak device.'); return }
  const n = Math.max(1, Math.min(PRESET_SLOTS, no | 0))
  presetNo.value = n
  if (reading.value) {
    if (Date.now() - readStartedAt < READ_STUCK_MS) { queued = n; activeReader?.stop(); return }
    trace(`The read in flight hung (${Math.round((Date.now() - readStartedAt) / 1000)} s): reset.`)
    activeReader?.dispose()
    activeReader = null
    reading.value = false
  }
  const gen = ++readGen
  reading.value = true
  readStartedAt = Date.now()
  let reader = null
  try {
    const out = await microFreakOutput(device.value)
    if (!out) { status.value = `Output "${device.value}" not found.`; return }
    const inputs = midiService.getInputs().map(p => p.name)
    const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
    let last = ''
    reader = activeReader = createMicroFreakReader(out, { inputName, log: l => { last = l } })
    trace(`Reading preset ${n} (out "${out.name}", in "${inputName ?? 'any'}")…`)
    if (written?.slot === n) written = null     // the unit may have changed it (Save on the unit)
    const p = await reader.readPreset(n - 1, CHUNKS_PARAMS)
    if (gen !== readGen) return
    if (reader.stopped) { trace(`Read of ${n} stopped for a newer one.`); return }
    if (!p || !p.rows.length) { trace(last || 'No reply from the MicroFreak.'); return }
    // SY.CORE's mark (own-mark.ts): one of the user's presets, also written from another browser
    if (p.name && !/^init$/i.test(p.name.trim()) && hasOwnMark(p.rows) && mySlots.value[p.preset] !== p.name) rememberMySlot(p.preset, p.name)
    let shown = p.rows
    if (isEmptyDump(p.rows)) {
      // an empty slot: the unit makes the Init sound itself. Shown from the Init template, if captured.
      const t = initTemplate()
      if (!t) {
        loaded.value = { preset: p.preset, name: p.name, category: p.category, info: [], matrix: null, selectors: null, empty: true }
        trace(emptySlotMessage(p.preset))
        return
      }
      shown = t
    }
    const dump = decodeRows(shown)
    const r = valuesFromPreset(dump, values.value)
    history.value = [...history.value.slice(-49), values.value]
    values.value = r.values
    fromDump.value = new Set(r.fromDump)
    loaded.value = { preset: p.preset, name: p.name, category: p.category, info: synthOnlyInfo(dump), matrix: modMatrix(dump), selectors: selectorIndices(dump), assigns: assignCodes(dump), assignDests: assignDestinations(dump), sample: presetSample(dump) }
    trace(shown !== p.rows
      ? `Loaded ${p.preset} "${p.name}" — an empty slot: the controls show the Init template (nothing sent).`
      : `Loaded ${p.preset} "${p.name}" (${p.rows.length} chunks) — the controls show the stored preset (nothing sent).`)
    // then the rest of the preset (its sequences A / B), for the display: the controls are already there
    if (shown === p.rows && p.rows.length === CHUNKS_PARAMS) {
      const more = await reader.readChunks(CHUNKS_PARAMS, CHUNKS_FULL)
      if (gen !== readGen || reader.stopped) return
      const full = [...p.rows, ...more]
      if (full.length === CHUNKS_FULL && loaded.value?.preset === p.preset) {
        loaded.value = { ...loaded.value, seqs: sequencesSummary(full), presetSeqs: presetSeqsForDraft(full) }
      }
    }
  } catch (e) {
    if (gen === readGen) trace(`Read failed: ${e?.message ?? e}`)
  } finally {
    reader?.dispose()
    if (gen === readGen) {
      activeReader = null
      reading.value = false
      // the Slot field shows the current slot: back to it when the read didn't load the one asked for
      if (queued === null && loaded.value) presetNo.value = loaded.value.preset
      if (queued !== null) { const q = queued; queued = null; loadFromSynth(q) }
    }
  }
}

// ── Mode + Program Change ──────────────────────────────────────────────────
// Every sender of a Program Change (Device Program Change, Virtual Device, Multi Sound, Live
// Timeline, Sequencer, Performance Sets) records the device's channel state (bank select × 128 +
// PC + 1). Two modes:
//  'load'   — Load from the current bank: a Program Change loads that preset into the panel.
//  'design' — Sound Design: the synth goes to its first Init slot (the panel copied there or the
//             Init sound); a Program Change from elsewhere loads that preset too (Sound Design ends),
//             asking first only when the panel holds changes not written yet (snapshot, then load).
// Either way the editor has ONE current slot: the loaded preset (Slot field, Write, Auto).
const LS_MODE = 'SYCORE_MF_EDITOR_MODE'
const mode = ref((() => { try { return localStorage.getItem(userKey(LS_MODE)) === 'design' ? 'design' : 'load' } catch { return 'load' } })())
watch(mode, v => { try { localStorage.setItem(userKey(LS_MODE), v) } catch {} })

const pcStates = computed(() => pcSources.value.map(s => ({
  ...s, preset: presetFromPcState(midiStore.routingConfig?.registrations?.[s.name]?.pcChannels?.[s.ch]),
  soundName: midiStore.routingConfig?.registrations?.[s.name]?.pcChannels?.[s.ch]?.soundName ?? null,
})))
/** The preset playing: the last source's, else the first source that has one. */
const pcPreset = computed(() => {
  const last = lastSource.value && pcStates.value.find(s => s.name === lastSource.value.name)
  return last?.preset ?? pcStates.value.find(s => s.preset !== null)?.preset ?? null
})
let followTimer = 0
let ownPc = null                    // the preset the editor itself sent (Sound Design): not a change from elsewhere
/** Sound Design: a Program Change moved the synth to another preset: { preset, name, source, ch, saved } */
const presetChanged = ref(null)
function loadChanged() {
  const c = presetChanged.value
  presetChanged.value = null
  if (!c?.preset) return
  if (c.own) { selectPreset(c.preset); return }      // the editor's − / +: the synth goes there now
  leaveDesign()
  loadFromSynth(c.preset)
}

// ── Preset − / + : the synth to the previous / next slot, without Multi Sound ──
/** The slot's name in the MicroFreak's bank lists (Multi Sound), '' if not listed. */
function bankNameOf(n) {
  for (const s of pcSources.value) for (const b of userBanksStore.getBanksForDevice(s.name)) {
    const p = b.presets?.find(x => x?.program === n)
    if (p?.name) return p.name
  }
  return ''
}
let stepTimer = 0
/** Slot n (1..512) on the synth now (bank select + PC, recorded as Multi Sound does); read into the editor once the clicks stop. */
function selectPreset(n) {
  if (!device.value) { trace('No MicroFreak device.'); return }
  leaveDesign()
  presetChanged.value = null
  const name = bankNameOf(n)
  goToPreset(n, name)
  presetNo.value = n
  status.value = `Preset ${n}${name ? ` · ${name}` : ''} — sent to the MicroFreak, reading…`
  clearTimeout(followTimer)
  clearTimeout(stepTimer)
  stepTimer = setTimeout(() => loadFromSynth(n), 300)
}
/** Preset − / +: within the current preset's category of the bank list (Category button), else every slot. */
function stepPreset(d) {
  const cur = presetNo.value || loaded.value?.preset || 1
  const inCat = categoryList.value.length && currentCategory.value
    ? bankPresets.value.filter(p => p.category === currentCategory.value).map(p => p.program).sort((a, b) => a - b) : []
  if (inCat.length) {
    const i = inCat.indexOf(cur)
    // not in the list (yet): the nearest slot of the category in that direction
    const next = i >= 0 ? inCat[(i + d + inCat.length) % inCat.length]
      : (d > 0 ? inCat.find(n => n > cur) ?? inCat[0] : [...inCat].reverse().find(n => n < cur) ?? inCat[inCat.length - 1])
    requestPreset(next)
    return
  }
  requestPreset(((cur - 1 + d + PRESET_SLOTS * 2) % PRESET_SLOTS) + 1)
}

// ── Category: browse the MicroFreak's bank list (Multi Sound › Scan synth) by category ──
// The panel's Category button and its MIDI Learn (mf_category: a button steps, a knob picks by
// value) send the synth to the category's first preset, as Preset − / + do.
const bankPresets = computed(() => {
  const bySlot = new Map()
  for (const s of pcSources.value) for (const b of userBanksStore.getBanksForDevice(s.name)) {
    if (!MF_BANK_SOURCES.includes(b.source)) continue
    for (const p of b.presets ?? []) {
      if (Number.isInteger(p?.program) && p.program >= 1 && p.program <= PRESET_SLOTS && !bySlot.has(p.program)) bySlot.set(p.program, p)
    }
  }
  return [...bySlot.values()]
})
const categoryList = computed(() => bankCategories(bankPresets.value))
const currentSlot = computed(() => presetNo.value || loaded.value?.preset || null)
const currentCategory = computed(() => {
  const n = currentSlot.value
  const entry = n ? bankPresets.value.find(p => p.program === n) : null
  if (entry?.category && entry.category !== '—') return entry.category
  return loaded.value?.preset === n && loaded.value?.category != null ? categoryOf(loaded.value.category) : ''
})
const categoryInfo = computed(() => {
  const total = categoryList.value.length
  if (!total) return null
  const name = currentCategory.value
  const inCat = bankPresets.value.filter(p => p.category === name).map(p => p.program).sort((a, b) => a - b)
  const i = inCat.indexOf(currentSlot.value)
  return { name, total, pos: i >= 0 ? i + 1 : 0, count: inCat.length }
})
let lastCategoryPick = null          // { i, at }: the category just asked for (its preset is on its way)
function pickCategory(i) {
  const cat = categoryList.value[i]
  const n = cat != null ? firstOfCategory(bankPresets.value, cat) : null
  if (n == null) return
  lastCategoryPick = { i, at: Date.now() }
  if (n !== currentSlot.value || n !== loaded.value?.preset) requestPreset(n)
}
function stepCategory(dir) {
  const total = categoryList.value.length
  if (!total || !device.value) return
  const recent = lastCategoryPick && Date.now() - lastCategoryPick.at < 1000
  const from = recent ? lastCategoryPick.i : categoryList.value.indexOf(currentCategory.value)
  pickCategory(from < 0 ? (dir > 0 ? 0 : total - 1) : (from + dir + total) % total)
}
function categoryFromCc(value) {
  const total = categoryList.value.length
  if (!total || !device.value) return
  const i = categoryFromValue(value, total)
  if (categoryList.value.indexOf(currentCategory.value) === i) return
  if (lastCategoryPick && lastCategoryPick.i === i && Date.now() - lastCategoryPick.at < 1000) return
  pickCategory(i)
}
const onMfCategory = e => { if (!uiStore.isMicroFreakEditorOpen) return; e.detail?.step ? stepCategory(e.detail.step) : categoryFromCc(e.detail?.value ?? 0) }
window.addEventListener('mf-category', onMfCategory)
onUnmounted(() => window.removeEventListener('mf-category', onMfCategory))
// MIDI Learn: Preset − / + and the knobs from a controller (useMidiCCListener: mf-preset, mf-knob)
const onMfPreset = e => { if (uiStore.isMicroFreakEditorOpen && device.value) stepPreset(e.detail?.step ?? 1) }
const onMfKnob = e => {
  if (!uiStore.isMicroFreakEditorOpen) return
  const p = ED_PARAMS.find(x => x.id === e.detail?.id)
  if (p) setParam(p, Math.max(0, Math.min(127, e.detail.value | 0)))
}
window.addEventListener('mf-preset', onMfPreset)
window.addEventListener('mf-knob', onMfKnob)
onUnmounted(() => { window.removeEventListener('mf-preset', onMfPreset); window.removeEventListener('mf-knob', onMfKnob) })

/** The Slot field typed into: that slot, on the synth too. */
function typedPreset() {
  const n = Math.max(1, Math.min(PRESET_SLOTS, presetNo.value | 0))
  if (n === loaded.value?.preset) { presetNo.value = n; return }
  requestPreset(n)
}
function requestPreset(n) {
  // changes not written yet: ask first (same notice as a Program Change from elsewhere)
  if (editsCount.value > 0) {
    presetNo.value = loaded.value?.preset ?? presetNo.value
    presetChanged.value = { preset: n, name: bankNameOf(n) || null, source: 'Editor', ch: channel.value, saved: false, own: true }
    return
  }
  selectPreset(n)
}
/** Keep editing: the panel stays on its slot (Write / Auto go there), the synth plays another one. */
function keepChanged() {
  const c = presetChanged.value
  presetChanged.value = null
  if (c && !c.own) trace(`The MicroFreak plays preset ${c.preset}; the editor stays on slot ${loaded.value?.preset ?? '—'} — Write / Auto go there.`)
}
function leaveDesign() { if (mode.value === 'design') { mode.value = 'load'; designSlot.value = null } }
function snapshotChanged() { saveSnapshot(); if (presetChanged.value) presetChanged.value = { ...presetChanged.value, saved: true } }
watch(loaded, l => { if (l && l.preset === presetChanged.value?.preset) presetChanged.value = null })
watch(pcStates, (now, old) => {
  const changed = now.find(s => s.preset !== null && s.preset !== old?.find(o => o.name === s.name && o.ch === s.ch)?.preset)
  if (!changed) return
  lastSource.value = { name: changed.name, ch: changed.ch }
  if (changed.preset === ownPc) { ownPc = null; return }
  if (changed.preset === loaded.value?.preset && !reading.value) { presetChanged.value = null; return }
  // changes not written yet (Matrix, LEDs, knobs): ask before the panel follows
  if (editsCount.value > 0 || (mode.value === 'design' && writing.value)) {
    presetChanged.value = { preset: changed.preset, name: changed.soundName, source: changed.name, ch: changed.ch, saved: false }
    return
  }
  leaveDesign()
  trace(`Program Change → preset ${changed.preset} (${changed.name}, CH ${changed.ch + 1})`)
  clearTimeout(followTimer)
  // a burst of PCs (browsing): read the last one
  followTimer = setTimeout(() => loadFromSynth(changed.preset), 250)
})

// ── New preset (Sound Design mode): to the first Init slot ───────────────────────────────────
const designAsk = ref(false)        // the New preset menu open: from Init, a copy of the current one, or Generated
const finding = ref(false)
const designSlot = ref(null)        // the Init slot the synth is on


// ── The bank's layout (Multi Sound › Scan synth) ──
// How many presets the bank holds (MIDI Control Center may load 100, 128…) and which slots are Init:
// only those are written. Without a Sync: the factory layout, 449..512.
// writable: the Sync's free slots (Init / after the bank) and My presets (the slots SY.CORE wrote)
const mySlotList = computed(() => Object.keys(mySlots.value).map(Number).filter(Number.isInteger))
const isWritableSlot = n => writableIn(n, mfSlotLayout.value, mySlotList.value)
const firstWritable = computed(() => firstWritableSlot(mfSlotLayout.value) ?? PRESET_SLOTS)
const writableText = computed(() => writableLabel(mfSlotLayout.value))
const layoutText = computed(() => {
  const l = mfSlotLayout.value
  if (!l) return 'Bank not synced: Init slots taken as 449..512 (factory). Sync it in Multi Sound › Scan synth.'
  const when = l.at ? ` · Sync ${new Date(l.at).toLocaleDateString()}` : ''
  return `Bank: ${l.presets} presets, ${l.inits.length} Init slots — writable ${writableText.value}${when}`
})
/** The MicroFreak in Multi Sound (its bank list, Scan synth). Its registration: a virtual instrument on the port, or the port. */
function openMultiSound() {
  const regs = midiStore.routingConfig?.registrations ?? {}
  const name = pcSources.value.map(s => s.name).find(n => regs[n]?.pcTemplate === 'mfprojz')
    ?? pcSources.value.map(s => s.name).find(n => regs[n]) ?? device.value
  if (!name) { trace('No MicroFreak device: register it in MIDI Devices.'); return }
  dispatch('device-pc-open', { deviceName: name })
}
watch(mfSlotLayout, (l, old) => {
  if (!l || l === old) return
  trace(`Bank synced: ${l.presets} presets — New preset and Write to slot use the Init slots (${writableText.value}).`)
})

// ── The bank read in the background (lib/microfreak/bg-scan.ts; onboarding M4) ──
// No bank Sync yet: every slot's name read slot by slot while you play, yielding to every read / write
// of the editor, then the slot layout and the bank list saved — as Multi Sound › Scan synth does.
const bgProgress = ref(null)        // { done, total } while the background read goes on
// the first read in a modal that says what it is doing; hidden → the toolbar's Bank N/512… goes on
const syncModal = ref(false)
const syncModalHidden = ref(false)
// the first-start card (MicroFreakWelcome, onboarding M5): once per browser; while it shows, it tells the bank
// read itself (no modal over it)
const LS_WELCOME = 'SYCORE_MF_WELCOME_DONE'
const welcome = ref((() => { try { return localStorage.getItem(LS_WELCOME) !== '1' } catch { return false } })())
function closeWelcome() { welcome.value = false; try { localStorage.setItem(LS_WELCOME, '1') } catch {} }
// …and at every start (once per run) while no MicroFreak is connected: the editor opened, a few seconds for the
// ports and the auto-setup, still none → the card again (it tells what to do and lights up when it is found)
let welcomeAskedThisRun = false
let welcomeTimer = 0
watch(() => uiStore.isMicroFreakEditorOpen, open => {
  clearTimeout(welcomeTimer)
  if (!open || welcomeAskedThisRun || welcome.value) return
  welcomeTimer = setTimeout(() => {
    if (!uiStore.isMicroFreakEditorOpen || devices.value.length) return
    welcomeAskedThisRun = true
    welcome.value = true
  }, 3000)
}, { immediate: true })
onUnmounted(() => clearTimeout(welcomeTimer))
const sysexOk = ref(midiService.isSysExEnabled())
let sysexPoll = 0
watch(welcome, on => { clearInterval(sysexPoll); if (on) sysexPoll = setInterval(() => { sysexOk.value = midiService.isSysExEnabled() }, 1000) }, { immediate: true })
onUnmounted(() => clearInterval(sysexPoll))
async function welcomeAllowSysex() { sysexOk.value = await midiService.enableSysEx() }
function welcomeGenerate() {
  character.value = 'Pad'
  closeWelcome()
  startDesign('generate')
}
watch(bgProgress, p => { if (p && !syncModalHidden.value && !welcome.value) syncModal.value = true })
function hideSyncModal() { syncModal.value = false; syncModalHidden.value = true }
const bgScan = createBgScan({
  async makeReader() {
    if (!device.value || mfSlotLayout.value) return null
    const out = await microFreakOutput(device.value)
    if (!out) return null
    const inputs = midiService.getInputs().map(p => p.name)
    const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
    return createMicroFreakReader(out, { inputName })
  },
  isBusy: () => reading.value || writing.value || finding.value || probeOpen.value || backupOpen.value || audioOpen.value || auditioning.value,
  onProgress: (done, total) => { bgProgress.value = { done, total } },
  onDone(rows) {
    bgProgress.value = null
    const at = new Date().toISOString()
    const layout = slotLayoutFromScan(rows, at)
    if (layout) mfSlotLayout.value = layout
    // the bank list on the MicroFreak's registrations (Multi Sound, Virtual Device), as Scan synth's import
    const regs = midiStore.routingConfig?.registrations ?? {}
    const names = [...new Set([
      ...Object.values(regs).filter(r => r?.pcTemplate === 'mfprojz').map(r => r.name),
      ...pcSources.value.map(x => x.name).filter(n => regs[n]),
    ])]
    const bankName = `MicroFreak synth ${at.slice(0, 10)}`
    const presets = bankFromScan(rows)
    for (const dev of names) {
      userBanksStore.addBank(dev, bankName, presets, 'mfprojz')
      if (!regs[dev]?.pcBank) midiStore.updateRegistration(dev, 'pcBank', bankName)
    }
    trace(`Bank read: ${layout?.presets ?? rows.length} presets${names.length ? ` — bank list "${bankName}" in Multi Sound` : ''}. Preset 1 loaded.`)
    syncModal.value = false
    // then on preset 1: the MicroFreak there (Program Change, recorded on the channel) and its knobs in the panel
    goToPreset(1, rows[0]?.name ?? '')
    loadFromSynth(1)
  },
  onFail(rows) {
    bgProgress.value = null
    syncModal.value = false
    trace(`The bank read stopped at slot ${rows.length} (no reply). Multi Sound › Scan synth reads it by hand; until then the factory layout (Init 449–512).`)
  },
})
/** A read / write of the editor: the background read waits (it would share the MicroFreak's replies). */
async function withScanPaused(fn) {
  await bgScan.pause()
  try { return await fn() } finally { if (!mfSlotLayout.value) bgScan.start() }
}
watch(mfSlotLayout, l => { if (l) { bgScan.dispose(); bgProgress.value = null } })
watch(device, d => { if (d && !mfSlotLayout.value) bgScan.start(3000) })
onUnmounted(() => bgScan.dispose())

/** The first slot named Init among the writable ones (from the last one found, wrapping round). */
async function findInitSlot() { return withScanPaused(findInitSlotNow) }
async function findInitSlotNow() {
  const out = await microFreakOutput(device.value)
  if (!out) { trace(`Output "${device.value}" not found.`); return null }
  if (firstWritableSlot(mfSlotLayout.value) === null) { trace('The last bank Sync found no Init slot: free one on the unit, then Sync again (Multi Sound).'); return null }
  const inputs = midiService.getInputs().map(p => p.name)
  const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
  const reader = createMicroFreakReader(out, { inputName })
  try {
    // from the first writable slot: the first Init one (names read again: a slot written since the Sync is skipped)
    const slot = await reader.findInit(firstWritable.value, p => { status.value = `Looking for an Init slot… ${p}` }, isWritableSlot)
    if (slot === undefined) { trace('No reply from the MicroFreak.'); return null }
    if (slot === null) { trace(`No Init slot left (${writableText.value}): free one on the unit, then Sync the bank again (Multi Sound).`); return null }
    return slot
  } finally { reader.dispose() }
}

/** The synth to preset `n` (1..512): bank select + Program Change, recorded as the other senders do. */
function goToPreset(n, soundName) {
  const i = n - 1, msb = Math.floor(i / 128), program = i % 128, ch = channel.value
  ownPc = n
  send([[0xb0 | ch, 0, msb], [0xc0 | ch, program]])
  const reg = midiStore.routingConfig?.registrations?.[device.value]
  if (reg) midiStore.updateRegistration(device.value, 'pcChannels',
    { ...(reg.pcChannels ?? {}), [ch]: { ...(reg.pcChannels?.[ch] ?? {}), program, msb, lsb: 0, bank: msb, soundName, category: '' } })
}

/**
 * A new sound on the first Init slot N, written there over SysEx; N becomes the current slot.
 *  'init'     — the Init sound read into the panel (written when you change something)
 *  'copy'     — the panel as it is (the loaded preset with your changes: knobs, Matrix, LEDs) written to N
 *  'generate' — the Init sound, then Generate (the character chosen), written to N
 */
async function startDesign(how) {
  designAsk.value = false
  if (!device.value) { trace('No MicroFreak device.'); return }
  if (reading.value || finding.value || writing.value) { trace('Busy with the synth: try again.'); return }
  finding.value = true
  let slot = null
  try { slot = await findInitSlot() } finally { finding.value = false }
  if (!slot) return
  mode.value = 'design'
  designSlot.value = slot
  presetChanged.value = null
  confirmedSlots.add(slot)                          // an Init slot: ours, no question
  if (how === 'copy') {
    const from = loaded.value?.matrix ? loaded.value : null
    if (from) writeName.value = cleanName(from.name ?? '') || `New ${slot}`   // cut to NAME_MAX
    else writeName.value = `New ${slot}`
    trace(`New preset: copying ${from ? `preset ${from.preset} with your changes` : "the panel's knobs over the Init sound"} to slot ${slot}…`)
    // with a preset loaded: it is the base (Matrix / LEDs as edited); else the Init slot, every knob written
    // (the one write to another slot than the current one: the Init slot just found; it becomes the current slot)
    await writeToSlot(from ? { target: slot } : { source: slot, target: slot })
    trace(`New preset on slot ${slot} — ${status.value}`)
    return
  }
  goToPreset(slot, 'Init')
  await new Promise(r => setTimeout(r, 150))         // the synth loads the slot first
  await loadFromSynth(slot)
  if (loaded.value?.preset !== slot || loaded.value.empty) return
  if (how === 'generate') {
    generate()                                   // names it too (presetName), category from the character
    await writeToSlot()
    trace(`New preset on slot ${slot} — a new ${character.value}, written. Generate / Mutate / edit: Write (or Auto) stores it.`)
  } else {
    writeName.value = `New ${slot}`
    trace(`New preset on slot ${slot} — the Init sound. Edit, name it, Write (or Auto) stores it there.`)
  }
}

// ── Write to slot (SysEx) ──────────────────────────────────────────────────
// The loaded preset read whole (146 rows), its Mod Matrix set to the grid below, written to a
// free slot (Init, from the bank Sync) as MIDI Control Center does, then read back and compared. Only the Matrix and the
// name change: the rest is the stored preset as it is (not the panel's knobs).
// ONE current slot: the preset loaded in the editor (the toolbar's Slot field). Write and Auto go
// only there — never to a slot typed elsewhere — and only if it is free (the bank Sync's Init slots,
// or a preset made here); a preset of the bank is copied with Sound Design › Copy instead.
const writeSlot = computed(() => loaded.value?.preset ?? null)
const canWriteHere = computed(() => writeSlot.value !== null && isWritableSlot(writeSlot.value))
const writeName = ref('')
const writeMatrix = ref(null)       // [{ row, cells: [{ col, amount }] }], editable copy of loaded.matrix
const writeSel = ref(null)          // SELECTORS' indices (LEDs, Amp Mod, Arp / Seq settings): editable copy of loaded.selectors
const writeAssign = ref(null)       // Matrix Assign 1–3 destinations (codes): editable copy of loaded.assigns
const writeSample = ref(null)       // { slot, hash, name }: the sample Generate picked (written with the preset: SmpIdx + SmpHash); null: as loaded
const sampleToWrite = computed(() => (writeSample.value && audioKindOf(ccToType(values.value.type)) === 'sample' ? writeSample.value : null))
// a name typed by the user is kept; else Generate names the sound (lib/microfreak/names.ts)
const nameTyped = ref(false)
const writeCategory = ref(null)     // category byte written with the name: the loaded preset's, Generate's character, or picked
const writing = ref(false)
let keepEdits = false               // loaded set by a write: the grid keeps edits made meanwhile
watch(loaded, l => {
  if (keepEdits) { keepEdits = false; return }
  clearTimeout(autoTimer)             // another slot now: nothing pending goes to it
  writeAgain = false
  matrixUndo = []                     // another preset: its Matrix is not undone into it
  writeMatrix.value = l?.matrix ? l.matrix.map(r => ({ row: r.row, cells: r.cells.map(c => ({ ...c })) })) : null
  writeSel.value = l?.selectors ? { ...l.selectors } : null
  writeAssign.value = l?.assigns ? { ...l.assigns } : null
  writeSample.value = null
  writeName.value = cleanName(l?.name ?? '')
  writeCategory.value = l?.category ?? null
  nameTyped.value = false
})
const matrixChanged = (r, c) => {
  const o = loaded.value?.matrix?.find(x => x.row === r.row)?.cells.find(x => x.col === c.col)
  return o && o.amount !== c.amount
}
function setCell(c, v) {
  const n = Math.round(Number(v))
  c.amount = Number.isFinite(n) ? Math.max(-100, Math.min(100, n)) : c.amount
}

/** From the Panel view's LEDs: a selector's index. */
function setSelector(key, index) { if (writeSel.value) writeSel.value = { ...writeSel.value, [key]: index } }
/** Matrix Assign 1–3: a destination (code), written with Write / Auto. */
function setAssign(key, code) { if (writeAssign.value) writeAssign.value = { ...writeAssign.value, [key]: Number(code) } }
const assignGroups = computed(() => {
  const g = new Map()
  for (const d of loaded.value?.assignDests ?? []) { if (!g.has(d.group)) g.set(d.group, []); g.get(d.group).push(d) }
  return [...g].map(([group, dests]) => ({ group, dests }))
})
/** A destination's name (a code not offered: shown as found in the preset). */
const assignName = code => loaded.value?.assignDests?.find(d => d.code === code)?.label ?? (code == null ? '—' : `0x${(code & 0xffff).toString(16).padStart(4, '0')}`)
const assignKnown = code => !!loaded.value?.assignDests?.some(d => d.code === code)
/** For the Panel view's Matrix headers: Assign 1–3 → { name, changed }. */
const assignInfo = computed(() => ASSIGN_KEYS.map(k => ({ name: assignName(writeAssign.value?.[k] ?? loaded.value?.assigns?.[k]), changed: !!writeAssign.value && writeAssign.value[k] !== loaded.value?.assigns?.[k] })))
/** The knobs moved since the preset was read / written (those the preset has a place for). */
const changedKnobs = () => WRITABLE_PARAMS.filter(p => !fromDump.value.has(p.id)).map(p => p.id)
/** Matrix cells + LEDs changed (written ~0.3 s after, with Auto). */
const panelEdits = computed(() => {
  const l = loaded.value
  if (!l) return 0
  let n = 0
  for (const r of writeMatrix.value ?? []) for (const c of r.cells) if (l.matrix?.find(x => x.row === r.row)?.cells.find(x => x.col === c.col)?.amount !== c.amount) n++
  for (const [k, v] of Object.entries(writeSel.value ?? {})) if (l.selectors?.[k] !== v) n++
  for (const [k, v] of Object.entries(writeAssign.value ?? {})) if (l.assigns?.[k] !== v) n++
  if (writeCategory.value != null && writeCategory.value !== l.category) n++
  if (sampleToWrite.value && sampleToWrite.value.hash !== l.sample?.hash) n++
  return n
})
/** Everything Write would change: Matrix, LEDs, knobs. */
const editsCount = computed(() => (loaded.value ? panelEdits.value + changedKnobs().length : 0))

/** From the Panel view's matrix: destination row, source column, amount. */
function setMatrixCell(row, col, amount) {
  const c = writeMatrix.value?.find(r => r.row === row)?.cells.find(x => x.col === col)
  if (c) c.amount = amount
}

// The rows last written to a slot (exactly what it holds): Auto writes build on them, no read.
let written = null                  // { slot, rows }
const confirmedSlots = new Set()    // slots the user agreed to overwrite, or written from Init (this session)
/** The app's question before overwriting a slot not named Init: { slot, previous, name, auto, resolve } */
const overwriteAsk = ref(null)
function askOverwrite(slot, previous, name, auto) {
  return new Promise(resolve => { overwriteAsk.value = { slot, previous, name, auto, resolve } })
}
function answerOverwrite(yes) {
  const a = overwriteAsk.value
  if (!a) return
  overwriteAsk.value = null
  if (yes) confirmedSlots.add(a.slot)
  a.resolve(yes)
}

/** Auto on / another current slot: nothing asked here (nothing to write yet). A slot not named Init
 *  asks at Auto's first write (the write's guard): Editor → MicroFreak, and only once there is a change. */
function armAuto() {
  const slot = writeSlot.value
  if (slot === null) return
  // a preset of the bank: Auto stays on but writes nothing here (paused until a free slot is current)
  if (!isWritableSlot(slot)) trace(`Auto paused: slot ${slot} is a preset of the bank (writable: ${writableText.value}). Auto's (i) › New preset copies it to a free slot.`)
}
const LS_AUTO = 'SYCORE_MF_EDITOR_AUTO_WRITE'
const autoInfo = ref(false)          // Auto's (i): what Auto does, in a modal
const autoWrite = ref((() => { try { return localStorage.getItem(userKey(LS_AUTO)) === '1' } catch { return false } })())
watch(autoWrite, v => { try { localStorage.setItem(userKey(LS_AUTO), v ? '1' : '0') } catch {} ; if (v) armAuto() })
watch(writeSlot, () => { if (autoWrite.value) armAuto() })
let autoTimer = 0
let writeAgain = false              // a change came while writing: write once more after
// While a Matrix cell is dragged, no write: the redraw on every mouse move delays each of the ~150
// acknowledged messages by a frame (2.7 s instead of 0.27). Written on release.
let cellDragging = false
function scheduleAuto(ms) {
  if (!autoWrite.value || !panelEdits.value || cellDragging || !canWriteHere.value || backupBusy.value || audioBusy.value || auditioning.value) return
  clearTimeout(autoTimer)
  autoTimer = setTimeout(() => writeToSlot({ auto: true }), ms)
}
watch([writeMatrix, writeSel, writeAssign, writeCategory], () => scheduleAuto(300), { deep: true })
// knobs: heard as CC, never written by Auto — they stay amber (changed) until Save / Write stores them, as on the unit
function onCellDrag(on) {
  cellDragging = on
  if (on) clearTimeout(autoTimer)
  else scheduleAuto(30)
}

/**
 * The loaded preset with its edited Matrix / LEDs, written to the slot. Manual: confirm a
 * non-Init slot, read back and compare. Auto (each change): no question once the slot is agreed,
 * no read-back (every row is acknowledged), the previous write's rows as the base.
 */
// ── Init template ──
// The Init slots hold no data: the unit makes the Init sound itself. A new preset needs a base,
// so the first slot named Init that holds real data (the Init sound saved on the unit once) is
// kept as the template and used for every empty slot.
const LS_INIT_TPL = 'SYCORE_MF_INIT_TEMPLATE'
/** The Init template captured from this unit (wins), else the one shipped with SY.CORE (lib/microfreak/init-template.ts). */
function capturedTemplate() {
  try { const r = JSON.parse(localStorage.getItem(userKey(LS_INIT_TPL)) ?? 'null'); return Array.isArray(r) && r.length === CHUNKS_FULL ? r : null } catch { return null }
}
function initTemplate() { return capturedTemplate() ?? BUNDLED_INIT_TEMPLATE }
function keepInitTemplate(rows) {
  if (capturedTemplate()) return
  try { localStorage.setItem(userKey(LS_INIT_TPL), JSON.stringify(rows)); trace('Init template captured from the synth: new presets start from it.') } catch {}
}
const emptySlotMessage = n =>
  `Slot ${n} is empty on the MicroFreak (the unit makes the Init sound itself, no data to start from). Once only: on the unit select slot ${n}, press Save and store it in the same slot with the name Init — then try again: SY.CORE keeps it as the Init template.`

// ── The written preset in the bank lists (Multi Sound, Virtual Device) ──
// The MicroFreak's bank lists (Scan synth / .mfprojz, on every MicroFreak registration) get the
// slot written: its entry replaced (same slot), else added in slot order. Multi Sound and the
// Virtual Device browse that list.
const MF_BANK_SOURCES = ['mfprojz', undefined]
function addToBankLists(slot, name, category, osc) {
  const regs = midiStore.routingConfig?.registrations ?? {}
  const names = new Set([
    ...Object.values(regs).filter(r => r?.pcTemplate === 'mfprojz').map(r => r.name),
    ...pcSources.value.map(s => s.name).filter(n => regs[n]),
  ])
  const entry = bankEntry(slot, name, category, osc)
  let banks = 0
  for (const dev of names) {
    for (const b of userBanksStore.getBanksForDevice(dev)) {
      if (!MF_BANK_SOURCES.includes(b.source) || !b.presets?.every(p => Number.isInteger(p?.program) && p.program <= PRESET_SLOTS)) continue
      const prev = b.presets.find(p => p.program === slot)
      if (prev && prev.name === entry.name && prev.category === entry.category && prev.osc === entry.osc) continue
      b.presets = bankWithPreset(b.presets, entry)
      banks++
    }
  }
  if (banks) status.value += ` Added to ${banks} bank list${banks > 1 ? 's' : ''} (Multi Sound).`
}

let diagBase = null                 // the base of the last write: described when it fails
/** What a preset's data looks like: rows, sections, the parser's error, the first unpacked bytes. */
function describeBase(d) {
  const b = unpack7(d.rows)
  const p = parsePresetStream(b)
  const head = b.slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(' ')
  return `base: preset ${d.preset}${d.cached ? ' (last written)' : ' (read)'}, ${d.rows.length} rows, sections ${p.sections.map(x => x.name).join(',') || 'none'}${p.error ? `, parse error: ${p.error}` : ''}, head ${head}`
}

/** target: only Sound Design's Copy, to the Init slot it just found; else the current slot. */
// ── Sequence from SY.CORE: a Sequencer lane's current bank written as the MicroFreak's Seq A / B ──
const seqLane = ref('main')
const seqTarget = ref('A')
const seqCutoff = ref(false)          // P1 (0..127) recorded on mod lane 1 as Cutoff
const seqExport = computed(() => {
  const st = useSeqLaneStore(seqLane.value)
  const bank = st.activeBank
  if (!bank) return null
  const r = stepsFromSequencer(bank.steps, bank.numSteps, { p1ToCutoff: seqCutoff.value })
  const time = useSequencerEngine(seqLane.value).tempoMultiplier.value?.label ?? '1/16'
  const p1 = seqCutoff.value ? bank.steps.slice(0, r.length).map(x => x?.param1Value).filter(v => typeof v === 'number') : []
  const p1Range = p1.length ? [Math.min(...p1), Math.max(...p1)] : null
  return { ...r, id: seqTarget.value, bank: BANK_NAMES[st.activeBankIndex], time, div: syncDivIndex(time), p1Range, notes: r.steps.filter(x => x.notes.length && x.gate !== 'rest').length }
})
function writeSequenceToSlot() {
  const seq = seqExport.value
  if (!seq) return
  if (!seq.notes) { trace(`Sequence: bank ${seq.bank} of ${SEQ_LANE_CFG[seqLane.value].label} has no active step.`); return }
  writeToSlot({ seq })
}

async function writeToSlot(opts = {}) {
  // a Write asked (a button, the Sequence's Write) while another write runs (Auto): it waits its turn, never dropped
  if (!opts.auto && writing.value) {
    trace('Write: waiting for the write in progress…')
    for (let k = 0; k < 100 && writing.value; k++) await new Promise(r => setTimeout(r, 100))
    if (writing.value) { trace('Write: the synth is still busy — nothing written, try again.'); return }
  }
  return withScanPaused(() => writeToSlotNow(opts))
}
async function writeToSlotNow({ auto = false, source = null, target = null, seq = null } = {}) {
  diagBase = null
  // source: another preset as the base (Sound Design without a preset loaded): every knob written
  const src = source ? { preset: source, category: null } : loaded.value
  if (!device.value || !src?.preset || (!source && (!src.matrix || !writeMatrix.value))) {
    // said, but for Auto (it tries again on the next change): a Write that does nothing silently looks done
    if (!auto) trace(`Write: nothing written — ${!device.value ? 'no MicroFreak' : !src?.preset ? 'no preset loaded' : 'the preset is not read yet (Read it first)'}.`)
    return
  }
  if (auto && !panelEdits.value) return            // nothing Auto writes (the knobs are Save's)
  if (writing.value) { if (auto) writeAgain = true; return }
  if (reading.value || finding.value) { if (auto) { clearTimeout(autoTimer); autoTimer = setTimeout(() => writeToSlot({ auto: true }), 300) } else trace('Busy with the synth: try again.'); return }
  const slot = target ?? writeSlot.value
  if (slot === null) return
  if (!isWritableSlot(slot)) { trace(`Write: slot ${slot} is a preset of the bank — writable: ${writableText.value}. To keep your changes: New preset › Copy of the current one (to the first Init slot).`); return }
  const name = cleanName(writeName.value)
  if (!name) { trace('Write: the name is empty.'); return }
  writing.value = true
  let reader = null
  let done = null
  const t0 = performance.now()
  try {
    const out = await microFreakOutput(device.value)
    if (!out) { trace(`Output "${device.value}" not found.`); return }
    const inputs = midiService.getInputs().map(p => p.name)
    const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
    reader = createMicroFreakReader(out, { inputName, log: l => trace(l) })
    let base = written && written.slot === src.preset ? written.rows : null
    let category = src.category ?? 0
    if (!base) {
      trace(`Write: reading preset ${src.preset} whole…`)
      const p = await reader.readPreset(src.preset - 1, CHUNKS_FULL, false, 0)
      if (!p || p.rows.length !== CHUNKS_FULL) { trace(`Write: preset ${src.preset} could not be read whole (${p?.rows.length ?? 0}/${CHUNKS_FULL}) — nothing written.`); return }
      if (isEmptyDump(p.rows)) {
        const t = initTemplate()
        if (!t) { trace(emptySlotMessage(src.preset)); return }
        p.rows = t
      } else if (/^init$/i.test((p.name ?? '').trim())) keepInitTemplate(p.rows)
      base = p.rows
      category = p.category ?? category
    }
    diagBase = { preset: src.preset, cached: !!(written && written.slot === src.preset), rows: base }
    const tRead = performance.now() - t0
    // Auto: the Matrix / LEDs only (to hear them), the knobs as stored — they stay amber, sent again as CC after the reload
    const knobs = source ? WRITABLE_PARAMS.map(p => p.id) : auto ? [] : changedKnobs()
    const knobValues = { ...values.value }
    let rows = rowsWithValues(base, knobValues, knobs)
    if (!source) rows = rowsWithSelectors(rowsWithMatrix(rows, writeMatrix.value.map(r => ({ row: r.row, cells: r.cells.map(c => ({ ...c })) }))), { ...(writeSel.value ?? {}) })
    if (!source && writeAssign.value) rows = rowsWithAssigns(rows, { ...writeAssign.value })
    // the sample Generate picked — only while the oscillator is still a sample engine (an Undo may have changed it)
    if (!source && sampleToWrite.value) rows = rowsWithSample(rows, sampleToWrite.value.slot, sampleToWrite.value.hash)
    if (seq) {
      // the Seq on, its length: in the panel's LEDs too (a later Write / Auto keeps them)
      if (writeSel.value) {
        const next = { ...writeSel.value }
        if (next.seqOn != null) next.seqOn = 1
        if (next.seqLength != null) next.seqLength = lengthIndex(seq.length)
        if (next.arpSync != null && seq.div != null) next.arpSync = 1
        writeSel.value = next
        rows = rowsWithSelectors(rows, next)
      }
      rows = rowsWithSequence(rows, seq.id, seq.steps, { length: seq.length, lanes: seq.lanes, div: seq.div })
      const timeText = seq.div != null ? `, Sync ${seq.time} (follows the MIDI Clock it gets)` : `, Time ${seq.time} has no Sync division on the MicroFreak: its Rate left as it is`
      trace(`Sequence: ${seq.label ?? `${SEQ_LANE_CFG[seqLane.value].label} bank ${seq.bank}`} → Seq ${seq.id}, ${seq.length} steps${timeText}${seq.lanes[0] != null ? ', P1 → Cutoff' : ''}.`)
    }
    if (writeCategory.value != null) category = writeCategory.value
    const preset = { name, category, rows }
    const verify = !auto
    let r = await reader.writePreset(slot - 1, preset, { overwrite: confirmedSlots.has(slot), verify, layout: mfSlotLayout.value, mine: mySlotList.value })
    // one of My presets, still with the name SY.CORE wrote there: ours, no question
    if (!r.ok && r.stage === 'guard' && r.previous != null && mySlots.value[slot] != null && cleanName(r.previous) === cleanName(mySlots.value[slot])) {
      confirmedSlots.add(slot)
      r = await reader.writePreset(slot - 1, preset, { overwrite: true, verify, layout: mfSlotLayout.value, mine: mySlotList.value })
    }
    if (!r.ok && r.stage === 'guard' && r.previous != null) {
      if (auto) {
        // never a question in the middle of an edit: Auto stops, the question comes up, Auto again if yes
        autoWrite.value = false
        trace(`Auto stopped: slot ${slot} holds "${r.previous}".`)
        if (await askOverwrite(slot, r.previous, name, true)) { autoWrite.value = true; setTimeout(() => writeToSlot({ auto: true }), 0) }
        return
      }
      if (!(await askOverwrite(slot, r.previous, name, false))) { trace('Write cancelled — nothing written.'); return }
      r = await reader.writePreset(slot - 1, preset, { overwrite: true, verify, layout: mfSlotLayout.value, mine: mySlotList.value })
    }
    if (!r.ok) { trace(`Write ${r.stage === 'guard' ? 'refused' : 'FAILED'}: ${r.error}`); written = null; if (auto) autoWrite.value = false; return }
    confirmedSlots.add(slot)                                    // now ours: rewrite it without asking
    written = { slot, rows }
    done = { slot, name, category, rows, knobs, knobValues }
    rememberMySlot(slot, name)                // one of the user's presets (My presets › Export)
    const ms = Math.round(performance.now() - t0)
    // with a sequence: what the slot's Seq holds now (the rows written, read back identical when verified) — on the
    // same line (the status shows the last one only)
    const sum = seq ? sequencesSummary(rows)?.[seq.id] : null
    const seqText = !seq ? '' : sum ? ` Seq ${seq.id}: ${sum.notes} step${sum.notes === 1 ? '' : 's'} with a note${sum.selected ? ', selected' : ''}.` : ` Seq ${seq.id}: not found in the rows written.`
    trace(`${auto ? 'Auto-written' : 'Written'} "${name}" to slot ${slot}${verify ? ' and verified (read back identical)' : ''} — ${ms} ms${tRead > 5 ? ` (read of preset ${src.preset} ${Math.round(tRead)} ms + write ${ms - Math.round(tRead)} ms)` : ' (no read)'}.${seqText}`)
  } catch (e) {
    trace(`Write failed: ${e?.message ?? e}${diagBase ? ` — ${describeBase(diagBase)}` : ''}`)
    if (diagBase) { window.SY_MF_LAST_BASE = diagBase; console.warn('[MF Editor] base of the failed write (window.SY_MF_LAST_BASE):', describeBase(diagBase), diagBase) }
  } finally {
    reader?.dispose()
    writing.value = false
  }
  if (done) {
    // the synth plays the written slot; the knobs moved here (CC, not in the preset) sent again over it
    // the knobs written are now as stored (unless moved again meanwhile)
    const fd = new Set(fromDump.value)
    for (const id of done.knobs) if (values.value[id] === done.knobValues[id]) fd.add(id)
    fromDump.value = fd
    goToPreset(done.slot, done.name)
    await new Promise(r => setTimeout(r, 120))
    // over the reloaded slot: what it doesn't hold (Filter amt, knobs moved during the write) as CC
    const ch = channel.value
    send(ED_PARAMS.filter(p => !fromDump.value.has(p.id)).map(p => [0xb0 | ch, p.cc, values.value[p.id]]))
    const dump = decodeRows(done.rows)
    addToBankLists(done.slot, done.name, done.category, findParam(dump, 'VCO', 'Type')?.index ?? null)
    keepEdits = !source
    designSlot.value = mode.value === 'design' ? done.slot : designSlot.value
    loaded.value = { preset: done.slot, name: done.name, category: done.category, info: synthOnlyInfo(dump), matrix: modMatrix(dump), selectors: selectorIndices(dump), assigns: assignCodes(dump), assignDests: assignDestinations(dump), sample: presetSample(dump) }
    loaded.value.seqs = sequencesSummary(done.rows)
    loaded.value.presetSeqs = presetSeqsForDraft(done.rows)
    presetNo.value = done.slot
  }
  if (writeAgain) { writeAgain = false; if (autoWrite.value && panelEdits.value) writeToSlot({ auto: true }) }
}

// ── Generator ──────────────────────────────────────────────────────────────
const character = ref('Pad')
const amount = ref(0.2)
// What Generate does to the Mod Matrix (no CC: heard once written — Write, Auto, Sound Design):
//  'keep'     — the previous sound's Matrix stays
//  'clean'    — every amount to 0
//  'generate' — a Matrix for the character (lib/microfreak/editor.ts randomMatrix), Assign
//               destinations for the Assign rows it uses; Mutate moves it too
const LS_GEN_MATRIX = 'SYCORE_MF_EDITOR_GEN_MATRIX'
const LS_GEN_CLEAN = 'SYCORE_MF_EDITOR_GEN_CLEAN_MATRIX'   // before: the "clean Matrix" checkbox
const genMatrix = ref((() => {
  try {
    const v = localStorage.getItem(userKey(LS_GEN_MATRIX))
    if (v === 'keep' || v === 'clean' || v === 'generate') return v
    return localStorage.getItem(userKey(LS_GEN_CLEAN)) === '1' ? 'clean' : 'generate'
  } catch { return 'generate' }
})())
watch(genMatrix, v => { try { localStorage.setItem(userKey(LS_GEN_MATRIX), v) } catch {} })
// Undo of a Generate / Mutate that changed the Matrix: { at: history length after it, matrix, assigns }
let matrixUndo = []
const cloneMatrix = m => m.map(r => ({ row: r.row, cells: r.cells.map(c => ({ ...c })) }))
function rememberMatrix(before) { matrixUndo = [...matrixUndo.slice(-49), { at: history.value.length, ...before }] }

// Generate with the unit's samples: 'osc' — the oscillators (as before); 'auto' — a sample of the character's kind;
// a kind (Vocal, Pad…) — a sample of that kind (lib/microfreak/sample-gen.ts). The list: Samples › Read the list.
const LS_GEN_SOURCE = 'SYCORE_MF_EDITOR_GEN_SOURCE'
const genSource = ref((() => { try { return localStorage.getItem(userKey(LS_GEN_SOURCE)) || 'osc' } catch { return 'osc' } })())
watch(genSource, v => { try { localStorage.setItem(userKey(LS_GEN_SOURCE), v) } catch {} })
function unitSampleList() { try { return JSON.parse(localStorage.getItem(userKey('SYCORE_MF_AUDIO_LIST')) || 'null')?.samples ?? null } catch { return null } }
function unitEngineKnobs() { try { return engineKnobs(parseAudioScan(localStorage.getItem(userKey('SYCORE_MF_AUDIO_SCAN')))?.uses ?? []) } catch { return {} } }
/** The sample part of a Generate: engine, its knobs, a sample — on values `v`; null (and said) when none fits. */
function sampledSound(v) {
  const list = unitSampleList()
  if (!list?.some(h => h.hash != null)) { trace('Generate with samples: read the list first (Samples › Read the list).'); return null }
  const kind = genSource.value === 'auto' ? KIND_FOR_CHARACTER[character.value] : genSource.value
  const smp = pickSample(list, kind) ?? (genSource.value === 'auto' ? pickSample(list, null) : null)
  if (!smp) { trace(`Generate: no ${kind} sample on the MicroFreak.`); return null }
  const e = pickEngine(character.value, unitEngineKnobs())
  return { values: { ...v, type: typeToCc(e.osc), wave: e.knobs[0], timbre: e.knobs[1], shape: e.knobs[2] }, smp, osc: e.osc }
}
function generate() {
  const before = writeMatrix.value ? { matrix: cloneMatrix(writeMatrix.value), assigns: writeAssign.value ? { ...writeAssign.value } : null, sel: writeSel.value ? { ...writeSel.value } : null } : null
  let next = randomSound(character.value, values.value)
  const sampled = genSource.value !== 'osc' ? sampledSound(next) : null
  if (sampled) next = sampled.values
  apply(next, `New ${character.value}`)
  writeSample.value = sampled ? { slot: sampled.smp.slot, hash: sampled.smp.hash, name: sampled.smp.name } : null
  if (sampled) status.value += ` ${oscTypeName(sampled.osc)}: sample ${sampled.smp.slot} "${sampled.smp.name}" — heard once written (${autoWrite.value ? 'Auto writes it' : 'Write'}).`
  // the category it is written with: the character's (Free: left as it is)
  const cat = categoryForCharacter(character.value)
  if (cat != null) writeCategory.value = cat
  // a name that fits it ("Velvet Pad", "Sub Rumble"…), unless you typed one
  if (!nameTyped.value) writeName.value = presetName(character.value)
  // the LEDs (Cycling Env mode, LFO shape, filter type), Paraphonic and Preset volume of the character —
  // only those the loaded preset holds; written with the preset (Write / Auto / Sound Design)
  if (writeSel.value) {
    const next = { ...writeSel.value }
    for (const [k, i] of Object.entries(randomSelectors(character.value))) if (next[k] != null) next[k] = i
    writeSel.value = next
  }
  // one Undo step brings back the Matrix, Assign destinations and LEDs as they were
  if (before) rememberMatrix(before)
  if (genMatrix.value === 'clean') { if (cleanMatrix(true)) status.value += ' Matrix cleaned.'; return }
  if (genMatrix.value !== 'generate') return
  if (!writeMatrix.value) { status.value += ' Matrix: load a preset (or New preset) — it is written with the preset.'; return }
  const g = randomMatrix(character.value, writeMatrix.value)
  writeMatrix.value = g.matrix
  const named = []
  if (writeAssign.value) {
    const next = { ...writeAssign.value }
    g.assigns.forEach((label, i) => {
      const d = label && loaded.value?.assignDests?.find(x => x.label === label)
      if (d) { next[ASSIGN_KEYS[i]] = d.code; named.push(`A${i + 1} → ${d.label}`) }
    })
    writeAssign.value = next
  }
  const on = g.matrix.flatMap(r => r.cells.filter(c => c.amount)).length
  status.value += ` Matrix: ${on} cell${on === 1 ? '' : 's'}${named.length ? ` (${named.join(', ')})` : ''} — ${autoWrite.value && canWriteHere.value ? 'Auto writes it' : 'heard once written (Write)'}.`
}

/** Clean Matrix: every amount to 0 (written with Write, or Auto). False: nothing to clean / no preset loaded. */
function cleanMatrix(quiet = false) {
  if (!writeMatrix.value) { if (!quiet) trace('Clean Matrix: load a preset first (the Matrix has no CC: it is written with the preset).'); return false }
  let n = 0
  for (const r of writeMatrix.value) for (const c of r.cells) if (c.amount) { c.amount = 0; n++ }
  if (!quiet) trace(n ? `Matrix cleaned (${n} amounts to 0) — ${autoWrite.value ? 'Auto writes it' : 'Write stores it'}.` : 'The Matrix is already clean.')
  return n > 0
}
function doMutate() {
  const before = writeMatrix.value ? { matrix: cloneMatrix(writeMatrix.value), assigns: writeAssign.value ? { ...writeAssign.value } : null } : null
  // a sample engine: Wave / Timbre / Shape (Start / Length / Loop…) kept — some values are silent
  const lock = audioKindOf(ccToType(values.value.type)) === 'sample' ? new Set([...locked.value, 'type', 'wave', 'timbre', 'shape']) : locked.value
  apply(mutate(values.value, amount.value, Math.random, lock), `Mutate ${Math.round(amount.value * 100)}%`)
  // Matrix: generate — it moves with the knobs
  if (genMatrix.value === 'generate' && writeMatrix.value) {
    writeMatrix.value = mutateMatrix(writeMatrix.value, amount.value)
    rememberMatrix(before)
    status.value += ' Matrix moved too.'
  }
}

// ── Snapshots (SY.CORE) ────────────────────────────────────────────────────
const LS_SNAPS = 'SYCORE_MF_EDITOR_SNAPSHOTS'
const snapshots = ref((() => { try { return JSON.parse(localStorage.getItem(userKey(LS_SNAPS))) ?? [] } catch { return [] } })())
watch(snapshots, s => { try { localStorage.setItem(userKey(LS_SNAPS), JSON.stringify(s)) } catch {} }, { deep: true })
function saveSnapshot() {
  const n = snapshots.value.length + 1
  const name = loaded.value && history.value.length === 0 ? loaded.value.name : `${character.value} ${n}`
  snapshots.value = [{ id: `${Date.now()}`, name, values: { ...values.value }, at: new Date().toISOString() }, ...snapshots.value]
  status.value = `Saved "${name}" in SY.CORE — on the synth, store it with Save.`
}
function recall(s) { apply({ ...defaultValues(), ...s.values }, `Recall "${s.name}"`) }
function removeSnapshot(id) { snapshots.value = snapshots.value.filter(s => s.id !== id) }
function renameSnapshot(s, name) { s.name = name.trim() || s.name }

// ── Menu (Write to slot, On the synth, Snapshots): one dropdown open at a time ──
const menu = ref(null)               // 'write' | 'synth' | 'snaps' | null
// My presets (export / restore, MicroFreakBackupDialog): the background bank read and Auto wait meanwhile
const backupOpen = ref(false)
const backupBusy = ref(false)
watch(backupOpen, open => { if (open) bgScan.pause(); else if (!mfSlotLayout.value) bgScan.start() })
// Samples & Wavetables (MicroFreakAudioDialog): reads presets itself — the background read waits; ▶ = a preset that plays
// the slot, middle C; Back = the preset before, with the panel's knobs sent again (an edit not lost on the synth)
const audioOpen = ref(false)
const audioBusy = ref(false)
const audioFrom = ref(null)
watch(audioOpen, open => { if (open) bgScan.pause(); else if (!mfSlotLayout.value) bgScan.start() })
function openAudio() { audioFrom.value = currentSlot.value; auditionHolds = auditionShown = null; audioOpen.value = true }
let auditionOff = null
function audition({ preset, name }) {
  const ch = channel.value, m = auditionMessages(ch)
  if (auditionOff) { clearTimeout(auditionOff.timer); send([auditionOff.msg]) }
  goToPreset(preset, name)
  setTimeout(() => send([m.on]), 120)
  auditionOff = { msg: m.off, timer: setTimeout(() => { send([m.off]); auditionOff = null }, 120 + AUDITION_MS) }
  trace(`Playing preset ${preset} "${name}" (Samples & Wavetables).`)
}
function auditionBack(preset) {
  if (!preset) return
  goToPreset(preset, loaded.value?.preset === preset ? loaded.value.name ?? '' : '')
  // the editor shows the test preset (after a sample ▶): it reads N again; else the panel's knobs go back to the synth
  if (loaded.value?.preset !== preset) { loadFromSynth(preset); trace(`Back to preset ${preset}.`); return }
  setTimeout(sendAll, 120)
  trace(`Back to preset ${preset}, the panel's knobs sent again.`)
}
// Any sample heard on the synth: a test preset (Init sound, oscillator Sample, that sample) written to one Init slot
// kept for it — asked once (auditionAsk), remembered; only that slot is ever written (lib/microfreak/audio-slots.ts)
const LS_AUDITION_SLOT = 'SYCORE_MF_AUDITION_SLOT'
const auditionSlot = ref((() => { try { return Number(localStorage.getItem(userKey(LS_AUDITION_SLOT))) || null } catch { return null } })())
watch(auditionSlot, n => { try { n ? localStorage.setItem(userKey(LS_AUDITION_SLOT), String(n)) : localStorage.removeItem(userKey(LS_AUDITION_SLOT)) } catch {} })
const auditionAsk = ref(null)        // { slot, sample, name }: the slot proposed, the sample to play then
const auditioning = ref(false)
let auditionHolds = null             // the sample the audition slot holds now (no write to hear it again)
let auditionShown = null             // the sample the editor shows from the audition slot
const auditionKey = (sample, hash) => `${sample}|${hash}`
const hex4 = (h) => `0x${(h & 0xffff).toString(16).padStart(4, '0')}`
async function auditionSample({ slot: sample, name, hash }) {
  if (hash == null) { trace('Read the list first (Samples › Read the list): a sample is named by its checksum, read with the list.'); return }
  if (auditioning.value || reading.value || writing.value || finding.value) { trace('Busy with the synth: try again.'); return }
  if (!auditionSlot.value) {
    finding.value = true
    let slot = null
    try { slot = await findInitSlot() } finally { finding.value = false }
    if (slot) auditionAsk.value = { slot, sample, name, hash }
    return
  }
  await auditionWrite(auditionSlot.value, sample, name, hash)
}
function auditionConfirm() {
  const a = auditionAsk.value
  auditionAsk.value = null
  if (!a) return
  auditionSlot.value = a.slot
  auditionWrite(a.slot, a.sample, a.name, a.hash)
}
// what the last sample ▶ did, step by step, and what the unit holds in the slot after it (read back): the modal
const auditionInfo = ref(null)       // { sample, name, slot, from, steps: [{ ok, text }], back: { osc, smp, raw } | null, done }
const infoStep = (ok, text) => { if (auditionInfo.value) auditionInfo.value = { ...auditionInfo.value, steps: [...auditionInfo.value.steps, { ok, text }] } }
async function auditionWrite(target, sample, name, hash) {
  const template = initTemplate()
  if (!template) { trace('No Init template: read an Init slot once (New preset › Init), then try again.'); return }
  auditioning.value = true
  auditionInfo.value = { sample, name, hash, slot: target, from: audioFrom.value, steps: [], back: null, done: false }
  try {
    const ok = await withScanPaused(async () => {
      const out = await microFreakOutput(device.value)
      if (!out) { trace(`Output "${device.value}" not found.`); infoStep(false, `Output "${device.value}" not found.`); return false }
      const inputs = midiService.getInputs().map(p => p.name)
      const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
      const reader = createMicroFreakReader(out, { inputName })
      try {
        if (auditionHolds !== auditionKey(sample, hash)) {
          const prev = await reader.readName(target - 1)
          if (prev === undefined) { trace('No reply from the MicroFreak.'); infoStep(false, 'No reply from the MicroFreak.'); return false }
          // the slot must still be ours (the test preset) or Init: anything else, it is never overwritten
          if (!/^init$/i.test((prev ?? '').trim()) && (prev ?? '').trim() !== AUDITION_NAME) {
            auditionSlot.value = null
            trace(`Slot ${target} now holds "${prev}": not used for auditions any more. ▶ again picks another Init slot (asked first).`)
            infoStep(false, `Slot ${target} holds "${prev}": left alone. ▶ again picks another Init slot.`)
            return false
          }
          infoStep(true, `Slot ${target} checked: "${prev}".`)
          trace(`Sample ${sample} "${name}" → test preset on slot ${target}…`)
          const r = await reader.writePreset(target - 1, { name: AUDITION_NAME, category: AUDITION_CATEGORY, rows: auditionRows(template, sample, hash) },
            { overwrite: true, verify: false, mark: false, layout: mfSlotLayout.value, mine: [...mySlotList.value, target] })
          if (!r.ok) { trace(`Audition slot ${target}: ${r.error}`); infoStep(false, `Write: ${r.error}`); return false }
          infoStep(true, `Written: oscillator Sample, sample ${sample} (SmpIdx ${smpValue(sample)}, checksum ${hex4(hash)}).`)
          auditionHolds = auditionKey(sample, hash)
        } else infoStep(true, `Slot ${target} already holds sample ${sample}: not written again.`)
        // what the unit stored: read back
        const back = await reader.readPreset(target - 1, CHUNKS_HASH)
        if (!back?.rows?.length) { infoStep(false, 'Read-back: no reply.'); return true }
        const u = audioUseFromRows(target, back.name ?? '', back.rows)
        const h = findParam(decodeRows(back.rows), 'Gen', 'SmpHash')
        const bh = h ? smpHash(h.value) : null
        auditionInfo.value = { ...auditionInfo.value, back: { osc: u.osc, smp: u.smp, raw: u.raw ?? null, hash: bh, name: back.name } }
        const match = u.osc === SAMPLE_OSC_TYPE && u.smp === sample && bh === (hash & 0xffff)
        infoStep(match, `Read back: "${back.name}", oscillator ${oscTypeName(u.osc)}, ${u.smp === null ? 'no sample' : `sample ${u.smp} (SmpIdx ${u.raw})`}, checksum ${bh === null ? '—' : hex4(bh)}${match ? '' : ' — not what was written'}.`)
        return true
      } finally { reader.dispose() }
    })
    if (!ok) { auditionHolds = null; return }
    addToBankLists(target, AUDITION_NAME, AUDITION_CATEGORY, SAMPLE_OSC_TYPE)
    // the unit keeps playing the old copy of a slot written while selected: another slot first (no PC state, no
    // panel follow), then the test preset — loaded fresh
    const ch = channel.value, hop = (audioFrom.value && audioFrom.value !== target ? audioFrom.value : target > 1 ? target - 1 : target + 1)
    send([[0xb0 | ch, 0, Math.floor((hop - 1) / 128)], [0xc0 | ch, (hop - 1) % 128]])
    await new Promise(r => setTimeout(r, 150))
    infoStep(true, `Program Change ${hop}, then ${target}; middle C for ${AUDITION_MS / 1000} s.`)
    audition({ preset: target, name: `${AUDITION_NAME} · ${name}` })
    // the editor shows the test preset (oscillator Sample, the sample number): what the unit plays — not over unsaved edits
    if (loaded.value?.preset !== target || auditionShown !== auditionKey(sample, hash)) {
      if (editsCount.value > 0) infoStep(true, 'The editor keeps your unsaved changes (the test preset not loaded there).')
      else { auditionShown = auditionKey(sample, hash); setTimeout(() => loadFromSynth(target), 200) }
    }
  } finally { auditioning.value = false; if (auditionInfo.value) auditionInfo.value = { ...auditionInfo.value, done: true } }
}
/** The modal's ▶ again: the note only, on the slot as it is. */
function auditionAgain() {
  const a = auditionInfo.value
  if (a) audition({ preset: a.slot, name: `${AUDITION_NAME} · ${a.name}` })
}
onUnmounted(() => { if (auditionOff) { clearTimeout(auditionOff.timer); send([auditionOff.msg]) } })
function onBackupAdded(list) {
  for (const a of list) addToBankLists(a.slot, a.name, a.category, null)
  trace(`Added from the file: ${list.map(a => `${a.slot} "${a.name}"`).join(', ')}.`)
}
/** A preset of mine deleted (My presets › bin): an Init slot again — in the layout, the bank lists, the editor. */
function onBackupDeleted({ slot, name }) {
  mfSlotLayout.value = layoutWithInit(mfSlotLayout.value, slot)
  confirmedSlots.delete(slot)
  addToBankLists(slot, 'Init', 0, null)
  trace(`Slot ${slot} "${name}" deleted: Init again.${loaded.value?.preset === slot ? ' The editor still shows it: Load from synth to read the Init.' : ''}`)
}
const probeOpen = ref(false)         // the Probe over the panel: reads a slot whole, Seq A / B decoded
// the Probe reads the synth itself: the background bank read waits while it is open
watch(probeOpen, open => { if (open) bgScan.pause(); else if (!mfSlotLayout.value) bgScan.start() })
const menuRoot = ref(null)
const toggleMenu = m => { menu.value = menu.value === m ? null : m }
function closeMenuOutside(e) { if (menu.value && menuRoot.value && !menuRoot.value.contains(e.target)) menu.value = null }
function closeMenuKey(e) { if (e.key === 'Escape') menu.value = null }
onMounted(() => { document.addEventListener('mousedown', closeMenuOutside, true); document.addEventListener('keydown', closeMenuKey) })
onUnmounted(() => { document.removeEventListener('mousedown', closeMenuOutside, true); document.removeEventListener('keydown', closeMenuKey) })

onUnmounted(() => { if (raf) cancelAnimationFrame(raf); clearTimeout(followTimer); clearTimeout(stepTimer); clearTimeout(autoTimer); queued = null; activeReader?.stop() })
onMounted(() => {
  if (uiStore.isMicroFreakEditorOpen) bringToFront()
  // opened on a MicroFreak already playing a preset: load it
  if (pcPreset.value !== null) loadFromSynth(pcPreset.value)
  // the bank never synced: read in the background (bgScan), no Multi Sound to open
  if (!mfSlotLayout.value && device.value) {
    trace('Bank not synced: reading it in the background (the toolbar shows how far) — play meanwhile.')
    bgScan.start(3000)
  }
})
</script>

<template>
  <div
    v-show="!isMinimized"
    :style="panelStyle"
    class="fixed flex flex-col bg-neutral-950 border border-teal-500/30 rounded-xl shadow-2xl overflow-hidden"
    data-mf-editor
    @mousedown.capture="bringToFront"
  >
    <!-- Header -->
    <PanelHeader title="MicroFreak Editor" :icon="SlidersHorizontal" accent="text-teal-300" badge="BETA"
                 @mousedown="onDragStart" @close="uiStore.isMicroFreakEditorOpen = false" @minimize="toggleMinimize" @maximize="maximize">
      <template #actions>
        <select v-model="device" class="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-[10px] font-mono text-teal-300 focus:outline-none">
          <option v-if="!devices.length" value="">No MicroFreak</option>
          <option v-for="d in devices" :key="d" :value="d">{{ d }}</option>
        </select>
        <span class="text-[10px] font-mono text-neutral-500">CH {{ channel + 1 }}</span>
      </template>
    </PanelHeader>

    <!-- Toolbar -->
    <div data-mf-toolbar class="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-neutral-800 shrink-0">
      <div class="flex items-center gap-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1">
        <span class="text-[9px] uppercase tracking-wider text-neutral-500">Slot</span>
        <input v-model.number="presetNo" type="number" min="1" :max="PRESET_SLOTS" @change="typedPreset" @keydown.enter="$event.target.blur()"
          title="The editor's current slot (the preset shown; Write / Auto go here). Change it: the MicroFreak goes there and the editor reads it."
          class="w-10 bg-transparent text-xs font-mono text-teal-300 text-center focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <span v-if="loaded?.name" class="max-w-[110px] truncate text-[10px] text-neutral-400" :title="loaded.name">{{ loaded.name }}</span>
        <button @click="loadFromSynth()" :disabled="reading || !device" class="flex items-center gap-1 text-[10px] font-bold text-teal-300 hover:text-teal-200 disabled:opacity-40" title="Read the stored preset over SysEx and set the controls (nothing is sent)">
          <Loader2 v-if="reading" class="w-3 h-3 animate-spin" /><Download v-else class="w-3 h-3" /> Load from synth
        </button>
        <!-- New preset: on the first Init slot — from Init, a copy of the current one, or Generated -->
        <div class="relative ml-1 pl-2 border-l border-neutral-700" data-mf-new>
          <button @click="designAsk = !designAsk" :disabled="finding || !device" data-mf-new-button
            class="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold disabled:opacity-50"
            :class="mode === 'design' && designSlot ? 'bg-amber-500/90 text-black' : 'bg-neutral-800 text-amber-300 hover:bg-neutral-700'"
            :title="mode === 'design' && designSlot ? `A new preset on slot ${designSlot}: Write (or Auto) stores it there. Another one: click again.` : 'A new preset on the MicroFreak\'s first free (Init) slot: from Init, a copy of the current one, or Generated'">
            <Loader2 v-if="finding" class="w-3 h-3 animate-spin" /><Plus v-else class="w-3 h-3" />New preset<template v-if="mode === 'design' && designSlot"> · {{ designSlot }}</template>
            <ChevronDown class="w-3 h-3 opacity-70" />
          </button>
          <template v-if="designAsk">
            <div class="fixed inset-0 z-40" @mousedown="designAsk = false" />
            <div class="absolute left-2 top-full mt-1 z-50 w-[300px] bg-neutral-900 border border-amber-500/40 rounded-xl shadow-2xl p-1.5 flex flex-col gap-1" data-mf-new-menu>
              <p class="px-2 pt-1 pb-0.5 text-[10px] text-neutral-500 leading-snug">On the first free <span class="text-neutral-300">Init</span> slot; it becomes the current slot (Write / Auto store it there).</p>
              <button @click="startDesign('init')" class="text-left px-2.5 py-1.5 rounded-lg hover:bg-neutral-800" data-mf-new-init>
                <p class="text-[11px] font-bold text-amber-300">From Init</p>
                <p class="text-[10px] text-neutral-400">The Init sound, read into the panel.</p>
              </button>
              <button @click="startDesign('copy')" class="text-left px-2.5 py-1.5 rounded-lg hover:bg-neutral-800" data-mf-new-copy>
                <p class="text-[11px] font-bold text-teal-300">Copy of the current one</p>
                <p class="text-[10px] text-neutral-400"><template v-if="loaded?.matrix">Preset {{ loaded.preset }} · {{ loaded.name }}, with your changes.</template><template v-else>No preset loaded: the panel's knobs over the Init sound.</template></p>
              </button>
              <button @click="startDesign('generate')" class="text-left px-2.5 py-1.5 rounded-lg hover:bg-neutral-800" data-mf-new-generate>
                <p class="text-[11px] font-bold text-sky-300">Generate a {{ character }}</p>
                <p class="text-[10px] text-neutral-400">A new sound by the generator (its character), written there.</p>
              </button>
            </div>
          </template>
        </div>
      </div>
      <button @click="sendAll" :disabled="!device" class="flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] disabled:opacity-40" title="Send every control to the synth">
        <Send class="w-3 h-3" /> Send all
      </button>
      <span class="ml-2 text-[9px] font-black uppercase tracking-[0.3em] text-neutral-500">Generator</span>
      <div class="flex items-center gap-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1">
        <select v-model="character" class="bg-transparent text-[10px] text-neutral-200 focus:outline-none">
          <option v-for="c in CHARACTERS" :key="c" :value="c" class="bg-black">{{ c }}</option>
        </select>
        <select v-model="genSource" data-mf-gen-source class="bg-transparent text-[10px] focus:outline-none" :class="genSource === 'osc' ? 'text-neutral-400' : 'text-sky-300'"
          title="What the sound plays — oscillators; or one of the MicroFreak's samples (Sample / Grains engines): of the character's kind, or of the kind picked. Needs Samples › Read the list. The sample is heard once written">
          <option value="osc" class="bg-black">oscillators</option>
          <option value="auto" class="bg-black">samples</option>
          <option v-for="k in SAMPLE_KINDS" :key="k" :value="k" class="bg-black">samples: {{ k }}</option>
        </select>
        <button @click="generate" class="flex items-center gap-1 text-[10px] font-bold text-amber-300 hover:text-amber-200" title="A new sound of this character">
          <Dices class="w-3 h-3" /> Generate
        </button>
        <label class="flex items-center gap-1 text-[9px] text-neutral-500"
          title="What Generate does to the Mod Matrix — keep: the previous sound's stays; clean: every amount to 0; generate: a Matrix for the character (and Assign destinations), Mutate moves it too. The Matrix has no CC: heard once written (Write, Auto, New preset)">
          Matrix
          <select v-model="genMatrix" class="bg-transparent text-[10px] focus:outline-none" :class="genMatrix === 'keep' ? 'text-neutral-400' : 'text-amber-300'">
            <option value="keep" class="bg-black">keep</option>
            <option value="clean" class="bg-black">clean</option>
            <option value="generate" class="bg-black">generate</option>
          </select>
        </label>
      </div>
      <div class="flex items-center gap-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1">
        <input v-model.number="amount" type="range" min="0.02" max="1" step="0.01" class="w-20 accent-amber-400" />
        <span class="text-[10px] font-mono text-neutral-400 w-8">{{ Math.round(amount * 100) }}%</span>
        <button @click="doMutate" class="flex items-center gap-1 text-[10px] font-bold text-amber-300 hover:text-amber-200" title="Move the current sound by up to this amount (locked controls stay)">
          <Shuffle class="w-3 h-3" /> Mutate
        </button>
      </div>
      <button @click="undo" :disabled="!history.length" class="flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] disabled:opacity-40">
        <Undo2 class="w-3 h-3" /> Undo
      </button>
      <button @click="openMultiSound" :disabled="!device" class="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] disabled:opacity-40"
        :class="mfSlotLayout ? 'bg-neutral-800 hover:bg-neutral-700 text-violet-300' : 'bg-violet-600/80 hover:bg-violet-500 text-black font-bold'" :title="`${bgProgress ? `Reading the bank in the background: slot ${bgProgress.done} of ${bgProgress.total} (it waits while the editor reads or writes). ` : ''}${layoutText} — opens Multi Sound on the MicroFreak (bank list, Scan synth)`">
        <Library class="w-3 h-3" /> {{ mfSlotLayout ? `Bank ${mfSlotLayout.presets}` : bgProgress ? `Bank ${bgProgress.done}/${bgProgress.total}…` : 'Sync bank' }}
      </button>
      <button @click="probeOpen = !probeOpen" class="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px]"
        :class="probeOpen ? 'bg-emerald-600/80 text-black font-bold' : 'bg-neutral-800 hover:bg-neutral-700 text-emerald-300'"
        title="Probe: reads a slot whole over SysEx (read only) — Seq A / B decoded, the dump exported as JSON">
        <ScanSearch class="w-3 h-3" /> Probe
      </button>
      <button @click="autoWrite = !autoWrite" data-mf-auto :disabled="!device" class="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] disabled:opacity-40"
        :class="autoWrite ? 'bg-amber-500/90 text-black font-bold' : 'bg-neutral-800 hover:bg-neutral-700 text-amber-300'"
        title="Auto: hear the Mod Matrix, Assign and LEDs on the MicroFreak as you change them (written into your slot). The knobs are heard as CC and stored only by Save. A preset of the bank is never overwritten.">
        <Zap class="w-3 h-3" /> Auto
      </button>
      <button v-if="autoWrite" data-mf-auto-info @click="autoInfo = true" class="-ml-1 p-1 rounded-full text-amber-300 hover:text-amber-100 hover:bg-amber-500/15"
        :class="canWriteHere ? '' : 'animate-pulse'"
        :title="canWriteHere ? `Auto: what it does — slot ${writeSlot}` : `Auto on a preset of the bank: it is never overwritten — how to keep your changes`">
        <Info class="w-3.5 h-3.5" />
      </button>
      <button @click="backupOpen = true" data-mf-my-presets :disabled="!device || writing || reading" class="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] bg-neutral-800 hover:bg-neutral-700 text-violet-300 disabled:opacity-40"
        title="My presets: export yours to a file (sound and sequences), or add presets from a file on free Init slots — never over the bank. No MIDI Control Center.">
        <Archive class="w-3 h-3" /> My presets
      </button>
      <button @click="openAudio" data-mf-audio-open :disabled="!device || writing || reading" class="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] bg-neutral-800 hover:bg-neutral-700 text-sky-300 disabled:opacity-40"
        title="Samples & Wavetables: the sample and user-wavetable slots your presets play — ▶ hears one on the MicroFreak (beta)">
        <AudioWaveform class="w-3 h-3" /> Samples
      </button>
    <!-- Menu: Write to slot, On the synth, Snapshots — buttons in the toolbar, after My presets (dropdowns over the
         panel): no row of their own, so the panel and the Sequence Generator get its height -->
    <div ref="menuRoot" class="relative flex items-center gap-1.5">
      <div v-for="(m, mi) in [['write', 'Write', 'Write to slot: name, category, Assign, Clean Matrix — and Write'], ['synth', 'Synth', 'On the synth: what the MicroFreak holds'], ['snaps', 'Snapshots', 'Snapshots: sounds kept in SY.CORE']]" :key="m[0]" class="relative">
        <button @click="toggleMenu(m[0])" :data-mf-menu="m[0]" :title="m[2]" class="flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-bold"
          :class="menu === m[0] ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50' : 'bg-neutral-800 hover:bg-neutral-700 text-sky-300'">
          {{ m[1] }}
          <span v-if="m[0] === 'write' && editsCount" class="px-1 rounded bg-amber-500/90 text-black text-[9px] tracking-normal" title="Changes not written yet">{{ editsCount }}</span>
          <span v-if="m[0] === 'snaps' && snapshots.length" class="text-[9px] text-neutral-500 tracking-normal">{{ snapshots.length }}</span>
          <ChevronDown class="w-3 h-3 transition-transform" :class="{ 'rotate-180': menu === m[0] }" />
        </button>
        <div v-if="menu === m[0]" :data-mf-menu-panel="m[0]" :class="mi === 2 ? 'right-0' : 'left-0'" class="absolute top-full mt-1.5 z-30 w-72 bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl p-3">
          <template v-if="m[0] === 'write'">
        <div class="flex items-center mb-1">
          <button v-if="writeMatrix" @click="cleanMatrix()" class="ml-auto flex items-center gap-1 text-[9px] font-bold text-amber-300 hover:text-amber-200" title="Clean Matrix: every amount to 0">
            <Eraser class="w-3 h-3" /> Clean Matrix
          </button>
        </div>
        <p class="text-[9px] mb-1 leading-snug" :class="mfSlotLayout ? 'text-neutral-500' : 'text-violet-300/90'">
          {{ layoutText }}<button v-if="!mfSlotLayout" @click="openMultiSound" class="ml-1 underline hover:text-violet-200">Open Multi Sound</button>
        </p>
        <template v-if="writeMatrix">
          <p class="text-[9px] text-neutral-500 mb-1">Preset {{ loaded.preset }} with the knobs, the panel's Mod Matrix, Assign destinations, LEDs and Arp / Seq settings<template v-if="editsCount"> · <span class="text-amber-300">{{ editsCount }} changed</span></template>. Filter amt has no place in the preset: CC only.</p>
          <div v-if="writeAssign" class="mb-2 flex flex-col gap-0.5">
            <div v-for="(k, i) in ASSIGN_KEYS" :key="k" class="flex items-center gap-1">
              <span class="text-[9px] text-neutral-500 w-12 shrink-0">Assign {{ i + 1 }}</span>
              <select :value="writeAssign[k]" @change="setAssign(k, $event.target.value)"
                :title="`Assign ${i + 1}: the destination of the Matrix's Assign ${i + 1} row (on the unit: hold Assign, move a control). ? = code inferred, not yet seen on the unit`"
                class="flex-1 min-w-0 bg-black border rounded px-1 py-0.5 text-[10px] focus:outline-none custom-scrollbar"
                :class="writeAssign[k] !== loaded.assigns?.[k] ? 'border-amber-500/70 text-amber-300' : 'border-neutral-700 text-teal-300'">
                <option v-if="!assignKnown(writeAssign[k])" :value="writeAssign[k]">{{ assignName(writeAssign[k]) }} (as stored)</option>
                <optgroup v-for="g in assignGroups" :key="g.group" :label="g.group">
                  <option v-for="d in g.dests" :key="d.code" :value="d.code">{{ d.label }}{{ d.checked ? '' : ' ?' }}</option>
                </optgroup>
              </select>
            </div>
          </div>
          <div class="flex items-center gap-1 mb-1">
            <span class="text-[9px] text-neutral-500 w-8">Name</span>
            <input v-model="writeName" @input="nameTyped = true" :maxlength="NAME_MAX" :title="`The preset's name: up to ${NAME_MAX} characters (what the MicroFreak keeps), letters, digits and symbols — no accents`" class="flex-1 min-w-0 bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-neutral-200 focus:outline-none" />
            <span class="text-[8px] font-mono shrink-0" :class="writeName.length >= NAME_MAX ? 'text-amber-400' : 'text-neutral-600'">{{ writeName.length }}/{{ NAME_MAX }}</span>
          </div>
          <div class="flex items-center gap-1 mb-1">
            <span class="text-[9px] text-neutral-500 w-8">Categ.</span>
            <select :value="writeCategory ?? ''" @change="writeCategory = $event.target.value === '' ? null : Number($event.target.value)"
              class="flex-1 min-w-0 bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] focus:outline-none [color-scheme:dark]"
              :class="loaded && writeCategory != null && writeCategory !== loaded.category ? 'text-amber-300' : 'text-neutral-200'"
              title="The category the slot is written with (the synth's Category browsing). Generate sets it from its character (Pluck → Keys, Perc → Percussion, Texture → SFX; Free leaves it); pick another here">
              <option v-if="writeCategory == null" value="">—</option>
              <option v-for="(c, i) in CATEGORIES" :key="c" :value="i">{{ c }}</option>
            </select>
          </div>
          <div class="flex items-center gap-1">
            <span class="text-[9px] text-neutral-500 w-8">Slot</span>
            <span class="w-14 px-1 py-0.5 text-[10px] font-mono" :class="canWriteHere ? 'text-teal-300' : 'text-neutral-500 line-through'"
              :title="canWriteHere ? `The current slot (toolbar): Write / Auto go here` : `Slot ${writeSlot} is a preset of the bank: not written. New preset › Copy of the current one puts it on the first Init slot.`">{{ writeSlot }}</span>
            <button @click="writeToSlot()" :disabled="writing || reading || !device || !canWriteHere"
              class="ml-auto flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-bold disabled:opacity-40"
              :title="canWriteHere ? `Write over SysEx to the current slot ${writeSlot} (a slot not named Init asks first), then read back and compare` : `Slot ${writeSlot} is a preset of the bank (writable: ${writableText}) — New preset › Copy of the current one makes it yours`">
              <Loader2 v-if="writing" class="w-3 h-3 animate-spin" /><Upload v-else class="w-3 h-3" /> Write
            </button>
          </div>
          <div class="mt-2 pt-2 border-t border-neutral-800">
            <p class="text-[9px] font-bold text-neutral-400 uppercase tracking-wider mb-1">Sequence from SY.CORE</p>
            <div class="flex items-center gap-1 mb-1">
              <select v-model="seqLane" class="bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-neutral-200 focus:outline-none" title="The Sequencer lane: its current bank is written">
                <option v-for="l in SEQ_LANES" :key="l" :value="l">{{ SEQ_LANE_CFG[l].label }}</option>
              </select>
              <span class="text-[9px] text-neutral-500">→ Seq</span>
              <button v-for="id in ['A', 'B']" :key="id" @click="seqTarget = id"
                class="px-1.5 py-0.5 rounded text-[10px] font-bold border" :class="seqTarget === id ? 'border-amber-400 text-amber-300' : 'border-neutral-700 text-neutral-500'">{{ id }}</button>
              <label class="ml-1 flex items-center gap-1 text-[9px] cursor-pointer" :class="seqCutoff ? 'text-amber-300' : 'text-neutral-500'"
                title="P1 of each step (0..127) recorded on the MicroFreak's mod lane 1 as Cutoff">
                <input v-model="seqCutoff" type="checkbox" class="accent-amber-400 w-3 h-3" /> P1 → Cutoff
              </label>
            </div>
            <div class="flex items-center gap-1">
              <span class="text-[9px] text-neutral-500 leading-snug">
                <template v-if="seqExport">Bank {{ seqExport.bank }} · {{ seqExport.length }} steps · {{ seqExport.notes }} with notes · <span :class="seqExport.div != null ? '' : 'text-amber-400'" :title="seqExport.div != null ? 'Written with the Seq synced (Sync on) at this division: it follows the MIDI Clock it gets' : 'No Sync division like it on the MicroFreak (1/1…1/32T): its Rate is left as it is'">{{ seqExport.time }}</span><template v-if="seqExport.p1Range"> · <span :class="seqExport.p1Range[1] - seqExport.p1Range[0] < 24 ? 'text-amber-400' : ''" :title="seqExport.p1Range[1] - seqExport.p1Range[0] < 24 ? 'P1 barely moves in this bank: the Cutoff will hardly change (Generate it with more P1 variation)' : 'P1 of the steps: the Cutoff lane\'s range (0..127 = closed..open)'">P1 {{ seqExport.p1Range[0] }}–{{ seqExport.p1Range[1] }}</span></template></template>
              </span>
              <button @click="writeSequenceToSlot" :disabled="writing || reading || !device || !canWriteHere || !seqExport?.notes"
                class="ml-auto flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-bold disabled:opacity-40"
                :title="`The lane's current bank written as Seq ${seqTarget} of slot ${writeSlot} (with the panel's changes), the sequencer on, its length set; generate it in the Sequencer first. Chords up to 4 notes, 64 steps at most.`">
                <Upload class="w-3 h-3" /> Write sequence
              </button>
            </div>
          </div>
          <p v-if="!canWriteHere" class="text-[9px] text-neutral-500 mt-1 leading-snug">Slot {{ writeSlot }} is a preset of the bank: not written (Auto paused). To keep your changes: <b class="text-neutral-300">New preset › Copy of the current one</b>.</p>
        </template>
        <p v-else-if="loaded?.empty" class="text-[10px] text-amber-300/90 leading-snug">Slot {{ loaded.preset }} is empty on the MicroFreak (the unit makes the Init sound itself). Once only: on the unit, <b>Save</b> it in the same slot with the name Init, then Load it again — SY.CORE keeps it as the Init template for every new preset.</p>
        <p v-else class="text-[10px] text-neutral-500">Load a preset from the synth to edit its Mod Matrix and write it to a free slot ({{ writableText }}).</p>
          </template>
          <template v-else-if="m[0] === 'synth'">
        <template v-if="loaded">
          <p class="text-[11px] text-teal-300 font-mono mb-1">{{ loaded.preset }} · {{ loaded.name }} <span class="text-neutral-500">· {{ categoryOf(loaded.category) }}</span></p>
          <table class="w-full text-[10px] font-mono">
            <tr v-for="i in loaded.info" :key="i.label"><td class="text-neutral-500 pr-2">{{ i.label }}</td><td class="text-neutral-300 text-right">{{ i.value }}</td></tr>
          </table>
          <p class="text-[9px] text-neutral-600 mt-1">No CC for these: set them on the unit.</p>
        </template>
        <p v-else class="text-[10px] text-neutral-500">Load a preset to see what has no CC (Preset volume, Paraphonic, Arp…).</p>
        <!-- its sequences and SY.CORE's clock: SYNC / TRSP on its MIDI Flow card (was above the Sequence Generator's steps) -->
      <!-- how the unit's own sequences follow SY.CORE: TRSP (Start / Stop) starts them with every Play; SYNC alone keeps them on tempo, played from the keys -->
          <p class="mt-2 pt-2 border-t border-neutral-800 text-[10px] leading-snug" :class="syncState.transport ? 'text-amber-300/90' : 'text-neutral-500'" data-mf-seq-sync-note>
          <template v-if="!syncState.known">The MicroFreak's sequences follow SY.CORE's clock with <b>SYNC</b> on in MIDI Flow; with <b>TRSP</b> on they also start at every Play.</template>
          <template v-else-if="syncState.transport">TRSP is on: the MicroFreak's sequence starts by itself at every Play. To play it from the keys, turn <b>TRSP off</b> and keep <b>SYNC on</b> (its card in MIDI Flow) — on tempo, started by you.</template>
          <template v-else-if="syncState.clock">SYNC on, TRSP off: its sequences follow SY.CORE's tempo and start from the keys.</template>
          <template v-else>SYNC is off: its sequences run on the MicroFreak's own tempo. Turn <b>SYNC on</b> (its card in MIDI Flow) to have them on SY.CORE's tempo.</template>
        </p>
          </template>
          <template v-else>
            <button @click="saveSnapshot" class="mb-2 flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-600/80 hover:bg-teal-500 text-black text-[10px] font-bold">
              <Save class="w-3 h-3" /> New snapshot
            </button>
            <div class="max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
        <p v-if="!snapshots.length" class="text-[10px] text-neutral-500">Sounds you keep. On the synth, store them with Save.</p>
        <div v-for="s in snapshots" :key="s.id" class="flex items-center gap-1 mb-1 group">
          <button @click="recall(s)" class="shrink-0 text-teal-400 hover:text-teal-200" title="Send to the synth"><Send class="w-3 h-3" /></button>
          <input :value="s.name" @change="renameSnapshot(s, $event.target.value)" class="flex-1 min-w-0 bg-transparent text-[11px] text-neutral-300 focus:outline-none focus:text-white" />
          <button @click="removeSnapshot(s.id)" class="shrink-0 text-neutral-600 hover:text-rose-400 opacity-0 group-hover:opacity-100"><Trash2 class="w-3 h-3" /></button>
        </div>
            </div>
            <p class="mt-2 pt-2 border-t border-neutral-800 text-[9px] text-neutral-600 leading-snug">Teal: as read from the synth. Amber: changed here. Load from synth reads the stored preset, not edits made on the unit.</p>
          </template>
        </div>
      </div>
    </div>
    </div>

    <!-- Probe: in the panel's place (the panel stays as it is) -->
    <div v-if="probeOpen" class="flex-1 min-h-0 flex flex-col border-t border-emerald-500/30">
      <div class="flex items-center px-3 py-1 border-b border-neutral-800 shrink-0">
        <span class="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400">MicroFreak Probe</span>
        <span class="ml-2 text-[9px] text-neutral-500">read only · the slot read whole, Seq A / B decoded</span>
        <button @click="probeOpen = false" class="ml-auto text-neutral-500 hover:text-white" title="Back to the panel"><X class="w-3.5 h-3.5" /></button>
      </div>
      <MicroFreakProbePanel embedded class="flex-1 min-h-0" :device="device" :initial-preset="currentSlot" :busy="reading || writing || finding" />
    </div>

    <!-- Body: the panel -->
    <div v-show="!probeOpen" class="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-1.5">
        <!-- No MicroFreak: what to do; it goes away by itself when the synth is plugged in -->
        <div v-if="!devices.length" class="mb-3 rounded-xl border border-violet-500/40 bg-violet-500/5 p-4 space-y-2">
          <div class="flex items-center gap-2 text-[12px] font-bold text-violet-300"><Loader2 class="w-3.5 h-3.5 animate-spin" /> Waiting for the MicroFreak…</div>
          <ol class="list-decimal pl-5 text-[11px] text-neutral-300 space-y-1">
            <li>Plug the MicroFreak into this computer over <b>USB</b> and switch it on.</li>
            <li>If the browser asks, <b>allow MIDI</b> (and SysEx): the editor reads and writes presets with it.</li>
            <li>That's all: SY.CORE finds it, sets it up and reads its bank — no settings, no reload.</li>
          </ol>
          <p class="text-[10px] font-mono text-neutral-500">Plugged in and still waiting? Close MIDI Control Center (it may hold the port), then unplug and plug again. Chrome or Edge on a computer: Web MIDI is needed.</p>
        </div>
        <MicroFreakHardwarePanel :values="values" :from-dump="fromDump" :locked="locked" :loaded="loaded" :matrix-edit="writeMatrix" :sel-edit="writeSel" :assign-info="assignInfo"
          @set="(p, v) => setParam(p, v)" @lock="toggleLock" @cell="setMatrixCell" @sel="setSelector" @cell-drag="onCellDrag" @clean-matrix="cleanMatrix()"
          :octave="octave" :oct-max="OCT_MAX" :can-play="!!device" @octave="setOctave" @step="stepPreset" @snapshot="saveSnapshot"
          :category="categoryInfo" @category="stepCategory" :unsaved="editsCount" :can-save="canWriteHere && !!device" @save="writeToSlot()"
          :pending="loaded && !loaded.empty && (cleanName(writeName) !== (loaded.name ?? '') || (writeCategory ?? null) !== (loaded.category ?? null)) ? { name: cleanName(writeName), category: writeCategory } : null">
          <!-- Sequence: under Arp / Seq settings — a pattern drafted, previewed, written as Seq A / B, copied to the Sequencer -->
          <template #sequence>
            <MicroFreakSequenceView :device="device" :channel="channel" :can-write="canWriteHere" :write-slot="writeSlot" :busy="writing || reading || finding" :preset="currentSlot" :preset-seqs="loaded?.presetSeqs ?? []"
              @write="seq => writeToSlot({ seq })" @status="trace" />
          </template>
        </MicroFreakHardwarePanel>
      </div>

    <!-- Write to slot: overwrite a slot not named Init? -->
    <div v-if="overwriteAsk" class="absolute inset-0 z-40 flex items-center justify-center bg-black/50" @mousedown.self="answerOverwrite(false)">
      <div class="w-[380px] bg-neutral-900 border border-amber-500/40 rounded-xl shadow-2xl p-4">
        <div class="flex items-start gap-2 mb-3">
          <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div class="flex-1">
            <p class="text-[12px] text-neutral-100 font-bold">Write the editor to slot {{ overwriteAsk.slot }} of the MicroFreak?</p>
            <p class="text-[10px] text-amber-300/80 mt-0.5">Editor → MicroFreak: the synth's slot is replaced; the editor is not changed.</p>
            <p class="text-[11px] text-neutral-400 mt-1">The slot holds <span class="font-mono text-teal-300">{{ overwriteAsk.previous || '(no name)' }}</span>, not Init. It will be replaced by the editor's <span class="font-mono text-amber-300">{{ overwriteAsk.name }}</span>.</p>
            <p v-if="overwriteAsk.auto" class="text-[10px] text-neutral-500 mt-1">Auto writes the Matrix and LEDs there — you won't be asked again for this slot in this session.</p>
          </div>
          <button @click="answerOverwrite(false)" class="text-neutral-500 hover:text-white"><X class="w-3.5 h-3.5" /></button>
        </div>
        <div class="flex justify-end gap-2">
          <button @click="answerOverwrite(false)" class="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px]">Cancel</button>
          <button @click="answerOverwrite(true)" class="flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black text-[11px] font-bold">
            <Upload class="w-3 h-3" /> Overwrite on the synth
          </button>
        </div>
      </div>
    </div>

    <!-- Sound Design: the synth's preset changed (a Program Change from Virtual Device, Multi Sound…) -->
    <div v-if="presetChanged" class="absolute inset-0 z-40 flex items-center justify-center bg-black/50" @mousedown.self="keepChanged">
      <div class="w-[380px] bg-neutral-900 border border-amber-500/40 rounded-xl shadow-2xl p-4">
        <div class="flex items-start gap-2 mb-3">
          <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div class="flex-1">
            <p class="text-[12px] text-neutral-100 font-bold">{{ presetChanged.own ? `Go to preset ${presetChanged.preset}?` : 'Current Preset on the Hardware is changed.' }}</p>
            <p class="text-[11px] font-mono text-teal-300 mt-1">Preset {{ presetChanged.preset }}<template v-if="presetChanged.name"> · {{ presetChanged.name }}</template></p>
            <p v-if="!presetChanged.own" class="text-[10px] text-neutral-500">from {{ presetChanged.source }} · CH {{ presetChanged.ch + 1 }}</p>
            <p class="text-[11px] text-neutral-400 mt-2">The editor has {{ editsCount }} change{{ editsCount === 1 ? '' : 's' }} on slot {{ loaded?.preset }} not written yet: keep them first (snapshot), or keep editing slot {{ loaded?.preset }}.</p>
          </div>
          <button @click="keepChanged" class="text-neutral-500 hover:text-white"><X class="w-3.5 h-3.5" /></button>
        </div>
        <div class="flex flex-col gap-2">
          <button @click="snapshotChanged" :disabled="presetChanged.saved" class="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-black text-[11px] font-bold disabled:opacity-60">
            <Save class="w-3 h-3" /> {{ presetChanged.saved ? 'Snapshot created' : '1. Create a snapshot' }}
          </button>
          <div class="flex justify-end gap-2">
            <button @click="keepChanged" class="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px]">Keep editing</button>
            <button @click="loadChanged" :disabled="!device" class="flex items-center gap-1 px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-teal-300 text-[11px] font-bold disabled:opacity-40">
              <Download class="w-3 h-3" /> Load from Synth
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Status -->
    <div class="px-3 py-1.5 border-t border-neutral-800 text-[10px] font-mono text-neutral-400 shrink-0 truncate select-text" :title="status">{{ status || 'Ready.' }}</div>

    <!-- resize handles -->
    <div @mousedown.stop="e => onResizeStart(e, 's')" class="absolute bottom-0 left-3 right-3 h-1 cursor-s-resize z-50" />
    <div @mousedown.stop="e => onResizeStart(e, 'e')" class="absolute top-3 bottom-3 right-0 w-1 cursor-e-resize z-50" />
    <div @mousedown.stop="e => onResizeStart(e, 'w')" class="absolute top-3 bottom-3 left-0 w-1 cursor-w-resize z-50" />
    <div @mousedown.stop="e => onResizeStart(e, 'se')" class="absolute bottom-0 right-0 w-3 h-3 cursor-se-resize z-50" />
  </div>
  <!-- First start (once per browser): the three checks and Generate a Pad, in a modal -->
  <MicroFreakWelcome v-if="welcome && uiStore.isMicroFreakEditorOpen" :found="!!devices.length" :sysex="sysexOk" :bank="mfSlotLayout" :reading="bgProgress"
    :busy="reading || writing || finding" @allow-sysex="welcomeAllowSysex" @generate="welcomeGenerate" @close="closeWelcome" />
  <MicroFreakBackupDialog v-if="backupOpen" :device="device" :layout="mfSlotLayout" :init-rows="initTemplate()" @close="backupOpen = false" @busy="b => backupBusy = b" @added="onBackupAdded" @deleted="onBackupDeleted" />
  <MicroFreakAudioDialog v-if="audioOpen" :device="device" :bank="bankPresets" :current="audioFrom" @close="audioOpen = false" @busy="b => audioBusy = b" @play="audition" @back="auditionBack"
    :auditioning="auditioning || finding" :audition-slot="auditionSlot" @audition-sample="auditionSample" />
  <ModalShell v-if="auditionAsk" title="A slot to hear the samples" size="sm" z-class="z-[700]" @close="auditionAsk = null">
    <div class="p-4 space-y-3 text-[11px] text-neutral-300" data-mf-audition-ask>
      <p>The MicroFreak can't send its samples' audio, so it plays them itself: a test preset — the Init sound with oscillator <b>Sample</b>, set to the sample you pick — written to slot <b class="font-mono text-teal-300">{{ auditionAsk.slot }}</b> (now <b>Init</b>).</p>
      <p class="text-neutral-400">Named <b>{{ AUDITION_NAME }}</b>, written again at each ▶ (about 0.3 s). No other slot is ever written; if the slot is no longer Init or the test preset, it is left alone.</p>
      <div class="flex justify-end gap-2">
        <button @click="auditionAsk = null" class="px-3 py-1 rounded bg-neutral-800 hover:bg-neutral-700">Cancel</button>
        <button @click="auditionConfirm" data-mf-audition-yes class="px-3 py-1 rounded bg-teal-600 hover:bg-teal-500 text-black font-bold">Use slot {{ auditionAsk.slot }}</button>
      </div>
    </div>
  </ModalShell>
  <ModalShell v-if="auditionInfo" :title="`Sample ${auditionInfo.sample} · ${auditionInfo.name}`" size="sm" z-class="z-[690]" @close="auditionInfo = null">
    <div class="p-4 space-y-3 text-[11px] text-neutral-300" data-mf-audition-info>
      <ul class="space-y-1">
        <li v-for="(st, i) in auditionInfo.steps" :key="i" class="flex gap-2"><span :class="st.ok ? 'text-teal-400' : 'text-red-400'">{{ st.ok ? '✓' : '✗' }}</span><span>{{ st.text }}</span></li>
        <li v-if="!auditionInfo.done" class="flex gap-2 text-neutral-500"><Loader2 class="w-3 h-3 animate-spin mt-0.5" /> working…</li>
      </ul>
      <p v-if="auditionInfo.done && auditionInfo.back && auditionInfo.back.smp === auditionInfo.sample" class="text-neutral-400">
        The unit holds sample {{ auditionInfo.sample }} in slot {{ auditionInfo.slot }}. On the unit: <b>{{ AUDITION_NAME }}</b>, oscillator <b>Sample</b>; Shift+Type shows the sample.</p>
      <p class="text-neutral-500">▶ Again plays the note again (nothing written). Back to {{ auditionInfo.from ?? 'N' }}: the preset you were on.</p>
      <p class="text-neutral-500">No waveform: the MicroFreak doesn't send its samples' audio over USB (MIDI Control Center can't either) — this checks what the unit stored instead.</p>
      <div class="flex justify-end gap-2">
        <button v-if="auditionInfo.from" @click="auditionBack(auditionInfo.from); auditionInfo = null" class="px-3 py-1 rounded bg-neutral-800 hover:bg-neutral-700">Back to {{ auditionInfo.from }}</button>
        <button @click="auditionAgain" :disabled="!auditionInfo.done" data-mf-audition-again class="px-3 py-1 rounded bg-teal-600 hover:bg-teal-500 text-black font-bold disabled:opacity-40">▶ Again</button>
      </div>
    </div>
  </ModalShell>
  <!-- Auto's (i): what Auto means, readable -->
  <ModalShell v-if="autoInfo" title="Auto" size="md" z-class="z-[650]" @close="autoInfo = false">
    <div class="p-5 space-y-3 text-[13px] leading-relaxed text-neutral-300" data-mf-auto-modal>
      <p><b class="text-amber-300">Auto</b> lets you hear the changes that have no CC — Mod Matrix, Assign, LEDs — as you make them.</p>
      <ul class="list-disc pl-5 space-y-2">
        <li><b>The knobs</b> are heard at once (over CC), on any preset, and <b>never written by Auto</b>: they stay amber, with the display, until you press <b>Save</b> — as on the MicroFreak.</li>
        <li><b>The Mod Matrix, Assign, the LEDs and the category</b> have no CC: Auto writes them into the current slot about 0.3 s after a change (a dragged cell when you let go) and the synth reloads it — you hear them at once.</li>
        <li>Auto writes <b>only on your own slots</b> (the free <b>Init</b> ones and those you made). A slot not named Init asks you once, at the first write; <b>Cancel</b> turns Auto off.</li>
        <li><b>A preset of the bank is never overwritten.</b></li>
        <li>Changing preset drops a write not yet done. If a write fails, Auto turns itself off.</li>
      </ul>
      <div v-if="canWriteHere" class="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
        Now: the Matrix, Assign and LEDs are written to <b class="text-amber-300">slot {{ writeSlot }}</b> — a free slot, yours. The knobs: <b>Save</b>.
      </div>
      <div v-else class="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
        <p>Now: <b class="text-amber-300">preset {{ writeSlot ?? '—' }}</b> is a preset of the bank. You hear the knobs; the Matrix and the LEDs are heard only on a new preset. Nothing is written here.</p>
        <p>To keep your changes:</p>
        <ul class="list-disc pl-5 space-y-1">
          <li>press <b>Save</b> on the MicroFreak, or</li>
          <li>make a <b>new preset</b>: the current one, with your changes, copied to the first free Init slot — Auto goes on there.</li>
        </ul>
      </div>
    </div>
    <template #footer>
      <div class="p-4 border-t border-neutral-800 flex justify-end gap-2">
        <button v-if="!canWriteHere" @click="autoInfo = false; startDesign('copy')" :disabled="writing || reading || finding"
          class="px-3 py-1.5 rounded bg-amber-500/90 hover:bg-amber-400 text-black text-[12px] font-bold disabled:opacity-40">New preset</button>
        <button @click="autoInfo = false" class="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-[12px]">OK</button>
      </div>
    </template>
  </ModalShell>

  <ModalShell v-if="syncModal" title="MicroFreak · reading the bank" size="md" z-class="z-[650]" @close="hideSyncModal">
    <div class="p-5 space-y-3 text-[12px] text-neutral-300">
      <p>SY.CORE is reading the <b class="text-violet-300">name of every preset</b> on your MicroFreak, one slot after the other.</p>
      <ul class="list-disc pl-5 space-y-1 text-[11px] text-neutral-400">
        <li>It finds the free <b>Init</b> slots: the editor writes your new sounds <b>only there</b> — your presets are never overwritten.</li>
        <li>The list goes to Multi Sound, so you can browse and pick presets by name.</li>
        <li>It is done <b>only now</b>, the first time — and again only if you load another bank on the MicroFreak (Multi Sound › Scan synth).</li>
        <li>Nothing is written to the synth. At the end, preset 1 is loaded in the editor.</li>
      </ul>
      <div v-if="bgProgress" class="space-y-1 pt-1">
        <div class="h-2 rounded-full bg-neutral-800 overflow-hidden">
          <div class="h-full bg-violet-500 transition-all" :style="{ width: `${Math.round(bgProgress.done / bgProgress.total * 100)}%` }" />
        </div>
        <div class="text-[10px] font-mono text-neutral-500">Slot {{ bgProgress.done }} / {{ bgProgress.total }} · about a minute</div>
      </div>
    </div>
    <template #footer>
      <div class="p-4 border-t border-neutral-800 flex justify-end">
        <button @click="hideSyncModal" class="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-[11px]">Go on in the background</button>
      </div>
    </template>
  </ModalShell>
</template>
