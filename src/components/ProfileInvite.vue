<script setup>
// Where a feature needs a personal profile (AI, Freesound): for the guest an invitation, for a profile
// whose keys are locked in this tab an Unlock (docs/plans/open-access.md phase 4). Nothing for the rest.
import { computed } from 'vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'

const props = defineProps({
  /** what needs it, in the sentence: 'your AI key' · 'your Freesound key' */
  what: { type: String, default: 'your key' },
})
const emit = defineEmits(['go'])
const authStore = useAuthStore()
const uiStore = useUiStore()
const state = computed(() => (authStore.isGuest ? 'guest' : authStore.keysLocked ? 'locked' : ''))

function createOrLogin() { emit('go'); uiStore.isAuthModalOpen = true }
function openUnlock() { emit('go'); uiStore.isProfileOpen = true }
</script>

<template>
  <div v-if="state" class="rounded-lg border p-3 text-left space-y-2"
    :class="state === 'guest' ? 'border-synth-neon/30 bg-synth-neon/5' : 'border-amber-500/40 bg-amber-500/5'">
    <template v-if="state === 'guest'">
      <p class="text-[12px] text-neutral-200">This needs a <b class="text-synth-neon">personal profile</b> for {{ what }}.</p>
      <p class="text-[10px] font-mono text-neutral-500 leading-relaxed">Your key stays yours — encrypted with your password, nobody else using this computer can use it. Everything else in SY.CORE works without a profile.</p>
      <button type="button" @click="createOrLogin"
        class="px-3 py-1.5 rounded-lg bg-synth-neon text-black text-[10px] font-black uppercase tracking-widest hover:bg-white transition-colors">Create profile / Log in</button>
    </template>
    <template v-else>
      <p class="text-[12px] text-amber-300">Your keys are locked in this tab.</p>
      <p class="text-[10px] font-mono text-neutral-500">They are encrypted with your password: enter it once (Personal profile › Unlock) to use {{ what }} here.</p>
      <button type="button" @click="openUnlock"
        class="px-3 py-1.5 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-black uppercase tracking-widest">Unlock</button>
    </template>
  </div>
</template>
