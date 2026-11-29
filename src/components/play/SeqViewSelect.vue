<script setup>
// The Sequencer play view's View selector (in the panel's header): Notes, or the lanes showing 4 / 8 / 16
// steps at a time — a longer pattern (Steps up to 64) scrolls a page at a time (lib/seq-play-view.ts).
import { seqPlayView, setSeqPlayView, seqViewSize, setSeqViewSize } from '@/lib/seq-play-view'

defineProps({ lane: { type: String, default: 'main' } })
const OPTS = [['notes', 'Notes'], [4, '4'], [8, '8'], [16, '16']]
function pick(v) {
  if (v === 'notes') { setSeqPlayView('notes'); return }
  setSeqPlayView('lanes')
  setSeqViewSize(v)
}
const on = (v) => (v === 'notes' ? seqPlayView.value === 'notes' : seqPlayView.value === 'lanes' && seqViewSize.value === v)
</script>

<template>
  <div class="flex items-center gap-1 text-[10px] font-mono" @pointerdown.stop @mousedown.stop
       title="Step view: note names, or the steps as bars at their pitch, 4 / 8 / 16 at a time — a longer pattern (Steps up to 64) scrolls page by page with the playhead (stopped: click a page) · drag a bar up / down to change its note, drag the meter under it for the velocity, M mutes the step">
    <span class="text-[9px] text-neutral-500 uppercase">View</span>
    <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5">
      <button v-for="o in OPTS" :key="o[0]" type="button" data-view-opt
              class="px-1.5 font-bold" :class="on(o[0]) ? 'bg-amber-600 text-black' : 'text-neutral-500 hover:text-neutral-300'"
              @click="pick(o[0])">{{ o[1] }}</button>
    </div>
  </div>
</template>
