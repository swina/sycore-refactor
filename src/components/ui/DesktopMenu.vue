<script setup>
// Desktop's menu (footer, next to the workspaces, in Desktop): the user's desktops (lib/desktops.ts) — the apps
// open now, where and how big, saved under a name; one picked opens its apps (the others closed). The last one
// used comes back at start. Save: into the current one; Save as…: a new one; New: empty, nothing current.
import { ref, onMounted, onUnmounted } from 'vue'
import { ChevronUp, Save, Plus, Pencil, Trash2, Check, Monitor } from 'lucide-vue-next'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

const ws = useWorkspaceStore()
const open = ref(false)
const msg = ref('')
let msgTimer = null
function say(t) { msg.value = t; clearTimeout(msgTimer); msgTimer = setTimeout(() => { msg.value = '' }, 2500) }

function saveCurrent() {
  if (!ws.currentDesktop) return saveAs()
  const d = ws.saveDesktop()
  if (d) say(`Saved: ${d.name} · ${d.panels.length} app${d.panels.length === 1 ? '' : 's'}`)
}
function saveAs() {
  const v = window.prompt('Desktop name', ws.currentDesktop ? `${ws.currentDesktop.name} 2` : 'My desktop')
  if (v == null) return
  const d = ws.saveDesktop({ name: v, asNew: true })
  say(d ? `Saved: ${d.name} · ${d.panels.length} app${d.panels.length === 1 ? '' : 's'}` : 'Too many desktops: delete one first')
}
function load(d) { ws.loadDesktop(d.id); open.value = false }
function rename(d) {
  const v = window.prompt('Desktop name', d.name)
  if (v?.trim()) ws.renameDesktop(d.id, v)
}
function remove(d) { if (confirm(`Delete the desktop "${d.name}"? (its apps stay open)`)) ws.deleteDesktop(d.id) }
function blank() { ws.clearDesktop(); open.value = false; say('New desktop: open apps, then Save') }

const root = ref(null)
const onDoc = e => { if (open.value && root.value && !root.value.contains(e.target)) open.value = false }
onMounted(() => document.addEventListener('pointerdown', onDoc))
onUnmounted(() => document.removeEventListener('pointerdown', onDoc))
const btn = 'p-1 rounded text-neutral-500 hover:text-neutral-100 transition-colors'
</script>

<template>
  <div ref="root" class="relative flex items-center gap-1" data-desktop-menu>
    <button class="flex items-center gap-1 px-2 py-1 rounded-full border border-neutral-700 text-[9px] font-black uppercase tracking-widest text-neutral-300 hover:text-white max-w-[11rem]"
            :title="ws.currentDesktop ? `Desktop: ${ws.currentDesktop.name} — your desktops (apps, places, sizes)` : 'Your desktops: open apps, place them, then Save'"
            data-desktop-menu-button @click="open = !open">
      <Monitor class="w-3 h-3 shrink-0" />
      <span class="truncate">{{ ws.currentDesktop?.name ?? 'Unsaved' }}</span>
      <ChevronUp class="w-3 h-3 shrink-0" :class="open ? '' : 'rotate-180'" />
    </button>
    <button :class="btn" :title="ws.currentDesktop ? `Save into ${ws.currentDesktop.name}: the apps open now, their places and sizes` : 'Save as a desktop: the apps open now, their places and sizes'" @click="saveCurrent"><Save class="w-3.5 h-3.5" /></button>
    <span v-if="msg" class="text-[10px] text-emerald-300 whitespace-nowrap">{{ msg }}</span>

    <div v-if="open" class="absolute bottom-full mb-2 left-0 w-64 rounded-lg border border-white/10 bg-neutral-950 shadow-2xl p-1.5 z-[500] text-[11px]">
      <div class="px-1.5 pb-1 text-[9px] font-black uppercase tracking-widest text-neutral-500">Desktops</div>
      <div v-if="!ws.desktops.length" class="px-1.5 py-2 text-neutral-500 leading-snug">None yet. Open the apps you want, place and size them, then <b class="text-neutral-300">Save as…</b></div>
      <div v-for="d in ws.desktops" :key="d.id" :data-desktop="d.name" class="group flex items-center gap-1 rounded px-1.5 py-1 cursor-pointer"
           :class="d.id === ws.currentDesktopId ? 'bg-synth-neon/15 text-synth-neon' : 'text-neutral-300 hover:bg-white/5'" @click="load(d)">
        <Check class="w-3 h-3 shrink-0" :class="d.id === ws.currentDesktopId ? '' : 'opacity-0'" />
        <span class="flex-1 min-w-0 truncate font-bold">{{ d.name }}</span>
        <span class="text-[9px] font-mono text-neutral-500 shrink-0">{{ d.panels.length }} app{{ d.panels.length === 1 ? '' : 's' }}</span>
        <span class="hidden group-hover:flex items-center">
          <button :class="btn" title="Rename" @click.stop="rename(d)"><Pencil class="w-3 h-3" /></button>
          <button :class="[btn, 'hover:text-red-400']" title="Delete" @click.stop="remove(d)"><Trash2 class="w-3 h-3" /></button>
        </span>
      </div>
      <div class="mt-1 pt-1 border-t border-white/10 flex gap-1">
        <button class="flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded border border-white/10 hover:bg-white/10 text-[10px] font-bold uppercase tracking-wider"
                title="Save the apps open now as a new desktop" @click="saveAs"><Save class="w-3 h-3" /> Save as…</button>
        <button class="flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded border border-white/10 hover:bg-white/10 text-[10px] font-bold uppercase tracking-wider"
                title="An empty desktop: every app closed (your desktops stay)" @click="blank"><Plus class="w-3 h-3" /> New</button>
      </div>
    </div>
  </div>
</template>
