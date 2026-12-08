<script setup>
// MicroFreak preset read probe — checks, on a real unit, what the
// reverse-engineered SysEx read gives back. Read-only, but for the Mark test (it writes one test preset
// on an Init slot, as the editor's Write does: guarded, read back).
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Download, Loader2, Square, Search, ListOrdered } from 'lucide-vue-next'
import { midiService } from '@/core/midi/midi-service'
import {
  decodeRows, percent, modMatrix, oscTypeName, categoryName, CHUNKS_FULL, PRESET_SLOTS, hex,
} from '@/lib/microfreak/sysex'
import { createMicroFreakReader, microFreakOutput } from '@/lib/microfreak/reader'
import { sequenceFromRows, MOD_TARGETS } from '@/lib/microfreak/sequence'
import { markRows, checkMarks, nameReplyFields, MARK_NAME } from '@/lib/microfreak/mark-probe'
import { BUNDLED_INIT_TEMPLATE } from '@/lib/microfreak/init-template'
import { mfSlotLayout } from '@/lib/microfreak/layout'
import { mySlots } from '@/lib/microfreak/backup'
import { firstWritableSlot, parseReply } from '@/lib/microfreak/sysex'

// embedded: inside the MicroFreak Editor (its device and slot as the start values; busy: the editor
// is talking to the synth, no read meanwhile)
const props = defineProps({
  device: { type: String, default: '' },
  initialPreset: { type: Number, default: null },
  busy: { type: Boolean, default: false },
  embedded: { type: Boolean, default: false },
})

const outputs = ref([])
const inputs = ref([])
const outName = ref('')
const inName = ref('')
const preset = ref(props.initialPreset ?? 1)   // 1..512 as on the synth
const busy = ref(false)
const status = ref('')
const log = ref([])
const dump = ref(null)
const scan = ref([])               // [{ preset, name, category, osc }]

let reader = null

function refreshPorts() {
  outputs.value = midiService.getOutputs().map(p => p.name)
  inputs.value = midiService.getInputs().map(p => p.name)
  const guess = (list) => (props.device && list.includes(props.device) ? props.device : null) ?? list.find(n => /microfreak/i.test(n)) ?? list[0] ?? ''
  if (!outputs.value.includes(outName.value)) outName.value = guess(outputs.value)
  if (!inputs.value.includes(inName.value)) inName.value = guess(inputs.value)
}

function requestStop() { reader?.stop() }

const note = (s) => { log.value.push(s); status.value = s }

async function begin() {
  let out = null
  try { out = await microFreakOutput(outName.value) } catch (e) { note(e.message); return null }
  refreshPorts()
  if (!out) { note(`Output "${outName.value}" not found.`); return null }
  reader = createMicroFreakReader(out, { inputName: inName.value || undefined, log: note })
  busy.value = true
  return reader
}

function end() {
  reader?.dispose()
  reader = null
  busy.value = false
}

async function read() {
  log.value = []; dump.value = null
  const r = await begin()
  if (!r) return
  const index = Math.max(1, Math.min(PRESET_SLOTS, preset.value | 0)) - 1
  try {
    note(`Reading preset ${index + 1}…`)
    const p = await r.readPreset(index, CHUNKS_FULL, true)
    if (!p) return
    if (r.stopped) note(`Stopped after ${p.rows.length} chunks.`)
    dump.value = { ...p, replies: [...r.replies], readAt: new Date().toISOString() }
    note(`Done: ${p.rows.length} data chunks, ${r.replies.length} replies in all.`)
  } catch (e) {
    note(`Error: ${e?.message ?? e}`)
  } finally {
    end()
  }
}

/** Names + oscillator of every slot (the first chunks only). */
async function scanBank() {
  log.value = []; scan.value = []
  const r = await begin()
  if (!r) return
  try {
    const rows = await r.scan((done, total, sofar) => {
      status.value = `Scanning preset ${done}/${total}…`
      scan.value = [...sofar]
    })
    note(`Scan ${r.stopped ? 'stopped' : 'done'}: ${rows.length} presets.`)
  } catch (e) {
    note(`Error: ${e?.message ?? e}`)
  } finally {
    end()
  }
}

/** Oscillator index → how many presets use it, and a few of their names (to look up on the synth). */
const oscSummary = computed(() => {
  const by = new Map()
  for (const r of scan.value) {
    if (r.osc === null) continue
    const e = by.get(r.osc) ?? { osc: r.osc, count: 0, examples: [] }
    e.count++
    if (e.examples.length < 3) e.examples.push(`${r.preset} ${r.name ?? '?'}`)
    by.set(r.osc, e)
  }
  return [...by.values()].sort((a, b) => a.osc - b.osc)
})

function exportScan() {
  download(JSON.stringify(scan.value, null, 2), 'microfreak-bank-scan.json')
}

/** Seq A / B of the dump: lanes' parameters, selected, the steps written (notes, gate, mod lane 1). */
const LANE_NAMES = Object.fromEntries(Object.entries(MOD_TARGETS).map(([k, v]) => [v, k]))
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const noteName = n => `${NOTE[n % 12]}${Math.floor(n / 12) - 1}`
const sequences = computed(() => {
  if (!dump.value || dump.value.rows.length !== CHUNKS_FULL) return null
  try {
    return ['A', 'B'].map(id => {
      const s = sequenceFromRows(dump.value.rows, id)
      const last = s.steps.reduce((m, st, k) => (st.gate !== 'empty' || st.mod.some(v => v != null) ? k : m), -1)
      return {
        id, selected: s.selected,
        lanes: s.lanes.map(l => (l == null ? '—' : LANE_NAMES[l] ?? `0x${l.toString(16).padStart(4, '0')}`)),
        modSteps: s.steps.filter(st => st.mod[0] != null).length,
        steps: s.steps.slice(0, last + 1).map((st, k) => ({
          k: k + 1,
          notes: st.gate === 'note' || st.gate === 'tie' ? st.notes.map(noteName).join(' ') : st.gate,
          gate: st.gate, vel: st.velocities[0] ?? null, mod: st.mod[0],
        })),
      }
    })
  } catch (e) { return [{ id: '!', error: e?.message ?? String(e) }] }
})

const decoded = computed(() => (dump.value ? decodeRows(dump.value.rows) : null))
const matrix = computed(() => (decoded.value ? modMatrix(decoded.value) : []))
const matrixCols = computed(() => matrix.value[0]?.cells.map(c => c.col) ?? [])

function shown(sec, p) {
  if (sec === 'VCO' && p.name === 'Type') return `${oscTypeName(p.index)} (${p.index} / ${p.steps})`
  if (p.index !== null) return `${p.index} / ${p.steps}`
  if (p.steps === 0) return `${percent(p.value)}%`
  return `${p.value}`
}

function exportJson() {
  if (!dump.value) return
  download(JSON.stringify(dump.value, null, 2), `microfreak-preset-${String(dump.value.preset).padStart(3, '0')}_${dump.value.readAt.slice(11, 19).replace(/:/g, '')}.json`)
}

function download(text, filename) {
  const blob = new Blob([text], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

// ── Mark test (2026-12-07): does a mark in the zones no dump uses survive the unit's own save? ──
const markSlot = ref(firstWritableSlot(mfSlotLayout.value) ?? 512)
const markResult = ref(null)        // [{ zone, label, state, read }]
const nameSlots = ref('')
const nameRows = ref([])            // [{ slot, name, fields }]

async function writeMarked() {
  log.value = []; markResult.value = null
  if (!BUNDLED_INIT_TEMPLATE) { note('No Init template shipped: nothing to write.'); return }
  const r = await begin()
  if (!r) return
  const slot = Math.max(1, Math.min(PRESET_SLOTS, markSlot.value | 0))
  const opts = { verify: true, layout: mfSlotLayout.value, mine: Object.keys(mySlots.value).map(Number), mark: false }
  const preset = { name: MARK_NAME, category: 0, rows: markRows(BUNDLED_INIT_TEMPLATE) }
  try {
    note(`Writing "${MARK_NAME}" (marked) to slot ${slot}…`)
    let w = await r.writePreset(slot - 1, preset, opts)
    // the test again on its own slot: over it, no question
    if (!w.ok && w.stage === 'guard' && (w.previous ?? '').trim() === MARK_NAME) w = await r.writePreset(slot - 1, preset, { ...opts, overwrite: true })
    note(w.ok ? `Written and read back identical: slot ${slot} "${MARK_NAME}", the marks in. Now on the MicroFreak: load ${slot}, turn a knob, Save on ${slot}; then Check marks.` : `Not written: ${w.error}`)
  } catch (e) {
    note(`Error: ${e?.message ?? e}`)
  } finally {
    end()
  }
}

async function checkMarked() {
  log.value = []; markResult.value = null
  const r = await begin()
  if (!r) return
  const slot = Math.max(1, Math.min(PRESET_SLOTS, markSlot.value | 0))
  try {
    note(`Reading slot ${slot}…`)
    const p = await r.readPreset(slot - 1, CHUNKS_FULL)
    if (!p || p.rows.length !== CHUNKS_FULL) { note('Read incomplete.'); return }
    dump.value = { ...p, replies: [...r.replies], readAt: new Date().toISOString() }
    markResult.value = checkMarks(p.rows)
    note(`Slot ${slot} "${p.name}": ${markResult.value.map(m => `${m.zone} ${m.state}`).join(' · ')}.`)
  } catch (e) {
    note(`Error: ${e?.message ?? e}`)
  } finally {
    end()
  }
}

async function readNameFields() {
  log.value = []; nameRows.value = []
  // "1, 300, 440-470": slots and ranges
  const list = [...new Set(nameSlots.value.split(/[\s,;]+/).flatMap(t => {
    const m = /^(\d+)-(\d+)$/.exec(t)
    if (!m) return [Number(t)]
    const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y)
    return Array.from({ length: Math.min(512, b - a + 1) }, (_, i) => a + i)
  }).filter(n => Number.isInteger(n) && n >= 1 && n <= PRESET_SLOTS))]
  if (!list.length) { note('Give the slots, e.g. 1, 300, 449, 512.'); return }
  const r = await begin()
  if (!r) return
  try {
    for (const slot of list) {
      if (r.stopped) break
      r.clearReplies()
      const name = await r.readName(slot - 1)
      if (name === undefined) { note(`Slot ${slot}: no reply.`); break }
      const raw = r.replies.map(h => h.split(' ').map(x => parseInt(x, 16))).find(b => parseReply(b)?.kind === 'name')
      nameRows.value = [...nameRows.value, { slot, name, fields: raw ? nameReplyFields(raw) : '—' }]
    }
    note(`${nameRows.value.length} name replies read.`)
  } catch (e) {
    note(`Error: ${e?.message ?? e}`)
  } finally {
    end()
  }
}

// Can chunk 42 (SY.CORE's mark, own-mark.ts) be asked for directly — name + ID, then that one chunk — or only after
// 0..41? Direct: the Sync can tell a My preset with one request more per slot.
const chunkTest = ref(null)         // { slot, direct, inOrder, same, msDirect, msInOrder }
async function testDirectChunk() {
  log.value = []; chunkTest.value = null
  const r = await begin()
  if (!r) return
  const slot = Math.max(1, Math.min(PRESET_SLOTS, markSlot.value | 0))
  try {
    note(`Slot ${slot}: chunks 0..42 in order…`)
    let t = performance.now()
    const full = await r.readPreset(slot - 1, 43)
    const msInOrder = Math.round(performance.now() - t)
    if (!full || full.rows.length !== 43) { note('Read in order incomplete.'); return }
    note(`Slot ${slot}: name + ID, then chunk 42 only…`)
    t = performance.now()
    const head = await r.readPreset(slot - 1, 0)
    const one = head ? await r.readChunks(42, 43) : []
    const msDirect = Math.round(performance.now() - t)
    const direct = one[0] ?? null
    const same = !!direct && direct.every((b, k) => b === full.rows[42][k])
    // what came back may be chunk 0 (the counter is not an address): say so
    const isChunk0 = !!direct && direct.every((b, k) => b === full.rows[0][k])
    chunkTest.value = { slot, same, isChunk0, msDirect, msInOrder, direct: direct ? hex(direct) : null, inOrder: hex(full.rows[42]) }
    note(same ? `Chunk 42 read directly = in order (${msDirect} ms vs ${msInOrder} ms): the Sync can check the mark with one request per slot.`
      : !direct ? 'Chunk 42 asked directly: no reply.'
      : isChunk0 ? 'Chunk 42 asked directly: the unit sent chunk 0 — only in order.'
      : 'Chunk 42 asked directly: another row came back — only in order.')
  } catch (e) {
    note(`Error: ${e?.message ?? e}`)
  } finally {
    end()
  }
}

function exportMarkTest() {
  download(JSON.stringify({ slot: markSlot.value, marks: markResult.value, chunkTest: chunkTest.value, names: nameRows.value, dump: dump.value, at: new Date().toISOString() }, null, 2), `microfreak-mark-test_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.json`)
}

let unsubState = null
onMounted(() => {
  refreshPorts()
  unsubState = midiService.addStateChangeListener(() => refreshPorts())
})
onUnmounted(() => { unsubState?.(); end() })
</script>

<template>
  <div class="flex flex-col h-full overflow-y-auto custom-scrollbar">
    <div class="flex flex-col gap-5" :class="embedded ? 'p-3' : 'p-6'">
      <section v-if="!embedded">
        <h3 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-1">MicroFreak · Preset read probe</h3>
        <p class="text-[10px] text-neutral-500 max-w-xl">
          Reads one preset over SysEx using the community's reverse-engineered protocol (Arturia does not document it).
          Read only — nothing is written to the synth. Export the JSON to compare it with what the MicroFreak shows.
        </p>
      </section>

      <section class="grid grid-cols-2 md:grid-cols-3 gap-3">
        <label class="flex flex-col gap-1 bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <span class="text-[9px] text-neutral-500 uppercase tracking-wider">MIDI Out</span>
          <select v-model="outName" class="bg-transparent text-xs font-mono text-emerald-400 focus:outline-none">
            <option v-for="n in outputs" :key="n" :value="n" class="bg-black">{{ n }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <span class="text-[9px] text-neutral-500 uppercase tracking-wider">MIDI In</span>
          <select v-model="inName" class="bg-transparent text-xs font-mono text-emerald-400 focus:outline-none">
            <option v-for="n in inputs" :key="n" :value="n" class="bg-black">{{ n }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <span class="text-[9px] text-neutral-500 uppercase tracking-wider">Preset (1–{{ PRESET_SLOTS }})</span>
          <input v-model.number="preset" type="number" min="1" :max="PRESET_SLOTS"
            class="bg-transparent text-xl font-mono font-black text-emerald-400 focus:outline-none w-full" />
        </label>
      </section>

      <section class="flex items-center gap-2">
        <button v-if="!busy" @click="read" :disabled="!outName || props.busy"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-bold disabled:opacity-40">
          <Search class="w-3.5 h-3.5" /> Read preset
        </button>
        <button v-if="!busy" @click="scanBank" :disabled="!outName || props.busy"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs disabled:opacity-40"
          title="Names and oscillator of every preset slot">
          <ListOrdered class="w-3.5 h-3.5" /> Scan bank
        </button>
        <button v-else @click="requestStop"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-xs font-bold">
          <Loader2 class="w-3.5 h-3.5 animate-spin" /> <Square class="w-3 h-3" /> Stop
        </button>
        <button v-if="dump" @click="exportJson"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs">
          <Download class="w-3.5 h-3.5" /> Export JSON
        </button>
        <button v-if="scan.length && !busy" @click="exportScan"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs">
          <Download class="w-3.5 h-3.5" /> Export scan
        </button>
        <span class="text-[10px] text-neutral-400 font-mono">{{ status }}</span>
      </section>

      <section class="bg-neutral-900 border border-violet-500/30 rounded-xl p-3 flex flex-col gap-2" data-mf-mark-test>
        <h4 class="text-[10px] font-black uppercase tracking-widest text-violet-300">Mark test <span class="text-neutral-500 normal-case tracking-normal">· does the unit keep a mark of SY.CORE's?</span></h4>
        <p class="text-[11px] text-neutral-400 leading-snug">
          1 · Write a test preset "{{ MARK_NAME }}" (the Init sound) on an Init slot, with a mark in the parts of the dump the unit doesn't use.
          2 · On the MicroFreak: load that slot, turn any knob, <b>Save on the same slot</b> (keep the name).
          3 · Check marks: read it back. Then Export results and send me the file.
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <label class="flex items-center gap-1 text-[10px] text-neutral-500">Slot
            <input v-model.number="markSlot" type="number" min="1" :max="PRESET_SLOTS" class="w-16 bg-neutral-950 border border-neutral-700 rounded px-1.5 py-0.5 font-mono text-xs text-violet-300" />
          </label>
          <button @click="writeMarked" :disabled="busy || !outName || props.busy" data-mf-mark-write
            class="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-black text-[11px] font-bold disabled:opacity-40">1 · Write test preset</button>
          <button @click="checkMarked" :disabled="busy || !outName || props.busy" data-mf-mark-check
            class="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] disabled:opacity-40">3 · Check marks</button>
          <button @click="testDirectChunk" :disabled="busy || !outName || props.busy" data-mf-mark-chunk
            title="Reads chunk 42 of the slot in order, then asks for it directly (name + ID, then chunk 42): the same row → the Sync can tell SY.CORE's presets cheaply"
            class="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] disabled:opacity-40">Chunk 42 direct?</button>
        </div>
        <table v-if="markResult" class="text-[11px] font-mono">
          <tr v-for="m in markResult" :key="m.zone">
            <td class="pr-3 text-neutral-400">{{ m.label }}</td>
            <td class="pr-3 font-bold" :class="m.state === 'kept' ? 'text-emerald-400' : m.state === 'cleared' ? 'text-rose-400' : 'text-amber-300'">{{ m.state }}</td>
            <td class="text-neutral-600">{{ m.read }}</td>
          </tr>
        </table>
        <p v-if="chunkTest" class="text-[11px] font-mono" :class="chunkTest.same ? 'text-emerald-400' : 'text-amber-300'">
          Chunk 42 direct: {{ chunkTest.same ? 'same as in order' : chunkTest.isChunk0 ? 'chunk 0 came back' : chunkTest.direct ? 'another row' : 'no reply' }} · {{ chunkTest.msDirect }} ms vs {{ chunkTest.msInOrder }} ms in order
        </p>
        <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-800">
          <label class="flex items-center gap-1 text-[10px] text-neutral-500" title="A factory preset (e.g. 1, 300), an Init slot, one saved on the unit, one written by MIDI Control Center, the test slot">Name replies of slots
            <input v-model="nameSlots" placeholder="1, 300, 440-512" class="w-48 bg-neutral-950 border border-neutral-700 rounded px-1.5 py-0.5 font-mono text-xs text-violet-300" />
          </label>
          <button @click="readNameFields" :disabled="busy || !outName || props.busy" data-mf-mark-names
            class="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] disabled:opacity-40">Read</button>
          <button v-if="markResult || nameRows.length || chunkTest" @click="exportMarkTest" data-mf-mark-export
            class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px]"><Download class="w-3 h-3" /> Export results</button>
        </div>
        <table v-if="nameRows.length" class="text-[11px] font-mono">
          <tr class="text-neutral-600"><td class="pr-3 text-right">slot</td><td class="pr-3">name</td><td>bytes 9..20 (bank prog · 11..18 · cat 33)</td></tr>
          <tr v-for="n in nameRows" :key="n.slot">
            <td class="pr-3 text-right text-neutral-500">{{ n.slot }}</td>
            <td class="pr-3">{{ n.name ?? '—' }}</td>
            <td class="text-violet-300">{{ n.fields }}</td>
          </tr>
        </table>
      </section>

      <section v-if="log.length" class="bg-neutral-950 border border-neutral-800 rounded-xl p-3 font-mono text-[10px] text-neutral-400">
        <div v-for="(l, i) in log" :key="i">{{ l }}</div>
      </section>

      <section v-if="sequences" class="grid md:grid-cols-2 gap-4">
        <div v-for="q in sequences" :key="q.id" class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <p v-if="q.error" class="text-[10px] text-amber-400 font-mono">Sequences: {{ q.error }}</p>
          <template v-else>
            <h4 class="text-[10px] font-black uppercase tracking-widest mb-1" :class="q.selected ? 'text-amber-300' : 'text-neutral-500'">
              Seq {{ q.id }}<span v-if="q.selected"> · selected</span> <span class="text-neutral-600 normal-case tracking-normal">· {{ q.steps.length }} steps written · lane 1 values on {{ q.modSteps }}</span>
            </h4>
            <p class="text-[10px] font-mono text-neutral-500 mb-2">Mod lanes: {{ q.lanes.map((l, i) => `${i + 1} ${l}`).join(' · ') }}</p>
            <table v-if="q.steps.length" class="text-[10px] font-mono">
              <tr class="text-neutral-600"><td class="pr-2 text-right">#</td><td class="pr-3">notes</td><td class="pr-3 text-right">vel</td><td class="text-right">lane 1</td></tr>
              <tr v-for="st in q.steps" :key="st.k">
                <td class="pr-2 text-right text-neutral-600">{{ st.k }}</td>
                <td class="pr-3" :class="st.gate === 'note' ? 'text-emerald-400' : st.gate === 'tie' ? 'text-sky-400' : 'text-neutral-600'">{{ st.notes }}<span v-if="st.gate === 'tie'"> ⌒</span></td>
                <td class="pr-3 text-right text-neutral-500">{{ st.vel ?? '' }}</td>
                <td class="text-right" :class="st.mod != null ? 'text-amber-300' : 'text-neutral-700'">{{ st.mod ?? '·' }}</td>
              </tr>
            </table>
            <p v-else class="text-[10px] text-neutral-600">Empty.</p>
          </template>
        </div>
      </section>

      <section v-if="dump" class="grid md:grid-cols-2 gap-4">
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-2">
            {{ dump.name ?? '—' }} <span class="text-neutral-600">· {{ categoryName(dump.category) }}</span>
          </h4>
          <p v-if="decoded?.error" class="text-[10px] text-amber-400 font-mono mb-2">Stream: {{ decoded.error }}</p>
          <div v-if="matrix.length" class="mb-3">
            <div class="text-[10px] font-black text-emerald-500 font-mono mb-1">Mod matrix (%)</div>
            <table class="text-[10px] font-mono">
              <tr><td></td><td v-for="c in matrixCols" :key="c" class="text-neutral-500 px-1.5 text-right">{{ c }}</td></tr>
              <tr v-for="r in matrix" :key="r.row">
                <td class="text-neutral-500 pr-2">{{ r.row }}</td>
                <td v-for="c in r.cells" :key="c.col" class="px-1.5 text-right"
                  :class="c.amount > 0 ? 'text-emerald-400' : c.amount < 0 ? 'text-rose-400' : 'text-neutral-700'">{{ c.amount || '·' }}</td>
              </tr>
            </table>
          </div>
          <div v-for="sec in decoded?.sections ?? []" :key="sec.name" class="mb-2">
            <div class="text-[10px] font-black text-emerald-500 font-mono">{{ sec.name }}</div>
            <table class="w-full text-[11px] font-mono">
              <tr v-for="p in sec.params" :key="p.name">
                <td class="text-neutral-500 pr-3 w-24">{{ p.name }}</td>
                <td>{{ shown(sec.name, p) }}</td>
                <td class="text-neutral-600 text-right">{{ p.value }}<span v-if="p.steps"> · s{{ p.steps.toString(16) }}</span></td>
              </tr>
            </table>
          </div>
          <p v-if="decoded" class="text-[10px] text-neutral-600 font-mono">Sections end at byte {{ decoded.end }}; {{ decoded.rest.length }} bytes of sequence data follow (not decoded).</p>
        </div>
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3 overflow-x-auto">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-2">Data rows ({{ dump.rows.length }} × 32 bytes)</h4>
          <div class="font-mono text-[9px] text-neutral-400 whitespace-pre leading-4">
            <div v-for="(r, i) in dump.rows" :key="i"><span class="text-neutral-600">{{ String(i).padStart(3, ' ') }}</span>  {{ hex(r) }}</div>
          </div>
        </div>
      </section>

      <section v-if="scan.length" class="grid md:grid-cols-2 gap-4">
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-2">Oscillators in the bank</h4>
          <table class="w-full text-[11px] font-mono">
            <tr v-for="o in oscSummary" :key="o.osc">
              <td class="text-emerald-400 pr-3 w-24">{{ oscTypeName(o.osc) }}</td>
              <td class="text-neutral-500 pr-3">{{ o.count }}×</td>
              <td class="text-neutral-400">{{ o.examples.join(' · ') }}</td>
            </tr>
          </table>
        </div>
        <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-3 max-h-96 overflow-y-auto custom-scrollbar">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-2">Presets ({{ scan.length }})</h4>
          <table class="w-full text-[11px] font-mono">
            <tr v-for="r in scan" :key="r.preset">
              <td class="text-neutral-600 pr-2 w-10 text-right">{{ r.preset }}</td>
              <td class="pr-3">{{ r.name ?? '—' }}</td>
              <td class="text-neutral-500 pr-3">{{ categoryName(r.category) }}</td>
              <td class="text-emerald-400">{{ oscTypeName(r.osc) }}</td>
            </tr>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>
