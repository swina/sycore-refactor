<script setup>
// Keyboard Split — MIDI Flow app (MidiSource.KEYBOARD_SPLIT, or an instance KEYBOARD_SPLIT:1, ...):
// a controller cabled into it plays its splits, each a note range → a MIDI channel; Pitch / Mod wheel
// to one split each. The engine (core/engines/keyboard-split.js) runs with the panel closed too; this
// is one instance's UI only.
import { computed, onUnmounted } from 'vue'
import { X, SplitSquareHorizontal, Plus, Trash2 } from 'lucide-vue-next'
import { useDraggable } from '@/composables/useDraggable'
import { useKeyboardSplitStore } from '@/stores/useKeyboardSplitStore'
import { useKeyboardSplitEngine } from '@/core/engines/keyboard-split'
import { MAX_SPLITS, splitNoteName, splitLatchParam } from '@/lib/keyboard-split'
import { useMappingStore } from '@/stores/useMappingStore'
import { useMidiContextMenu } from '@/composables/useMidiContextMenu'
import { keyboardSplitName } from '@/lib/midi-apps'

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  // the instance's MIDI Flow source key: 'KEYBOARD_SPLIT' (the original) or 'KEYBOARD_SPLIT:1', ...
  sourceKey: { type: String, default: 'KEYBOARD_SPLIT' },
})
const emit = defineEmits(['close'])

const store = useKeyboardSplitStore()
const engine = useKeyboardSplitEngine()
const isBase = props.sourceKey === 'KEYBOARD_SPLIT'
const { x, y, startDrag } = useDraggable(Math.max(16, window.innerWidth - 560), 100, isBase ? 'SYCORE_POS_KEYBOARD_SPLIT' : `SYCORE_POS_KEYBOARD_SPLIT_${props.sourceKey}`)
const K = props.sourceKey
const st = computed(() => store.instances[K] ?? store.ensureInstance(K))
const title = computed(() => keyboardSplitName(K))
const isLearning = (id) => store.learning?.key === K && store.learning.id === id
// a split's Latch: right-click → MIDI Learn (useMidiCCListener: kbsplit_latch_<id>@<instance>)
const mappingStore = useMappingStore()
const { openMenu } = useMidiContextMenu()
const latchLearning = (id) => mappingStore.learningParamName === splitLatchParam(K, id)
const latchHeld = (id) => store.latchHeld[`${K}|${id}`] ?? 0
const LATCH_MAX = Array.from({ length: 16 }, (_, i) => i + 1)

const COLORS = ['#22d3ee', '#a78bfa', '#f59e0b', '#34d399', '#f472b6', '#60a5fa', '#f87171', '#a3e635']
const colorOf = (i) => COLORS[i % COLORS.length]
const NOTES = Array.from({ length: 128 }, (_, n) => n)
const CHANNELS = Array.from({ length: 16 }, (_, i) => i + 1)
const canAdd = computed(() => st.value.splits.length < MAX_SPLITS)

function onHeaderMouseDown(e) {
  if (e.target.closest('button, input, select, a, [role="button"]')) return
  startDrag(e)
}
function toggleLearn(id) {
  if (isLearning(id)) engine.cancelLearn(); else engine.startLearn(id, K)
}
function remove(id) {
  engine.releaseAll(K)
  store.removeSplit(id, K)
}
onUnmounted(() => { if (store.learning?.key === K) engine.cancelLearn() })
</script>

<template>
  <Transition name="sy-modal">
    <div v-if="isOpen" class="fixed z-[600] w-[min(540px,calc(100vw-32px))] bg-neutral-950/95 backdrop-blur-xl border border-neutral-800 rounded-2xl shadow-2xl p-4" :style="{ left: x + 'px', top: y + 'px' }">
      <div class="flex flex-col gap-4">
        <!-- Header -->
        <div class="flex items-center justify-between cursor-grab active:cursor-grabbing select-none" @mousedown="onHeaderMouseDown">
          <div class="flex items-center gap-3">
            <div class="p-2 bg-cyan-500/10 rounded-lg"><SplitSquareHorizontal class="w-5 h-5 text-cyan-400" /></div>
            <div>
              <h3 class="text-xs font-black text-white uppercase tracking-wider">{{ title }}</h3>
              <p class="text-[8px] font-mono text-neutral-500 uppercase tracking-tighter">Note range → MIDI CH · MIDI Flow IN / OUT</p>
            </div>
          </div>
          <button @click="emit('close')" class="p-1 text-neutral-500 hover:text-white transition-colors"><X class="w-5 h-5" /></button>
        </div>

        <!-- The keyboard: each split's range -->
        <div class="relative h-8 rounded-md bg-neutral-900 border border-neutral-800 overflow-hidden" title="The splits over the 128 notes (overlapping = layered)">
          <div
            v-for="(s, i) in st.splits" :key="s.id"
            class="absolute rounded-sm"
            :style="{
              left: (s.low / 128 * 100) + '%', width: ((s.high - s.low + 1) / 128 * 100) + '%',
              top: (4 + (i % 3) * 8) + 'px', height: '8px',
              background: colorOf(i), opacity: s.on ? 0.85 : 0.2,
            }"
          />
          <div v-for="o in 11" :key="o" class="absolute top-0 bottom-0 w-px bg-neutral-700/60" :style="{ left: ((o - 1) * 12 / 128 * 100) + '%' }" />
        </div>

        <!-- Splits -->
        <div class="flex flex-col gap-2">
          <div
            v-for="(s, i) in st.splits" :key="s.id"
            class="flex flex-wrap items-center gap-2 p-2 rounded-xl border bg-neutral-900/50"
            :class="isLearning(s.id) ? 'border-orange-500/70' : 'border-neutral-800'"
          >
            <button
              @click="store.update(s.id, { on: !s.on }, K)"
              class="w-16 px-2 py-1 rounded-md text-[10px] font-black uppercase border"
              :style="s.on ? { background: colorOf(i), color: '#000', borderColor: colorOf(i) } : {}"
              :class="s.on ? '' : 'bg-black text-neutral-500 border-neutral-700'"
              title="Split on / off"
            >Split {{ i + 1 }}</button>

            <label class="flex items-center gap-1 text-[9px] font-mono text-neutral-500 uppercase">Low
              <select :value="s.low" @change="store.update(s.id, { low: +$event.target.value }, K)" class="bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-white">
                <option v-for="n in NOTES" :key="n" :value="n">{{ splitNoteName(n) }} ({{ n }})</option>
              </select>
            </label>
            <label class="flex items-center gap-1 text-[9px] font-mono text-neutral-500 uppercase">High
              <select :value="s.high" @change="store.update(s.id, { high: +$event.target.value }, K)" class="bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-white">
                <option v-for="n in NOTES" :key="n" :value="n">{{ splitNoteName(n) }} ({{ n }})</option>
              </select>
            </label>
            <label class="flex items-center gap-1 text-[9px] font-mono text-neutral-500 uppercase" title="Transpose, semitones (12 = an octave)">Tr
              <input type="number" min="-48" max="48" :value="s.transpose"
                @change="store.update(s.id, { transpose: Math.max(-48, Math.min(48, Math.round(+$event.target.value) || 0)) }, K)"
                class="w-12 bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-white" />
            </label>

            <!-- Latch: this split's notes held after the key is released -->
            <div class="flex items-center gap-1">
              <button
                data-split-latch
                @click="store.update(s.id, { latch: !s.latch }, K)"
                @contextmenu.prevent="openMenu($event, { name: splitLatchParam(K, s.id), label: `${title} › Split ${i + 1}: Latch` })"
                class="relative px-2 py-1 rounded-md text-[9px] font-black uppercase border"
                :class="s.latch ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-black text-neutral-400 border-neutral-700 hover:text-white'"
                title="Latch: this split's notes stay on after the key is released; off: they all end. Right-click: MIDI Learn"
              >Latch<span v-if="s.latch" class="ml-1 font-mono">{{ latchHeld(s.id) }}/{{ s.latchMax }}</span>
                <span v-if="latchLearning(s.id)" class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse pointer-events-none" />
              </button>
              <template v-if="s.latch">
                <select :value="s.latchMax" @change="store.update(s.id, { latchMax: +$event.target.value }, K)" title="Latch: the most keys held"
                  class="bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-white">
                  <option v-for="n in LATCH_MAX" :key="n" :value="n">{{ n }}</option>
                </select>
                <button @click="store.update(s.id, { latchMode: s.latchMode === 'fifo' ? 'block' : 'fifo' }, K)"
                  class="px-1.5 py-1 rounded-md text-[9px] font-black uppercase border bg-black text-neutral-300 border-neutral-700 hover:text-white"
                  :title="s.latchMode === 'fifo' ? 'FIFO: full, a new key pushes out the oldest (click: BLOCK)' : 'BLOCK: full, a new key is refused (click: FIFO)'">{{ s.latchMode }}</button>
              </template>
            </div>

            <div class="flex items-center gap-1 ml-auto">
              <button
                @click="toggleLearn(s.id)"
                class="px-2 py-1 rounded-md text-[9px] font-black uppercase border"
                :class="isLearning(s.id) ? 'bg-orange-500 text-black border-orange-500 animate-pulse' : 'bg-black text-neutral-400 border-neutral-700 hover:text-white'"
                title="Learn: play the lowest and the highest key of the split"
              >Learn</button>
              <button
                @click="remove(s.id)" :disabled="st.splits.length <= 1"
                class="p-1 text-neutral-500 hover:text-red-400 disabled:opacity-30 disabled:hover:text-neutral-500"
                title="Remove the split"
              ><Trash2 class="w-3.5 h-3.5" /></button>
            </div>

            <!-- OUT channels: one or more -->
            <div class="flex items-center gap-1 w-full" title="OUT channels: one or more (several = the same notes on each). The last one can't be turned off.">
              <span class="text-[9px] font-mono text-neutral-500 uppercase w-8">CH</span>
              <div class="grid grid-cols-8 sm:grid-cols-16 gap-0.5 flex-1">
                <button
                  v-for="c in CHANNELS" :key="c"
                  @click="store.toggleChannel(s.id, c, K)"
                  class="h-5 rounded text-[9px] font-mono border"
                  :style="s.channels.includes(c) ? { background: colorOf(i), color: '#000', borderColor: colorOf(i) } : {}"
                  :class="s.channels.includes(c) ? 'font-black' : 'bg-black text-neutral-500 border-neutral-800 hover:text-white'"
                >{{ c }}</button>
              </div>
            </div>
          </div>
          <p v-if="store.learning?.key === K" class="text-[9px] font-mono text-orange-400">Learn: play the lowest key, then the highest key of the split.</p>
          <button
            v-if="canAdd" @click="store.addSplit(K)"
            class="self-start flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase border border-neutral-700 text-neutral-400 hover:text-white hover:border-neutral-500"
          ><Plus class="w-3 h-3" /> Add split</button>
        </div>

        <!-- Wheels -->
        <div class="flex flex-wrap items-center gap-4 p-3 bg-neutral-900/50 rounded-xl border border-neutral-800">
          <label class="flex items-center gap-2 text-[10px] font-bold text-neutral-400 uppercase tracking-widest">Pitch wheel
            <select :value="st.pitchSplit ?? ''" @change="store.setWheel('pitch', $event.target.value || null, K)" class="bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-white normal-case">
              <option value="">None</option>
              <option v-for="(s, i) in st.splits" :key="s.id" :value="s.id">Split {{ i + 1 }} (CH {{ s.channels.join(', ') }})</option>
            </select>
          </label>
          <label class="flex items-center gap-2 text-[10px] font-bold text-neutral-400 uppercase tracking-widest">Mod wheel
            <select :value="st.modSplit ?? ''" @change="store.setWheel('mod', $event.target.value || null, K)" class="bg-black border border-neutral-700 rounded px-1 py-0.5 text-[10px] text-white normal-case">
              <option value="">None</option>
              <option v-for="(s, i) in st.splits" :key="s.id" :value="s.id">Split {{ i + 1 }} (CH {{ s.channels.join(', ') }})</option>
            </select>
          </label>
          <span class="text-[9px] font-mono text-neutral-600">Other CCs (sustain…): every split</span>
        </div>

        <p class="text-[9px] font-mono text-neutral-600 leading-relaxed">
          MIDI Flow: controller → <span class="text-neutral-400">Keyboard Split</span> IN; its OUT → the synth(s). Each split plays on exactly its CH (one or more).
          Don't also cable the controller straight to the same synth.
        </p>
      </div>
    </div>
  </Transition>
</template>
