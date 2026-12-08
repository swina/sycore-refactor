<script setup>
// The Apps modal (footer › MENU, AppLauncherModal.vue): a pane on the left — Search, Pinned first, then the
// app types (registry categories) with their counts — and the apps of the one chosen on the right.
// Same source as MainMenuDial.vue's hardware dial (useAppLauncher, utilities included).
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { Star, Search } from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'
import { useAppLauncher } from '@/composables/useAppLauncher'
import { userKey } from '@/lib/userKey'

const emit = defineEmits(['select'])

const uiStore = useUiStore()
const { isPinned, togglePin, sections, pinnedItems } = useAppLauncher()

const PANE_KEY = 'SYCORE_APPS_PANE'
const allSections = computed(() => sections({ includeUtilities: true }))
const pinned = computed(() => pinnedItems({ includeUtilities: true }))

// the panes: Pinned, then one per app type
const panes = computed(() => [
  { id: 'pinned', title: 'Pinned', icon: Star, items: pinned.value },
  ...allSections.value.map(s => ({ id: s.category, title: s.title, icon: s.icon, items: s.items })),
])

const saved = (() => { try { return localStorage.getItem(userKey(PANE_KEY)) } catch { return null } })()
const activeId = ref(saved || 'pinned')
watch(panes, (ps) => {
  const p = ps.find(x => x.id === activeId.value)
  // Pinned with nothing in it: the first type (Pinned stays, with its hint, when chosen by hand)
  if (!p || (p.id === 'pinned' && !p.items.length && !saved)) activeId.value = ps.find(x => x.items.length && x.id !== 'pinned')?.id ?? 'pinned'
}, { immediate: true })
function choose(id) {
  activeId.value = id; query.value = ''
  try { localStorage.setItem(userKey(PANE_KEY), id) } catch {}
}

const query = ref('')
const searchInput = ref(null)
onMounted(() => nextTick(() => searchInput.value?.focus()))

const activePane = computed(() => panes.value.find(p => p.id === activeId.value) ?? panes.value[0])
// typing searches every type
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return activePane.value.items
  const seen = new Set()
  return allSections.value.flatMap(s => s.items).filter(m => {
    if (seen.has(m.id) || !(m.label.toLowerCase().includes(q) || m.id.includes(q))) return false
    seen.add(m.id); return true
  })
})
const heading = computed(() => query.value.trim() ? `Search “${query.value.trim()}”` : activePane.value.title)
const typeOf = (m) => allSections.value.find(s => s.items.some(i => i.id === m.id))?.title ?? ''

function open(m) {
  uiStore.openPanel(m.id)
  emit('select', m.id)
}
function onSearchKey(e) {
  if (e.key === 'Enter' && shown.value.length) open(shown.value[0])
}
</script>

<template>
  <div data-apps class="flex h-[min(70vh,640px)] min-h-0">
    <!-- left: search, Pinned, app types -->
    <nav class="w-56 shrink-0 border-r border-neutral-800 bg-black/20 flex flex-col min-h-0">
      <div class="p-3 border-b border-neutral-800">
        <label class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 focus-within:border-synth-neon/50">
          <Search class="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <input ref="searchInput" v-model="query" @keydown="onSearchKey" data-apps-search placeholder="Search apps"
            class="w-full bg-transparent text-xs text-white placeholder-neutral-600 outline-none" />
        </label>
      </div>
      <div class="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-0.5">
        <template v-for="(p, i) in panes" :key="p.id">
          <button :data-apps-pane="p.id" @click="choose(p.id)"
            :class="['w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors',
              activeId === p.id && !query.trim() ? 'bg-synth-neon/15 text-synth-neon' : 'text-neutral-400 hover:bg-white/5 hover:text-white']">
            <component :is="p.icon" :class="['w-4 h-4 shrink-0', p.id === 'pinned' ? 'text-amber-400' : '', p.id === 'pinned' && p.items.length ? 'fill-amber-400' : '']" />
            <span class="flex-1 text-[11px] font-bold uppercase tracking-wider truncate">{{ p.title }}</span>
            <span class="text-[10px] font-mono text-neutral-600">{{ p.items.length }}</span>
          </button>
          <div v-if="i === 0" class="h-px bg-neutral-800 my-2 mx-2" />
        </template>
      </div>
    </nav>

    <!-- right: the apps -->
    <section class="flex-1 min-w-0 flex flex-col min-h-0">
      <header class="px-5 pt-4 pb-3 flex items-baseline gap-3">
        <h2 class="text-sm font-black uppercase tracking-widest text-white">{{ heading }}</h2>
        <span class="text-[10px] font-mono text-neutral-600">{{ shown.length }} app{{ shown.length === 1 ? '' : 's' }}</span>
      </header>

      <div class="flex-1 overflow-y-auto custom-scrollbar px-5 pb-5">
        <div v-if="!shown.length" class="h-full flex flex-col items-center justify-center gap-2 text-center text-neutral-500 text-xs">
          <template v-if="query.trim()">No app matches.</template>
          <template v-else-if="activeId === 'pinned'">
            <Star class="w-6 h-6 text-neutral-700" />
            <p>Nothing pinned yet.</p>
            <p class="text-neutral-600">The ☆ on an app pins it: your apps are then here, first.</p>
          </template>
        </div>

        <div v-else class="grid grid-cols-2 md:grid-cols-3 gap-2.5">
          <div v-for="m in shown" :key="m.id" :data-apps-item="m.id" @click="open(m)"
            class="group relative flex items-center gap-3 p-3 rounded-xl border border-neutral-800 bg-neutral-900/50 cursor-pointer transition-colors hover:border-synth-neon/40 hover:bg-neutral-900 active:scale-[0.98]">
            <div class="w-9 h-9 shrink-0 rounded-lg bg-synth-neon/10 flex items-center justify-center">
              <component :is="m.icon" class="w-5 h-5 text-synth-neon" />
            </div>
            <div class="min-w-0 flex-1 pr-4">
              <p class="text-[11px] font-bold uppercase tracking-wide leading-tight text-neutral-200 group-hover:text-white line-clamp-2" :title="m.label">{{ m.label }}</p>
              <p class="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span v-if="m.badge" class="text-[8px] font-black uppercase tracking-wider px-1 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">{{ m.badge }}</span>
                <span v-if="activeId === 'pinned' || query.trim()" class="text-[9px] text-neutral-600 truncate">{{ typeOf(m) }}</span>
              </p>
            </div>
            <button @click.stop="togglePin(m.id)" :title="isPinned(m.id) ? 'Unpin' : 'Pin: show it in Pinned'"
              :class="['absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded-full transition-opacity',
                isPinned(m.id) ? 'opacity-100' : 'opacity-0 group-hover:opacity-100']">
              <Star :class="['w-3.5 h-3.5', isPinned(m.id) ? 'text-amber-400 fill-amber-400' : 'text-neutral-500 hover:text-amber-300']" />
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
