<script setup>
// Backup & Restore (footer › Backup): all of this computer's work in one file (lib/backup.ts), and back.
// Old "User Session" files (session-manager.js, v1.x) are still restored by their own path.
import { ref } from 'vue'
import { Upload, Download, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-vue-next'
import ModalShell from '@/components/ui/ModalShell.vue'
import { useUiStore } from '@/stores/useUiStore'
import { importSession } from '@/lib/session-manager'
import {
  exportBackup, restoreBackup, isBackup, isLegacySession, backupSummary, backupFileName, downloadJson,
} from '@/lib/backup'

const uiStore = useUiStore()
const busy = ref('')                      // 'export' | 'read' | 'restore'
const status = ref({ type: '', message: '' })
const fileInput = ref(null)
const pending = ref(null)                 // { name, state, summary } — the file chosen, waiting for Restore
const safetyCopy = ref(true)              // download the current work before restoring

const close = () => { if (busy.value !== 'restore') { uiStore.isSessionOpen = false; pending.value = null; status.value = { type: '', message: '' } } }
const fmtDate = (iso) => { try { return new Date(iso).toLocaleString() } catch { return iso } }

async function onExport() {
  busy.value = 'export'; status.value = { type: '', message: '' }
  try {
    const s = await exportBackup()
    const name = backupFileName()
    downloadJson(s, name)
    const n = backupSummary(s)
    status.value = { type: 'success', message: `${name} — ${n.keys} settings, ${n.records} records.` }
  } catch (e) {
    console.error('[Backup] export', e)
    status.value = { type: 'error', message: 'The backup could not be made: ' + (e?.message ?? e) }
  } finally { busy.value = '' }
}

async function onFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  busy.value = 'read'; status.value = { type: '', message: '' }; pending.value = null
  try {
    const state = JSON.parse(await file.text())
    if (isBackup(state)) pending.value = { name: file.name, state, summary: backupSummary(state), legacy: false }
    else if (isLegacySession(state)) pending.value = { name: file.name, state, summary: { at: state.timestamp }, legacy: true }
    else throw new Error('This is not a SY.CORE backup.')
  } catch (e) {
    status.value = { type: 'error', message: e instanceof SyntaxError ? 'The file is not valid JSON.' : (e?.message ?? String(e)) }
  } finally { busy.value = '' }
}

async function onRestore() {
  const p = pending.value
  if (!p) return
  busy.value = 'restore'; status.value = { type: '', message: '' }
  try {
    if (safetyCopy.value) downloadJson(await exportBackup(), backupFileName(new Date(), 'before-restore'))
    if (p.legacy) {
      await importSession(p.state)          // reloads the page itself
      status.value = { type: 'success', message: 'Restored (old format) — reloading…' }
      return
    }
    const r = await restoreBackup(p.state)
    status.value = { type: 'success', message: `Restored ${r.written} settings and ${r.records} records — reloading…` }
    setTimeout(() => location.reload(), 900)
  } catch (e) {
    console.error('[Backup] restore', e)
    status.value = { type: 'error', message: 'The restore failed: ' + (e?.message ?? e) }
    busy.value = ''
  }
}
</script>

<template>
  <ModalShell v-if="uiStore.isSessionOpen" title="Backup & Restore" size="lg" z-class="z-[1100]" @close="close">
    <div data-backup class="p-6 space-y-5 text-xs text-neutral-300">
      <p class="leading-relaxed text-neutral-400">
        All your work on this computer in one file: MIDI Flow and devices, Program Change banks, Sequencer, Drum,
        Chord Progressions, songs, Rig, projects, mappings, desktops and settings. Keep it as a backup, or restore it
        here or on another computer.
      </p>

      <div class="grid grid-cols-2 gap-4">
        <button data-backup-export @click="onExport" :disabled="!!busy"
          class="flex flex-col items-center gap-2 p-5 rounded-2xl bg-white/5 border border-white/10 hover:border-synth-neon/50 hover:bg-white/10 transition-all disabled:opacity-50">
          <Loader2 v-if="busy === 'export'" class="w-6 h-6 text-synth-neon animate-spin" />
          <Download v-else class="w-6 h-6 text-synth-neon" />
          <span class="font-bold tracking-widest uppercase text-white">Backup</span>
          <span class="text-[10px] text-neutral-500">Download the file</span>
        </button>
        <button data-backup-import @click="fileInput.click()" :disabled="!!busy"
          class="flex flex-col items-center gap-2 p-5 rounded-2xl bg-white/5 border border-white/10 hover:border-purple-500/50 hover:bg-white/10 transition-all disabled:opacity-50">
          <Loader2 v-if="busy === 'read'" class="w-6 h-6 text-purple-400 animate-spin" />
          <Upload v-else class="w-6 h-6 text-purple-400" />
          <span class="font-bold tracking-widest uppercase text-white">Restore</span>
          <span class="text-[10px] text-neutral-500">Choose a backup file</span>
        </button>
      </div>
      <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="onFile" />

      <!-- the file chosen: what it holds, then Restore -->
      <div v-if="pending" data-backup-pending class="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
        <div class="flex items-start gap-3">
          <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div class="space-y-1">
            <p class="text-white font-bold break-all">{{ pending.name }}</p>
            <p class="text-neutral-400">
              Made {{ fmtDate(pending.summary.at) }}<template v-if="!pending.legacy"> · {{ pending.summary.keys }} settings, {{ pending.summary.records }} records</template>
              <template v-else> · old User Session file: presets, MIDI Flow, mappings, Chord Prog, Mixer only</template>
            </p>
            <p class="text-amber-300">Restoring <strong>replaces</strong> the work on this computer with the file's, then the page reloads.</p>
          </div>
        </div>
        <label class="flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" v-model="safetyCopy" class="accent-synth-neon" />
          Download a backup of the current work first
        </label>
        <div class="flex justify-end gap-2">
          <button @click="pending = null" :disabled="busy === 'restore'" class="px-3 py-1.5 rounded-lg border border-neutral-700 text-neutral-400 hover:text-white">Cancel</button>
          <button data-backup-restore @click="onRestore" :disabled="busy === 'restore'"
            class="px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/50 text-amber-200 font-bold uppercase tracking-wider hover:bg-amber-500/30 flex items-center gap-2">
            <Loader2 v-if="busy === 'restore'" class="w-3.5 h-3.5 animate-spin" /> Restore
          </button>
        </div>
      </div>

      <div v-if="status.message" :class="['p-3 rounded-xl flex items-center gap-2',
        status.type === 'success' ? 'bg-green-500/10 border border-green-500/20 text-green-400' : 'bg-red-500/10 border border-red-500/20 text-red-400']">
        <CheckCircle2 v-if="status.type === 'success'" class="w-4 h-4 shrink-0" />
        <AlertTriangle v-else class="w-4 h-4 shrink-0" />
        <span class="break-all">{{ status.message }}</span>
      </div>

      <p class="text-[10px] text-neutral-600 leading-relaxed">
        Not in the file: your profile, AI keys and prompts, the Freesound key, linked sound folders and cached or backing audio.
        Device pictures larger than 2 MB are left out.
      </p>
    </div>
  </ModalShell>
</template>
