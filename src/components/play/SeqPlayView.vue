<script setup>
// The Sequencer's play view (Performance), top to bottom: the chain (Chain on), the three lanes
// (SeqLanesStrip: each lane's current bank — the banks are picked on the Rig; Step REC is on the Rig's Step
// page), the pattern (Notes or the lanes view), then the controls in three rows — PATTERN: Steps, Time,
// Direction, View · GEN: Style, Oct / Range, Key / Chords in short (a modal sets Key, Scale, Chords) ·
// SHAPE: Arp notes or Density, Melody, Rhythm with Sync / Rot — the edit panel's, saved per bank; on the right
// P1 / P2 RND% (dials at the top; ↻ regenerates one; → MAP) and Vary next to GEN. Right-click: MIDI Learn (seq_steps,
// seq_time, seq_direction, seq_vary). P1 / P2's CC is chosen in EDIT. Otherwise the Rig plays it.
import { computed, ref } from 'vue'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'
import { SEQ_LANE_CFG, learnName, learnLabel } from '@/lib/seq-lanes'
import { SEQ_KEY_MODES, SEQ_KEY_MODE_LABEL, SEQ_KEY_MODE_HINT } from '@/lib/seq-key-mode'
import { useLiveMapStore } from '@/stores/useLiveMapStore'
import { useUiStore } from '@/stores/useUiStore'
import { useSequencerEngine, NOTE_NAMES, SCALES, STYLES, OWN_GEN_STYLES } from '@/core/engines/sequencer'
import { transposeDiatonic } from '@/lib/seq-gen/harmony'
import { ARP_MODES } from '@/lib/arp-patterns'
import { useMidiContextMenu } from '@/composables/useMidiContextMenu'
import SeqLanesStrip from './SeqLanesStrip.vue'
import ModalShell from '@/components/ui/ModalShell.vue'
import SeqViewSelect from './SeqViewSelect.vue'
import KnobDial from '@/components/ui/KnobDial.vue'
import SeqMapModal from '@/components/SeqMapModal.vue'
import PlayChain from './PlayChain.vue'
import { VEL_CLASS, velLevel } from '@/lib/play-colors'
import { seqPlayView, seqViewSize, seqViewPage } from '@/lib/seq-play-view'

// the lane shown (lib/seq-lanes.ts; the panel mounts this per lane)
const props = defineProps({ lane: { type: String, default: 'main' } })
const lane = SEQ_LANE_CFG[props.lane] ? props.lane : 'main'
const isMain = lane === 'main'
const L = (name) => learnName(lane, name)
const LL = (label) => learnLabel(lane, label)
const seqStore = useSeqLaneStore(lane)
// P1 / P2 → Map · Live Instruments: sending (green) or why not (amber); a click opens the routes
const liveMap = useLiveMapStore()
const seqMapOpen = ref(false)
// Key, Scale and Chords: less used, in a modal (the Gen row shows them in short)
const genMoreOpen = ref(false)
const {
  steps, gridCurrentStep, isPlaying, numSteps, tempoMultiplier, sequenceDirection, TEMPO_MULTIPLIERS, SEQ_DIRECTIONS,
  selectedStyle, chordsEnabled, chordMode, maxPolyphony, genDensity, rhythmMode, syncopation, euclidRotation, melodyMode, varyAmount, arpNotes, arpModeForGen,
  param1CC, param2CC, param1Variation, param2Variation,
  generateSequence, regenerateParams, updateStep, selectedKey, selectedScale, progKey, selectedOctave, octaveRange,
  scaleFollows, setScaleFollow, isRecording, selectedStepIdx,
} = useSequencerEngine(lane)
const STYLE_NAMES = Object.keys(STYLES)
const KNOB_AMBER = '#f59e0b'
const KNOB_SIZE = 34
const signed = (v) => `${v > 0 ? '+' : ''}${Math.round(v)}`
const pct = (v) => `${Math.round(v)}%`
// Key: CP — Gen writes in the key of the Chord Prog's chords (detected; shown before the click)
const uiStore = useUiStore()
const cpKey = computed(() => (uiStore.seqKeyMode[lane] === 'cp' ? progKey() : null))
// P1 / P2 rows: the refs themselves (in the template a top-level ref is unwrapped to its number, and
// `p.v.value = …` from the slider then failed — the sliders never moved)
const P_ROWS = [{ n: 1, cc: param1CC, v: param1Variation }, { n: 2, cc: param2CC, v: param2Variation }]
const seg = (on) => ['px-1.5 font-bold', on ? 'bg-amber-600 text-black' : 'text-neutral-500 hover:text-neutral-300']
const isArp = computed(() => selectedStyle.value === 'Arpeggio')
const ownGen = computed(() => OWN_GEN_STYLES.includes(selectedStyle.value))
const melodic = computed(() => !ownGen.value && !chordsEnabled.value)
const { openMenu } = useMidiContextMenu()
const toggleStep = (i) => updateStep(i, { active: !steps.value[i]?.active })
const stepClass = (s, i) => isPlaying.value && gridCurrentStep.value === i ? 'bg-amber-400 border-amber-200 text-black'
  : isRecording.value && !isPlaying.value && selectedStepIdx.value === i ? 'bg-red-950 border-red-500 text-red-200 animate-pulse'
  : s.active && s.notes?.length ? VEL_CLASS[velLevel(s.velocity ?? 100)]
  : s.active ? 'bg-neutral-900 border-neutral-700 text-neutral-200'
  : 'bg-neutral-950 border-neutral-900 text-neutral-700'
const stepTitle = (s, i) => `Step ${i + 1}: ${s.active ? 'on' : 'off'}${s.active && s.notes?.length ? ` · velocity ${s.velocity ?? 100}` : ''} — click: ${s.active ? 'off' : 'on'}`
const DIR_ICON = { up: '↑', down: '↓', 'up-down': '↕', random: 'R' }
const chainEntries = computed(() => seqStore.chain.map(i => (i !== null && i >= 0 ? 'ABCDEFGH'[i] : null)))
// Step view (seq-play-view.ts; the selector, SeqViewSelect, sits in the panel's header) — 'notes': every
// step with its note name · 'lanes': a row of View (4 / 8 / 16) cells, each note a bar at its pitch, the
// note's name and the step's velocity under it. A longer pattern (Steps up to 64) shows a page at a time:
// the playhead's while playing, else the one clicked (lib/seq-play-view.ts seqViewPage).
const stepView = seqPlayView
const lanes = computed(() => stepView.value === 'lanes')
const stepsMax = 64
const manualPage = ref(0)
const viewPage = computed(() => seqViewPage(Math.min(numSteps.value, steps.value.length), seqViewSize.value,
  isPlaying.value ? gridCurrentStep.value : null, manualPage.value))
const laneSteps = computed(() => steps.value.slice(viewPage.value.start, viewPage.value.end).map((s, k) => ({ s, i: viewPage.value.start + k })))
// the pitch range of the whole pattern (not of the page: bars don't jump when paging)
// (held while a bar is dragged, so the bars don't move under the pointer)
const livePitchRange = computed(() => {
  const all = steps.value.flatMap(s => s.notes ?? [])
  return all.length ? [Math.min(...all), Math.max(...all)] : [60, 60]
})
const pitchRange = computed(() => drag.value?.range ?? livePitchRange.value)
const barTop = (n) => {
  const [lo, hi] = pitchRange.value
  const pct = hi === lo ? 50 - (n - lo) * 5 : 85 - ((n - lo) / (hi - lo)) * 70
  return `${Math.max(4, Math.min(96, pct))}%`
}
// Drag a step up / down: its notes move by degrees of the Sequencer's key (Gen's key, also with Key: CP), one per DRAG_PX
const DRAG_PX = 8
const drag = ref(null)
const keyPc = () => Math.max(0, NOTE_NAMES.indexOf(selectedKey.value))
function onLaneDown(e, i) {
  const s = steps.value[i]
  if (!s?.notes?.length) return
  e.currentTarget?.setPointerCapture?.(e.pointerId)
  drag.value = { i, y: e.clientY, notes: [...s.notes], shift: 0, range: [...livePitchRange.value] }
}
function onLaneMove(e) {
  const d = drag.value
  if (!d) return
  const shift = Math.round((d.y - e.clientY) / DRAG_PX)
  if (shift === d.shift) return
  d.shift = shift
  const scale = SCALES[selectedScale.value] ?? SCALES['Major']
  const notes = d.notes.map(n => Math.max(0, Math.min(127, transposeDiatonic(n, shift, keyPc(), scale))))
  updateStep(d.i, { notes })
}
const onLaneUp = () => { drag.value = null }
// Velocity: the meter under each step — click / drag across it (left 1, right 127)
const velDrag = ref(null)
function setVelFrom(e, i) {
  const r = e.currentTarget.getBoundingClientRect()
  const f = r.width ? (e.clientX - r.left) / r.width : 0
  updateStep(i, { velocity: Math.max(1, Math.min(127, Math.round(f * 127))) })
}
function onVelDown(e, i) { e.currentTarget?.setPointerCapture?.(e.pointerId); velDrag.value = i; setVelFrom(e, i) }
function onVelMove(e, i) { if (velDrag.value === i) setVelFrom(e, i) }
const onVelUp = () => { velDrag.value = null }
const VEL_FILL = { low: 'bg-emerald-500', mid: 'bg-orange-500', high: 'bg-red-500' }
const noteName = (n) => NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1)
const BAR_OPACITY = { low: 0.55, mid: 0.8, high: 1 }
const laneCellClass = (s, i) => isPlaying.value && gridCurrentStep.value === i ? 'bg-amber-500/40 border-amber-300/70'
  : s.active ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-950 border-neutral-900'
const barClass = (s, i) => isPlaying.value && gridCurrentStep.value === i ? 'bg-amber-50 shadow-[0_0_6px_rgba(255,236,180,0.8)]'
  : s.active ? 'bg-amber-400' : 'bg-neutral-700'
// the Key's MIDI Learn: the Rig's own (rig_seq_key_<seq|bass|arp>, lib/rig-actions.ts) — one mapping, here or on the Rig
const KEY_APP = { main: 'seq', bass: 'bass', arp: 'arp' }
const keyLearn = { name: `rig_seq_key_${KEY_APP[lane]}`, label: `${SEQ_LANE_CFG[lane].label} Key CP / Own` }
// the Gen row's short Key / Chords (the modal sets them)
const keyText = computed(() => uiStore.seqKeyMode[lane] === 'cp' ? `CP ${cpKey.value ? cpKey.value.label : '—'}`
  : uiStore.seqKeyMode[lane] === 'stay' ? 'as written' : `${selectedKey.value} ${selectedScale.value}`)
const chordText = computed(() => ({ off: 'Off', chords: `Chd ${maxPolyphony.value}`, alt: 'Alt' }[chordMode.value] ?? chordMode.value))
const bankLetter = computed(() => 'ABCDEFGH'[seqStore.activeBankIndex] ?? '')
const label = (s) => {
  if (!s?.notes?.length) return ''
  const n = Math.min(...s.notes)
  return NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1) + (s.notes.length > 1 ? `+${s.notes.length - 1}` : '')
}
</script>

<template>
  <div class="flex flex-col gap-3 p-3 min-h-0">
    <!-- Chain mode on (this lane's): the chain. The banks are picked on the Rig; each lane's current bank
         is in the lanes strip. Step REC: from the Rig's Step page (Launchpad page 3). -->
    <PlayChain v-if="seqStore.chainEnabled" :entries="chainEntries" :current="isPlaying ? (seqStore.playingChainIndex ?? -1) : -1" />
    <SeqLanesStrip class="shrink-0" :scale-row="false" />
    <!-- lanes: one cell per step, each note a bar at its pitch; under it the note, the velocity meter, M (mute) -->
    <!-- a pattern longer than the View: its pages (the playhead's lit while playing; stopped: click one) -->
    <div v-if="lanes && viewPage.pages > 1" class="flex items-center gap-1 -mb-1 pl-5 text-[9px] font-mono" data-view-pages>
      <span class="text-neutral-500 uppercase mr-1">{{ viewPage.start + 1 }}–{{ viewPage.end }} / {{ Math.min(numSteps, steps.length) }}</span>
      <button v-for="p in viewPage.pages" :key="p" type="button" data-view-page
              class="w-5 h-3.5 rounded border font-bold leading-none"
              :class="viewPage.page === p - 1 ? 'bg-amber-600 border-amber-400 text-black' : 'border-neutral-800 text-neutral-500 hover:text-neutral-200'"
              :title="isPlaying ? `Steps ${(p - 1) * seqViewSize + 1}–${Math.min(p * seqViewSize, numSteps)} (the view follows the playhead while playing)` : `Show steps ${(p - 1) * seqViewSize + 1}–${Math.min(p * seqViewSize, numSteps)}`"
              @click="manualPage = p - 1">{{ p }}</button>
    </div>
    <div v-if="lanes" class="flex items-start gap-1">
      <span class="w-4 shrink-0 h-20 flex items-center justify-center text-[11px] font-mono font-bold text-amber-500/80">{{ bankLetter }}</span>
      <div class="flex-1 grid gap-1" :style="{ gridTemplateColumns: `repeat(${laneSteps.length || 1}, minmax(0, 1fr))` }">
        <div v-for="c in laneSteps" :key="c.i" class="flex flex-col gap-0.5 min-w-0">
          <div data-lane-step
               class="relative h-20 rounded border touch-none select-none"
               :class="[laneCellClass(c.s, c.i), c.s.notes?.length ? 'cursor-ns-resize hover:brightness-125' : '']"
               :title="`Step ${c.i + 1}${c.s.notes?.length ? `: ${label(c.s)} — drag up / down to change the note (by the key's degrees)` : ': no note'}`"
               @pointerdown="onLaneDown($event, c.i)" @pointermove="onLaneMove" @pointerup="onLaneUp" @pointercancel="onLaneUp">
            <span v-for="(n, k) in (c.s.notes ?? [])" :key="k"
                  class="absolute left-[12%] right-[12%] h-[3px] -translate-y-1/2 rounded-full pointer-events-none"
                  :class="barClass(c.s, c.i)"
                  :style="{ top: barTop(n), opacity: c.s.active ? BAR_OPACITY[velLevel(c.s.velocity ?? 100)] : 1 }" />
          </div>
          <span data-lane-note class="h-3 text-center text-[9px] font-mono font-bold leading-3 truncate"
                :class="c.s.active ? 'text-amber-300' : 'text-neutral-600'"
                :title="(c.s.notes ?? []).map(noteName).join(' ')">{{ label(c.s) || '·' }}</span>
          <div data-lane-vel
               class="relative h-2.5 rounded-sm bg-neutral-900 border border-neutral-800 overflow-hidden cursor-ew-resize touch-none"
               :title="`Step ${c.i + 1}: velocity ${c.s.velocity ?? 100} — click / drag across to set`"
               @pointerdown="onVelDown($event, c.i)" @pointermove="onVelMove($event, c.i)" @pointerup="onVelUp" @pointercancel="onVelUp">
            <div class="absolute inset-y-0 left-0 pointer-events-none" :class="[VEL_FILL[velLevel(c.s.velocity ?? 100)], c.s.active ? '' : 'opacity-40']"
                 :style="{ width: `${((c.s.velocity ?? 100) / 127) * 100}%` }" />
          </div>
          <button type="button" data-step-mute
                  class="h-3.5 rounded text-[8px] font-mono font-bold leading-none border"
                  :class="c.s.active ? 'border-neutral-800 text-neutral-500 hover:text-neutral-200' : 'bg-neutral-700 border-neutral-600 text-neutral-200'"
                  :title="`Step ${c.i + 1}: ${c.s.active ? 'on — click: mute' : 'muted — click: unmute'}`" @click="toggleStep(c.i)">M</button>
        </div>
      </div>
    </div>
    <!-- the pattern: a click turns a step on / off (its notes kept); the background is its velocity -->
    <div v-else class="grid gap-1 content-start" :style="{ gridTemplateColumns: `repeat(${Math.min(steps.length, 16)}, minmax(0, 1fr))` }">
      <button v-for="(s, i) in steps" :key="i" type="button"
           class="h-9 rounded border flex items-center justify-center text-[11px] font-mono font-bold truncate cursor-pointer hover:brightness-125"
           :class="stepClass(s, i)" :title="stepTitle(s, i)" @click="toggleStep(i)">
        {{ label(s) }}
      </button>
    </div>

    <!-- the controls — left: PATTERN (how the bank plays) and GEN (what Generate writes: the settings used
         most; Key, Scale and Chords in short, set in a modal); right: P1 / P2 (top) and Vary next to GEN -->
    <div class="mt-2 flex items-start gap-4 text-[10px] font-mono" data-seq-controls>
      <div class="flex-1 min-w-0 flex flex-col gap-3.5">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1" data-seq-row="pattern">
          <span class="w-12 shrink-0 text-[9px] font-black uppercase tracking-widest text-neutral-600">Pattern</span>
          <div class="flex items-center gap-1.5" title="Steps (right-click: MIDI Learn)"
               @contextmenu.prevent="openMenu($event, { name: L('steps'), label: LL('Steps') })">
            <span class="text-neutral-500 uppercase">Steps</span>
            <input v-model.number="numSteps" type="range" min="2" :max="stepsMax"
                   class="w-24 h-1 accent-amber-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer" />
            <span class="w-5 text-right font-bold text-amber-400">{{ numSteps }}</span>
          </div>
          <div class="flex items-center gap-1.5" title="Time: steps per beat (right-click: MIDI Learn)"
               @contextmenu.prevent="openMenu($event, { name: L('time'), label: LL('Time') })">
            <span class="text-neutral-500 uppercase">Time</span>
            <select v-model="tempoMultiplier"
                    class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 font-bold text-amber-400 outline-none cursor-pointer [color-scheme:dark]">
              <option v-for="opt in TEMPO_MULTIPLIERS" :key="opt.label" :value="opt">{{ opt.label }}</option>
            </select>
          </div>
          <div class="flex items-center gap-1.5" title="Direction (right-click: MIDI Learn)"
               @contextmenu.prevent="openMenu($event, { name: L('direction'), label: LL('Direction') })">
            <span class="text-neutral-500 uppercase">Dir</span>
            <div class="flex items-center gap-0.5 rounded bg-black/40 border border-neutral-800 p-0.5">
              <button v-for="dir in SEQ_DIRECTIONS" :key="dir" :title="`Direction: ${dir}`" @click="sequenceDirection = dir"
                      class="px-1.5 rounded font-bold"
                      :class="sequenceDirection === dir ? 'bg-amber-600 text-black' : 'text-neutral-500 hover:text-neutral-300'">{{ DIR_ICON[dir] }}</button>
            </div>
          </div>
          <SeqViewSelect :lane="lane" />
        </div>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-1" data-seq-row="gen">
          <span class="w-12 shrink-0 text-[9px] font-black uppercase tracking-widest text-neutral-600">Gen</span>
          <!-- the bank's style: what Generate (and the Rig's GEN on this lane's row) writes -->
          <select v-model="selectedStyle" title="Style (this bank): what Generate (and the Rig's GEN) writes · right-click: MIDI Learn (a knob sweeps the styles, a note / pad the next)"
                  @contextmenu.prevent="openMenu($event, { name: L('style'), label: LL('Style') })"
                  class="bg-neutral-900 border border-neutral-700 rounded px-1.5 py-0.5 font-bold text-amber-200 max-w-36 cursor-pointer [color-scheme:dark]">
            <option v-for="st in STYLE_NAMES" :key="st" :value="st">{{ st }}</option>
          </select>
          <div class="flex items-center gap-0.5" title="Octave: where Generate writes the pattern · Range: the octaves it spans from there (− below, + above)">
            <span class="text-neutral-500 uppercase mr-1">Oct</span>
            <select v-model="selectedOctave"
                    class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 font-bold text-amber-200 cursor-pointer [color-scheme:dark]">
              <option v-for="o in [0, 1, 2, 3, 4, 5, 6, 7, 8]" :key="o" :value="o">{{ o }}</option>
            </select>
            <select v-model="octaveRange"
                    class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 font-bold text-amber-200 cursor-pointer [color-scheme:dark]">
              <option v-for="r in [-3, -2, -1, 0, 1, 2, 3]" :key="r" :value="r">{{ r >= 0 ? '+' + r : r }}</option>
            </select>
          </div>
          <!-- Key, Scale, Chords: in short; a click opens them -->
          <button type="button" data-seq-gen-more
                  class="flex items-center gap-1.5 px-1.5 py-0.5 rounded border border-neutral-700 hover:border-amber-500/60 min-w-0"
                  title="Key, Scale and Chords for Generate — click to set them · right-click: MIDI Learn of the Key (CP / Own / Key / Stay, as on the Rig)"
                  @click="genMoreOpen = true" @contextmenu.prevent="openMenu($event, keyLearn)">
            <span class="text-neutral-500 uppercase">Key</span>
            <span class="font-bold text-amber-400 truncate">{{ keyText }}</span>
            <template v-if="!ownGen">
              <span class="text-neutral-500 uppercase">Chd</span>
              <span class="font-bold text-amber-400">{{ chordText }}</span>
            </template>
            <span class="text-neutral-400">⋯</span>
          </button>
        </div>

        <!-- what Generate fills and how: Density (Arp: its notes), Melody, Rhythm -->
        <div v-if="isArp || !ownGen" class="flex flex-wrap items-center gap-x-3 gap-y-1" data-seq-row="shape">
          <span class="w-12 shrink-0 text-[9px] font-black uppercase tracking-widest text-neutral-600">Shape</span>
          <template v-if="isArp">
            <div class="flex items-center gap-1.5" title="Arpeggio: its order, and its notes — 1-3-5 / +7: the key's chord (moved onto each chord when following the Chord Prog) · Scale: every note of the scale">
              <span class="text-neutral-500 uppercase">Arp</span>
              <select v-model="arpModeForGen"
                      class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 font-bold text-amber-400 outline-none cursor-pointer [color-scheme:dark]">
                <option v-for="m in ARP_MODES" :key="m" :value="m">{{ m }}</option>
              </select>
              <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
                <button v-for="m in [['chord', '1-3-5'], ['chord7', '+7'], ['scale', 'Scl']]" :key="m[0]" :class="seg(arpNotes === m[0])" @click="arpNotes = m[0]">{{ m[1] }}</button>
              </div>
            </div>
          </template>
          <div v-else-if="!ownGen" class="flex items-center gap-1.5" title="Density: the share of steps Generate fills · right-click: MIDI Learn"
               @contextmenu.prevent="openMenu($event, { name: L('density'), label: LL('Density') })">
            <span class="text-neutral-500 uppercase">Dens</span>
            <input v-model.number="genDensity" type="range" min="0" max="100"
                   class="w-16 h-1 accent-amber-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer" />
            <span class="w-7 text-right font-bold text-amber-400">{{ genDensity }}%</span>
          </div>
          <div v-if="melodic" class="flex items-center gap-1.5" title="Melody — Line: a motif repeated with a variant, mostly by step, the tonic chord on the strong steps · Classic: a random note of the scale on each step">
            <span class="text-neutral-500 uppercase">Mel</span>
            <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
              <button v-for="m in [['line', 'Line'], ['classic', 'Cls']]" :key="m[0]" :class="seg(melodyMode === m[0])" @click="melodyMode = m[0]">{{ m[1] }}</button>
            </div>
          </div>
          <div v-if="!ownGen" class="flex items-center gap-1.5" title="Rhythm — Weighted: the strong steps first, Sync moves them to the weak steps · Euclid: Density's onsets spread evenly, Rot turns them · Random: any step">
            <span class="text-neutral-500 uppercase">Rhy</span>
            <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
              <button v-for="m in [['weighted', 'Wgt'], ['euclid', 'Eucl'], ['random', 'Rnd']]" :key="m[0]" :class="seg(rhythmMode === m[0])" @click="rhythmMode = m[0]">{{ m[1] }}</button>
            </div>
            <template v-if="rhythmMode === 'weighted'">
              <span class="text-neutral-500 uppercase">Sync</span>
              <input v-model.number="syncopation" type="range" min="0" max="100"
                     class="w-12 h-1 accent-amber-500 bg-neutral-800 rounded-lg appearance-none cursor-pointer" />
              <span class="w-5 text-right font-bold text-amber-400">{{ syncopation }}</span>
            </template>
            <template v-else-if="rhythmMode === 'euclid'">
              <span class="text-neutral-500 uppercase">Rot</span>
              <button class="w-4 rounded bg-neutral-800 text-neutral-300" @click="euclidRotation = euclidRotation - 1">−</button>
              <span class="w-4 text-center font-bold text-amber-400">{{ euclidRotation }}</span>
              <button class="w-4 rounded bg-neutral-800 text-neutral-300" @click="euclidRotation = euclidRotation + 1">+</button>
            </template>
          </div>
        </div>
      </div>

      <div class="flex items-start gap-3 shrink-0">
        <!-- P1 / P2: their RND% (CC chosen in EDIT), → MAP under them -->
        <div class="flex flex-col items-center gap-1">
          <div class="flex items-start gap-3">
            <div v-for="p in P_ROWS" :key="p.n" :data-seq-knob="`p${p.n}`"
                 class="flex flex-col items-center gap-0.5"
                 :title="`P${p.n} (CC ${p.cc.value}, chosen in EDIT): Generate takes the preset's value, moved at random by RND% — + up toward 127, − down toward 0 (double-click: 0)`">
              <span class="text-[10px] uppercase font-bold text-neutral-300">P{{ p.n }}</span>
              <KnobDial :model-value="p.v.value" :min="-100" :max="100" :step="1" :default-val="0" :size="KNOB_SIZE" :color="KNOB_AMBER"
                        :show-value="false" @update:model-value="v => (p.v.value = v)" />
              <div class="h-4 flex items-center gap-1">
                <span class="font-bold text-amber-400">{{ signed(p.v.value) }}</span>
                <button type="button" class="px-1 rounded border border-amber-500/50 text-amber-400 font-bold leading-none hover:bg-amber-500/10"
                        :title="`Regenerate P${p.n} only — the notes and the rhythm stay`" @click.stop="regenerateParams(`p${p.n}`)">↻</button>
              </div>
            </div>
          </div>
          <button v-if="isMain" type="button" class="px-1.5 rounded border font-bold" @click="seqMapOpen = true"
                  :class="liveMap.seqParamsBlock && liveMap.seqParamsBlock !== 'off' ? 'border-amber-500/60 text-amber-400' : liveMap.seqParamsBlock !== 'off' ? 'border-emerald-500/50 text-emerald-300' : 'border-neutral-800 text-neutral-400 hover:text-white'"
                  :title="liveMap.seqParamsHint || `P1 / P2 → Map slots: ${liveMap.seqRoutes.length} track(s) — click to edit`">
            → MAP{{ liveMap.seqParamsBlock && liveMap.seqParamsBlock !== 'off' ? ' ⚠' : '' }}
          </button>
        </div>
        <!-- Vary: the share of the pattern GEN replaces — next to it -->
        <div class="flex items-start gap-2 pl-3 border-l border-neutral-800">
          <div data-seq-knob="vary" class="flex flex-col items-center gap-0.5"
               title="Vary: the share of the pattern Generate replaces (100 = all new); the Rig's Shift + GEN uses it (right-click: MIDI Learn · double-click: 100)"
               @contextmenu.prevent="openMenu($event, { name: L('vary'), label: LL('Vary') })">
            <span class="text-[10px] uppercase font-bold text-neutral-300">Vary</span>
            <KnobDial :model-value="varyAmount" :min="0" :max="100" :step="5" :default-val="100" :size="KNOB_SIZE" :color="KNOB_AMBER"
                      :show-value="false" @update:model-value="v => (varyAmount = v)" />
            <span class="h-4 font-bold text-amber-400">{{ pct(varyAmount) }}</span>
          </div>
          <button data-seq-gen title="Generate: a new pattern by these settings (Vary: the share replaced) — the bank before is kept as a session take"
                  class="mt-4 px-3 py-2 rounded border border-amber-300 bg-amber-500 text-black text-[13px] font-black uppercase hover:bg-amber-300"
                  @click="generateSequence">Gen</button>
        </div>
        <SeqMapModal v-if="seqMapOpen" @close="seqMapOpen = false" />
      </div>
    </div>

    <!-- Key, Scale and Chords for Generate (the Gen row's ⋯) -->
    <ModalShell v-if="genMoreOpen" title="Gen · Key, Scale, Chords" size="sm" minimal z-class="z-[1100]" @close="genMoreOpen = false">
      <div class="flex flex-col gap-5 p-5 text-[11px] font-mono" data-seq-gen-modal>
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-2" title="Right-click: MIDI Learn (as the Rig's Key)" @contextmenu.prevent="openMenu($event, keyLearn)">
            <span class="w-12 text-neutral-500 uppercase">Key</span>
            <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
              <button v-for="m in SEQ_KEY_MODES" :key="m" :class="seg(uiStore.seqKeyMode[lane] === m)" :title="SEQ_KEY_MODE_HINT[m]"
                      @click="uiStore.seqKeyMode[lane] = m">{{ SEQ_KEY_MODE_LABEL[m] }}</button>
            </div>
            <span class="font-bold text-amber-400">{{ keyText }}</span>
          </div>
          <p class="pl-14 text-[10px] text-neutral-500 leading-snug">{{ SEQ_KEY_MODE_HINT[uiStore.seqKeyMode[lane]] }}</p>
        </div>
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-2">
            <span class="w-12 text-neutral-500 uppercase">Scale</span>
            <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
              <button :class="seg(!scaleFollows)" @click="setScaleFollow(false)">Own</button>
              <button :class="seg(scaleFollows)" @click="setScaleFollow(true)">Seq</button>
            </div>
          </div>
          <p class="pl-14 text-[10px] text-neutral-500 leading-snug">Own: this lane's key / scale ({{ selectedKey }} {{ selectedScale }}) · Seq: the Sequencer Scale ({{ uiStore.seqScale.key }} {{ uiStore.seqScale.scale }}), shared by every lane on Seq. Key CP still follows the Chord Prog.</p>
        </div>
        <div v-if="!ownGen" class="flex flex-col gap-1.5">
          <div class="flex items-center gap-2">
            <span class="w-12 text-neutral-500 uppercase">Chd</span>
            <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
              <button v-for="m in [['off', 'Off'], ['chords', 'Chd'], ['alt', 'Alt']]" :key="m[0]" :class="seg(chordMode === m[0])" @click="chordMode = m[0]">{{ m[1] }}</button>
            </div>
            <template v-if="chordsEnabled">
              <span class="text-neutral-500 uppercase">Poly</span>
              <select v-model.number="maxPolyphony" title="Poly: notes per chord"
                      class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 font-bold text-amber-400 outline-none cursor-pointer [color-scheme:dark]">
                <option v-for="n in [1, 2, 3, 4]" :key="n" :value="n">{{ n }}</option>
              </select>
            </template>
          </div>
          <p class="pl-14 text-[10px] text-neutral-500 leading-snug">Off: single notes (Melody) · Chd: chords on the scale, from the style's progressions · Alt: chords and single notes in turn · Poly: notes per chord.</p>
        </div>
      </div>
    </ModalShell>
  </div>
</template>
