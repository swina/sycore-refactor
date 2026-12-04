<script setup>
import PanelHeader from '@/components/ui/PanelHeader.vue'
// MicroFreak Editor — the synth's CC controls by section, loaded from a preset
// read over SysEx, a sound generator (random by character, mutate) and
// snapshots kept in SY.CORE. Write to slot: a read preset with its Mod Matrix
// edited, written over SysEx to a slot 449..512 (Init only unless confirmed).
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { SlidersHorizontal, Download, Loader2, Shuffle, Dices, Undo2, Save, Trash2, Send, Lock, ChevronLeft, ChevronRight, AlertTriangle, X, Upload } from 'lucide-vue-next'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import MacOsButtons from '@/components/ui/MacOsButtons.vue'
import KnobDial from '@/components/ui/KnobDial.vue'
import MicroFreakHardwarePanel from '@/components/MicroFreakHardwarePanel.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { midiService } from '@/core/midi/midi-service'
import { userKey } from '@/lib/userKey'
import { soundDesignPort } from '@/lib/sound-design'
import { isEmptyDump, unpack7, parsePresetStream, decodeRows, CHUNKS_PARAMS, CHUNKS_FULL, PRESET_SLOTS, WRITABLE_FIRST, NAME_MAX, modMatrix, rowsWithMatrix, rowsWithSelectors, selectorIndices, cleanName, isWritableSlot } from '@/lib/microfreak/sysex'
import { createMicroFreakReader, microFreakOutput } from '@/lib/microfreak/reader'
import {
  ED_PARAMS, ED_SECTIONS, CHARACTERS, defaultValues, valuesFromPreset, synthOnlyInfo, categoryOf,
  randomSound, mutate, ccMessages, typeToCc, ccToType, oscOptions, presetFromPcState, rowsWithValues, WRITABLE_PARAMS,
} from '@/lib/microfreak/editor'

const uiStore = useUiStore()
const midiStore = useMidiStore()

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
  history.value = history.value.slice(0, -1)
  unmarkChanged(values.value, prev)
  const msgs = ccMessages(prev, channel.value, values.value)
  values.value = prev
  send(msgs)
  status.value = `Undo — ${msgs.length} CC sent.`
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
async function loadFromSynth(no = presetNo.value) {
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
    loaded.value = { preset: p.preset, name: p.name, category: p.category, info: synthOnlyInfo(dump), matrix: modMatrix(dump), selectors: selectorIndices(dump) }
    trace(shown !== p.rows
      ? `Loaded ${p.preset} "${p.name}" — an empty slot: the controls show the Init template (nothing sent).`
      : `Loaded ${p.preset} "${p.name}" (${p.rows.length} chunks) — the controls show the stored preset (nothing sent).`)
  } catch (e) {
    if (gen === readGen) trace(`Read failed: ${e?.message ?? e}`)
  } finally {
    reader?.dispose()
    if (gen === readGen) {
      activeReader = null
      reading.value = false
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
//             Init sound); a Program Change from elsewhere asks first (snapshot, then load).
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
function loadChanged() { const p = presetChanged.value?.preset; presetChanged.value = null; if (p) loadFromSynth(p) }
function snapshotChanged() { saveSnapshot(); if (presetChanged.value) presetChanged.value = { ...presetChanged.value, saved: true } }
watch(loaded, l => { if (l && l.preset === presetChanged.value?.preset) presetChanged.value = null })
watch(pcStates, (now, old) => {
  const changed = now.find(s => s.preset !== null && s.preset !== old?.find(o => o.name === s.name && o.ch === s.ch)?.preset)
  if (!changed) return
  lastSource.value = { name: changed.name, ch: changed.ch }
  if (changed.preset === ownPc) { ownPc = null; return }
  if (changed.preset === loaded.value?.preset && !reading.value) { presetChanged.value = null; return }
  if (mode.value === 'design') {
    presetChanged.value = { preset: changed.preset, name: changed.soundName, source: changed.name, ch: changed.ch, saved: false }
    return
  }
  trace(`Program Change → preset ${changed.preset} (${changed.name}, CH ${changed.ch + 1})`)
  clearTimeout(followTimer)
  // a burst of PCs (browsing): read the last one
  followTimer = setTimeout(() => loadFromSynth(changed.preset), 250)
})

// ── Sound Design: to the first Init slot ───────────────────────────────────
const LS_INIT = 'SYCORE_MF_EDITOR_INIT_SLOT'
const designAsk = ref(false)        // the choice: copy the panel there, or the Init sound
const finding = ref(false)
const designSlot = ref(null)        // the Init slot the synth is on

function setMode(m) {
  if (m === mode.value && m !== 'design') return
  presetChanged.value = null
  if (m === 'design') { designAsk.value = true; return }
  mode.value = 'load'
  designSlot.value = null
  if (pcPreset.value !== null && pcPreset.value !== loaded.value?.preset) loadFromSynth(pcPreset.value)
}

/** The first slot named Init (from the last one found, wrapping round). */
async function findInitSlot() {
  const out = await microFreakOutput(device.value)
  if (!out) { trace(`Output "${device.value}" not found.`); return null }
  const inputs = midiService.getInputs().map(p => p.name)
  const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
  const from = (() => { try { return Number(localStorage.getItem(userKey(LS_INIT))) || 1 } catch { return 1 } })()
  const reader = createMicroFreakReader(out, { inputName })
  try {
    const slot = await reader.findInit(from, p => { status.value = `Looking for an Init slot… ${p}` })
    if (slot === undefined) { trace('No reply from the MicroFreak.'); return null }
    if (slot === null) { trace('No Init slot on the MicroFreak: free one on the unit.'); return null }
    try { localStorage.setItem(userKey(LS_INIT), String(slot)) } catch {}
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
 * A new sound on the first Init slot N, written there over SysEx; Write to slot follows N.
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
  writeSlot.value = slot
  confirmedSlots.add(slot)                          // an Init slot: ours, no question
  if (how === 'copy') {
    const from = loaded.value?.matrix ? loaded.value : null
    if (from) writeName.value = cleanName(from.name ?? '') || `New ${slot}`
    else writeName.value = `New ${slot}`
    trace(`Sound Design: copying ${from ? `preset ${from.preset} with your changes` : "the panel's knobs over the Init sound"} to slot ${slot}…`)
    // with a preset loaded: it is the base (Matrix / LEDs as edited); else the Init slot, every knob written
    await writeToSlot(from ? {} : { source: slot })
    trace(`Sound Design on slot ${slot} — ${status.value}`)
    return
  }
  goToPreset(slot, 'Init')
  await new Promise(r => setTimeout(r, 150))         // the synth loads the slot first
  await loadFromSynth(slot)
  if (loaded.value?.preset !== slot || loaded.value.empty) return
  if (how === 'generate') {
    writeName.value = `${character.value} ${slot}`
    generate()
    await writeToSlot()
    trace(`Sound Design on slot ${slot} — a new ${character.value}, written. Generate / Mutate / edit: Write (or Auto) stores it.`)
  } else {
    writeName.value = `New ${slot}`
    trace(`Sound Design on slot ${slot} — the Init sound. Edit, name it, Write (or Auto) stores it there.`)
  }
}

// ── Write to slot (SysEx) ──────────────────────────────────────────────────
// The loaded preset read whole (146 rows), its Mod Matrix set to the grid below, written to a
// slot 449..512 as MIDI Control Center does, then read back and compared. Only the Matrix and the
// name change: the rest is the stored preset as it is (not the panel's knobs).
const LS_WRITE_SLOT = 'SYCORE_MF_EDITOR_WRITE_SLOT'
const writeSlot = ref((() => { try { return Number(localStorage.getItem(userKey(LS_WRITE_SLOT))) || WRITABLE_FIRST } catch { return WRITABLE_FIRST } })())
watch(writeSlot, v => { try { localStorage.setItem(userKey(LS_WRITE_SLOT), String(v)) } catch {} })
const writeName = ref('')
const writeMatrix = ref(null)       // [{ row, cells: [{ col, amount }] }], editable copy of loaded.matrix
const writeSel = ref(null)          // SELECTORS' indices (LEDs, Amp Mod, Arp / Seq settings): editable copy of loaded.selectors
const writing = ref(false)
let keepEdits = false               // loaded set by a write: the grid keeps edits made meanwhile
watch(loaded, l => {
  if (keepEdits) { keepEdits = false; return }
  writeMatrix.value = l?.matrix ? l.matrix.map(r => ({ row: r.row, cells: r.cells.map(c => ({ ...c })) })) : null
  writeSel.value = l?.selectors ? { ...l.selectors } : null
  writeName.value = l?.name ?? ''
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
/** The knobs moved since the preset was read / written (those the preset has a place for). */
const changedKnobs = () => WRITABLE_PARAMS.filter(p => !fromDump.value.has(p.id)).map(p => p.id)
/** Matrix cells + LEDs changed (written ~0.3 s after, with Auto). */
const panelEdits = computed(() => {
  const l = loaded.value
  if (!l) return 0
  let n = 0
  for (const r of writeMatrix.value ?? []) for (const c of r.cells) if (l.matrix?.find(x => x.row === r.row)?.cells.find(x => x.col === c.col)?.amount !== c.amount) n++
  for (const [k, v] of Object.entries(writeSel.value ?? {})) if (l.selectors?.[k] !== v) n++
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

/** Auto switched on: the slot checked now (asked once if not Init), not in the middle of an edit. */
async function armAuto() {
  const slot = writeSlot.value | 0
  if (!isWritableSlot(slot)) { autoWrite.value = false; trace(`Auto: slot ${slot} — only ${WRITABLE_FIRST}..${PRESET_SLOTS}.`); return }
  if (confirmedSlots.has(slot) || !device.value) return
  const out = await microFreakOutput(device.value)
  if (!out) return
  const inputs = midiService.getInputs().map(p => p.name)
  const inputName = inputs.find(x => x === device.value) ?? inputs.find(x => /microfreak/i.test(x))
  const reader = createMicroFreakReader(out, { inputName })
  let name
  try { name = await reader.readName(slot - 1) } finally { reader.dispose() }
  if (name === undefined) { autoWrite.value = false; trace('Auto: no reply from the MicroFreak.'); return }
  if (/^init$/i.test((name ?? '').trim())) { confirmedSlots.add(slot); return }
  if (!(await askOverwrite(slot, name, cleanName(writeName.value), true))) autoWrite.value = false
}
const LS_AUTO = 'SYCORE_MF_EDITOR_AUTO_WRITE'
const autoWrite = ref((() => { try { return localStorage.getItem(userKey(LS_AUTO)) === '1' } catch { return false } })())
watch(autoWrite, v => { try { localStorage.setItem(userKey(LS_AUTO), v ? '1' : '0') } catch {} ; if (v) armAuto() })
watch(writeSlot, () => { if (autoWrite.value) armAuto() })
let autoTimer = 0
let writeAgain = false              // a change came while writing: write once more after
// While a Matrix cell is dragged, no write: the redraw on every mouse move delays each of the ~150
// acknowledged messages by a frame (2.7 s instead of 0.27). Written on release.
let cellDragging = false
function scheduleAuto(ms) {
  if (!autoWrite.value || !editsCount.value || cellDragging) return
  clearTimeout(autoTimer)
  autoTimer = setTimeout(() => writeToSlot({ auto: true }), ms)
}
watch([writeMatrix, writeSel], () => scheduleAuto(300), { deep: true })
// knobs: already heard as CC — stored after a longer pause (a write reloads the slot: the sound restarts)
watch(values, () => scheduleAuto(1500))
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
function initTemplate() {
  try { const r = JSON.parse(localStorage.getItem(userKey(LS_INIT_TPL)) ?? 'null'); return Array.isArray(r) && r.length === CHUNKS_FULL ? r : null } catch { return null }
}
function keepInitTemplate(rows) {
  if (initTemplate()) return
  try { localStorage.setItem(userKey(LS_INIT_TPL), JSON.stringify(rows)); trace('Init template captured from the synth: new presets start from it.') } catch {}
}
const emptySlotMessage = n =>
  `Slot ${n} is empty on the MicroFreak (the unit makes the Init sound itself, no data to start from). Once only: on the unit select slot ${n}, press Save and store it in the same slot with the name Init — then try again: SY.CORE keeps it as the Init template.`

let diagBase = null                 // the base of the last write: described when it fails
/** What a preset's data looks like: rows, sections, the parser's error, the first unpacked bytes. */
function describeBase(d) {
  const b = unpack7(d.rows)
  const p = parsePresetStream(b)
  const head = b.slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(' ')
  return `base: preset ${d.preset}${d.cached ? ' (last written)' : ' (read)'}, ${d.rows.length} rows, sections ${p.sections.map(x => x.name).join(',') || 'none'}${p.error ? `, parse error: ${p.error}` : ''}, head ${head}`
}

async function writeToSlot({ auto = false, source = null } = {}) {
  diagBase = null
  // source: another preset as the base (Sound Design without a preset loaded): every knob written
  const src = source ? { preset: source, category: null } : loaded.value
  if (!device.value || !src?.preset || (!source && (!src.matrix || !writeMatrix.value))) return
  if (auto && !editsCount.value) return             // already written (e.g. by Sound Design)
  if (writing.value) { if (auto) writeAgain = true; return }
  if (reading.value || finding.value) { if (auto) { clearTimeout(autoTimer); autoTimer = setTimeout(() => writeToSlot({ auto: true }), 300) } else trace('Busy with the synth: try again.'); return }
  const slot = writeSlot.value | 0
  if (!isWritableSlot(slot)) { trace(`Write: slot ${slot} — only ${WRITABLE_FIRST}..${PRESET_SLOTS}.`); return }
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
    const knobs = source ? WRITABLE_PARAMS.map(p => p.id) : changedKnobs()
    const knobValues = { ...values.value }
    let rows = rowsWithValues(base, knobValues, knobs)
    if (!source) rows = rowsWithSelectors(rowsWithMatrix(rows, writeMatrix.value.map(r => ({ row: r.row, cells: r.cells.map(c => ({ ...c })) }))), { ...(writeSel.value ?? {}) })
    const preset = { name, category, rows }
    const verify = !auto
    let r = await reader.writePreset(slot - 1, preset, { overwrite: confirmedSlots.has(slot), verify })
    if (!r.ok && r.stage === 'guard' && r.previous != null) {
      if (auto) {
        // never a question in the middle of an edit: Auto stops, the question comes up, Auto again if yes
        autoWrite.value = false
        trace(`Auto stopped: slot ${slot} holds "${r.previous}".`)
        if (await askOverwrite(slot, r.previous, name, true)) { autoWrite.value = true; setTimeout(() => writeToSlot({ auto: true }), 0) }
        return
      }
      if (!(await askOverwrite(slot, r.previous, name, false))) { trace('Write cancelled — nothing written.'); return }
      r = await reader.writePreset(slot - 1, preset, { overwrite: true, verify })
    }
    if (!r.ok) { trace(`Write ${r.stage === 'guard' ? 'refused' : 'FAILED'}: ${r.error}`); written = null; if (auto) autoWrite.value = false; return }
    confirmedSlots.add(slot)                                    // now ours: rewrite it without asking
    written = { slot, rows }
    done = { slot, name, category, rows, knobs, knobValues }
    const ms = Math.round(performance.now() - t0)
    trace(`${auto ? 'Auto-written' : 'Written'} "${name}" to slot ${slot}${verify ? ' and verified (read back identical)' : ''} — ${ms} ms${tRead > 5 ? ` (read of preset ${src.preset} ${Math.round(tRead)} ms + write ${ms - Math.round(tRead)} ms)` : ' (no read)'}.`)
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
    keepEdits = !source
    designSlot.value = mode.value === 'design' ? done.slot : designSlot.value
    loaded.value = { preset: done.slot, name: done.name, category: done.category, info: synthOnlyInfo(dump), matrix: modMatrix(dump), selectors: selectorIndices(dump) }
    presetNo.value = done.slot
  }
  if (writeAgain) { writeAgain = false; if (autoWrite.value && editsCount.value) writeToSlot({ auto: true }) }
}

// ── Generator ──────────────────────────────────────────────────────────────
const character = ref('Pad')
const amount = ref(0.2)
function generate() { apply(randomSound(character.value, values.value), `New ${character.value}`) }
function doMutate() { apply(mutate(values.value, amount.value, Math.random, locked.value), `Mutate ${Math.round(amount.value * 100)}%`) }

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

// ── View ───────────────────────────────────────────────────────────────────
// 'panel': the unit's front panel; 'sections': the controls by section
const LS_VIEW = 'SYCORE_MF_EDITOR_VIEW'
const view = ref((() => { try { return localStorage.getItem(userKey(LS_VIEW)) ?? 'panel' } catch { return 'panel' } })())
watch(view, v => { try { localStorage.setItem(userKey(LS_VIEW), v) } catch {} })
// the side pane (On the synth, Snapshots): can be folded in the Panel view
const LS_SIDE = 'SYCORE_MF_EDITOR_SIDE_OPEN'
const sideOpen = ref((() => { try { return localStorage.getItem(userKey(LS_SIDE)) !== '0' } catch { return true } })())
watch(sideOpen, v => { try { localStorage.setItem(userKey(LS_SIDE), v ? '1' : '0') } catch {} })
const showSide = computed(() => view.value !== 'panel' || sideOpen.value)
const sections = computed(() => ED_SECTIONS.map(name => ({ name, params: ED_PARAMS.filter(p => p.section === name) })))
const oscList = oscOptions()
const oscIndex = computed(() => ccToType(values.value.type))

onUnmounted(() => { if (raf) cancelAnimationFrame(raf); clearTimeout(followTimer); clearTimeout(autoTimer); queued = null; activeReader?.stop() })
onMounted(() => {
  if (uiStore.isMicroFreakEditorOpen) bringToFront()
  // opened on a MicroFreak already playing a preset: load it
  if (pcPreset.value !== null) loadFromSynth(pcPreset.value)
})
</script>

<template>
  <div
    v-show="!isMinimized"
    :style="panelStyle"
    class="fixed flex flex-col bg-neutral-950 border border-teal-500/30 rounded-xl shadow-2xl overflow-hidden"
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
    <div class="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-neutral-800 shrink-0">
      <div class="flex items-center gap-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1">
        <span class="text-[9px] uppercase tracking-wider text-neutral-500">Preset</span>
        <input v-model.number="presetNo" type="number" min="1" :max="PRESET_SLOTS" class="w-12 bg-transparent text-xs font-mono text-teal-300 focus:outline-none" />
        <button @click="loadFromSynth()" :disabled="reading || !device" class="flex items-center gap-1 text-[10px] font-bold text-teal-300 hover:text-teal-200 disabled:opacity-40" title="Read the stored preset over SysEx and set the controls (nothing is sent)">
          <Loader2 v-if="reading" class="w-3 h-3 animate-spin" /><Download v-else class="w-3 h-3" /> Load from synth
        </button>
        <div class="flex ml-1 pl-2 border-l border-neutral-700 rounded overflow-hidden text-[10px]">
          <button @click="setMode('load')" class="px-2 py-0.5 rounded-l"
            :class="mode === 'load' ? 'bg-teal-600/80 text-black font-bold' : 'bg-neutral-800 text-neutral-400 hover:text-neutral-200'"
            title="Load from the current bank: a Program Change to this MicroFreak (Multi Sound, Virtual Device, Live Timeline…) loads that preset into the panel">Bank</button>
          <button @click="setMode('design')" :disabled="finding" class="flex items-center gap-1 px-2 py-0.5 rounded-r disabled:opacity-50"
            :class="mode === 'design' ? 'bg-amber-500/90 text-black font-bold' : 'bg-neutral-800 text-neutral-400 hover:text-neutral-200'"
            title="Sound Design: the synth goes to its first Init slot — the panel copied there, or the Init sound">
            <Loader2 v-if="finding" class="w-3 h-3 animate-spin" />Sound Design<template v-if="mode === 'design' && designSlot"> · {{ designSlot }}</template>
          </button>
        </div>
      </div>
      <button @click="sendAll" :disabled="!device" class="flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] disabled:opacity-40" title="Send every control to the synth">
        <Send class="w-3 h-3" /> Send all
      </button>
      <div class="flex items-center gap-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1">
        <select v-model="character" class="bg-transparent text-[10px] text-neutral-200 focus:outline-none">
          <option v-for="c in CHARACTERS" :key="c" :value="c" class="bg-black">{{ c }}</option>
        </select>
        <button @click="generate" class="flex items-center gap-1 text-[10px] font-bold text-amber-300 hover:text-amber-200" title="A new sound of this character">
          <Dices class="w-3 h-3" /> Generate
        </button>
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
      <div class="ml-auto flex rounded-lg overflow-hidden border border-neutral-700 text-[10px]">
        <button v-for="o in [['panel', 'Panel'], ['sections', 'Sections']]" :key="o[0]" @click="view = o[0]"
          class="px-2 py-1" :class="view === o[0] ? 'bg-teal-600/80 text-black font-bold' : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200'">{{ o[1] }}</button>
      </div>
      <button @click="saveSnapshot" class="flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-600/80 hover:bg-teal-500 text-black text-[10px] font-bold">
        <Save class="w-3 h-3" /> Snapshot
      </button>
    </div>

    <!-- Body -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <div v-if="view === 'panel'" class="flex-1 min-w-0 overflow-y-auto custom-scrollbar p-3">
        <MicroFreakHardwarePanel :values="values" :from-dump="fromDump" :locked="locked" :loaded="loaded" :matrix-edit="writeMatrix" :sel-edit="writeSel"
          @set="(p, v) => setParam(p, v)" @lock="toggleLock" @cell="setMatrixCell" @sel="setSelector" @cell-drag="onCellDrag" />
      </div>
      <div v-else class="flex-1 min-w-0 overflow-y-auto custom-scrollbar p-3 grid gap-3" style="grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); align-content: start;">
        <section v-for="sec in sections" :key="sec.name" class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-teal-400 mb-2">{{ sec.name }}</h4>
          <div v-if="sec.name === 'Oscillator'" class="mb-2">
            <select :value="oscIndex" @change="setParam(ED_PARAMS[0], typeToCc(+$event.target.value))"
              class="w-full bg-black border border-neutral-700 rounded px-2 py-1 text-[11px] text-teal-200 focus:outline-none">
              <option v-for="o in oscList" :key="o.index" :value="o.index">{{ o.name }}</option>
            </select>
          </div>
          <div class="flex flex-wrap gap-3">
            <div v-for="p in sec.params.filter(q => q.kind === 'cont')" :key="p.id" class="flex flex-col items-center w-14">
              <KnobDial :model-value="values[p.id]" :min="0" :max="127" :step="1" :default-val="64" :size="38"
                :color="fromDump.has(p.id) ? '#2dd4bf' : '#f59e0b'" @update:model-value="v => setParam(p, v)" />
              <button @click="toggleLock(p.id)" class="mt-0.5 flex items-center gap-0.5 text-[9px] leading-tight text-center"
                :class="locked.has(p.id) ? 'text-rose-300' : 'text-neutral-400 hover:text-neutral-200'"
                :title="`CC ${p.cc}${p.gen ? ' — click: lock for Mutate' : ''}`">
                <Lock v-if="locked.has(p.id)" class="w-2 h-2" />{{ p.label }}
              </button>
            </div>
          </div>
        </section>
      </div>

      <!-- Side: the loaded preset, snapshots -->
      <button v-if="view === 'panel'" @click="sideOpen = !sideOpen"
        class="shrink-0 w-4 flex items-center justify-center border-l border-neutral-800 text-neutral-500 hover:text-teal-300 hover:bg-neutral-900"
        :title="sideOpen ? 'Hide On the synth / Snapshots' : 'Show On the synth / Snapshots'">
        <ChevronRight v-if="sideOpen" class="w-3 h-3" /><ChevronLeft v-else class="w-3 h-3" />
      </button>
      <aside v-show="showSide" class="w-64 shrink-0 border-l border-neutral-800 overflow-y-auto custom-scrollbar p-3 flex flex-col gap-3">
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-1">On the synth</h4>
          <template v-if="loaded">
            <p class="text-[11px] text-teal-300 font-mono mb-1">{{ loaded.preset }} · {{ loaded.name }} <span class="text-neutral-500">· {{ categoryOf(loaded.category) }}</span></p>
            <table class="w-full text-[10px] font-mono">
              <tr v-for="i in loaded.info" :key="i.label"><td class="text-neutral-500 pr-2">{{ i.label }}</td><td class="text-neutral-300 text-right">{{ i.value }}</td></tr>
            </table>
            <p class="text-[9px] text-neutral-600 mt-1">No CC for these: set them on the unit.</p>
          </template>
          <p v-else class="text-[10px] text-neutral-500">Load a preset to see what has no CC (Preset volume, Paraphonic, Arp…).</p>
        </div>
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-1">Write to slot</h4>
          <template v-if="writeMatrix">
            <p class="text-[9px] text-neutral-500 mb-1">Preset {{ loaded.preset }} with the knobs, this Mod Matrix (%) and the Panel view's filter / Cycling Env / LFO LEDs<template v-if="editsCount"> · <span class="text-amber-300">{{ editsCount }} changed</span></template>. Filter amt has no place in the preset: CC only.</p>
            <table class="w-full text-[9px] font-mono mb-2">
              <tr><td></td><td v-for="c in writeMatrix[0].cells" :key="c.col" class="text-neutral-500 text-center truncate max-w-[34px]" :title="c.col">{{ c.col.slice(0, 5) }}</td></tr>
              <tr v-for="r in writeMatrix" :key="r.row">
                <td class="text-neutral-400 pr-1 truncate max-w-[52px]" :title="r.row">{{ r.row }}</td>
                <td v-for="c in r.cells" :key="c.col" class="p-0">
                  <input :value="c.amount" @change="setCell(c, $event.target.value)" @keydown.enter="$event.target.blur()" type="text" inputmode="numeric"
                    :title="`${c.col} → ${r.row}`"
                    class="w-[34px] bg-black border rounded px-0.5 text-right focus:outline-none"
                    :class="matrixChanged(r, c) ? 'border-amber-500/70 text-amber-300' : c.amount ? 'border-neutral-700 text-teal-300' : 'border-neutral-800 text-neutral-600'" />
                </td>
              </tr>
            </table>
            <div class="flex items-center gap-1 mb-1">
              <span class="text-[9px] text-neutral-500 w-8">Name</span>
              <input v-model="writeName" :maxlength="NAME_MAX" class="flex-1 min-w-0 bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-neutral-200 focus:outline-none" />
            </div>
            <div class="flex items-center gap-1">
              <span class="text-[9px] text-neutral-500 w-8">Slot</span>
              <input v-model.number="writeSlot" type="number" :min="WRITABLE_FIRST" :max="PRESET_SLOTS" class="w-14 bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] font-mono text-teal-300 focus:outline-none" />
              <label class="ml-1 flex items-center gap-1 text-[9px] cursor-pointer" :class="autoWrite ? 'text-amber-300' : 'text-neutral-500'"
                title="Auto: every Matrix / LED change is written to the slot ~0.3 s after (on release when dragging), knob changes 1.5 s after you stop; the synth reloads the slot (no read-back). Filter amt is sent again over it as CC.">
                <input v-model="autoWrite" type="checkbox" class="accent-amber-400 w-3 h-3" /> Auto
              </label>
              <button @click="writeToSlot()" :disabled="writing || reading || !device || !isWritableSlot(writeSlot)"
                class="ml-auto flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-bold disabled:opacity-40"
                :title="`Write over SysEx to slot ${writeSlot} (only ${WRITABLE_FIRST}..${PRESET_SLOTS}; a slot not named Init asks first), then read back and compare`">
                <Loader2 v-if="writing" class="w-3 h-3 animate-spin" /><Upload v-else class="w-3 h-3" /> Write
              </button>
            </div>
          </template>
          <p v-else-if="loaded?.empty" class="text-[10px] text-amber-300/90 leading-snug">Slot {{ loaded.preset }} is empty on the MicroFreak (the unit makes the Init sound itself). Once only: on the unit, <b>Save</b> it in the same slot with the name Init, then Load it again — SY.CORE keeps it as the Init template for every new preset.</p>
          <p v-else class="text-[10px] text-neutral-500">Load a preset from the synth to edit its Mod Matrix and write it to a slot {{ WRITABLE_FIRST }}..{{ PRESET_SLOTS }}.</p>
        </div>
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-2">Snapshots ({{ snapshots.length }})</h4>
          <p v-if="!snapshots.length" class="text-[10px] text-neutral-500">Sounds you keep. On the synth, store them with Save.</p>
          <div v-for="s in snapshots" :key="s.id" class="flex items-center gap-1 mb-1 group">
            <button @click="recall(s)" class="shrink-0 text-teal-400 hover:text-teal-200" title="Send to the synth"><Send class="w-3 h-3" /></button>
            <input :value="s.name" @change="renameSnapshot(s, $event.target.value)" class="flex-1 min-w-0 bg-transparent text-[11px] text-neutral-300 focus:outline-none focus:text-white" />
            <button @click="removeSnapshot(s.id)" class="shrink-0 text-neutral-600 hover:text-rose-400 opacity-0 group-hover:opacity-100"><Trash2 class="w-3 h-3" /></button>
          </div>
        </div>
        <p class="text-[9px] text-neutral-600 leading-snug">
          Teal: as read from the synth. Amber: changed here. Load from synth reads the stored preset, not edits made on the unit.
        </p>
      </aside>
    </div>

    <!-- Write to slot: overwrite a slot not named Init? -->
    <div v-if="overwriteAsk" class="absolute inset-0 z-40 flex items-center justify-center bg-black/50" @mousedown.self="answerOverwrite(false)">
      <div class="w-[380px] bg-neutral-900 border border-amber-500/40 rounded-xl shadow-2xl p-4">
        <div class="flex items-start gap-2 mb-3">
          <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div class="flex-1">
            <p class="text-[12px] text-neutral-100 font-bold">Overwrite slot {{ overwriteAsk.slot }}?</p>
            <p class="text-[11px] text-neutral-400 mt-1">It holds <span class="font-mono text-teal-300">{{ overwriteAsk.previous || '(no name)' }}</span>, not Init. It will be replaced by <span class="font-mono text-amber-300">{{ overwriteAsk.name }}</span>.</p>
            <p v-if="overwriteAsk.auto" class="text-[10px] text-neutral-500 mt-1">Auto writes every change there — you won't be asked again for this slot in this session.</p>
          </div>
          <button @click="answerOverwrite(false)" class="text-neutral-500 hover:text-white"><X class="w-3.5 h-3.5" /></button>
        </div>
        <div class="flex justify-end gap-2">
          <button @click="answerOverwrite(false)" class="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px]">Cancel</button>
          <button @click="answerOverwrite(true)" class="flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black text-[11px] font-bold">
            <Upload class="w-3 h-3" /> Overwrite
          </button>
        </div>
      </div>
    </div>

    <!-- Sound Design: copy the panel to the Init slot, or start from the Init sound -->
    <div v-if="designAsk" class="absolute inset-0 z-40 flex items-center justify-center bg-black/50" @mousedown.self="designAsk = false">
      <div class="w-[380px] bg-neutral-900 border border-amber-500/40 rounded-xl shadow-2xl p-4">
        <div class="flex items-start gap-2 mb-3">
          <SlidersHorizontal class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div class="flex-1">
            <p class="text-[12px] text-neutral-100 font-bold">Sound Design</p>
            <p class="text-[11px] text-neutral-400 mt-1">A new sound on the MicroFreak's first <span class="text-neutral-200">Init</span> slot. Write to slot follows it: knobs, Mod Matrix, LEDs and name are stored there with <span class="text-amber-300">Write</span> (or Auto).</p>
          </div>
          <button @click="designAsk = false" class="text-neutral-500 hover:text-white"><X class="w-3.5 h-3.5" /></button>
        </div>
        <div class="flex flex-col gap-2">
          <button @click="startDesign('init')" class="text-left px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700">
            <p class="text-[11px] font-bold text-amber-300">1. Init</p>
            <p class="text-[10px] text-neutral-400">Start from the Init sound (read into the panel).</p>
          </button>
          <button @click="startDesign('copy')" class="text-left px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700">
            <p class="text-[11px] font-bold text-teal-300">2. Copy current preset</p>
            <p class="text-[10px] text-neutral-400"><template v-if="loaded?.matrix">Preset {{ loaded.preset }} · {{ loaded.name }}, with your changes, written to the Init slot.</template><template v-else>No preset loaded: the panel's knobs over the Init sound.</template></p>
          </button>
          <button @click="startDesign('generate')" class="text-left px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700">
            <p class="text-[11px] font-bold text-sky-300">3. Generate</p>
            <p class="text-[10px] text-neutral-400">A new {{ character }} (the generator's character) over the Init sound, written there.</p>
          </button>
        </div>
      </div>
    </div>

    <!-- Sound Design: the synth's preset changed (a Program Change from Virtual Device, Multi Sound…) -->
    <div v-if="presetChanged" class="absolute inset-0 z-40 flex items-center justify-center bg-black/50" @mousedown.self="presetChanged = null">
      <div class="w-[380px] bg-neutral-900 border border-amber-500/40 rounded-xl shadow-2xl p-4">
        <div class="flex items-start gap-2 mb-3">
          <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div class="flex-1">
            <p class="text-[12px] text-neutral-100 font-bold">Current Preset on the Hardware is changed.</p>
            <p class="text-[11px] font-mono text-teal-300 mt-1">Preset {{ presetChanged.preset }}<template v-if="presetChanged.name"> · {{ presetChanged.name }}</template></p>
            <p class="text-[10px] text-neutral-500">from {{ presetChanged.source }} · CH {{ presetChanged.ch + 1 }}</p>
            <p class="text-[11px] text-neutral-400 mt-2">You are in Sound Design: keep the panel's sound first.</p>
          </div>
          <button @click="presetChanged = null" class="text-neutral-500 hover:text-white"><X class="w-3.5 h-3.5" /></button>
        </div>
        <div class="flex flex-col gap-2">
          <button @click="snapshotChanged" :disabled="presetChanged.saved" class="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-black text-[11px] font-bold disabled:opacity-60">
            <Save class="w-3 h-3" /> {{ presetChanged.saved ? 'Snapshot created' : '1. Create a snapshot' }}
          </button>
          <div class="flex justify-end gap-2">
            <button @click="presetChanged = null" class="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px]">Keep editing</button>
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
</template>
