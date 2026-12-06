<script setup>
// Chord Root's controls (lib/chord-root.ts): the Chord · Root · Bass display and the settings. The
// panel (ChordRootPanel.vue) shows them under its header; Studio's Performance box, compact, under
// the CHR knobs when Chord Root is in MIDI Flow.
import { computed } from 'vue'
import { Minus, Plus } from 'lucide-vue-next'
import { useChordRootStore } from '@/stores/useChordRootStore'
import { NOTE_NAMES, OCTAVE_MIN, OCTAVE_MAX, bassNote, noteLabel } from '@/lib/chord-root'

const props = defineProps({ compact: { type: Boolean, default: false } })

const store = useChordRootStore()

const s = computed(() => store.settings)
const rootName = computed(() => (store.rootPc == null ? '--' : NOTE_NAMES[store.rootPc]))
const bassName = computed(() => (store.bass != null ? noteLabel(store.bass)
  : store.rootPc != null ? noteLabel(bassNote(store.rootPc, s.value.octave)) : `·${s.value.octave}`))


const big = computed(() => (props.compact ? 'text-base' : 'text-2xl'))
</script>

<template>
  <div class="flex flex-col" :class="compact ? 'gap-1.5' : 'gap-4'">
    <!-- Display: chord → root → bass note -->
    <div class="grid grid-cols-3 items-end gap-2 rounded-xl border border-neutral-800 bg-black/60 font-mono" :class="compact ? 'px-2 py-1' : 'px-3 py-3'">
      <div class="flex flex-col min-w-0">
        <span class="text-[8px] uppercase tracking-widest text-neutral-500">Chord</span>
        <span class="leading-none text-white truncate" :class="big" :title="store.chord ?? 'not a known chord: the lowest note is the root'">{{ store.chord ?? (store.rootPc != null ? '?' : '--') }}</span>
      </div>
      <div class="flex flex-col items-center">
        <span class="text-[8px] uppercase tracking-widest text-neutral-500">Root</span>
        <span class="leading-none text-amber-300" :class="compact ? 'text-lg' : 'text-3xl'">{{ rootName }}</span>
      </div>
      <div class="flex flex-col items-end">
        <span class="text-[8px] uppercase tracking-widest text-neutral-500">Bass</span>
        <span class="leading-none" :class="[big, store.bass != null ? 'text-emerald-300' : 'text-neutral-600']">{{ bassName }}</span>
      </div>
    </div>

    <!-- Settings -->
    <div class="flex flex-wrap items-center" :class="compact ? 'gap-2' : 'gap-3'">
      <button @click="store.update({ on: !s.on })"
        class="rounded-md text-[10px] font-black uppercase border" :class="[compact ? 'px-2 py-0.5' : 'px-3 py-1', s.on ? 'bg-amber-400 text-black border-amber-400' : 'bg-black text-neutral-500 border-neutral-700']"
        :title="s.on ? 'Chord Root sends the bass on its OUT cables (click: off — the chord is still shown)' : 'Off: nothing goes out'">{{ s.on ? 'On' : 'Off' }}</button>

      <div class="flex items-center gap-1" title="Octave of the bass note (C2 = 36)">
        <span class="text-[9px] font-black uppercase tracking-widest text-neutral-500 mr-1">{{ compact ? 'Oct' : 'Octave' }}</span>
        <button class="p-1 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30" :disabled="s.octave <= OCTAVE_MIN" @click="store.update({ octave: s.octave - 1 })"><Minus class="w-3 h-3" /></button>
        <span class="w-5 text-center text-xs font-mono text-white">{{ s.octave }}</span>
        <button class="p-1 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30" :disabled="s.octave >= OCTAVE_MAX" @click="store.update({ octave: s.octave + 1 })"><Plus class="w-3 h-3" /></button>
      </div>

      <label class="flex items-center gap-1 text-[10px] text-neutral-300 cursor-pointer" title="The bass keeps sounding when the chord is released, until the next chord">
        <input type="checkbox" :checked="s.hold" @change="e => store.update({ hold: e.target.checked })" class="accent-amber-400" /> Hold
      </label>

      <label class="flex items-center gap-1 text-[10px] text-neutral-300" title="Velocity of the bass: the chord's (its first note) or a fixed value">
        Vel
        <select :value="s.velocity ?? ''" @change="e => store.update({ velocity: e.target.value === '' ? null : Number(e.target.value) })"
          class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 text-[10px] font-mono text-white">
          <option value="">chord</option>
          <option v-for="v in [40, 64, 80, 100, 127]" :key="v" :value="v">{{ v }}</option>
        </select>
      </label>
    </div>

    <p v-if="!compact" class="text-[9px] text-neutral-500 leading-snug">
      In MIDI Flow: cable a controller or an app (Chord Prog, Virtual Keyboard…) into Chord Root's IN, and its OUT to the bass synth.
      Not a known chord (one or two notes): the lowest note held is the root.
    </p>
  </div>
</template>
