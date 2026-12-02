<script setup>
// Home (four contexts, phase 5 — C3): the workspaces on "The Tangible Workspace" picture — each object a
// workspace (the tablet: Arranger, the top rack: Sound Design, the audio interface: MIDI Flow, the Launchpad:
// Performance, the synth: Studio), with a row of boxes under it (Classic too). A click goes there and closes
// Home. Shown at the first start (no workspace chosen yet) and from the footer's Home; Esc closes it.
// Alt+1…6 switch workspace from anywhere, in the footer's order (not while typing).
import { computed, watch, onMounted, onUnmounted, ref } from 'vue'
import { useUiStore } from '@/stores/useUiStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { userKey } from '@/lib/userKey'
import { startupLoading } from '@/lib/startup'

const ui = useUiStore()
const auth = useAuthStore()
const ws = useWorkspaceStore()

/** Per workspace: one line, and its object on the picture (% of the image). */
const INFO = {
  classic:             { line: 'Your desktops: the apps you open, placed and sized freely, saved and loaded back', spot: null },
  studio:              { line: 'Compose and try parts: the players, Rig Controls, the Rig', spot: { x: 71, y: 37, w: 26, h: 34 } },
  arrange:             { line: 'Build the song: the Session Browser, full screen', spot: { x: 32, y: 10, w: 31, h: 54 } },
  performance:         { line: 'The stage: the song, the Rig, the Virtual Device', spot: { x: 50, y: 61, w: 22, h: 30 } },
  'sound-design':      { line: 'Each device\'s sound: its editor and Multi Sound', spot: { x: 62, y: 0, w: 27, h: 36 } },
  'midi-flow':         { line: 'What goes where: MIDI Flow and the projects', spot: { x: 7, y: 49, w: 30, h: 39 } },
}
const items = computed(() => ws.workspaces.map((w, i) => ({ ...w, ...(INFO[w.id] ?? { line: '', spot: null }), key: i + 1 })))
const hover = ref('')

function go(id) {
  ws.switchTo(id)
  ui.isHomeOpen = false
  started.value = true
}

// The start's button (once the setup is loaded): Continue = the last session's workspace (already in
// under Home), Start = the first start (no workspace yet): Studio. Gone once Home has been left.
const started = ref(false)
const hasSession = ref(false)
watch(() => auth.user?.uid, uid => { if (uid) try { hasSession.value = localStorage.getItem(userKey('SYCORE_WORKSPACE')) != null } catch {} }, { immediate: true })
const activeLabel = computed(() => ws.workspaces.find(w => w.id === ws.active)?.label ?? '')
function onContinue() {
  if (hasSession.value) { ui.isHomeOpen = false; started.value = true }
  else go('studio')
}

// first start: no workspace chosen yet → Home
watch(() => auth.user?.uid, uid => {
  if (!uid) return
  try { if (localStorage.getItem(userKey('SYCORE_WORKSPACE')) == null) ui.isHomeOpen = true } catch {}
}, { immediate: true })

function onKey(e) {
  // Esc closes Home only (not every panel, as Esc does elsewhere)
  if (e.key === 'Escape' && ui.isHomeOpen) { e.stopImmediatePropagation(); ui.isHomeOpen = false; started.value = true; return }
  if (!e.altKey || e.ctrlKey || e.metaKey) return
  const t = e.target
  if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
  const n = /^Digit([1-9])$/.exec(e.code)?.[1]
  const w = n != null ? ws.workspaces[Number(n) - 1] : null
  if (!w) return
  e.preventDefault()
  go(w.id)
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div v-if="ui.isHomeOpen && auth.user" class="fixed inset-x-0 top-0 bottom-10 z-[900] bg-[#ece8e1] dark:bg-neutral-950 flex flex-col items-center justify-center gap-4 p-4 overflow-hidden">
    <!-- the picture, its objects the workspaces -->
    <div class="relative rounded-2xl overflow-hidden shadow-2xl" style="aspect-ratio: 1376 / 768; width: min(100%, calc((100vh - 40px - 170px) * 1.7917))">
      <img src="/home/tangible-workspace.png" alt="The Tangible Workspace" class="absolute inset-0 w-full h-full object-cover select-none" draggable="false" />
      <button v-for="w in items.filter(i => i.spot)" :key="w.id"
              class="absolute rounded-2xl transition-all duration-150 outline-none"
              :class="hover === w.id ? 'bg-synth-neon/10 ring-2 ring-synth-neon shadow-[0_0_40px_rgba(57,255,20,0.35)]' : (ws.active === w.id ? 'ring-1 ring-synth-neon/50' : '')"
              :style="{ left: w.spot.x + '%', top: w.spot.y + '%', width: w.spot.w + '%', height: w.spot.h + '%' }"
              :title="w.label + ' — ' + w.line"
              @mouseenter="hover = w.id" @mouseleave="hover = ''" @focus="hover = w.id" @blur="hover = ''" @click="go(w.id)">
        <span class="absolute left-1/2 -translate-x-1/2 bottom-2 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-widest transition-all"
              :class="hover === w.id ? 'bg-black text-synth-neon' : 'bg-black/60 text-white/90'">
          {{ w.label }}<span v-if="ws.active === w.id" class="ml-1 text-synth-neon">●</span>
        </span>
        <span v-if="hover === w.id" class="absolute left-1/2 -translate-x-1/2 top-full mt-1 whitespace-nowrap px-2 py-1 rounded bg-black/85 text-[10px] font-mono normal-case text-neutral-200 z-10">{{ w.line }}</span>
      </button>
    </div>

    <!-- the boxes: every workspace, Classic too -->
    <div class="grid gap-2 w-full" style="grid-template-columns: repeat(6, minmax(0, 1fr)); max-width: min(100%, calc((100vh - 40px - 170px) * 1.7917))">
      <button v-for="w in items" :key="w.id" @click="go(w.id)" @mouseenter="hover = w.id" @mouseleave="hover = ''"
              class="text-left rounded-xl border px-3 py-2 transition-colors"
              :class="[hover === w.id ? 'border-synth-neon bg-synth-neon/10' : 'border-black/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.03]', ws.active === w.id ? 'ring-1 ring-synth-neon/60' : '']">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-black uppercase tracking-widest text-neutral-900 dark:text-white">{{ w.label }}</span>
          <span class="text-[9px] font-mono text-neutral-500">Alt+{{ w.key }}</span>
        </div>
        <div class="text-[10px] text-neutral-600 dark:text-neutral-400 leading-snug mt-0.5">{{ w.line }}</div>
      </button>
    </div>
    <!-- the start: the setup loads under Home; then Continue (the last session's workspace) or Start (the first one) -->
    <div v-if="startupLoading" class="h-10 flex items-center text-[11px] font-mono uppercase tracking-widest text-synth-neon animate-pulse">Loading the setup…</div>
    <button v-else-if="started === false" @click="onContinue"
            class="h-10 px-8 rounded-full bg-synth-neon text-black text-xs font-black uppercase tracking-[0.25em] shadow-[0_0_30px_rgba(57,255,20,0.35)] hover:brightness-110 active:scale-95 transition-all">
      {{ hasSession ? `Continue · ${activeLabel}` : 'Start' }}
    </button>
    <div class="text-[10px] font-mono text-neutral-500">What plays keeps playing · Esc closes · <button class="underline hover:text-synth-neon" @click="ui.isHomeOpen = false; ui.toggleMainMenu()">all apps</button></div>
  </div>
</template>
