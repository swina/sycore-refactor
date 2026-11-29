<script setup>
// The Sequencer's Key / Scale for all its lanes (lib/seq-key-mode.ts laneScaleSource, the priorities):
// 1. the Chord Prog ON / OFF (OFF = Seq Free: no lane follows it) · 2. the Sequencer Scale (the lanes on
// Scale: Seq — lib/seq-scale.ts). In the play view's header; in EDIT over the lanes (SeqLanesStrip).
import { computed } from 'vue'
import { SCALES } from '@/core/engines/sequencer'
import { useUiStore } from '@/stores/useUiStore'
import { NOTE_KEYS } from '@/lib/seq-scale'

const uiStore = useUiStore()
const SCALE_NAMES = Object.keys(SCALES)
const cpOn = computed(() => !uiStore.seqDecoupled)
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono" data-seq-scale-row @pointerdown.stop @mousedown.stop>
    <div class="flex items-center gap-1" :title="`Chord Prog ${cpOn ? 'ON: the lanes on Key CP follow its key and chords' : 'OFF (Seq Free): no lane follows it — the lanes on CP play as on Own'} · click: ${cpOn ? 'OFF' : 'ON'}`">
      <span class="text-neutral-500 uppercase">Chord Prog</span>
      <button type="button" data-seq-cp-on class="px-1.5 rounded border font-black leading-4"
              :class="cpOn ? 'border-purple-500/60 text-purple-300 bg-purple-500/10' : 'border-neutral-700 text-neutral-500'"
              @click="uiStore.seqDecoupled = !uiStore.seqDecoupled">{{ cpOn ? 'ON' : 'OFF' }}</button>
    </div>
    <div class="flex items-center gap-1" title="Sequencer Scale: the key / scale of every lane on Scale: Seq (not led by the Chord Prog) — set here, or from any lane on Seq">
      <span class="text-neutral-500 uppercase">Seq Scale</span>
      <select data-seq-scale-key :value="uiStore.seqScale.key" @change="uiStore.seqScale.key = $event.target.value"
              class="bg-neutral-900 border border-neutral-700 rounded px-0.5 h-5 text-[10px] font-bold text-emerald-300 cursor-pointer [color-scheme:dark]">
        <option v-for="k in NOTE_KEYS" :key="k" :value="k">{{ k }}</option>
      </select>
      <select data-seq-scale-scale :value="uiStore.seqScale.scale" @change="uiStore.seqScale.scale = $event.target.value"
              class="bg-neutral-900 border border-neutral-700 rounded px-0.5 h-5 text-[10px] font-bold text-emerald-300 cursor-pointer [color-scheme:dark]">
        <option v-for="sc in SCALE_NAMES" :key="sc" :value="sc">{{ sc }}</option>
      </select>
    </div>
  </div>
</template>
