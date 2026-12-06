<script setup>
// RND / LIN of one Sequencer parameter (P1–P8): RND = values at random within RND%;
// LIN = the knob turned by hand in time, base → base + RND% over ¼ / ½ / 1 / 2 / 4 bars or the pattern,
// rising, falling or up and down. A change rewrites that parameter's values at once (Undo).
import { PARAM_SHAPE_BARS } from '@/lib/seq-gen/params'

const props = defineProps({
  k: { type: Number, required: true },
  shape: { type: Object, required: true },
  compact: { type: Boolean, default: false },
})
const emit = defineEmits(['set'])
const SHAPES = [
  { id: 'up', icon: '↗', title: 'Rising: min → max, then again' },
  { id: 'down', icon: '↘', title: 'Falling: max → min, then again' },
  { id: 'updown', icon: '↗↘', title: 'Up and down: min → max → min' },
]
const FRAC = { 0.25: '¼', 0.5: '½' }
const barsShort = b => (b ? FRAC[b] || String(b) : '∞')
const barsLabel = b => (b ? `${FRAC[b] || b} bar${b > 1 ? 's' : ''}` : 'pattern')
</script>

<template>
  <div class="flex items-center gap-0.5 bg-black/40 border border-neutral-800 rounded px-1 h-6 text-[9px] font-mono">
    <button type="button" @click="emit('set', { mode: shape.mode === 'lin' ? 'rnd' : 'lin' })"
      class="px-1 rounded font-bold" :class="shape.mode === 'lin' ? 'bg-synth-amber/90 text-black' : 'text-synth-amber hover:bg-synth-amber/10'"
      :title="shape.mode === 'lin'
        ? `P${k} LIN: as if the knob were turned by hand in time, from the base to the base + RND%. Click: RND`
        : `P${k} RND: values at random within RND%. Click: LIN (the knob turned in time)`">{{ shape.mode === 'lin' ? 'LIN' : 'RND' }}</button>
    <template v-if="shape.mode === 'lin'">
      <button v-for="s in SHAPES" :key="s.id" type="button" @click="emit('set', { shape: s.id })" :title="s.title"
        class="px-0.5 rounded" :class="shape.shape === s.id ? 'text-synth-amber' : 'text-neutral-600 hover:text-neutral-300'">{{ s.icon }}</button>
      <select :value="shape.bars" @change="emit('set', { bars: Number($event.target.value) })"
        class="bg-transparent text-synth-amber outline-none cursor-pointer [color-scheme:dark]" :class="compact ? 'w-9' : 'w-14'"
        title="How long one movement takes, following the lane's Time (1/16: 1 bar = 16 steps)">
        <option v-for="b in PARAM_SHAPE_BARS" :key="b" :value="b" class="bg-neutral-900">{{ compact ? barsShort(b) : barsLabel(b) }}</option>
      </select>
    </template>
  </div>
</template>
