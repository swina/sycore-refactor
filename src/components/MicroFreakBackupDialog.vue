<script setup>
// MicroFreak Editor › My presets: Export the user's own presets to a file, Restore adds them back on free
// Init slots (never over the bank); Delete puts one of them back to Init (asked first). lib/microfreak/backup.ts.
import { ref, computed } from 'vue'
import { Download, Upload, Loader2, Square, Trash2 } from 'lucide-vue-next'
import ModalShell from '@/components/ui/ModalShell.vue'
import { midiService } from '@/core/midi/midi-service'
import { createMicroFreakReader, microFreakOutput } from '@/lib/microfreak/reader'
import { CHUNKS_FULL, PRESET_SLOTS, isWritableSlot, firstWritableSlot } from '@/lib/microfreak/sysex'
import { hasOwnMark } from '@/lib/microfreak/own-mark'
import { categoryOf } from '@/lib/microfreak/editor'
import { candidateSlots, ownPresets, makeBackup, parseBackup, backupFileName, mySlots, rememberMySlot, forgetMySlot } from '@/lib/microfreak/backup'

const props = defineProps({
  device: { type: String, default: '' },
  layout: { type: Object, default: null },
  /** the Init sound's rows (the editor's Init template): what Delete writes */
  initRows: { type: Array, default: null },
})
const emit = defineEmits(['close', 'busy', 'added', 'deleted'])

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

// ── Mark as mine: presets of the user's that SY.CORE doesn't know (written before the mark, from another browser,
// with MIDI Control Center…) — each read whole and written back as it is with SY.CORE's mark (own-mark.ts, read back
// and compared): then they are My presets (Export, Delete, Write) on any browser. Init slots skipped. ──
const claimFrom = ref(449)
const claimTo = ref(PRESET_SLOTS)
const claimAsk = ref(false)
function claimNow() {
  claimAsk.value = false
  const a = Math.max(1, Math.min(PRESET_SLOTS, claimFrom.value | 0)), b = Math.max(a, Math.min(PRESET_SLOTS, claimTo.value | 0))
  return run(async r => {
    const done = [], already = [], failed = []
    for (let slot = a; slot <= b && !r.stopped; slot++) {
      progress.value = `Slot ${slot}: name…`
      const name = await r.readName(slot - 1)
      if (name === undefined) { message.value = `No reply from the MicroFreak at slot ${slot}.`; break }
      if (!name || /^init$/i.test(name.trim())) continue
      progress.value = `Slot ${slot} "${name}": reading…`
      const got = await r.readPreset(slot - 1, CHUNKS_FULL)
      if (got?.rows.length !== CHUNKS_FULL) { failed.push(slot); continue }
      if (hasOwnMark(got.rows)) { rememberMySlot(slot, name); already.push(slot); continue }
      progress.value = `Slot ${slot} "${name}": writing the mark…`
      const mine = [...Object.keys(mySlots.value).map(Number), slot]
      const w = await r.writePreset(slot - 1, { name, category: got.category ?? 0, rows: got.rows }, { overwrite: true, verify: true, layout: props.layout, mine })
      if (!w.ok) { failed.push(slot); continue }
      rememberMySlot(slot, name)
      done.push(slot)
    }
    found.value = null
    message.value = `Marked as yours: ${done.length}${already.length ? `, ${already.length} already marked` : ''}${failed.length ? ` — not done: slot ${failed.join(', ')}` : ''}${r.stopped ? ' (stopped)' : ''}. Find my presets lists them now.`
  })
}

// ── Delete: one of my presets back to Init (the Init sound, named Init: a free slot again), asked first ──
const toDelete = ref(null)       // the preset asked about
function deleteNow() {
  const p = toDelete.value
  toDelete.value = null
  if (!p) return
  if (!props.initRows) { message.value = 'No Init template: load an Init slot in the editor once, then Delete.'; return }
  return run(async r => {
    progress.value = `Deleting slot ${p.slot} "${p.name}"…`
    const mine = Object.keys(mySlots.value).map(Number)
    const w = await r.writePreset(p.slot - 1, { name: 'Init', category: 0, rows: props.initRows }, { overwrite: true, verify: true, layout: props.layout, mine, mark: false })
    if (!w.ok) { message.value = `Slot ${p.slot} "${p.name}": not deleted — ${w.error}.`; return }
    forgetMySlot(p.slot)
    found.value = (found.value ?? []).filter(x => x.slot !== p.slot)
    emit('deleted', { slot: p.slot, name: p.name })
    message.value = `Slot ${p.slot} "${p.name}" deleted: it is an Init slot again (free for new sounds).`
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
        <p class="text-neutral-400">Your presets — the ones SY.CORE wrote and any in the free slots that are no longer <b>Init</b> — read whole (sound and sequences A / B) into a file. The bank is not read or touched. The bin deletes one (asked first): back to Init.</p>
        <!-- Mark as mine: a range of slots (Init skipped), asked first -->
        <div class="flex flex-wrap items-center gap-1.5 rounded border border-neutral-800 px-2 py-1.5" data-mf-claim>
          <span class="text-neutral-400">Mark as mine slots</span>
          <input v-model.number="claimFrom" type="number" min="1" :max="PRESET_SLOTS" :disabled="busy" class="w-14 bg-neutral-950 border border-neutral-700 rounded px-1 py-0.5 font-mono text-teal-300" />
          <span class="text-neutral-500">to</span>
          <input v-model.number="claimTo" type="number" min="1" :max="PRESET_SLOTS" :disabled="busy" class="w-14 bg-neutral-950 border border-neutral-700 rounded px-1 py-0.5 font-mono text-teal-300" />
          <button @click="claimAsk = true" :disabled="busy || !device" data-mf-claim-button class="ml-auto px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-teal-300 font-bold disabled:opacity-40">Mark…</button>
          <p class="basis-full text-[10px] text-neutral-500 leading-snug">Your presets SY.CORE doesn't know yet (written before, elsewhere, or with MIDI Control Center): each is written back <b>as it is</b> with SY.CORE's mark — then it's one of My presets on any browser. Init slots are skipped. About 3 s a preset.</p>
          <div v-if="claimAsk" class="basis-full rounded border border-amber-500/40 bg-amber-500/5 p-2 space-y-1.5">
            <p class="text-[11px] text-neutral-200">Every preset from slot <b class="font-mono">{{ claimFrom }}</b> to <b class="font-mono">{{ claimTo }}</b> that isn't Init becomes yours (written back, sound and sequences unchanged, read back and compared). Only your own — not presets of the bank you want to keep untouched.</p>
            <div class="flex justify-end gap-2">
              <button @click="claimAsk = false" class="px-3 py-1 rounded bg-neutral-800 hover:bg-neutral-700">Cancel</button>
              <button @click="claimNow" data-mf-claim-yes class="px-3 py-1 rounded bg-teal-600 hover:bg-teal-500 text-black font-bold">Mark them</button>
            </div>
          </div>
        </div>
        <button v-if="!found" @click="findMine" data-mf-find :disabled="busy || !device" class="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40">Find my presets</button>
        <template v-else>
          <div class="max-h-[40vh] overflow-y-auto custom-scrollbar border border-neutral-800 rounded">
            <label v-for="p in found" :key="p.slot" class="flex items-center gap-2 px-2 py-1 border-b border-neutral-900 cursor-pointer hover:bg-white/5">
              <input v-model="p.on" type="checkbox" class="accent-violet-500 w-3 h-3" :disabled="busy" />
              <span class="font-mono text-neutral-500 w-8 text-right">{{ p.slot }}</span>
              <span class="flex-1 truncate">{{ p.name }}</span>
              <span v-if="p.mine" class="text-[8px] font-mono text-teal-400/80">SY.CORE</span>
              <button type="button" data-mf-preset-delete :disabled="busy" @click.prevent="toDelete = p"
                class="p-0.5 text-neutral-600 hover:text-rose-400 disabled:opacity-40" :title="`Delete slot ${p.slot} &quot;${p.name}&quot; (asked first): back to Init`">
                <Trash2 class="w-3 h-3" />
              </button>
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

      <!-- Delete: asked first -->
      <div v-if="toDelete" class="rounded-lg border border-rose-500/40 bg-rose-500/5 p-3 space-y-2" data-mf-delete-confirm>
        <p class="text-[12px] text-neutral-200">Delete slot <b class="font-mono">{{ toDelete.slot }}</b> <b class="text-rose-300">"{{ toDelete.name }}"</b> on the MicroFreak?</p>
        <p class="text-[11px] text-neutral-400 leading-snug">Its sound and its sequences A / B are replaced by the <b>Init</b> sound: the slot is free again. This cannot be undone — <b>Export</b> it first to keep a copy.</p>
        <div class="flex justify-end gap-2">
          <button @click="toDelete = null" class="px-3 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-[11px]">Cancel</button>
          <button data-mf-delete-yes @click="deleteNow" :disabled="busy || !device" class="flex items-center gap-1 px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold disabled:opacity-40">
            <Trash2 class="w-3 h-3" /> Delete
          </button>
        </div>
      </div>

      <div v-if="busy" class="flex items-center gap-2 text-[10px] text-violet-300">
        <Loader2 class="w-3 h-3 animate-spin" /> <span class="flex-1 truncate">{{ progress }}</span>
        <button @click="stop" class="flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300"><Square class="w-2.5 h-2.5" /> Stop</button>
      </div>
      <p v-if="message" class="text-[10px] text-amber-200/90 leading-snug">{{ message }}</p>
      <p v-if="!device" class="text-[10px] text-neutral-500">Plug the MicroFreak in to export or restore.</p>
    </div>
  </ModalShell>
</template>
