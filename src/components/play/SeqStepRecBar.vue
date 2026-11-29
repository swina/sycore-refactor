<script setup>
// Step REC (core/engines/seq-step-rec.js): REC, the target lane, Rest / Tie / Back / Clear, Hear, Gate —
// made to be played from the controllers: right-click each to MIDI Learn it (srec_…), then no screen is
// needed. Shows where the cursor is.
import { computed } from 'vue'
import { useMidiContextMenu } from '@/composables/useMidiContextMenu'
import { useMappingStore } from '@/stores/useMappingStore'
import { useSequencerEngine } from '@/core/engines/sequencer'
import { SEQ_LANE_CFG } from '@/lib/seq-lanes'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'
import { slotLetter } from '@/lib/rig-lp-step'
import { seqStepRec, srecToggle, srecRest, srecTie, srecBack, srecClear, srecToggleHear, srecToggleSnap, srecSetGate } from '@/core/engines/seq-step-rec'
import { SREC_GATE_MIN, SREC_GATE_MAX } from '@/lib/seq-step-rec'

const { openMenu } = useMidiContextMenu()
const mappingStore = useMappingStore()
const learn = (e, name, label) => openMenu(e, { name, label: `Step REC: ${label}` })
const learning = (name) => mappingStore.learningParamName === name

const LANE_LABEL = { main: 'MAIN', bass: 'BAS', arp: 'ARP' }
const slotOf = (l) => slotLetter(useSeqLaneStore(l).activeBankIndex)
const rec = computed(() => seqStepRec.recording !== null)
const eng = computed(() => useSequencerEngine(seqStepRec.recording ?? seqStepRec.lane))
const scaleLabel = computed(() => `${eng.value.selectedKey.value} ${eng.value.selectedScale.value}`)
const where = computed(() => {
  if (!rec.value) return '—'
  if (eng.value.isPlaying.value) return 'overdub'
  return `step ${(eng.value.selectedStepIdx.value ?? 0) + 1} / ${eng.value.numSteps.value}`
})
const BTN = 'relative px-2 py-1 rounded-md border text-[9px] font-black uppercase tracking-wider transition-colors'
const OFF = 'bg-black text-neutral-400 border-neutral-700 hover:text-white'
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-lg border border-neutral-800 bg-neutral-950/60 text-[9px] font-mono" data-step-rec>
    <span class="text-neutral-500 uppercase tracking-widest mr-1">Step REC</span>
    <button :class="[BTN, rec ? 'bg-red-500 text-black border-red-500' : 'bg-black text-red-500 border-red-900/60 hover:border-red-500']"
      @click="srecToggle()" @contextmenu.prevent="learn($event, 'srec_rec', 'REC')"
      title="REC on the lane on the right (cursor on step 1) / off. Right-click: MIDI Learn">
      ● REC<span v-if="learning('srec_rec')" class="sy-learn-dot" />
    </button>
    <span class="px-2 py-1 rounded-md border border-neutral-800 text-[9px] font-black text-neutral-300"
      title="The lane and slot REC records on: the one picked on the Rig page (a lane's slot)">{{ LANE_LABEL[seqStepRec.lane] }} {{ slotOf(seqStepRec.lane) }}</span>
    <span class="w-24 text-center" :class="rec ? 'text-red-400' : 'text-neutral-600'">{{ where }}</span>
    <button :class="[BTN, OFF]" :disabled="!rec" @click="srecRest()" @contextmenu.prevent="learn($event, 'srec_rest', 'Rest')" title="Rest: the step left empty, next. Right-click: MIDI Learn">
      Rest<span v-if="learning('srec_rest')" class="sy-learn-dot" />
    </button>
    <button :class="[BTN, OFF]" :disabled="!rec" @click="srecTie()" @contextmenu.prevent="learn($event, 'srec_tie', 'Tie')" title="Tie: the note before lasts one step more, next. Right-click: MIDI Learn">
      Tie<span v-if="learning('srec_tie')" class="sy-learn-dot" />
    </button>
    <button :class="[BTN, OFF]" :disabled="!rec" @click="srecBack()" @contextmenu.prevent="learn($event, 'srec_back', 'Back')" title="Back: one step back, emptied. Right-click: MIDI Learn">
      ◀ Back<span v-if="learning('srec_back')" class="sy-learn-dot" />
    </button>
    <button :class="[BTN, OFF]" :disabled="!rec" @click="srecClear()" @contextmenu.prevent="learn($event, 'srec_clear', 'Clear')" title="Clear: every step emptied, cursor on step 1. Right-click: MIDI Learn">
      Clear<span v-if="learning('srec_clear')" class="sy-learn-dot" />
    </button>
    <button :class="[BTN, seqStepRec.hear ? 'bg-cyan-500 text-black border-cyan-500' : OFF]" @click="srecToggleHear()" @contextmenu.prevent="learn($event, 'srec_hear', 'Hear')"
      title="Hear: the notes recorded sound on the lane's OUT (off: when the keyboard already reaches the synth). Right-click: MIDI Learn">
      Hear<span v-if="learning('srec_hear')" class="sy-learn-dot" />
    </button>
    <button :class="[BTN, seqStepRec.snap ? 'bg-green-500 text-black border-green-500' : OFF]" @click="srecToggleSnap()" @contextmenu.prevent="learn($event, 'srec_snap', 'Scale')"
      :title="`Scale: the notes recorded (step and overdub) go onto the nearest note of ${scaleLabel} (the lane's Key / Scale). Off: as played. Right-click: MIDI Learn`">
      Scale<span v-if="seqStepRec.snap" class="ml-1 normal-case font-normal">{{ scaleLabel }}</span><span v-if="learning('srec_snap')" class="sy-learn-dot" />
    </button>
    <label class="relative flex items-center gap-1 text-neutral-500 uppercase" @contextmenu.prevent="learn($event, 'srec_gate', 'Gate')" title="Gate of the notes recorded next (% of a step; Tie for longer). Right-click: MIDI Learn (a knob)">
      Gate
      <input type="range" :min="SREC_GATE_MIN" :max="SREC_GATE_MAX" :value="seqStepRec.gate" @input="srecSetGate(+$event.target.value)" class="w-16 h-1 accent-red-500" />
      <span class="w-8 text-neutral-300">{{ seqStepRec.gate }}%</span>
      <span v-if="learning('srec_gate')" class="sy-learn-dot" />
    </label>
  </div>
</template>

<style scoped>
button:disabled { opacity: 0.35; cursor: default; }
.sy-learn-dot { position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; border-radius: 9999px; background: #f97316; box-shadow: 0 0 8px rgba(249,115,22,.8); animation: pulse 1s infinite; pointer-events: none; }
</style>
