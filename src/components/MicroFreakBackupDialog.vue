<script setup>
// MicroFreak Editor › My presets: Export the user's own presets to a file, Restore adds them back on free
// Init slots (never over the bank). lib/microfreak/backup.ts.
import { ref, computed } from 'vue'
import { Download, Upload, Loader2, Square } from 'lucide-vue-next'
import ModalShell from '@/components/ui/ModalShell.vue'
import { midiService } from '@/core/midi/midi-service'
import { createMicroFreakReader, microFreakOutput } from '@/lib/microfreak/reader'
import { CHUNKS_FULL, isWritableSlot, firstWritableSlot } from '@/lib/microfreak/sysex'
import { categoryOf } from '@/lib/microfreak/editor'
import { candidateSlots, ownPresets, makeBackup, parseBackup, backupFileName, mySlots, rememberMySlot } from '@/lib/microfreak/backup'

const props = defineProps({
  device: { type: String, default: '' },
  layout: { type: Object, default: null },
})
const emit = defineEmits(['close', 'busy', 'added'])

const tab = ref('export')
const busy = ref(false)
const progress = ref('')
const message = ref('')
let reader = null

async function makeReader() {
  const out = await microFreakOutput(props.device)
  if (!out) { message.value = `Output "${props.device}" not found.`; return null }
  const inputs = midiService.getInputs().map(p => p.name)
  const inputName = inputs.find(x => x === props.device) ?? inputs.find(x => /microfreak/i.test(x))
  return createMicroFreakReader(out, { inputName })
}
async function run(fn) {
  if (busy.value || !props.device) return
  busy.value = true; emit('busy', true); message.value = ''
  try { reader = await makeReader(); if (reader) await fn(reader) }
  catch (e) { message.value = `Failed: ${e?.message ?? e}` }
  finally { reader?.dispose(); reader = null; busy.value = false; emit('busy', false); progress.value = '' }
}
function stop() { reader?.stop() }

// ── Export ──
const found = ref(null)          // [{ slot, name, mine, on }]
const checked = computed(() => (found.value ?? []).filter(p => p.on))
function findMine() {
  return run(async r => {
    const slots = candidateSlots(props.layout, mySlots.value)
    const named = []
    for (const [i, slot] of slots.entries()) {
      if (r.stopped) break
      progress.value = `Reading names… ${i + 1}/${slots.length} (slot ${slot})`
      const name = await r.readName(slot - 1)
      if (name === undefined) { message.value = 'No reply from the MicroFreak.'; return }
      named.push({ slot, name })
    }
    found.value = ownPresets(named).map(p => ({ ...p, mine: !!mySlots.value[p.slot], on: true }))
    if (!found.value.length) message.value = 'No preset of yours found: the free slots are all Init.'
  })
}
function exportChecked() {
  const list = checked.value
  return run(async r => {
    const presets = []
    const failed = []
    for (const [i, p] of list.entries()) {
      if (r.stopped) break
      progress.value = `Reading ${i + 1}/${list.length}: slot ${p.slot} "${p.name}"…`
      const got = await r.readPreset(p.slot - 1, CHUNKS_FULL)
      if (got?.rows.length === CHUNKS_FULL) presets.push({ slot: p.slot, name: got.name ?? p.name, category: got.category ?? 0, rows: got.rows })
      else failed.push(p.slot)
    }
    if (!presets.length) { message.value = 'Nothing read: no file.'; return }
    const blob = new Blob([JSON.stringify(makeBackup(presets))], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = backupFileName()
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    message.value = `Exported ${presets.length} preset${presets.length > 1 ? 's' : ''} to ${a.download}${failed.length ? ` — not read: slot ${failed.join(', ')}` : ''}${r.stopped ? ' (stopped)' : ''}.`
  })
}

// ── Restore: added on free Init slots ──
const fileItems = ref(null)      // [{ slot, name, category, rows, on }]
const toAdd = computed(() => (fileItems.value ?? []).filter(p => p.on))
async function pickFile(e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  const r = parseBackup(await f.text())
  if ('error' in r) { message.value = r.error; fileItems.value = null; return }
  fileItems.value = r.presets.map(p => ({ ...p, on: true }))
  message.value = ''
}
function addToSynth() {
  const list = toAdd.value
  return run(async r => {
    const added = []
    let from = firstWritableSlot(props.layout) ?? 1
    for (const [i, p] of list.entries()) {
      if (r.stopped) break
      progress.value = `Adding ${i + 1}/${list.length}: "${p.name}" — looking for an Init slot…`
      const slot = await r.findInit(from, n => { progress.value = `Adding ${i + 1}/${list.length}: "${p.name}" — slot ${n}?` }, n => isWritableSlot(n, props.layout))
      if (slot === undefined) { message.value = 'No reply from the MicroFreak.'; break }
      if (slot === null) { message.value = `No Init slot left: ${added.length} added, ${list.length - added.length} not.`; break }
      progress.value = `Adding ${i + 1}/${list.length}: "${p.name}" → slot ${slot}…`
      const w = await r.writePreset(slot - 1, { name: p.name, category: p.category, rows: p.rows }, { layout: props.layout })
      if (!w.ok) { message.value = `"${p.name}" → slot ${slot}: ${w.error}. ${added.length} added before.`; break }
      added.push({ slot, name: p.name, category: p.category })
      rememberMySlot(slot, p.name)
      from = slot + 1
    }
    if (added.length) emit('added', added)
    if (!message.value) message.value = `Added ${added.length} preset${added.length === 1 ? '' : 's'}: ${added.map(a => `${a.slot} "${a.name}"`).join(', ')}${r.stopped ? ' (stopped)' : ''}.`
  })
}
const catName = c => categoryOf(c) ?? ''
</script>

<template>
  <ModalShell title="MicroFreak · my presets" size="md" z-class="z-[650]" @close="!busy && emit('close')">
    <div class="p-4 space-y-3 text-[11px] text-neutral-300">
      <div class="flex gap-1">
        <button v-for="t in [['export', 'Export'], ['restore', 'Restore']]" :key="t[0]" :disabled="busy" @click="tab = t[0]; message = ''"
          class="px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest" :class="tab === t[0] ? 'bg-violet-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:text-white'">{{ t[1] }}</button>
      </div>

      <template v-if="tab === 'export'">
        <p class="text-neutral-400">Your presets — the ones SY.CORE wrote and any in the free slots that are no longer <b>Init</b> — read whole (sound and sequences A / B) into a file. The bank is not read or touched.</p>
        <button v-if="!found" @click="findMine" :disabled="busy || !device" class="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40">Find my presets</button>
        <template v-else>
          <div class="max-h-[40vh] overflow-y-auto custom-scrollbar border border-neutral-800 rounded">
            <label v-for="p in found" :key="p.slot" class="flex items-center gap-2 px-2 py-1 border-b border-neutral-900 cursor-pointer hover:bg-white/5">
              <input v-model="p.on" type="checkbox" class="accent-violet-500 w-3 h-3" :disabled="busy" />
              <span class="font-mono text-neutral-500 w-8 text-right">{{ p.slot }}</span>
              <span class="flex-1 truncate">{{ p.name }}</span>
              <span v-if="p.mine" class="text-[8px] font-mono text-teal-400/80">SY.CORE</span>
            </label>
          </div>
          <div class="flex items-center gap-2">
            <button @click="exportChecked" :disabled="busy || !checked.length" class="flex items-center gap-1 px-3 py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-white font-bold disabled:opacity-40">
              <Download class="w-3 h-3" /> Export {{ checked.length }}
            </button>
            <button @click="found = null" :disabled="busy" class="text-neutral-500 hover:text-white text-[10px]">Search again</button>
            <span class="text-[9px] text-neutral-500 ml-auto">about 2 s a preset</span>
          </div>
        </template>
      </template>

      <template v-else>
        <p class="text-neutral-400">Presets from a file (exported here) <b>added</b> to the MicroFreak, each on the next slot named <b>Init</b> — never over a preset of the bank. Each one is read back and compared.</p>
        <label class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 cursor-pointer" :class="{ 'opacity-40 pointer-events-none': busy }">
          <Upload class="w-3 h-3" /> Open file…
          <input type="file" accept=".json,application/json" class="hidden" @change="pickFile" />
        </label>
        <template v-if="fileItems">
          <div class="max-h-[40vh] overflow-y-auto custom-scrollbar border border-neutral-800 rounded">
            <label v-for="(p, i) in fileItems" :key="i" class="flex items-center gap-2 px-2 py-1 border-b border-neutral-900 cursor-pointer hover:bg-white/5">
              <input v-model="p.on" type="checkbox" class="accent-violet-500 w-3 h-3" :disabled="busy" />
              <span class="flex-1 truncate">{{ p.name }}</span>
              <span class="text-[9px] text-neutral-500">{{ catName(p.category) }}</span>
              <span class="font-mono text-[9px] text-neutral-600">was {{ p.slot }}</span>
            </label>
          </div>
          <button @click="addToSynth" :disabled="busy || !toAdd.length || !device" class="flex items-center gap-1 px-3 py-1.5 rounded bg-amber-500/90 hover:bg-amber-400 text-black font-bold disabled:opacity-40">
            <Upload class="w-3 h-3" /> Add {{ toAdd.length }} to the MicroFreak
          </button>
        </template>
      </template>

      <div v-if="busy" class="flex items-center gap-2 text-[10px] text-violet-300">
        <Loader2 class="w-3 h-3 animate-spin" /> <span class="flex-1 truncate">{{ progress }}</span>
        <button @click="stop" class="flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300"><Square class="w-2.5 h-2.5" /> Stop</button>
      </div>
      <p v-if="message" class="text-[10px] text-amber-200/90 leading-snug">{{ message }}</p>
      <p v-if="!device" class="text-[10px] text-neutral-500">Plug the MicroFreak in to export or restore.</p>
    </div>
  </ModalShell>
</template>
