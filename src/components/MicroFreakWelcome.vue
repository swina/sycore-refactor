<script setup>
// MicroFreak Editor — the first-start card (docs/plans/microfreak-onboarding.md, M5): once per browser, over
// the panel. Three checks that light up by themselves (MicroFreak found, SysEx allowed, bank read) and one
// button: Generate a Pad (Sound Design: written on the first Init slot). Dismissable; never again after.
import { Check, Loader2, Sparkles } from 'lucide-vue-next'
import ModalShell from '@/components/ui/ModalShell.vue'

defineProps({
  found:    { type: Boolean, default: false },
  sysex:    { type: Boolean, default: false },
  /** { presets } once the bank is read, else null */
  bank:     { type: Object, default: null },
  /** { done, total } while the bank is read in the background, else null */
  reading:  { type: Object, default: null },
  busy:     { type: Boolean, default: false },
})
const emit = defineEmits(['allow-sysex', 'generate', 'close'])
</script>

<template>
  <ModalShell size="md" z-class="z-[660]" @close="emit('close')">
    <template #header>
      <div>
        <div class="text-[10px] font-black uppercase tracking-widest text-violet-400">Welcome · MicroFreak Editor</div>
        <div class="text-[16px] font-black text-white mt-0.5">Your MicroFreak, a sound in a minute</div>
      </div>
    </template>
  <div class="p-5 space-y-4 bg-gradient-to-br from-violet-500/10 via-transparent to-teal-500/5">

    <ol class="space-y-2 text-[11px]">
      <li class="flex items-start gap-2">
        <span class="mf-w-dot" :class="found ? 'mf-w-ok' : 'mf-w-wait'"><Check v-if="found" class="w-3 h-3" /><Loader2 v-else class="w-3 h-3 animate-spin" /></span>
        <div>
          <b :class="found ? 'text-teal-300' : 'text-neutral-200'">{{ found ? 'MicroFreak found' : 'Plug the MicroFreak in' }}</b>
          <p v-if="!found" class="text-neutral-400 leading-snug">Over <b>USB</b>, switched on. If the browser asks, <b>allow MIDI</b>. It is found and set up by itself — no settings, no reload.
            <span class="block text-[10px] font-mono text-neutral-500 mt-0.5">Still waiting? Close MIDI Control Center (it may hold the port), unplug and plug again. Chrome or Edge on a computer.</span></p>
        </div>
      </li>
      <li class="flex items-start gap-2">
        <span class="mf-w-dot" :class="sysex ? 'mf-w-ok' : 'mf-w-idle'"><Check v-if="sysex" class="w-3 h-3" /><span v-else>2</span></span>
        <div>
          <b :class="sysex ? 'text-teal-300' : 'text-neutral-200'">{{ sysex ? 'SysEx allowed' : 'Allow SysEx' }}</b>
          <p v-if="!sysex" class="text-neutral-400 leading-snug">The editor reads and writes presets with it.
            <button :disabled="!found" class="ml-1 underline text-violet-300 hover:text-violet-200 disabled:opacity-40" @click="emit('allow-sysex')">Allow now</button></p>
        </div>
      </li>
      <li class="flex items-start gap-2">
        <span class="mf-w-dot" :class="bank ? 'mf-w-ok' : reading ? 'mf-w-wait' : 'mf-w-idle'">
          <Check v-if="bank" class="w-3 h-3" /><Loader2 v-else-if="reading" class="w-3 h-3 animate-spin" /><span v-else>3</span></span>
        <div class="flex-1">
          <b :class="bank ? 'text-teal-300' : 'text-neutral-200'">{{ bank ? `Bank read: ${bank.presets} presets` : 'Reading the bank' }}</b>
          <p v-if="!bank" class="text-neutral-400 leading-snug">Once, about a minute: the names of your presets (for Multi Sound) and the free <b>Init</b> slots — the editor writes only there, your presets are never overwritten.</p>
          <div v-if="reading && !bank" class="mt-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
            <div class="h-full bg-violet-500 transition-all" :style="{ width: `${Math.round(reading.done / reading.total * 100)}%` }" />
          </div>
        </div>
      </li>
    </ol>

    <div class="flex items-center gap-3 pt-1">
      <button :disabled="!found || !sysex || busy"
        class="flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[12px] font-black uppercase tracking-wider disabled:opacity-40"
        title="A new Pad, made by SY.CORE, written on the MicroFreak's first free Init slot (New preset › Generate)"
        @click="emit('generate')">
        <Sparkles class="w-4 h-4" /> Generate a Pad
      </button>
      <span class="text-[10px] text-neutral-500 leading-snug">Written on the first free Init slot and played at once. Then turn the knobs — <b>Auto</b> keeps them — or Generate again.</span>
    </div>
    <p class="text-[9px] font-mono text-neutral-600">Shown the first time, and at a start without the MicroFreak. The guide's <b>Quick start</b> has the same steps.</p>
  </div>
  </ModalShell>
</template>

<style scoped>
.mf-w-dot { flex-shrink: 0; width: 1.25rem; height: 1.25rem; border-radius: 9999px; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; margin-top: 1px; }
.mf-w-ok { background: #14b8a6; color: #000; }
.mf-w-wait { background: rgba(139, 92, 246, 0.3); color: #ddd6fe; }
.mf-w-idle { background: #262626; color: #a3a3a3; }
</style>
