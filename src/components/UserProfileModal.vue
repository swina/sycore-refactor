<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Copy, Eye, EyeOff, Check, Bell } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { usePushNotifications } from '@/composables/usePushNotifications'
import ModalShell from '@/components/ui/ModalShell.vue'
import SyButton from '@/components/ui/SyButton.vue'
import ProfileDataImport from '@/components/ProfileDataImport.vue'

const emit = defineEmits(['close'])

const authStore = useAuthStore()
const uiStore   = useUiStore()
function openLogin() { emit('close'); uiStore.isAuthModalOpen = true }
const router    = useRouter()
const copied = ref(false)

const { isSupported, isSubscribed, permissionState, subscribe, unsubscribe } = usePushNotifications()

const freesoundKey      = ref(authStore.profile?.freesoundApiKey || '')
const freesoundKeyVisible = ref(false)
const freesoundSaving   = ref(false)
const freesoundSaved    = ref(false)

watch(() => authStore.profile?.freesoundApiKey, v => { freesoundKey.value = v || '' })

// keys locked in this tab (a new tab of a profile logged in): the password unlocks them (lib/secrets.ts)
const unlockPassword = ref('')
const unlockError = ref('')
const unlocking = ref(false)
async function unlock() {
  unlocking.value = true
  unlockError.value = ''
  try {
    if (await authStore.unlockKeys(unlockPassword.value)) unlockPassword.value = ''
    else unlockError.value = 'Wrong password'
  } finally { unlocking.value = false }
}

async function saveFreesoundKey() {
  freesoundSaving.value = true
  try {
    if (!(await authStore.saveFreesoundApiKey(freesoundKey.value))) return
    freesoundSaved.value = true
    setTimeout(() => { freesoundSaved.value = false }, 2000)
  } finally {
    freesoundSaving.value = false
  }
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}

function logout() {
  authStore.logout()
  emit('close')
  router.push('/')
}
</script>

<template>
  <ModalShell :title="authStore.isGuest ? 'Personal profile' : 'User Profile'" z-class="z-[640]" @close="emit('close')">

    <!-- Guest: the whole app works; a personal profile only for what is personal -->
    <div v-if="authStore.isGuest" class="p-6 space-y-4">
      <p class="text-sm text-neutral-200">You are using SY.CORE as a <b class="text-synth-neon">guest</b>: the whole app works, no registration needed.</p>
      <div class="space-y-1">
        <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest">A personal profile (optional) is only for</div>
        <ul class="text-[12px] text-neutral-300 list-disc pl-5 space-y-0.5">
          <li>notifications</li>
          <li>your <span class="text-cyan-400">freesound.org</span> API key (Freesound Browser)</li>
          <li>your AI provider key (AI features)</li>
        </ul>
      </div>
      <p class="text-[11px] font-mono text-neutral-500 leading-relaxed">
        Why a profile: other people may use this computer. Your keys stay in your profile, so nobody else using SY.CORE here can use them.
      </p>
      <SyButton variant="primary" size="lg" class="w-full" @click="openLogin">Create profile / Log in</SyButton>
      <ProfileDataImport />
    </div>

    <div v-else class="p-6 space-y-6">

      <!-- Keys locked in this tab: the password unlocks them -->
      <div v-if="authStore.keysLocked" class="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
        <p class="text-[11px] text-amber-300 font-bold">Your keys are locked in this tab</p>
        <p class="text-[10px] font-mono text-neutral-500">Freesound and AI keys are encrypted with your password. Enter it once to use them here (until you close the tab or log out).</p>
        <div class="flex items-center gap-2">
          <input v-model="unlockPassword" type="password" placeholder="Password" @keydown.enter="unlock"
            class="flex-1 bg-black border border-neutral-800 rounded px-2 py-1.5 text-[11px] font-mono text-white outline-none focus:border-amber-500/60" />
          <button @click="unlock" :disabled="unlocking || !unlockPassword"
            class="px-3 py-1.5 rounded bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-black uppercase tracking-widest disabled:opacity-40">{{ unlocking ? '…' : 'Unlock' }}</button>
        </div>
        <p v-if="unlockError" class="text-[10px] text-red-400">{{ unlockError }}</p>
      </div>

      <div v-if="authStore.user" class="space-y-2">
        <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest">Email</div>
        <div class="text-sm font-mono text-white break-all">{{ authStore.user.email }}</div>
      </div>

      <div v-if="authStore.profile" class="space-y-2">
        <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest">Role</div>
        <div class="text-sm font-mono text-synth-neon uppercase font-bold">{{ authStore.profile.role }}</div>
      </div>

      <div v-if="authStore.user" class="border-t border-neutral-800 pt-4">
        <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest mb-2">User ID</div>
        <div class="flex items-center gap-2">
          <code class="flex-1 text-[10px] font-mono text-neutral-400 bg-neutral-900 px-2 py-1 rounded overflow-hidden text-ellipsis">
            {{ authStore.user.uid }}
          </code>
          <button @click="copyToClipboard(authStore.user.uid)" class="p-2 text-neutral-400 hover:text-synth-neon transition-colors">
            <Copy class="w-4 h-4" />
          </button>
        </div>
        <p v-if="copied" class="text-[10px] text-synth-neon mt-1">Copied!</p>
      </div>

      <!-- Freesound API Key -->
      <div v-if="authStore.user" class="border-t border-neutral-800 pt-4 space-y-2">
        <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest">Freesound API Key</div>
        <p class="text-[10px] font-mono text-neutral-600 leading-relaxed">
          Required to use the Freesound Browser. Get a free key at
          <span class="text-cyan-500">freesound.org/apiv2/apply</span>
        </p>
        <div class="flex items-center gap-2">
          <div class="relative flex-1">
            <input
              v-model="freesoundKey"
              :type="freesoundKeyVisible ? 'text' : 'password'"
              placeholder="Paste your API key…"
              class="w-full bg-black border border-neutral-800 rounded px-2 py-1.5 text-[11px] font-mono text-white placeholder-neutral-700 focus:border-cyan-500/60 outline-none pr-8"
            />
            <button
              @click="freesoundKeyVisible = !freesoundKeyVisible"
              class="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors"
            >
              <EyeOff v-if="freesoundKeyVisible" class="w-3.5 h-3.5" />
              <Eye v-else class="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            @click="saveFreesoundKey"
            :disabled="freesoundSaving"
            class="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-[10px] font-black uppercase tracking-widest hover:bg-cyan-500/20 transition-colors disabled:opacity-40"
          >
            <Check v-if="freesoundSaved" class="w-3 h-3" />
            {{ freesoundSaved ? 'Saved' : freesoundSaving ? '…' : 'Save' }}
          </button>
        </div>
        <p v-if="authStore.profile?.freesoundApiKey" class="text-[10px] font-mono text-emerald-500">
          API key configured — encrypted with your password
        </p>
        <p v-else-if="authStore.keysLocked" class="text-[10px] font-mono text-amber-400">Locked: Unlock above to see or change it</p>
      </div>

      <!-- Push Notifications -->
      <div v-if="authStore.user" class="border-t border-neutral-800 pt-4 space-y-2">
        <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest flex items-center gap-1.5">
          <Bell class="w-3.5 h-3.5" /> Push Notifications
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-mono">
            <span v-if="!isSupported" class="text-red-400">Not supported in this browser</span>
            <span v-else-if="isSubscribed" class="text-synth-neon">Subscribed</span>
            <span v-else-if="permissionState === 'denied'" class="text-red-400">Permission denied — allow it in your browser's site settings</span>
            <span v-else class="text-neutral-500">Not subscribed</span>
          </span>
          <button
            v-if="isSupported && !isSubscribed && permissionState !== 'denied'"
            @click="subscribe"
            class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded bg-synth-neon/10 border border-synth-neon/30 text-synth-neon text-[10px] font-black uppercase tracking-widest hover:bg-synth-neon/20 transition-colors"
          >
            Subscribe
          </button>
          <button
            v-if="isSubscribed"
            @click="unsubscribe"
            class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-[10px] font-black uppercase tracking-widest hover:bg-red-500/20 transition-colors"
          >
            Unsubscribe
          </button>
        </div>
      </div>

      <ProfileDataImport />

    </div>

    <template #footer>
      <div v-if="!authStore.isGuest" class="p-4 border-t border-neutral-900 bg-neutral-900/50 space-y-1">
        <SyButton variant="danger" size="lg" class="w-full" @click="logout">Logout</SyButton>
        <p class="text-[10px] font-mono text-neutral-500 text-center">Your work stays on this computer; only your keys and notifications go with the profile.</p>
      </div>
    </template>

  </ModalShell>
</template>
