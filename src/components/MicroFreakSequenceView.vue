<script setup>
// MicroFreak Editor › Sequence (plan docs/plans/microfreak-sequence.md): a section of the hardware
// panel, between Arp / Seq settings and Spice (folds to its title row, remembered) — a pattern drafted for the
// MicroFreak, apart from the Sequencer. SEQ / BAS / ARP copy that lane's settings (then they are the
// view's own: the lane is never touched); GEN makes the steps with the Sequencer's generator; ▶ Preview
// plays them in a loop to the MicroFreak over MIDI (the preset loaded sounding — change preset while it
// plays to hear the pattern on others); Write Seq A / B puts them in the current preset (the editor's
// Write: same rules); → Sequencer copies them into the first empty bank of a lane. Kept per browser.
import { ref, computed, watch, onUnmounted } from 'vue'
import { Dices, Play, Square, Upload, ChevronDown, ArrowRightToLine, Info } from 'lucide-vue-next'
import ModalShell from '@/components/ui/ModalShell.vue'
import { midiService } from '@/core/midi/midi-service'
import { useMidiStore } from '@/stores/useMidiStore'
import { useSequencerEngine } from '@/core/engines/sequencer'
import { STYLES, NOTE_NAMES, SCALES, OWN_GEN_STYLES } from '@/lib/seq-gen/styles'
import { ARP_MODES } from '@/lib/arp-patterns'
import { SEQ_LANE_CFG } from '@/lib/seq-lanes'
import {
  DRAFT_LANES, DRAFT_TIMES, DRAFT_MAX_STEPS, DEFAULT_DRAFT_SETTINGS, settingsFromEngine, generateDraftSteps,
  draftToSeq, loadDraft, saveDraft, applyDensity, cutoffValues, withCutoff,
} from '@/lib/microfreak/seq-draft'
import { createSeqPreview } from '@/lib/microfreak/seq-preview'
import { velLevel } from '@/lib/play-colors'
import { transposeDiatonic } from '@/lib/seq-gen/harmony'
import { copyDraftToLane } from '@/lib/microfreak/seq-draft-apply'

const props = defineProps({
  device: { type: String, default: '' },
  channel: { type: Number, default: 0 },          // 0-based
  canWrite: { type: Boolean, default: false },    // the current slot is free (Write goes there)
  writeSlot: { type: Number, default: null },
  busy: { type: Boolean, default: false },
  /** the editor's current slot: a preset changed folds the generator (it is not the preset's sequence) */
  preset: { type: Number, default: null },
  /** the current preset's own sequences with notes (presetSeqsForDraft): loaded into the generator on a click */
  presetSeqs: { type: Array, default: () => [] },
})
const emit = defineEmits(['write', 'status'])

// folded: only the title row (SEQ / BAS / ARP, Preview, GEN) — folded at first and on every preset change: a
// generator of new sequences, not the preset's own Seq A / B
const open = ref(false)
watch(() => props.preset, () => { open.value = false })

const midiStore = useMidiStore()
// the unit's port as registered: SYNC (clock) / TRSP (Start / Stop) — what its own sequences follow
const syncState = computed(() => {
  const reg = midiStore.routingConfig?.registrations?.[props.device]
  return reg ? { known: true, clock: !!(reg.outEnabled && reg.clock), transport: !!(reg.outEnabled && reg.transport) } : { known: false, clock: false, transport: false }
})
const saved = loadDraft()
const from = ref(saved?.from ?? 'main')
const s = ref({ ...(saved?.settings ?? settingsFromEngine(useSequencerEngine('main'))) })
const steps = ref(saved?.steps ?? [])
// live Density: GEN's pattern (base), the same at full density (fill), the Density GEN used, the steps clicked
const base = ref(saved?.base ?? saved?.steps ?? [])
const fill = ref(saved?.fill ?? null)
const genDensity = ref(saved?.genDensity ?? s.value.density)
const pins = ref(saved?.pins ?? {})
function relayout() {
  const out = applyDensity(base.value, fill.value ?? undefined, s.value.density, genDensity.value, s.value.numSteps)
  for (const [i, on] of Object.entries(pins.value)) if (out[i]) out[i] = { ...out[i], active: on && !!out[i].notes?.length }
  steps.value = out
}
// moved while it plays: the preview reads the steps at each step, so it is heard at once
watch(() => s.value.density, relayout)
watch([from, s, steps], () => saveDraft({
  from: from.value, settings: { ...s.value }, steps: steps.value,
  base: base.value, fill: fill.value ?? undefined, genDensity: genDensity.value, pins: pins.value,
}), { deep: true })

/** SEQ / BAS / ARP: that lane's settings copied (the steps stay until GEN). */
function pickLane(lane) {
  from.value = lane
  s.value = settingsFromEngine(useSequencerEngine(lane))
  emit('status', `Sequence: ${SEQ_LANE_CFG[lane].label} lane's settings copied (the lane is not changed). GEN makes the pattern.`)
}

function gen() {
  const out = generateDraftSteps(s.value)
  if (!out.length) { emit('status', 'Sequence: nothing to generate with these settings.'); return }
  base.value = out
  fill.value = s.value.density < 100 ? generateDraftSteps({ ...s.value, density: 100 }) : out
  genDensity.value = s.value.density
  pins.value = {}
  steps.value = out.map(x => ({ ...x }))
}
if (!steps.value.length) gen()

/** Cutoff GEN: only the steps' Cutoff made again (notes, velocity, mute kept) — in GEN's pattern and its
 *  full-density copy too, the same value per step, so Density keeps it. */
function genCutoff() {
  if (!steps.value.length) return
  const v = cutoffValues(Math.max(steps.value.length, base.value.length, fill.value?.length ?? 0), s.value)
  steps.value = withCutoff(steps.value, v)
  base.value = withCutoff(base.value, v)
  if (fill.value) fill.value = withCutoff(fill.value, v)
  emit('status', `Sequence: Cutoff made again on the ${s.value.numSteps} steps (notes kept)${s.value.style === 'Berlin School' ? ' — Berlin School: its sweep' : ''}.`)
}

const STYLE_NAMES = Object.keys(STYLES)
const SCALE_NAMES = Object.keys(SCALES)
const isArp = computed(() => s.value.style === 'Arpeggio')
const ownGen = computed(() => OWN_GEN_STYLES.includes(s.value.style))
const shown = computed(() => steps.value.slice(0, s.value.numSteps))
const noteName = (n) => NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1)
const label = (st) => (st?.notes?.length ? noteName(Math.min(...st.notes)) + (st.notes.length > 1 ? `+${st.notes.length - 1}` : '') : '')
// an edit of a step (note, velocity): in GEN's pattern and its full-density copy too, so Density keeps it
function editStep(i, patch) {
  steps.value[i] = { ...steps.value[i], ...patch }; steps.value = [...steps.value]
  if (base.value[i]) { base.value[i] = { ...base.value[i], ...patch }; base.value = [...base.value] }
  if (fill.value?.[i]) { fill.value[i] = { ...fill.value[i], ...patch }; fill.value = [...fill.value] }
}
// a click on M: that step muted / on, kept so whatever the Density
const toggle = (i) => {
  const on = !steps.value[i].active
  if (on && !steps.value[i].notes?.length) return
  pins.value = { ...pins.value, [i]: on }
  steps.value[i] = { ...steps.value[i], active: on }; steps.value = [...steps.value]
}
// ── the steps, as the Sequencer's lanes: each note a bar at its pitch (drag up / down: by the key's
// degrees), the note, the velocity (click / drag across), M (mute). 16 a page; while it plays, the playhead's.
const PAGE = 16
const manualPage = ref(0)
const pages = computed(() => Math.max(1, Math.ceil(shown.value.length / PAGE)))
const page = computed(() => Math.min(pages.value - 1, playing.value && playingStep.value >= 0 ? Math.floor(playingStep.value / PAGE) : manualPage.value))
const cells = computed(() => shown.value.slice(page.value * PAGE, (page.value + 1) * PAGE).map((st, k) => ({ st, i: page.value * PAGE + k })))
const drag = ref(null)
const livePitchRange = computed(() => {
  const all = shown.value.flatMap(x => x.notes ?? [])
  return all.length ? [Math.min(...all), Math.max(...all)] : [60, 60]
})
const pitchRange = computed(() => drag.value?.range ?? livePitchRange.value)
const barTop = (n) => {
  const [lo, hi] = pitchRange.value
  const pct = hi === lo ? 50 - (n - lo) * 5 : 85 - ((n - lo) / (hi - lo)) * 70
  return `${Math.max(4, Math.min(96, pct))}%`
}
const DRAG_PX = 8
function onLaneDown(e, i) {
  const st = steps.value[i]
  if (!st?.notes?.length) return
  e.currentTarget?.setPointerCapture?.(e.pointerId)
  drag.value = { i, y: e.clientY, notes: [...st.notes], shift: 0, range: [...livePitchRange.value] }
}
function onLaneMove(e) {
  const d = drag.value
  if (!d) return
  const shift = Math.round((d.y - e.clientY) / DRAG_PX)
  if (shift === d.shift) return
  d.shift = shift
  const scale = SCALES[s.value.scale] ?? SCALES['Major']
  const keyPc = Math.max(0, NOTE_NAMES.indexOf(s.value.key))
  editStep(d.i, { notes: d.notes.map(n => Math.max(0, Math.min(127, transposeDiatonic(n, shift, keyPc, scale)))) })
}
const onLaneUp = () => { drag.value = null }
const velDrag = ref(null)
function setVelFrom(e, i) {
  const r = e.currentTarget.getBoundingClientRect()
  const f = r.width ? (e.clientX - r.left) / r.width : 0
  editStep(i, { velocity: Math.max(1, Math.min(127, Math.round(f * 127))) })
}
function onVelDown(e, i) { e.currentTarget?.setPointerCapture?.(e.pointerId); velDrag.value = i; setVelFrom(e, i) }
function onVelMove(e, i) { if (velDrag.value === i) setVelFrom(e, i) }
const onVelUp = () => { velDrag.value = null }
// a step's gate (Gate → Decay): click / drag across, 5–100 %
const gateDrag = ref(null)
function setGateFrom(e, i) {
  const r = e.currentTarget.getBoundingClientRect()
  const f = r.width ? (e.clientX - r.left) / r.width : 0
  editStep(i, { gate: Math.max(5, Math.min(100, Math.round(f * 100))) })
}
function onGateDown(e, i) { e.currentTarget?.setPointerCapture?.(e.pointerId); gateDrag.value = i; setGateFrom(e, i) }
function onGateMove(e, i) { if (gateDrag.value === i) setGateFrom(e, i) }
const onGateUp = () => { gateDrag.value = null }
const VEL_FILL = { low: 'bg-emerald-500', mid: 'bg-orange-500', high: 'bg-red-500' }
const BAR_OPACITY = { low: 0.55, mid: 0.8, high: 1 }
const cellClass = (st, i) => playingStep.value === i ? 'bg-amber-500/40 border-amber-300/70'
  : st.active ? 'bg-black/50 border-neutral-700' : 'bg-black/25 border-neutral-800'
const barClass = (st, i) => playingStep.value === i ? 'bg-amber-50 shadow-[0_0_6px_rgba(255,236,180,0.8)]'
  : st.active ? 'bg-amber-400' : 'bg-neutral-600'

// fewer steps than Steps (raised after GEN): GEN again to fill them
const short = computed(() => steps.value.length < s.value.numSteps)

// ── Preview ──
const cutoff = ref(true)
// Gate → Decay: each step's gate written as the Envelope's Decay (a mod lane: the MicroFreak has one Gate for the
// whole sequence); decayAmt: the Decay knob's travel (%) a 100 % gate gets
const decay = ref(false)
// 25 %: at 80 BPM, 1/16, Sustain at 0, the unit sounded as the Preview (user, 2026-12-08)
const decayAmt = ref(25)
const decayInfo = ref(false)     // the (i): how to set it
const playingStep = ref(-1)
const preview = createSeqPreview({
  send: (msg, at) => { if (props.device) midiService.sendRawToDeviceByName(props.device, msg, at) },
  channel: () => props.channel,
  bpm: () => midiStore.currentBpm || 120,
  draft: () => ({ steps: steps.value, numSteps: Math.min(s.value.numSteps, steps.value.length), time: s.value.time, cutoff: cutoff.value, decay: decay.value ? decayAmt.value : null }),
  onStep: (i) => { playingStep.value = i },
})
const playing = ref(false)
function togglePreview() {
  if (playing.value) { preview.stop(); playing.value = false; return }
  if (!props.device) { emit('status', 'Sequence: no MicroFreak.'); return }
  preview.start(); playing.value = true
}
watch(() => props.device, () => { if (playing.value) { preview.stop(); playing.value = false } })
onUnmounted(() => preview.stop())

// ── Write to the preset / → Sequencer ──
const seqId = ref('A')
/** The preset's own Seq A / B into the generator: its steps, length, Time, Cutoff — then edit, preview, Write back. */
function loadPresetSeq(ps) {
  const out = ps.steps.map(x => ({ ...x, notes: [...(x.notes ?? [])] }))
  const dens = Math.round((ps.notes / Math.max(1, ps.length)) * 100)
  base.value = out
  fill.value = out
  genDensity.value = dens
  pins.value = {}
  s.value = { ...s.value, numSteps: ps.length, density: dens, ...(ps.time ? { time: ps.time } : {}) }
  steps.value = out.map(x => ({ ...x }))
  cutoff.value = ps.cutoff
  decay.value = ps.decay != null
  if (ps.decay != null) decayAmt.value = ps.decay
  seqId.value = ps.id
  manualPage.value = 0
  open.value = true
  emit('status', `Sequence Generator: Seq ${ps.id} of preset ${props.preset ?? ''} loaded — ${ps.notes} note${ps.notes === 1 ? '' : 's'} over ${ps.length} steps${ps.time ? `, ${ps.time}` : ''}. Edit it, Preview, then Write (Seq ${ps.id}) puts it back.`)
}
const seq = computed(() => (steps.value.length ? draftToSeq({ from: from.value, settings: s.value, steps: steps.value }, seqId.value, cutoff.value, decay.value ? decayAmt.value : null) : null))
function write() {
  if (!seq.value?.notes) { emit('status', 'Sequence: no step with a note — GEN first.'); return }
  emit('write', { ...seq.value, label: `Sequence view (${s.value.style})` })
}
const toLane = ref('main')
function copyToSequencer() {
  const i = copyDraftToLane({ from: from.value, settings: s.value, steps: steps.value }, toLane.value)
  emit('status', i == null
    ? `Sequence: the ${SEQ_LANE_CFG[toLane.value].label} lane has no empty bank — clear one in the Sequencer.`
    : `Sequence → ${SEQ_LANE_CFG[toLane.value].label} ${s.value.style}-${'ABCDEFGH'[i]} (its first empty bank, named by the style, now active; History keeps it).`)
}

const seg = (on) => ['px-1.5 font-bold', on ? 'bg-amber-600 text-black' : 'text-neutral-500 hover:text-neutral-300']
const sel = 'bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 font-bold text-amber-200 cursor-pointer [color-scheme:dark]'
const lbl = 'text-neutral-500 uppercase'
const rowLbl = 'w-12 shrink-0 text-[9px] font-black uppercase tracking-widest text-neutral-600'
</script>

<template>
  <div class="text-[10px] font-mono" data-mf-seq-view>
    <!-- title row: fold, the lane the settings come from, Preview, GEN -->
    <div class="flex items-center gap-3">
      <button type="button" class="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-300 hover:text-white"
              :title="open ? 'Fold the generator (the preview goes on)' : 'Sequence Generator: makes a new pattern (not the preset\'s own sequence) — preview it, then Write it as Seq A / B of the current slot'" @click="open = !open" data-mf-seq-fold>
        <ChevronDown class="w-3.5 h-3.5 transition-transform" :class="open ? '' : '-rotate-90'" /> Sequence Generator
      </button>
      <div v-if="presetSeqs.length" class="flex items-center gap-1" data-mf-seq-from-preset>
        <span class="text-[9px] uppercase tracking-wider text-neutral-500">Preset</span>
        <button v-for="ps in presetSeqs" :key="ps.id" type="button" data-mf-seq-load
                class="px-1.5 py-0.5 rounded border border-violet-500/60 text-violet-300 hover:bg-violet-500/15 font-bold"
                :title="`Load the preset's Seq ${ps.id} (${ps.notes} notes, ${ps.length} steps) into the generator: edit it, preview it, Write it back`"
                @click="loadPresetSeq(ps)">Seq {{ ps.id }}</button>
      </div>
      <div class="flex rounded bg-black/40 border border-neutral-700 p-0.5" title="Start from that Sequencer lane's settings (copied: the lane is never changed)">
        <button v-for="l in DRAFT_LANES" :key="l.lane" :class="seg(from === l.lane)" data-mf-seq-lane @click="pickLane(l.lane)">{{ l.label }}</button>
      </div>
      <span class="flex-1 h-px bg-zinc-500/60" />
      <button type="button" data-mf-seq-preview
              class="flex items-center gap-1 px-2.5 py-1 rounded border font-black uppercase"
              :class="playing ? 'bg-teal-500 border-teal-300 text-black' : 'border-teal-500/60 text-teal-300 hover:bg-teal-500/10'"
              :title="playing ? 'Stop the preview' : 'Preview: the pattern in a loop to the MicroFreak over MIDI, at SY.CORE\'s tempo — the preset loaded sounds (change preset while it plays). Nothing is written.'"
              @click="togglePreview"><component :is="playing ? Square : Play" class="w-3 h-3" /> {{ playing ? 'Stop' : 'Preview' }}</button>
      <button type="button" data-mf-seq-gen
              class="flex items-center gap-1 px-2.5 py-1 rounded border border-amber-300 bg-amber-500 text-black font-black uppercase hover:bg-amber-300"
              title="GEN: a new pattern by these settings (heard at once in the preview)" @click="gen"><Dices class="w-3 h-3" /> Gen</button>
    </div>

    <template v-if="open">
      <!-- how the unit's own sequences follow SY.CORE: TRSP (Start / Stop) starts them with every Play; SYNC alone keeps them on tempo, played from the keys -->
      <p class="mt-1.5 text-[10px] leading-snug" :class="syncState.transport ? 'text-amber-300/90' : 'text-neutral-500'" data-mf-seq-sync-note>
        <template v-if="!syncState.known">The MicroFreak's sequences follow SY.CORE's clock with <b>SYNC</b> on in MIDI Flow; with <b>TRSP</b> on they also start at every Play.</template>
        <template v-else-if="syncState.transport">TRSP is on: the MicroFreak's sequence starts by itself at every Play. To play it from the keys, turn <b>TRSP off</b> and keep <b>SYNC on</b> (its card in MIDI Flow) — on tempo, started by you.</template>
        <template v-else-if="syncState.clock">SYNC on, TRSP off: its sequences follow SY.CORE's tempo and start from the keys.</template>
        <template v-else>SYNC is off: its sequences run on the MicroFreak's own tempo. Turn <b>SYNC on</b> (its card in MIDI Flow) to have them on SY.CORE's tempo.</template>
      </p>
      <!-- the steps, as the Sequencer's lanes: bar at its pitch (drag: the note), the note, velocity, Cutoff, M (mute) -->
      <div v-if="pages > 1" class="mt-2 flex items-center gap-1 text-[9px]" data-mf-seq-pages>
        <span class="text-neutral-500 uppercase mr-1">{{ page * PAGE + 1 }}–{{ Math.min((page + 1) * PAGE, shown.length) }} / {{ shown.length }}</span>
        <button v-for="p in pages" :key="p" type="button" class="w-5 h-3.5 rounded border font-bold leading-none"
                :class="page === p - 1 ? 'bg-amber-600 border-amber-400 text-black' : 'border-neutral-700 text-neutral-500 hover:text-neutral-200'"
                :title="playing ? 'The page follows the playhead while it plays' : `Show steps ${(p - 1) * PAGE + 1}–${Math.min(p * PAGE, shown.length)}`"
                @click="manualPage = p - 1">{{ p }}</button>
      </div>
      <div class="mt-2 grid gap-1" :style="{ gridTemplateColumns: `repeat(${cells.length || 1}, minmax(0, 1fr))` }" data-mf-seq-steps>
        <div v-for="c in cells" :key="c.i" class="flex flex-col gap-0.5 min-w-0" data-mf-seq-step>
          <div data-mf-seq-lane-step
               class="relative h-11 rounded border touch-none select-none"
               :class="[cellClass(c.st, c.i), c.st.notes?.length ? 'cursor-ns-resize hover:brightness-125' : '']"
               :title="`Step ${c.i + 1}${c.st.notes?.length ? `: ${label(c.st)} — drag up / down to change the note (by the key's degrees)` : ': no note'}`"
               @pointerdown="onLaneDown($event, c.i)" @pointermove="onLaneMove" @pointerup="onLaneUp" @pointercancel="onLaneUp">
            <span v-for="(n, k) in (c.st.notes ?? [])" :key="k"
                  class="absolute left-[12%] right-[12%] h-[3px] -translate-y-1/2 rounded-full pointer-events-none"
                  :class="barClass(c.st, c.i)"
                  :style="{ top: barTop(n), opacity: c.st.active ? BAR_OPACITY[velLevel(c.st.velocity ?? 100)] : 1 }" />
            <span v-if="cutoff && c.st.active" class="absolute left-0 bottom-0 h-[2px] bg-teal-500/80 pointer-events-none"
                  :style="{ width: `${((c.st.param1Value ?? 64) / 127) * 100}%` }" :title="`Cutoff ${c.st.param1Value ?? 64}`" />
          </div>
          <span class="h-3 text-center text-[9px] font-bold leading-3 truncate"
                :class="c.st.active ? 'text-amber-300' : 'text-neutral-600'"
                :title="(c.st.notes ?? []).map(noteName).join(' ')">{{ label(c.st) || '·' }}</span>
          <div data-mf-seq-vel
               class="relative h-2 rounded-sm bg-black/50 border border-neutral-800 overflow-hidden cursor-ew-resize touch-none"
               :title="`Step ${c.i + 1}: velocity ${c.st.velocity ?? 100} — click / drag across to set`"
               @pointerdown="onVelDown($event, c.i)" @pointermove="onVelMove($event, c.i)" @pointerup="onVelUp" @pointercancel="onVelUp">
            <div class="absolute inset-y-0 left-0 pointer-events-none" :class="[VEL_FILL[velLevel(c.st.velocity ?? 100)], c.st.active ? '' : 'opacity-40']"
                 :style="{ width: `${((c.st.velocity ?? 100) / 127) * 100}%` }" />
          </div>
          <div v-if="decay" data-mf-seq-gate
               class="relative h-1.5 rounded-sm bg-black/50 border border-neutral-800 overflow-hidden cursor-ew-resize touch-none"
               :title="`Step ${c.i + 1}: gate ${c.st.gate ?? 75} % → Decay ${Math.round(((c.st.gate ?? 75) / 100) * decayAmt)} % — click / drag across to set`"
               @pointerdown="onGateDown($event, c.i)" @pointermove="onGateMove($event, c.i)" @pointerup="onGateUp" @pointercancel="onGateUp">
            <div class="absolute inset-y-0 left-0 pointer-events-none bg-sky-500" :class="c.st.active ? '' : 'opacity-40'"
                 :style="{ width: `${c.st.gate ?? 75}%` }" />
          </div>
          <button type="button" data-mf-seq-mute
                  class="h-3.5 rounded text-[8px] font-bold leading-none border"
                  :class="c.st.active ? 'border-neutral-700 text-neutral-500 hover:text-neutral-200' : 'bg-neutral-700 border-neutral-600 text-neutral-200'"
                  :title="`Step ${c.i + 1}: ${c.st.active ? 'on — click: mute' : 'muted — click: unmute'}`" @click="toggle(c.i)">M</button>
        </div>
      </div>
      <p v-if="short" class="mt-1 text-[9px] text-amber-400">Steps is above the pattern: GEN to fill them.</p>

      <!-- settings (left: Pattern · Gen · Shape, the view's own) — where it goes (right: the preset, the Sequencer) -->
      <div class="mt-2.5 flex items-start gap-4">
        <div class="flex-1 min-w-0 flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span :class="rowLbl">Pattern</span>
            <div class="flex items-center gap-1.5">
              <span :class="lbl">Steps</span>
              <input v-model.number="s.numSteps" type="range" min="2" :max="DRAFT_MAX_STEPS" class="w-20 h-1 accent-amber-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer" />
              <span class="w-5 text-right font-bold text-amber-400">{{ s.numSteps }}</span>
            </div>
            <div class="flex items-center gap-1.5" title="Time: the MicroFreak's Sync divisions (written synced: it follows the MIDI Clock it gets)">
              <span :class="lbl">Time</span>
              <select v-model="s.time" :class="sel"><option v-for="t in DRAFT_TIMES" :key="t" :value="t">{{ t }}</option></select>
            </div>
            <div class="flex items-center gap-1.5" title="Cutoff: each step's Cutoff, recorded on the MicroFreak's mod lane 1 (and sent in the preview); the slider: how far it moves">
              <label class="flex items-center gap-1 cursor-pointer" :class="cutoff ? 'text-teal-300' : 'text-neutral-500'">
                <input v-model="cutoff" type="checkbox" class="accent-teal-400 w-3 h-3" /> CUTOFF
              </label>
              <input v-model.number="s.p1Variation" type="range" min="-100" max="100" :disabled="!cutoff"
                     class="w-14 h-1 accent-teal-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer disabled:opacity-40" />
              <span class="w-8 text-right font-bold" :class="cutoff ? 'text-teal-300' : 'text-neutral-600'">{{ s.p1Variation > 0 ? '+' : '' }}{{ s.p1Variation }}</span>
              <button type="button" data-mf-seq-gen-cutoff :disabled="!cutoff || !steps.length"
                      class="flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-teal-500/60 text-teal-300 hover:bg-teal-500/15 font-bold disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Cutoff GEN: only the Cutoff of the steps made again, by the slider — the notes, velocity and mutes stay (heard at once in the preview)"
                      @click="genCutoff"><Dices class="w-3 h-3" /> Gen</button>
              <span class="w-px h-3 bg-neutral-700 mx-0.5" />
              <label class="flex items-center gap-1 cursor-pointer" :class="decay ? 'text-sky-300' : 'text-neutral-500'" data-mf-seq-decay
                     title="Gate → Decay: each step's gate (the blue bar under it) written as the Envelope's Decay on a mod lane — the MicroFreak has one Gate for the whole sequence, so a step's note is made short or long by its Decay (keep Sustain low). The slider: the Decay of a 100 % gate (% of the knob)">
                <input v-model="decay" type="checkbox" class="accent-sky-400 w-3 h-3" /> GATE → DECAY
              </label>
              <input v-model.number="decayAmt" type="range" min="5" max="100" :disabled="!decay"
                     class="w-14 h-1 accent-sky-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer disabled:opacity-40" />
              <span class="w-8 text-right font-bold" :class="decay ? 'text-sky-300' : 'text-neutral-600'">{{ decayAmt }}%</span>
              <button type="button" data-mf-seq-decay-info class="-ml-1 p-0.5 rounded-full text-sky-300 hover:text-sky-100 hover:bg-sky-500/15"
                      title="Gate → Decay: how to set it (Sustain, the sequence's Gate, the slider)" @click="decayInfo = true"><Info class="w-3.5 h-3.5" /></button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span :class="rowLbl">Gen</span>
            <select v-model="s.style" :class="[sel, 'max-w-36']" title="Style: what GEN writes"><option v-for="st in STYLE_NAMES" :key="st" :value="st">{{ st }}</option></select>
            <div class="flex items-center gap-0.5" title="Key and scale">
              <span :class="[lbl, 'mr-1']">Key</span>
              <select v-model="s.key" :class="sel"><option v-for="k in NOTE_NAMES" :key="k" :value="k">{{ k }}</option></select>
              <select v-model="s.scale" :class="sel"><option v-for="k in SCALE_NAMES" :key="k" :value="k">{{ k }}</option></select>
            </div>
            <div class="flex items-center gap-0.5" title="Octave: where GEN writes · Range: the octaves it spans from there">
              <span :class="[lbl, 'mr-1']">Oct</span>
              <select v-model.number="s.octave" :class="sel"><option v-for="o in [0, 1, 2, 3, 4, 5, 6, 7, 8]" :key="o" :value="o">{{ o }}</option></select>
              <select v-model.number="s.octaveRange" :class="sel"><option v-for="r in [-3, -2, -1, 0, 1, 2, 3]" :key="r" :value="r">{{ r >= 0 ? '+' + r : r }}</option></select>
            </div>
          </div>
          <div v-if="isArp || !ownGen" class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span :class="rowLbl">Shape</span>
            <template v-if="isArp">
              <div class="flex items-center gap-1.5">
                <span :class="lbl">Arp</span>
                <select v-model="s.arpMode" :class="sel"><option v-for="m in ARP_MODES" :key="m" :value="m">{{ m }}</option></select>
                <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
                  <button v-for="m in [['chord', '1-3-5'], ['chord7', '+7'], ['scale', 'Scl']]" :key="m[0]" :class="seg(s.arpNotes === m[0])" @click="s.arpNotes = m[0]">{{ m[1] }}</button>
                </div>
              </div>
            </template>
            <template v-else>
              <div class="flex items-center gap-1.5" title="Density: how many steps play — live, also while it plays (lower: the weakest steps go; higher: the strong empty ones come in). Back where GEN made it: its pattern as it was">
                <span :class="lbl">Dens</span>
                <input v-model.number="s.density" type="range" min="0" max="100" class="w-14 h-1 accent-amber-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer" />
                <span class="w-7 text-right font-bold text-amber-400">{{ s.density }}%</span>
              </div>
              <div v-if="!s.chordsEnabled" class="flex items-center gap-1.5">
                <span :class="lbl">Mel</span>
                <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
                  <button v-for="m in [['line', 'Line'], ['classic', 'Cls']]" :key="m[0]" :class="seg(s.melodyMode === m[0])" @click="s.melodyMode = m[0]">{{ m[1] }}</button>
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <span :class="lbl">Rhy</span>
                <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
                  <button v-for="m in [['weighted', 'Wgt'], ['euclid', 'Eucl'], ['random', 'Rnd']]" :key="m[0]" :class="seg(s.rhythmMode === m[0])" @click="s.rhythmMode = m[0]">{{ m[1] }}</button>
                </div>
                <template v-if="s.rhythmMode === 'weighted'">
                  <span :class="lbl">Sync</span>
                  <input v-model.number="s.syncopation" type="range" min="0" max="100" class="w-12 h-1 accent-amber-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer" />
                  <span class="w-5 text-right font-bold text-amber-400">{{ s.syncopation }}</span>
                </template>
                <template v-else-if="s.rhythmMode === 'euclid'">
                  <span :class="lbl">Rot</span>
                  <button class="w-4 rounded bg-neutral-800 text-neutral-300" @click="s.euclidRotation--">−</button>
                  <span class="w-4 text-center font-bold text-amber-400">{{ s.euclidRotation }}</span>
                  <button class="w-4 rounded bg-neutral-800 text-neutral-300" @click="s.euclidRotation++">+</button>
                </template>
              </div>
              <div class="flex items-center gap-1.5" title="Chords — Off: single notes · Chd: chords (up to 4 notes: the MicroFreak's) · Alt: chords and notes in turn">
                <span :class="lbl">Chd</span>
                <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
                  <button :class="seg(!s.chordsEnabled)" @click="s.chordsEnabled = false">Off</button>
                  <button :class="seg(s.chordsEnabled && !s.chordAlt)" @click="s.chordsEnabled = true; s.chordAlt = false">Chd</button>
                  <button :class="seg(s.chordsEnabled && s.chordAlt)" @click="s.chordsEnabled = true; s.chordAlt = true">Alt</button>
                </div>
                <select v-if="s.chordsEnabled" v-model.number="s.maxPolyphony" :class="sel" title="Notes per chord"><option v-for="n in [1, 2, 3, 4]" :key="n" :value="n">{{ n }}</option></select>
              </div>
            </template>
          </div>
        </div>

        <div class="shrink-0 flex flex-col items-end gap-2 pl-4 border-l border-neutral-700/70">
          <div class="flex items-center gap-1.5">
            <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5" title="The preset's sequence it goes to (each preset keeps two)">
              <button v-for="id in ['A', 'B']" :key="id" :class="seg(seqId === id)" @click="seqId = id">Seq {{ id }}</button>
            </div>
            <button type="button" data-mf-seq-write :disabled="busy || !device || !canWrite || !seq?.notes"
                    class="w-20 flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black font-bold disabled:opacity-40"
                    :title="canWrite ? `Write it as Seq ${seqId} of slot ${writeSlot} (with the panel's changes): the sequencer on, its length and Time (synced) set, ${[cutoff ? 'Cutoff' : '', decay ? 'Gate → Decay' : ''].filter(Boolean).join(' and ') || 'no'} mod lane${cutoff && decay ? 's' : ''}` : `Slot ${writeSlot} is a preset of the bank: not written — New preset › Copy of the current one makes it yours`"
                    @click="write"><Upload class="w-3 h-3" /> Write</button>
          </div>
          <div class="flex items-center gap-1.5">
            <select v-model="toLane" :class="sel" title="The Sequencer lane it goes to: its first empty bank">
              <option v-for="l in DRAFT_LANES" :key="l.lane" :value="l.lane">→ {{ SEQ_LANE_CFG[l.lane].label }}</option>
            </select>
            <button type="button" data-mf-seq-copy :disabled="!steps.length"
                    class="w-20 flex items-center justify-center gap-1 px-2 py-1 rounded-lg border border-amber-500/60 text-amber-300 font-bold hover:bg-amber-500/10 disabled:opacity-40"
                    title="Copy it into the Sequencer lane's first empty bank (with these settings), made active — History keeps it"
                    @click="copyToSequencer"><ArrowRightToLine class="w-3 h-3" /> Copy</button>
          </div>
          <span v-if="!canWrite" class="text-[9px] text-neutral-500">slot {{ writeSlot }}: a preset of the bank (Write off)</span>
        </div>
      </div>
    </template>

    <ModalShell v-if="decayInfo" title="Gate → Decay" size="md" z-class="z-[650]" @close="decayInfo = false">
      <div class="p-5 space-y-3 text-[13px] leading-relaxed text-neutral-300 font-sans" data-mf-seq-decay-modal>
        <p>The MicroFreak has <b>one Gate for the whole sequence</b>: a step has no gate of its own. <b class="text-sky-300">Gate → Decay</b> writes each step's gate (the blue bar under it) as the <b>Envelope's Decay</b> on a mod lane, as if you turned Decay / Rel while recording: a short gate, a short Decay.</p>
        <ul class="list-disc pl-5 space-y-2">
          <li><b>Sustain at 0</b> (or very low): the note then fades by its Decay alone. The higher the Sustain, the less the Decay changes — at full Sustain the gates are not heard at all.</li>
          <li><b>The sequence's Gate high</b> (Arp / Seq settings, 90–100 %): a note can't sound longer than it, whatever its Decay.</li>
          <li><b>The slider</b> is the Decay a 100 % gate gets (% of the knob); the shorter gates get less. <b>25 %</b> at 80 BPM, 1/16 sounds as the Preview — a good start.</li>
          <li><b>Set it by ear</b>: a few blue bars at 100 %, Preview on, move the slider until a 100 % note fades as the next step starts.</li>
          <li><b>Slower steps</b> (1/8, 1/4) want more (40–60 %), <b>faster</b> (1/32) less. If the short gates sound too dry, raise it a little: the Decay's time doesn't grow evenly with the knob.</li>
          <li>Decay / Rel is the <b>Release</b> too: it also sets how long a note rings after it ends.</li>
        </ul>
      </div>
      <template #footer>
        <div class="p-4 border-t border-neutral-800 flex justify-end">
          <button @click="decayInfo = false" class="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-[12px]">OK</button>
        </div>
      </template>
    </ModalShell>
  </div>
</template>
