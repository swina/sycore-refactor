<script setup>
// MicroFreak Editor — the hardware front panel: only the controls the editor sends (its CCs)
// are on it, where they are on the unit. The LEDs (filter type, Cycling Env mode, LFO shape,
// Sync, Amp Mod, Arp / Seq settings) have no CC: edited here, written with Write to slot.
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Lock, Save, Camera, ChevronUp, ChevronDown } from 'lucide-vue-next'
import HwKnob from '@/components/ui/HwKnob.vue'
import { ED_PARAMS, typeToCc, ccToType, OSC_COUNT, categoryOf } from '@/lib/microfreak/editor'
import { OSC_TYPES, MATRIX_ROWS, MATRIX_COLS } from '@/lib/microfreak/sysex'
import { useMidiContextMenu } from '@/composables/useMidiContextMenu'
import { useMappingStore } from '@/stores/useMappingStore'
import { MF_CATEGORY_PARAM, MF_PRESET_PREV, MF_PRESET_NEXT, mfKnobParam } from '@/lib/microfreak/editor'
import { cyclingPath, lfoPath, shapeOf, CYC_MODES } from '@/lib/microfreak/env-shapes'
import AdsrEnvelope from '@/components/AdsrEnvelope.vue'
import FilterEnvelope from '@/components/FilterEnvelope.vue'

const props = defineProps({
  values:   { type: Object, required: true },
  fromDump: { type: Object, required: true },   // Set of ids
  locked:   { type: Object, required: true },   // Set of ids
  loaded:   { type: Object, default: null },    // { preset, name, category, info }
  /** The Mod Matrix being edited for Write to slot (modMatrix's shape); null: the loaded one, read-only. */
  matrixEdit: { type: Array, default: null },
  /** The LEDs being edited for Write to slot: { filterType, cycMode, lfoShape } indices; null: read-only. */
  selEdit: { type: Object, default: null },
  /** Matrix Assign 1–3's destinations: [{ name, changed }] (empty: no preset loaded). */
  assignInfo: { type: Array, default: () => [] },
  /** Octave shift of the notes sent to the MicroFreak (−octMax..octMax), as the unit's Octave buttons. */
  octave: { type: Number, default: 0 },
  octMax: { type: Number, default: 3 },
  /** A MicroFreak to play (Preset − / +, Octave enabled). */
  canPlay: { type: Boolean, default: false },
  /** Category browsing: { name, pos, total, count } of the current preset (null: no bank list with categories). */
  category: { type: Object, default: null },
  /** The name / category the next write gives the preset (Generate, typed, picked), when not the stored ones: null. */
  pending: { type: Object, default: null },
  /** Changes not written to the synth yet (knobs, Matrix, LEDs…): the display goes amber and the name takes a *, as on the unit. */
  unsaved: { type: Number, default: 0 },
  /** The current slot can be written (an Init slot or one of yours): Save enabled. */
  canSave: { type: Boolean, default: false },
})
const emit = defineEmits(['set', 'lock', 'cell', 'sel', 'cell-drag', 'clean-matrix', 'octave', 'step', 'snapshot', 'category', 'save'])

// Category button: right-click → MIDI Learn (a button steps, a knob picks by value)
const { openMenu } = useMidiContextMenu()
const mappingStore = useMappingStore()
const categoryMark = computed(() => {
  if (mappingStore.learningParamName === MF_CATEGORY_PARAM) return 'bg-orange-500 animate-pulse'
  const mapped = Object.values(mappingStore.midiMappings ?? {}).some(m => (typeof m === 'object' ? m?.paramName : m) === MF_CATEGORY_PARAM)
  return mapped ? 'bg-teal-400' : ''
})
const learnCategory = e => openMenu(e, { name: MF_CATEGORY_PARAM, label: 'MicroFreak Editor: Category' })
// MIDI Learn of the knobs and Preset − / + (right-click), less mouse: a learning knob pulses, a mapped one has a ring
const mappedNames = computed(() => new Set(Object.values(mappingStore.midiMappings ?? {}).map(m => (typeof m === 'object' ? m?.paramName : m)).filter(Boolean)))
const learnMark = name => (mappingStore.learningParamName === name ? 'mf-learning' : mappedNames.value.has(name) ? 'mf-mapped' : '')
const knobMark = id => learnMark(mfKnobParam(id))
const learnKnob = (e, id) => openMenu(e, { name: mfKnobParam(id), label: `MicroFreak Editor: ${P[id]?.label ?? id}` })
const learnPreset = (e, d) => openMenu(e, { name: d > 0 ? MF_PRESET_NEXT : MF_PRESET_PREV, label: `MicroFreak Editor: Preset ${d > 0 ? '+' : '−'}` })

const P = Object.fromEntries(ED_PARAMS.map(p => [p.id, p]))
const ring = id => (props.fromDump.has(id) ? '#2dd4bf' : '#f59e0b')

// the display shows the control being moved, then the preset again
const touched = ref(null)
let touchTimer = 0
function set(id, v) {
  emit('set', P[id], v)
  touched.value = { label: P[id].label, sec: P[id].section, value: id === 'type' ? OSC_TYPES[ccToType(v)] : v, shape: shapeOf(id) }
  clearTimeout(touchTimer)
  touchTimer = setTimeout(() => { touched.value = null }, touched.value.shape ? 2500 : 1500)
}
// the Envelope, the Cycling Envelope, the filter: drawn on the display while their knobs (or LEDs) move
const SHAPE_W = 176, SHAPE_H = 44
const SHAPE_COLOR = '#7dd3fc'
const shapeSvg = computed(() => {
  const t = touched.value?.shape
  if (t === 'cyc') { const d = cyclingPath(props.values, sel.value.cycMode ?? 0, SHAPE_W, SHAPE_H); return { kind: t, d, fill: `${d} L${SHAPE_W} ${SHAPE_H} L0 ${SHAPE_H} Z` } }
  // the LFO: the rate the unit follows (Sync on: the synced knob), its shape; filled to the middle line
  if (t === 'lfo') {
    const rate = sel.value.lfoSync ? props.values.lfo_sync : props.values.lfo_rate
    const d = lfoPath(sel.value.lfoShape ?? 0, rate, SHAPE_W, SHAPE_H)
    return { kind: t, d, fill: `${d} L${SHAPE_W} ${SHAPE_H / 2} L0 ${SHAPE_H / 2} Z`, mid: true }
  }
  return t ? { kind: t } : null
})
const LED_SHAPE = { lfoShape: ['LFO', i => LFO_SHAPES[i]], lfoSync: ['LFO', i => (i ? 'Sync on — the synced rate' : 'Sync off — Rate (free)')], filterType: ['Filter', i => FILTER_TYPES[i]], cycMode: ['Cycling Env', i => CYC_MODES[i]], ampMod: ['Envelope', i => (i ? 'Amp Mod on' : 'Amp Mod off')] }
/** An LED that changes a drawing (filter type, Cycling Env mode, Amp Mod): the display shows it. */
function touchLed(k, i) {
  const d = LED_SHAPE[k]
  if (!d || !props.selEdit) return
  touched.value = { sec: d[0], label: d[1](i), value: '', shape: shapeOf(k) }
  clearTimeout(touchTimer)
  touchTimer = setTimeout(() => { touched.value = null }, 2500)
}
const oscIdx = computed(() => ccToType(props.values.type))
// the preset's sequences (read after the controls): SEQ A·B, the selected one first-marked
const seqText = computed(() => {
  const q = props.loaded?.seqs
  if (!q || (!q.A.notes && !q.B.notes)) return ''
  const part = id => (q[id].notes ? `${q[id].selected ? '▸' : ''}${id}` : '')
  return `SEQ ${[part('A'), part('B')].filter(Boolean).join('·')}`
})
const seqTitle = computed(() => {
  const q = props.loaded?.seqs
  if (!q) return ''
  const one = id => `Seq ${id}: ${q[id].notes ? `${q[id].notes} steps with notes, up to step ${q[id].last}` : 'empty'}${q[id].selected ? ' — selected on the unit (▸)' : ''}`
  const sync = sel.value.arpSync == null ? '' : sel.value.arpSync ? ' Tempo: Sync on — it follows the MIDI clock it gets (SY.CORE\'s BPM), at the small Rate knob\'s division.' : ' Tempo: Sync off — its own Rate knob (free), not SY.CORE\'s BPM.'
  return `${one('A')} · ${one('B')}.${sync}`
})
function setType(i) { set('type', typeToCc(Math.max(1, Math.min(OSC_COUNT - 1, i)))) }

// read-only LEDs from the loaded preset
const info = computed(() => Object.fromEntries((props.loaded?.info ?? []).map(i => [i.label, i.value])))
// LEDs: the loaded preset's, or the ones picked here (a click; written with Write to slot)
const FILTER_TYPES = ['LPF', 'BPF', 'HPF']
const sel = computed(() => props.selEdit ?? props.loaded?.selectors ?? {})
const selChanged = (k, i) => !!props.selEdit && props.selEdit[k] === i && props.loaded?.selectors?.[k] !== i
const pick = (k, i) => { if (props.selEdit) { emit('sel', k, i); touchLed(k, i) } }
/** Which rate knob the unit follows: 'free' (Sync off), 'sync' (on), null (not known: no preset). */
const rateMode = k => (sel.value[k] == null ? null : sel.value[k] ? 'sync' : 'free')
const syncTitle = k => `Sync ${sel.value[k] ? 'on' : 'off'} — the unit follows ${sel.value[k] ? 'the synced rate (the small knob)' : 'Rate (free)'}; the other knob does nothing. No CC: ${props.selEdit ? 'click to switch, written with Write to slot' : 'load a preset to edit it'}`
const ledTitle = what => (props.selEdit ? `${what} — no CC: click to pick, written with Write to slot` : `${what} — no CC: load a preset to edit it`)
// Mod matrix: sources as rows, destinations as columns, as on the unit. No CC: edited here it is
// written with Write to slot (drag a cell up / down, Shift fine; click to type).
const M_SRC = Object.values(MATRIX_COLS)
const M_DST = Object.values(MATRIX_ROWS)
const amountIn = (m, dst, src) => m?.find(r => r.row === dst)?.cells.find(c => c.col === src)?.amount ?? 0
const matrix = computed(() => {
  const m = props.matrixEdit ?? props.loaded?.matrix
  if (!m) return null
  return M_SRC.map(src => ({ src, cells: M_DST.map(dst => amountIn(m, dst, src)) }))
})
/** The Assign column `di` (Assign 1–3 are the last three destinations): its destination, if a preset is loaded. */
const assignOf = di => (props.loaded && di >= M_DST.length - 3 ? props.assignInfo[di - (M_DST.length - 3)] ?? null : null)
const matrixUsed = computed(() => !!matrix.value?.some(r => r.cells.some(a => a)))
const cellChanged = (src, i) => !!props.matrixEdit && amountIn(props.matrixEdit, M_DST[i], src) !== amountIn(props.loaded?.matrix, M_DST[i], src)
const editingCell = ref(null)       // `${src}|${i}`: the cell typed into
/** The display, as on the unit: Source › Target (an Assign with its destination) › Value. */
function showCell(src, i, a) {
  const as = assignOf(i)
  touched.value = { sec: src, label: as ? `${M_DST[i]} · ${as.name}` : M_DST[i], value: `${a > 0 ? '+' : ''}${a}%` }
  clearTimeout(touchTimer)
  touchTimer = setTimeout(() => { touched.value = null }, 2500)
}
function cellDown(e, src, i, a) {
  showCell(src, i, a)
  if (!props.matrixEdit) return
  e.preventDefault()
  const y0 = e.clientY
  let moved = false
  const move = ev => {
    const dy = y0 - ev.clientY
    if (!moved && Math.abs(dy) < 3) return
    if (!moved) emit('cell-drag', true)
    moved = true
    const v = Math.max(-100, Math.min(100, Math.round(a + dy * (ev.shiftKey ? 0.25 : 1))))
    showCell(src, i, v)
    emit('cell', M_DST[i], src, v)
  }
  const up = () => {
    removeEventListener('mousemove', move); removeEventListener('mouseup', up)
    if (moved) emit('cell-drag', false)
    else editingCell.value = `${src}|${i}`
  }
  addEventListener('mousemove', move)
  addEventListener('mouseup', up)
}
function cellTyped(src, i, typed) {
  editingCell.value = null
  const n = Math.round(Number(typed))
  if (!Number.isFinite(n)) return
  const v = Math.max(-100, Math.min(100, n))
  showCell(src, i, v)
  emit('cell', M_DST[i], src, v)
}
const focusEl = el => { if (el) { el.focus(); el.select() } }
const cellStyle = a => (a ? { background: a > 0 ? '#2dd4bf' : '#fb7185', opacity: 0.35 + Math.min(1, Math.abs(a) / 100) * 0.65 } : {})
const LFO_SHAPES = ['Sine', 'Tri', 'Saw', 'Square', 'S&H', 'Slew S&H']
// Arp / Seq + Amp Mod (no CC; written with Write to slot). Orders and value meanings unverified on the unit.
const ARP_DIRS = ['Up', 'Order', 'Rand', 'Pattern']
const toggle = k => pick(k, sel.value[k] ? 0 : 1)
const has = k => sel.value[k] != null
/** Discrete settings as small knobs: key, label, max index, shown value. */
const STEPS = [
  { k: 'arpRange', label: 'Oct', max: 3, show: i => `${i + 1}` },
  { k: 'arpSwing', label: 'Swing', max: 25, show: i => `${50 + i}%` },
  { k: 'seqLength', label: 'Length', max: 60, show: i => `${i + 4}` },
  { k: 'seqGate', label: 'Gate', max: 80, show: i => `${Math.round((i / 80) * 100)}%` },
]
const stepChanged = k => !!props.selEdit && props.selEdit[k] !== props.loaded?.selectors?.[k]
function setStep(s, i) {
  pick(s.k, i)
  touched.value = { label: s.label, sec: 'Arp / Seq', value: s.show(i) }
  clearTimeout(touchTimer)
  touchTimer = setTimeout(() => { touched.value = null }, 1500)
}

// Spice: a strip, drag across
function spiceDown(e) {
  if (e.button !== 0) return            // right-click: MIDI Learn
  const el = e.currentTarget
  const at = ev => { const r = el.getBoundingClientRect(); set('spice', Math.round(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * 127)) }
  at(e)
  const up = () => { removeEventListener('mousemove', at); removeEventListener('mouseup', up) }
  addEventListener('mousemove', at)
  addEventListener('mouseup', up)
}

// the panel is drawn at W×H and scaled to fit the window (width and height), so the
// editor's status line stays in view; below 0.5 the body scrolls instead. The Sequence section
// (slot) never changes its size: it takes the room between Arp / Seq settings and Spice, scrolling in it
const W = 1020, H = 664
const LS_SPICE = 'SYCORE_MF_SPICE_OPEN'
const spiceOpen = ref((() => { try { return localStorage.getItem(LS_SPICE) === '1' } catch { return false } })())
watch(spiceOpen, v => { try { localStorage.setItem(LS_SPICE, v ? '1' : '0') } catch {} })
const host = ref(null)
const scale = ref(1)
let ro = null
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    const { width, height } = e.contentRect
    scale.value = Math.max(0.5, Math.min(1.6, width / W, height > 0 ? height / H : Infinity))
  })
  ro.observe(host.value)
})
onUnmounted(() => { ro?.disconnect(); clearTimeout(touchTimer) })

const knob = (id, size = 46, cap = 'dark', label = null) => ({ id, size, cap, label: label ?? P[id].label })
const rows = {
  osc: [knob('type', 52, 'orange'), knob('wave', 52, 'orange'), knob('timbre', 52, 'orange'), knob('shape', 52, 'orange')],
  filter: [knob('cutoff', 64, 'dark'), knob('reso', 48, 'dark')],
  cyc: [knob('cyc_rise', 48, 'dark', 'Rise'), knob('cyc_fall', 48, 'dark', 'Fall'), knob('cyc_hold', 48, 'dark', 'Hold / Sustain'), knob('cyc_amount', 48, 'dark')],
  env: [knob('env_attack', 48, 'dark'), knob('env_decay', 48, 'dark'), knob('env_sustain', 48, 'dark'), knob('env_filter', 48, 'dark', 'Filter Amt')],
}
</script>

<template>
  <div ref="host" class="w-full h-full">
    <div :style="{ width: `${W * scale}px`, height: `${H * scale}px` }" class="mx-auto">
      <div class="mf-panel origin-top-left flex flex-col" :style="{ width: `${W}px`, height: `${H}px`, transform: `scale(${scale})` }">
        <!-- Top: logo + display -->
        <div class="flex items-center justify-between px-5 pt-2 h-[104px]">
          <div class="flex items-center gap-4">
            <div class="flex flex-col leading-tight tracking-[0.25em] text-neutral-500"><span class="text-[13px] font-black text-neutral-400">MICROFREAK</span><span class="text-[11px] font-normal">EDITOR</span></div>
            <div class="mf-knob">
              <HwKnob :class="knobMark('glide')" @contextmenu.prevent="learnKnob($event, 'glide')" :model-value="values.glide" :size="46" cap="dark" :ring="ring('glide')" :title="`Glide — CC ${P.glide.cc}`" @update:model-value="v => set('glide', v)" />
              <button class="mf-label" :class="{ 'text-rose-300': locked.has('glide') }" @click="emit('lock', 'glide')" title="Lock for Mutate"><Lock v-if="locked.has('glide')" class="w-2.5 h-2.5" />Glide</button>
            </div>
            <!-- Paraphonic (Utility › Preset on the unit): no CC, written with the preset -->
            <button class="mf-sync" data-mf-paraphonic :class="{ 'mf-pick': selEdit, 'mf-off': !has('paraphonic') }" :title="ledTitle(`Paraphonic ${sel.paraphonic ? 'on — up to 4 notes' : 'off — one note at a time'}`)" @click="toggle('paraphonic')">
              <span class="mf-led" :class="{ on: sel.paraphonic === 1, changed: stepChanged('paraphonic') && sel.paraphonic === 1 }" :style="stepChanged('paraphonic') && sel.paraphonic !== 1 ? { boxShadow: '0 0 0 1.5px #f59e0b' } : {}" />Paraphonic
            </button>
            <div class="mf-matrix" :title="matrixEdit ? 'Mod Matrix (%) — drag a cell up / down (Shift: fine) or click to type; written with Write to slot' : 'Mod Matrix of the loaded preset (%) — load a preset to edit it'">
              <div class="grid items-center" :style="{ gridTemplateColumns: `58px repeat(${M_DST.length}, 38px)` }">
                <button v-if="matrixEdit" class="mf-mclean" :disabled="!matrixUsed" @click="emit('clean-matrix')"
                  title="Clean Matrix: every amount to 0 (written with Write to slot, or Auto)">CLEAN</button>
                <span v-else />
                <span v-for="(d, di) in M_DST" :key="d" class="text-neutral-300 text-center leading-none pb-1 whitespace-nowrap" :class="d.length > 6 ? 'text-[8px] tracking-tighter' : 'text-[9px]'"
                  :title="assignOf(di) ? `${d} → ${assignOf(di).name} (destination: set it in Write to slot)` : d">
                  {{ d }}<span v-if="assignOf(di)" class="block text-[8px] truncate max-w-[38px] mx-auto pt-px" :class="assignOf(di).changed ? 'text-amber-300' : 'text-sky-300/80'">{{ assignOf(di).name }}</span>
                </span>
                <template v-for="r in (matrix ?? M_SRC.map(src => ({ src, cells: M_DST.map(() => 0) })))" :key="r.src">
                  <span class="text-[10px] text-neutral-300 leading-[14px] whitespace-nowrap">{{ r.src }}</span>
                  <span v-for="(a, i) in r.cells" :key="i" class="flex justify-center">
                    <input v-if="editingCell === `${r.src}|${i}`" :ref="focusEl" :value="a" type="text" inputmode="numeric"
                      class="mf-mcell mf-mcell-input" @keydown.enter="cellTyped(r.src, i, $event.target.value)" @keydown.esc="editingCell = null"
                      @blur="editingCell === `${r.src}|${i}` && cellTyped(r.src, i, $event.target.value)" @mousedown.stop />
                    <span v-else class="mf-mcell" :class="{ 'mf-mcell-edit': matrixEdit, 'mf-mcell-changed': cellChanged(r.src, i) }" :style="cellStyle(a)"
                      :title="`${r.src} → ${M_DST[i]}${assignOf(i) ? ` (${assignOf(i).name})` : ''}: ${a}%`" @mousedown="cellDown($event, r.src, i, a)">{{ a ? a : '' }}</span>
                  </span>
                </template>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <div class="self-end mb-1 mr-2 flex flex-col items-stretch gap-1.5 w-[104px]">
              <!-- Category: the next category of the MicroFreak's bank list, its first preset (right-click: MIDI Learn) -->
              <button class="relative flex flex-col items-start px-2 py-1 rounded-lg border border-sky-500/40 bg-neutral-900 hover:border-sky-300 text-left disabled:opacity-40"
                :disabled="!canPlay || !category?.total"
                :title="category?.total ? `Category: the next one (${category.total} in the bank list) — the MicroFreak goes to its first preset (right-click: MIDI Learn)` : 'No categories: Sync the bank (Multi Sound) — right-click: MIDI Learn'"
                @click="emit('category', 1)" @contextmenu.prevent="learnCategory">
                <span class="text-[8px] tracking-widest text-neutral-500">CATEGORY<template v-if="category?.pos"> · {{ category.pos }}/{{ category.count }}</template></span>
                <span class="text-[11px] font-bold text-sky-200 truncate w-full">{{ category?.name || '—' }} ›</span>
                <span v-if="categoryMark" class="absolute top-1 right-1 w-1.5 h-1.5 rounded-full" :class="categoryMark" />
              </button>
              <!-- Save: the slot written now, as Write to slot does (name, category, Matrix, LEDs…) · Snapshot: the knobs kept in SY.CORE -->
              <div class="flex gap-1">
                <button data-mf-save class="flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold disabled:opacity-40 disabled:cursor-default"
                  :class="(unsaved || pending) && canSave ? 'bg-amber-500 hover:bg-amber-400 text-black' : 'bg-neutral-800 text-neutral-400'"
                  :disabled="!loaded || !canSave || !(unsaved || pending)"
                  :title="!loaded ? 'No preset loaded' : !canSave ? 'A preset of the bank is never overwritten: New preset › Copy of the current one (to the first free Init slot), or Save on the MicroFreak' : (unsaved || pending) ? `Save: write the ${unsaved || 1} change${(unsaved || 1) === 1 ? '' : 's'} to slot ${loaded.preset} now (as Write to slot)` : 'Saved: nothing to write'"
                  @click="emit('save')"><Save class="w-3 h-3" /> Save</button>
                <button class="w-7 flex items-center justify-center rounded-lg bg-teal-600/80 hover:bg-teal-500 text-black" title="Snapshot: keep the knobs in SY.CORE (Snapshots menu)" @click="emit('snapshot')"><Camera class="w-3.5 h-3.5" /></button>
              </div>
            </div>
            <!-- Preset − / + : the synth to the previous / next slot (Program Change), read into the editor -->
            <div class="flex flex-col gap-1.5 items-center">
              <button class="mf-btn" :disabled="!canPlay" title="Next preset (+) in the current category (every slot without a bank list): the MicroFreak goes there and the editor reads it — right-click: MIDI Learn" :class="learnMark(MF_PRESET_NEXT)" @click="emit('step', 1)" @contextmenu.prevent="learnPreset($event, 1)">+</button>
              <span class="text-[8px] tracking-widest text-neutral-500">PRESET</span>
              <button class="mf-btn" :disabled="!canPlay" title="Previous preset (−) in the current category (every slot without a bank list): the MicroFreak goes there and the editor reads it — right-click: MIDI Learn" :class="learnMark(MF_PRESET_PREV)" @click="emit('step', -1)" @contextmenu.prevent="learnPreset($event, -1)">−</button>
            </div>
            <div class="mf-display" :class="{ 'mf-unsaved': unsaved && loaded }" :title="unsaved && loaded ? `Not saved: ${unsaved} change${unsaved === 1 ? '' : 's'} not written to the synth yet — Write to slot, (the knobs aren't stored by Auto)` : ''">
              <template v-if="touched && shapeSvg">
                <div class="flex items-baseline gap-1.5 text-[9px] leading-tight truncate">
                  <span class="text-sky-300/70 uppercase tracking-widest">{{ touched.sec }}</span>
                  <span class="font-bold text-[11px]">{{ touched.label }}</span>
                  <span class="font-mono text-sky-200 ml-auto">{{ touched.value }}</span>
                </div>
                <!-- the S-1 Sound Engine's drawings (the Envelope: Decay is also the Release); the Cycling Envelope in their style -->
                <div class="mt-1" :style="{ width: `${SHAPE_W}px`, height: `${SHAPE_H}px` }" data-mf-shape>
                  <AdsrEnvelope v-if="shapeSvg.kind === 'env'" :attack="values.env_attack ?? 0" :decay="values.env_decay ?? 64" :sustain="values.env_sustain ?? 127" :release="values.env_decay ?? 64"
                    :width="SHAPE_W" :height="SHAPE_H" :color="SHAPE_COLOR" />
                  <FilterEnvelope v-else-if="shapeSvg.kind === 'filter'" :cutoff="values.cutoff ?? 127" :resonance="values.reso ?? 0" :type="FILTER_TYPES[sel.filterType ?? 0]"
                    :width="SHAPE_W" :height="SHAPE_H" :color="SHAPE_COLOR" />
                  <svg v-else :viewBox="`0 0 ${SHAPE_W} ${SHAPE_H}`" width="100%" height="100%">
                    <line v-if="shapeSvg.mid" x1="0" :y1="SHAPE_H / 2" :x2="SHAPE_W" :y2="SHAPE_H / 2" :stroke="SHAPE_COLOR" stroke-opacity="0.3" />
                    <path :d="shapeSvg.fill" :fill="SHAPE_COLOR" fill-opacity="0.4" />
                    <path :d="shapeSvg.d" fill="none" :stroke="SHAPE_COLOR" stroke-width="1.5" stroke-linejoin="round" />
                  </svg>
                </div>
              </template>
              <template v-else-if="touched">
                <div class="text-[9px] leading-tight text-sky-300/70 uppercase tracking-widest truncate">{{ touched.sec }}</div>
                <div class="text-[13px] leading-tight font-bold truncate my-0.5" :title="touched.label">{{ touched.label }}</div>
                <div class="text-[12px] leading-tight font-mono text-sky-200">{{ touched.value }}</div>
              </template>
              <template v-else-if="loaded">
                <div class="text-[9px] text-sky-300/70 uppercase tracking-widest">{{ categoryOf(pending ? pending.category ?? loaded.category : loaded.category) }} · {{ loaded.preset }}</div>
                <div class="text-[14px] font-bold truncate flex items-center gap-1" :title="pending ? `Not written yet: stored as &quot;${loaded.name}&quot; (${categoryOf(loaded.category)}) — Write or Auto gives it this name and category` : ''">
                  <span class="truncate">{{ pending ? pending.name || loaded.name : loaded.name }}</span><span v-if="unsaved" class="shrink-0">*</span>
                  <span v-if="pending" class="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                </div>
                <div class="text-[11px] font-mono text-sky-200/80 flex items-center gap-2">
                  <span>{{ OSC_TYPES[oscIdx] }}</span>
                  <span v-if="seqText" class="text-[9px] text-amber-300/90 truncate" :title="seqTitle">{{ seqText }}</span>
                </div>
              </template>
              <template v-else>
                <div class="text-[9px] text-sky-300/70 uppercase tracking-widest">Oscillator</div>
                <div class="text-[14px] font-bold">{{ OSC_TYPES[oscIdx] }}</div>
                <div class="text-[10px] text-sky-200/60">no preset loaded</div>
              </template>
            </div>
          </div>
        </div>

        <!-- Row 1 -->
        <div class="flex px-4 gap-0">
          <div class="mf-sec w-[330px]">
            <div class="mf-title">Digital Oscillator</div>
            <div class="flex justify-around">
              <div v-for="k in rows.osc" :key="k.id" class="mf-knob">
                <HwKnob :class="knobMark('type')" @contextmenu.prevent="learnKnob($event, 'type')" v-if="k.id === 'type'" :model-value="oscIdx" :min="1" :max="OSC_COUNT - 1" :default-val="1" :size="k.size" cap="orange" :ring="ring('type')" :title="`Type — CC ${P.type.cc}: ${OSC_TYPES[oscIdx]}`" @update:model-value="setType" />
                <HwKnob :class="knobMark(k.id)" @contextmenu.prevent="learnKnob($event, k.id)" v-else :model-value="values[k.id]" :size="k.size" :cap="k.cap" :ring="ring(k.id)" :title="`${k.label} — CC ${P[k.id].cc}`" @update:model-value="v => set(k.id, v)" />
                <button class="mf-label" :class="{ 'text-rose-300': locked.has(k.id) }" @click="emit('lock', k.id)" title="Lock for Mutate"><Lock v-if="locked.has(k.id)" class="w-2.5 h-2.5" />{{ k.label }}</button>
              </div>
            </div>
          </div>
          <div class="mf-sec w-[300px]">
            <div class="mf-title">Analog Filter</div>
            <div class="flex items-center justify-around">
              <div class="flex flex-col gap-1" :title="ledTitle('Filter type')">
                <div v-for="(t, i) in FILTER_TYPES" :key="t" class="flex items-center gap-1.5 text-[11px] text-neutral-300" :class="{ 'mf-pick': selEdit }" @click="pick('filterType', i)">
                  <span class="mf-led" :class="{ on: sel.filterType === i, changed: selChanged('filterType', i) }" />{{ t }}
                </div>
              </div>
              <div v-for="k in rows.filter" :key="k.id" class="mf-knob">
                <HwKnob :class="knobMark(k.id)" @contextmenu.prevent="learnKnob($event, k.id)" :model-value="values[k.id]" :size="k.size" :cap="k.cap" :ring="ring(k.id)" :title="`${k.label} — CC ${P[k.id].cc}`" @update:model-value="v => set(k.id, v)" />
                <button class="mf-label" :class="{ 'text-rose-300': locked.has(k.id) }" @click="emit('lock', k.id)" title="Lock for Mutate"><Lock v-if="locked.has(k.id)" class="w-2.5 h-2.5" />{{ k.label }}</button>
              </div>
            </div>
          </div>
          <div class="mf-sec w-[350px]">
            <div class="mf-title">Cycling Envelope</div>
            <div class="flex items-center justify-around">
              <div class="flex flex-col gap-1" :title="ledTitle('Mode')">
                <div v-for="(m, i) in ['Env', 'Run', 'Loop']" :key="m" class="flex items-center gap-1.5 text-[11px] text-neutral-300" :class="{ 'mf-pick': selEdit }" @click="pick('cycMode', i)">
                  <span class="mf-led" :class="{ on: sel.cycMode === i, changed: selChanged('cycMode', i) }" />{{ m }}
                </div>
              </div>
              <div v-for="k in rows.cyc" :key="k.id" class="mf-knob">
                <HwKnob :class="knobMark(k.id)" @contextmenu.prevent="learnKnob($event, k.id)" :model-value="values[k.id]" :size="k.size" :cap="k.cap" :ring="ring(k.id)" :title="`${k.label} — CC ${P[k.id].cc}`" @update:model-value="v => set(k.id, v)" />
                <button class="mf-label" :class="{ 'text-rose-300': locked.has(k.id) }" @click="emit('lock', k.id)" title="Lock for Mutate"><Lock v-if="locked.has(k.id)" class="w-2.5 h-2.5" />{{ k.label }}</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Row 2 -->
        <div class="flex px-4 mt-3">
          <div class="mf-sec w-[330px]">
            <div class="mf-title">Arp / Seq</div>
            <div class="flex items-end justify-center gap-5">
              <button class="mf-sync" :class="{ 'mf-pick': selEdit }" :title="syncTitle('arpSync')" @click="pick('arpSync', sel.arpSync ? 0 : 1)">
                <span class="mf-led" :class="{ on: sel.arpSync === 1, changed: selChanged('arpSync', sel.arpSync) }" />Sync
              </button>
              <div class="mf-knob" :class="{ 'mf-off': rateMode('arpSync') === 'sync' }">
                <HwKnob :class="knobMark('arp_rate')" @contextmenu.prevent="learnKnob($event, 'arp_rate')" :model-value="values.arp_rate" :size="60" cap="white" :ring="ring('arp_rate')" :title="`Rate (free) — CC ${P.arp_rate.cc}`" @update:model-value="v => set('arp_rate', v)" />
                <span class="mf-label">Rate</span>
              </div>
              <div class="mf-knob" :class="{ 'mf-off': rateMode('arpSync') === 'free' }">
                <HwKnob :class="knobMark('arp_sync')" @contextmenu.prevent="learnKnob($event, 'arp_sync')" :model-value="values.arp_sync" :size="36" cap="dark" :ring="ring('arp_sync')" :title="`Rate (sync) — CC ${P.arp_sync.cc}`" @update:model-value="v => set('arp_sync', v)" />
                <span class="mf-label">Sync</span>
              </div>
              <!-- Octave, right of the Arp as on the unit: moves the notes SY.CORE sends (the unit's own buttons don't move MIDI In) -->
              <div class="flex flex-col items-center gap-1 self-center"
                title="Octave: the notes SY.CORE sends to this MicroFreak move by octaves (the unit's own Octave buttons move only its keyboard, not MIDI In). Stays on with the editor closed, until the app reloads.">
                <div class="flex gap-1.5">
                  <button class="mf-btn" :disabled="!canPlay || octave <= -octMax" @click="emit('octave', octave - 1)">−</button>
                  <button class="mf-btn" :disabled="!canPlay || octave >= octMax" @click="emit('octave', octave + 1)">+</button>
                </div>
                <div class="flex gap-[3px]" @click="canPlay && emit('octave', 0)" :class="{ 'cursor-pointer': canPlay }">
                  <span v-for="o in octMax * 2 + 1" :key="o" class="mf-oct-led" :class="{ on: o - 1 - octMax === octave, zero: o - 1 === octMax }" />
                </div>
                <span class="mf-label">Oct {{ octave > 0 ? `+${octave}` : octave }}</span>
              </div>
            </div>
          </div>
          <div class="mf-sec w-[300px]">
            <div class="mf-title">LFO</div>
            <div class="flex items-end justify-around">
              <div class="grid grid-cols-2 gap-x-3 gap-y-1 self-center" :title="ledTitle('Shape')">
                <div v-for="(s, i) in LFO_SHAPES" :key="s" class="flex items-center gap-1 text-[10px] text-neutral-300" :class="{ 'mf-pick': selEdit }" @click="pick('lfoShape', i)">
                  <span class="mf-led" :class="{ on: sel.lfoShape === i, changed: selChanged('lfoShape', i) }" />{{ s }}
                </div>
              </div>
              <button class="mf-sync" :class="{ 'mf-pick': selEdit }" :title="syncTitle('lfoSync')" @click="pick('lfoSync', sel.lfoSync ? 0 : 1)">
                <span class="mf-led" :class="{ on: sel.lfoSync === 1, changed: selChanged('lfoSync', sel.lfoSync) }" />Sync
              </button>
              <div class="mf-knob" :class="{ 'mf-off': rateMode('lfoSync') === 'sync' }">
                <HwKnob :class="knobMark('lfo_rate')" @contextmenu.prevent="learnKnob($event, 'lfo_rate')" :model-value="values.lfo_rate" :size="56" cap="white" :ring="ring('lfo_rate')" :title="`Rate (free) — CC ${P.lfo_rate.cc}`" @update:model-value="v => set('lfo_rate', v)" />
                <button class="mf-label" :class="{ 'text-rose-300': locked.has('lfo_rate') }" @click="emit('lock', 'lfo_rate')" title="Lock for Mutate"><Lock v-if="locked.has('lfo_rate')" class="w-2.5 h-2.5" />Rate</button>
              </div>
              <div class="mf-knob" :class="{ 'mf-off': rateMode('lfoSync') === 'free' }">
                <HwKnob :class="knobMark('lfo_sync')" @contextmenu.prevent="learnKnob($event, 'lfo_sync')" :model-value="values.lfo_sync" :size="34" cap="dark" :ring="ring('lfo_sync')" :title="`Rate (sync) — CC ${P.lfo_sync.cc}`" @update:model-value="v => set('lfo_sync', v)" />
                <span class="mf-label">Sync</span>
              </div>
            </div>
          </div>
          <div class="mf-sec w-[350px]">
            <div class="mf-title">Envelope</div>
            <div class="flex justify-around">
              <button class="mf-sync" :class="{ 'mf-pick': selEdit, 'mf-off': !has('ampMod') }" :title="ledTitle(`Amp Mod ${sel.ampMod ? 'on — the Envelope drives the amp' : 'off — the Envelope is only a modulation source'}`)" @click="toggle('ampMod')">
                <span class="mf-led" :class="{ on: sel.ampMod === 1, changed: stepChanged('ampMod') && sel.ampMod === 1 }" :style="stepChanged('ampMod') && sel.ampMod !== 1 ? { boxShadow: '0 0 0 1.5px #f59e0b' } : {}" />Amp Mod
              </button>
              <div v-for="k in rows.env" :key="k.id" class="mf-knob">
                <HwKnob :class="knobMark(k.id)" @contextmenu.prevent="learnKnob($event, k.id)" :model-value="values[k.id]" :size="k.size" :cap="k.cap" :ring="ring(k.id)" :title="`${k.label} — CC ${P[k.id].cc}`" @update:model-value="v => set(k.id, v)" />
                <button class="mf-label" :class="{ 'text-rose-300': locked.has(k.id) }" @click="emit('lock', k.id)" title="Lock for Mutate"><Lock v-if="locked.has(k.id)" class="w-2.5 h-2.5" />{{ k.label }}</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Row 3: Arp / Seq settings (no CC) -->
        <div class="flex px-4 mt-3">
          <div class="mf-sec w-full">
            <div class="mf-title">Arp / Seq settings</div>
            <div class="flex items-center justify-around">
              <button v-for="t in [['arpOn', 'Arp'], ['seqOn', 'Seq'], ['hold', 'Hold']]" :key="t[0]" class="mf-sync" :class="{ 'mf-pick': selEdit, 'mf-off': !has(t[0]) }"
                :title="ledTitle(`${t[1]} ${sel[t[0]] ? 'on' : 'off'}`)" @click="toggle(t[0])">
                <span class="mf-led" :class="{ on: sel[t[0]] === 1, changed: stepChanged(t[0]) && sel[t[0]] === 1 }" :style="stepChanged(t[0]) && sel[t[0]] !== 1 ? { boxShadow: '0 0 0 1.5px #f59e0b' } : {}" />{{ t[1] }}
              </button>
              <div class="grid grid-cols-2 gap-x-3 gap-y-1" :class="{ 'mf-off': !has('arpDir') }" :title="ledTitle('Arp direction')">
                <div v-for="(d, i) in ARP_DIRS" :key="d" class="flex items-center gap-1 text-[10px] text-neutral-300" :class="{ 'mf-pick': selEdit }" @click="pick('arpDir', i)">
                  <span class="mf-led" :class="{ on: sel.arpDir === i, changed: selChanged('arpDir', i) }" />{{ d }}
                </div>
              </div>
              <div v-for="s in STEPS" :key="s.k" class="mf-knob" :class="{ 'mf-off': !has(s.k) }">
                <HwKnob :model-value="sel[s.k] ?? 0" :min="0" :max="s.max" :default-val="sel[s.k] ?? 0" :size="38" cap="dark"
                  :ring="stepChanged(s.k) ? '#f59e0b' : '#38bdf8'" :title="ledTitle(`${s.label}: ${has(s.k) ? s.show(sel[s.k]) : '—'}`)"
                  @update:model-value="v => selEdit && setStep(s, v)" />
                <span class="mf-label">{{ s.label }} <span class="font-mono text-neutral-400 ml-1">{{ has(s.k) ? s.show(sel[s.k]) : '—' }}</span></span>
              </div>
              <div class="flex flex-col items-center gap-1" :title="ledTitle('Smooth per modulation lane')">
                <div class="flex gap-2">
                  <button v-for="n in 4" :key="n" class="mf-sync" :class="{ 'mf-pick': selEdit, 'mf-off': !has(`seqSmooth${n}`) }" @click="toggle(`seqSmooth${n}`)">
                    <span class="mf-led" :class="{ on: sel[`seqSmooth${n}`] === 1, changed: stepChanged(`seqSmooth${n}`) && sel[`seqSmooth${n}`] === 1 }" :style="stepChanged(`seqSmooth${n}`) && sel[`seqSmooth${n}`] !== 1 ? { boxShadow: '0 0 0 1.5px #f59e0b' } : {}" />{{ n }}
                  </button>
                </div>
                <span class="mf-label">Smooth</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Row 4: Sequence (the editor's MicroFreakSequenceView) -->
        <div v-if="$slots.sequence" class="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-5 mt-1 pb-1" data-mf-panel-seq><slot name="sequence" /></div>
        <div v-else class="flex-1" />

        <!-- Bottom strip: Spice -->
        <!-- folded: a thin strip (SPICE ▴ and its value), the panel's height to the rows above — remembered -->
        <button v-if="!spiceOpen" type="button" data-mf-spice-open class="shrink-0 h-[14px] mf-strip flex items-center px-5 gap-2 text-left" title="Spice (and the note on what has no CC): open" @click="spiceOpen = true">
          <span class="text-[9px] font-bold tracking-widest text-amber-200/80">SPICE</span>
          <span class="text-[9px] font-mono text-amber-100/60">{{ values.spice }}</span>
          <ChevronUp class="w-3 h-3 text-amber-200/70" />
        </button>
        <div v-else class="shrink-0 h-[30px] mf-strip flex items-center px-5 gap-4">
          <button type="button" class="text-amber-200/70 hover:text-amber-100" title="Fold the Spice strip" @click="spiceOpen = false"><ChevronDown class="w-3.5 h-3.5" /></button>
          <span class="text-[11px] font-bold tracking-widest text-amber-200/80">SPICE</span>
          <div class="relative w-[260px] h-[18px] rounded bg-black/60 border border-amber-700/60 cursor-ew-resize" :class="knobMark('spice')" :title="`Spice — CC ${P.spice.cc} (right-click: MIDI Learn)`" @mousedown.prevent="spiceDown" @contextmenu.prevent="learnKnob($event, 'spice')">
            <div class="absolute inset-y-0 left-0 rounded" :style="{ width: `${(values.spice / 127) * 100}%`, background: ring('spice'), opacity: 0.75 }" />
          </div>
          <span class="text-[10px] font-mono text-amber-100/70 w-8">{{ values.spice }}</span>
          <span class="ml-auto text-[10px] text-neutral-400">LEDs, Arp / Seq settings and Matrix: no CC — written with Write to slot</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mf-panel {
  position: relative;
  background: linear-gradient(180deg, #2e2e31 0%, #242427 60%, #1f1f22 100%);
  border: 1px solid #3f3f46;
  border-radius: 10px;
  box-shadow: inset 0 1px 0 #ffffff14, 0 8px 24px #0008;
  overflow: hidden;
}
.mf-sec { padding: 0 8px; }
.mf-title {
  display: flex; align-items: center; gap: 8px;
  font-size: 11px; font-weight: 800; letter-spacing: 0.18em; text-transform: uppercase;
  color: #e5e5e5; margin-bottom: 8px; white-space: nowrap;
}
.mf-title::before, .mf-title::after { content: ''; flex: 1; height: 1px; background: #71717a; }
.mf-knob { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.mf-label {
  display: flex; align-items: center; gap: 2px;
  font-size: 11px; color: #e4e4e7; white-space: nowrap; line-height: 1;
}
button.mf-label:hover { color: #fff; }
.mf-led { width: 8px; height: 8px; border-radius: 9999px; background: #3f3f46; box-shadow: inset 0 0 1px #000; }
.mf-led.on { background: #38bdf8; box-shadow: 0 0 6px #38bdf8; }
.mf-led.on.changed { background: #f59e0b; box-shadow: 0 0 6px #f59e0b; }
.mf-pick { cursor: pointer; }
/* small round hardware buttons (Preset − / +, Octave) */
.mf-btn {
  width: 22px; height: 18px; border-radius: 4px; font-size: 12px; font-weight: 700; line-height: 1;
  color: #e5e5e5; background: linear-gradient(#52525b, #27272a); border: 1px solid #18181b; box-shadow: 0 1px 0 #71717a inset;
}
.mf-btn:hover:not(:disabled) { color: #5eead4; }
.mf-btn:active:not(:disabled) { background: linear-gradient(#27272a, #3f3f46); }
.mf-btn:disabled { opacity: 0.35; cursor: default; }
.mf-oct-led { width: 5px; height: 5px; border-radius: 9999px; background: #3f3f46; }
.mf-oct-led.zero { background: #52525b; }
.mf-oct-led.on { background: #38bdf8; box-shadow: 0 0 4px #38bdf8; }
.mf-sync { display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 10px; color: #d4d4d4; align-self: center; }
.mf-off { opacity: 0.35; }
.mf-off:hover { opacity: 0.7; }
.mf-pick:hover { color: #fff; }
.mf-mcell {
  min-width: 34px; height: 13px; border-radius: 3px; background: #18181b;
  font-size: 9px; line-height: 13px; text-align: center; color: #09090b; font-weight: 700;
}
.mf-mcell-edit { cursor: ns-resize; }
.mf-mcell-edit:hover { box-shadow: 0 0 0 1px #a3a3a3; }
.mf-mcell-changed { box-shadow: 0 0 0 1.5px #f59e0b; }
.mf-mclean { font-size: 8px; font-weight: 700; letter-spacing: 0.05em; color: #fbbf24; border: 1px solid #78350f; border-radius: 3px; padding: 0 3px; margin: 0 6px 4px 0; justify-self: start; }
.mf-mclean:hover:not(:disabled) { background: #f59e0b; color: #000; }
.mf-mclean:disabled { color: #525252; border-color: #262626; cursor: default; }
.mf-mcell-input { width: 34px; background: #000; color: #fcd34d; outline: 1px solid #f59e0b; border: 0; padding: 0; }
.mf-display {
  width: 200px; height: 84px; padding: 8px 10px;
  background: #0b1a33; border: 2px solid #111; border-radius: 4px;
  color: #e0f2fe; box-shadow: inset 0 0 12px #0008, 0 0 0 1px #3f3f46;
  display: flex; flex-direction: column; justify-content: center; overflow: hidden;
}
.mf-display.mf-unsaved { background: #4a2c07; box-shadow: inset 0 0 12px #0008, 0 0 0 1px #b45309; color: #fff7ed; }
.mf-display.mf-unsaved [class*='text-sky'] { color: #ffedd5; }
.mf-display.mf-unsaved [class*='text-amber'] { color: #fde68a; }
.mf-strip {
  background: repeating-linear-gradient(135deg, #1c1917 0 6px, #262220 6px 12px);
  border-top: 2px solid #b45309;
}
/* MIDI Learn (right-click): learning pulses orange, mapped: a teal ring */
.mf-learning { border-radius: 9999px; box-shadow: 0 0 0 2px #f97316; animation: mf-learn-pulse 1s ease-in-out infinite; }
.mf-mapped { border-radius: 9999px; box-shadow: 0 0 0 1.5px rgba(45, 212, 191, 0.75); }
@keyframes mf-learn-pulse { 50% { box-shadow: 0 0 0 4px rgba(249, 115, 22, 0.35); } }
</style>
