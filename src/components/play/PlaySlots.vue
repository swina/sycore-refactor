<script setup>
// A player's slot in a play view, in the app's color (`accent`): only the current one — the slot playing,
// else the one Play starts, else the last one picked (`active`, the store's) — with its look (outlined:
// current, full: playing). A slot queued on the Rig shows after it, blinking (→ D). The slots are picked on
// the Rig (A–H), so the play view keeps only this (saves a row). `all`: the eight cells A–H as before.
import { computed } from 'vue'
import { slotClass, slotLook } from '@/lib/play-colors'
const props = defineProps({
  snap: { type: Object, required: true },
  active: { type: Number, default: 0 },
  all: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
  accent: { type: String, default: 'amber' },
})
const LETTERS = 'ABCDEFGH'
const shown = computed(() => props.snap.playing ?? props.snap.current ?? (props.active >= 0 ? props.active : 0))
const queued = computed(() => (props.snap.queued != null && props.snap.queued !== shown.value ? props.snap.queued : null))
const look = (i) => {
  const l = slotLook(props.snap, i)
  // the slot shown is always the current one: never drawn as an empty cell
  return l === 'empty' || l === 'filled' ? 'current' : l
}
</script>

<template>
  <div v-if="all" :class="compact ? 'flex gap-1 shrink-0' : 'grid grid-cols-8 gap-1.5'">
    <div v-for="(l, i) in LETTERS" :key="l" data-play-slot
         class="rounded border flex items-center justify-center font-black font-mono"
         :class="[compact ? 'w-6 h-6 text-[11px]' : 'h-8 text-[12px]', slotClass(accent, slotLook(snap, i))]">{{ l }}</div>
  </div>
  <div v-else class="flex items-center gap-1 shrink-0" data-play-current
       :title="`Slot ${LETTERS[shown]}${snap.playing === shown ? ' (playing)' : ''}${queued != null ? ` · ${LETTERS[queued]} queued` : ''} — pick the slots on the Rig`">
    <div data-play-slot class="w-6 h-6 rounded border flex items-center justify-center text-[11px] font-black font-mono"
         :class="slotClass(accent, look(shown))">{{ LETTERS[shown] }}</div>
    <div v-if="queued != null" data-play-queued
         class="h-6 px-1 rounded border flex items-center justify-center text-[11px] font-black font-mono"
         :class="slotClass(accent, 'queued')">→{{ LETTERS[queued] }}</div>
  </div>
</template>
