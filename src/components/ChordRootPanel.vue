<script setup>
// Chord Root — MIDI Flow app (MidiSource.CHORD_ROOT): the chord held on its IN (a controller, the
// Chord Prog…) is recognised and its root goes out as a bass note (Cm → C2) on its OUT. The engine
// (core/engines/chord-root.js) runs with the panel closed too; this is its UI only.
import { X, Anchor } from 'lucide-vue-next'
import { useDraggable } from '@/composables/useDraggable'
import ChordRootControls from '@/components/ChordRootControls.vue'

defineProps({ isOpen: { type: Boolean, default: false } })
const emit = defineEmits(['close'])

const { x, y, startDrag } = useDraggable(Math.max(16, window.innerWidth - 420), 140, 'SYCORE_POS_CHORD_ROOT')

function onHeaderMouseDown(e) {
  if (e.target.closest('button, input, select, a, [role="button"]')) return
  startDrag(e)
}
</script>

<template>
  <Transition name="sy-modal">
    <div v-if="isOpen" class="fixed z-[600] w-[min(360px,calc(100vw-32px))] bg-neutral-950/95 backdrop-blur-xl border border-neutral-800 rounded-2xl shadow-2xl p-4" :style="{ left: x + 'px', top: y + 'px' }">
      <div class="flex flex-col gap-4">
        <!-- Header -->
        <div class="flex items-center justify-between cursor-grab active:cursor-grabbing select-none" @mousedown="onHeaderMouseDown">
          <div class="flex items-center gap-3">
            <div class="p-2 bg-amber-500/10 rounded-lg"><Anchor class="w-5 h-5 text-amber-400" /></div>
            <div>
              <h3 class="text-xs font-black text-white uppercase tracking-wider">Chord Root</h3>
              <p class="text-[8px] font-mono text-neutral-500 uppercase tracking-tighter">Chord → root as bass · MIDI Flow IN / OUT</p>
            </div>
          </div>
          <button @click="emit('close')" class="p-1 text-neutral-500 hover:text-white transition-colors"><X class="w-5 h-5" /></button>
        </div>

        <ChordRootControls />
      </div>
    </div>
  </Transition>
</template>
