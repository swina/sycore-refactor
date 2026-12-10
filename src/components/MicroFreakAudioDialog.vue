<script setup>
// MicroFreak Editor › Samples & Wavetables (lib/microfreak/audio-slots.ts). Two reads, both read-only:
//  · the synth's list — every sample slot (name, length, empty) and every wavetable slot (name), over SysEx
//    (phase 2a, the commands MIDI Control Center uses);
//  · the presets — which slot each one plays (VCO.SmpIdx, phase 1).
// ▶ on a sample: the MicroFreak plays it (a preset that uses it, middle C). ▶ on a wavetable: heard here, in the
// browser — its audio read from the synth, its frames played in turn. Nothing is written.
import { ref, computed, onUnmounted } from 'vue'
import { Loader2, Square, Play, RotateCcw, AudioWaveform, Music2, ListMusic } from 'lucide-vue-next'
import ModalShell from '@/components/ui/ModalShell.vue'
import { midiService } from '@/core/midi/midi-service'
import { createMicroFreakReader, microFreakOutput } from '@/lib/microfreak/reader'
import { PRESET_SLOTS } from '@/lib/microfreak/sysex'
import { userKey } from '@/lib/userKey'
import {
  CHUNKS_HASH, audioUseFromRows, audioSlots, resolveByHash, slotsToRead, parseAudioScan,
  SAMPLE_SLOTS, WT_SLOTS, WT_BLOCKS, WT_FRAME, sampleHeaderSelect, wtHeaderSelect, wtDataSelect,
  parseSampleHeader, parseWtHeader, pcm16, sampleSeconds,
} from '@/lib/microfreak/audio-slots'

const props = defineProps({
  device: { type: String, default: '' },
  /** the bank list ({ program, name, osc }): which presets to read */
  bank: { type: Array, default: () => [] },
  /** the preset playing when the dialog opened: "Back" returns there */
  current: { type: Number, default: null },
  /** the editor writing / looking for the audition slot */
  auditioning: { type: Boolean, default: false },
  /** the Init slot kept for hearing samples (null: not chosen yet, asked at the first ▶) */
  auditionSlot: { type: Number, default: null },
})
const emit = defineEmits(['close', 'busy', 'play', 'back', 'audition-sample'])

const load = k => { try { return localStorage.getItem(userKey(k)) } catch { return null } }
const save = (k, v) => { try { localStorage.setItem(userKey(k), JSON.stringify(v)) } catch {} }
const LS_SCAN = 'SYCORE_MF_AUDIO_SCAN'
const LS_LIST = 'SYCORE_MF_AUDIO_LIST'
const scan = ref(parseAudioScan(load(LS_SCAN)))
const unit = ref((() => { try { const j = JSON.parse(load(LS_LIST) ?? ''); return j?.samples && j?.wavetables ? j : null } catch { return null } })())

const tab = ref('sample')
const showEmpty = ref(false)
const busy = ref(false)
const progress = ref('')
const message = ref('')
const played = ref(null)            // { kind, slot, preset? } last heard
let reader = null

// ── the rows shown: the synth's list (all slots) joined with the presets that play each one ──
const usage = computed(() => audioSlots(resolveByHash(scan.value?.uses ?? [], unit.value?.samples)))
const rows = computed(() => {
  const kind = tab.value
  const used = new Map(usage.value[kind].map(s => [s.index, s.presets]))
  const listed = unit.value ? (kind === 'sample' ? unit.value.samples : unit.value.wavetables) : null
  const base = listed
    ? listed.map(h => ({ slot: h.slot, name: h.name, empty: h.empty, hash: h.hash ?? null, seconds: h.bytes ? sampleSeconds(h.bytes) : null }))
    : [...used.keys()].map(slot => ({ slot, name: '', empty: false, seconds: null }))
  for (const slot of used.keys()) if (!base.some(r => r.slot === slot)) base.push({ slot, name: '', empty: false, seconds: null })
  return base.map(r => ({ ...r, kind, presets: used.get(r.slot) ?? [] })).sort((a, b) => a.slot - b.slot)
})
const shown = computed(() => rows.value.filter(r => showEmpty.value || !r.empty || r.presets.length))
const emptyCount = computed(() => rows.value.filter(r => r.empty && !r.presets.length).length)
const count = kind => unit.value ? (kind === 'sample' ? unit.value.samples : unit.value.wavetables).filter(h => !h.empty).length : usage.value[kind].length
const toRead = computed(() => slotsToRead(props.bank))
const presetCount = computed(() => toRead.value?.length ?? PRESET_SLOTS)

// ── reads ──
async function run(fn) {
  if (busy.value || !props.device) return
  busy.value = true; emit('busy', true); message.value = ''
  try {
    const out = await microFreakOutput(props.device)
    if (!out) { message.value = `Output "${props.device}" not found.`; return }
    const inputs = midiService.getInputs().map(p => p.name)
    const inputName = inputs.find(x => x === props.device) ?? inputs.find(x => /microfreak/i.test(x))
    reader = createMicroFreakReader(out, { inputName })
    await fn(reader)
  } catch (e) { message.value = `Failed: ${e?.message ?? e}` }
  finally { reader?.dispose(); reader = null; busy.value = false; emit('busy', false); progress.value = '' }
}
function stop() { reader?.stop() }
onUnmounted(() => { reader?.dispose(); stopAudio(); ctx?.close?.() })

/** The synth's list: each slot's header (its first rows only). */
function readList() {
  return run(async r => {
    const samples = [], wavetables = []
    for (let s = 0; s < SAMPLE_SLOTS && !r.stopped; s++) {
      progress.value = `Reading the samples… ${s + 1}/${SAMPLE_SLOTS}`
      const b = await r.readBlock(sampleHeaderSelect(s), 1)
      if (!b || !b.rows.length) { message.value = `No reply from the MicroFreak at sample slot ${s}.`; return }
      samples.push(parseSampleHeader(s, b.rows))
    }
    for (let s = 0; s < WT_SLOTS && !r.stopped; s++) {
      progress.value = `Reading the wavetables… ${s + 1}/${WT_SLOTS}`
      const b = await r.readBlock(wtHeaderSelect(s), 2)
      if (!b || !b.rows.length) { message.value = `No reply from the MicroFreak at wavetable slot ${s}.`; return }
      wavetables.push(parseWtHeader(s, b.rows))
    }
    if (r.stopped) { message.value = 'Stopped: the list is not complete.'; return }
    unit.value = { at: new Date().toISOString(), samples, wavetables }
    save(LS_LIST, unit.value)
    message.value = `On the MicroFreak: ${plural(count('sample'), 'sample')} (${SAMPLE_SLOTS - count('sample')} slots free), ${plural(count('wavetable'), 'wavetable')}.`
  })
}

/** The presets: which slot each plays. */
function readPresets() {
  return run(async r => {
    const slotsList = toRead.value ?? Array.from({ length: PRESET_SLOTS }, (_, i) => i + 1)
    const uses = []
    for (const [i, slot] of slotsList.entries()) {
      if (r.stopped) break
      progress.value = `Reading presets… ${i + 1}/${slotsList.length} (slot ${slot})`
      const p = await r.readPreset(slot - 1, CHUNKS_HASH)
      if (!p) { message.value = `No reply from the MicroFreak at preset ${slot}.`; break }
      uses.push(audioUseFromRows(slot, p.name ?? `Preset ${slot}`, p.rows))
    }
    if (!uses.length) return
    scan.value = { at: new Date().toISOString(), uses: uses.filter(u => u.kind) }
    save(LS_SCAN, scan.value)
    if (!message.value) message.value = `${uses.length} presets read${r.stopped ? ' (stopped)' : ''}: ${plural(usage.value.sample.length, 'sample')}, ${plural(usage.value.wavetable.length, 'wavetable')} in use.`
  })
}

// ── ▶ ──
function playOnSynth(row, p = row.presets[0]) {
  stopAudio()
  played.value = { kind: row.kind, slot: row.slot, preset: p.preset }
  emit('play', { preset: p.preset, name: p.name })
}
/** Any sample heard on the synth: the editor writes the test preset (audition slot), then plays it. */
function playSample(row) {
  stopAudio()
  played.value = { kind: 'sample', slot: row.slot, preset: null }
  emit('audition-sample', { slot: row.slot, name: row.name || `sample ${row.slot}`, hash: row.hash ?? null })
}
function back() { played.value = null; emit('back', props.current) }

let ctx = null
let source = null
const wtCache = new Map()           // slot → Float32Array
function stopAudio() { try { source?.stop() } catch {} source = null }
/** A wavetable heard here: its frames in turn (each looped a few times, ~131 Hz), about 2.5 s. */
async function playWavetable(row) {
  stopAudio()
  let data = wtCache.get(row.slot)
  if (!data) {
    await run(async r => {
      const all = []
      for (let blk = 0; blk < WT_BLOCKS && !r.stopped; blk++) {
        progress.value = `Reading wavetable ${row.slot} "${row.name}"… block ${blk + 1}/${WT_BLOCKS}`
        const b = await r.readBlock(wtDataSelect(row.slot, blk))
        if (!b) { message.value = `No reply from the MicroFreak (wavetable ${row.slot}, block ${blk}).`; return }
        all.push(...b.rows)
        if (!b.rows.length) break
      }
      data = pcm16(all)
      if (data.length >= WT_FRAME) wtCache.set(row.slot, data)
    })
    if (!data || data.length < WT_FRAME) { if (!message.value) message.value = 'No audio read for this wavetable.'; return }
  }
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') await ctx.resume()
  const frames = Math.floor(data.length / WT_FRAME)
  const hz = 130.81
  const repeats = Math.max(2, Math.round((2.5 * hz) / frames))
  const out = new Float32Array(frames * repeats * WT_FRAME)
  for (let f = 0; f < frames; f++) {
    const frame = data.subarray(f * WT_FRAME, (f + 1) * WT_FRAME)
    for (let k = 0; k < repeats; k++) out.set(frame, (f * repeats + k) * WT_FRAME)
  }
  const fade = Math.min(800, out.length >> 3)
  for (let i = 0; i < fade; i++) { out[i] *= i / fade; out[out.length - 1 - i] *= i / fade }
  const buf = ctx.createBuffer(1, out.length, Math.round(WT_FRAME * hz))
  buf.copyToChannel(out, 0)
  const gain = ctx.createGain()
  gain.gain.value = 0.5
  source = ctx.createBufferSource()
  source.buffer = buf
  source.connect(gain).connect(ctx.destination)
  source.start()
  played.value = { kind: 'wavetable', slot: row.slot }
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const slotLabel = s => String(s).padStart(tab.value === 'sample' ? 3 : 2, '0')
const when = iso => (iso ? new Date(iso).toLocaleString() : '')
const isPlayed = r => played.value && played.value.kind === r.kind && played.value.slot === r.slot
</script>

<template>
  <ModalShell title="MicroFreak · samples & wavetables" size="md" z-class="z-[650]" @close="!busy && emit('close')">
    <div class="p-4 space-y-3 text-[11px] text-neutral-300" data-mf-audio>
      <div class="flex gap-1">
        <button v-for="t in [['sample', 'Samples', Music2], ['wavetable', 'Wavetables', AudioWaveform]]" :key="t[0]" :disabled="busy" @click="tab = t[0]"
          class="flex items-center gap-1 px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest" :class="tab === t[0] ? 'bg-sky-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:text-white'">
          <component :is="t[2]" class="w-3 h-3" /> {{ t[1] }} <span class="font-mono opacity-70">{{ count(t[0]) }}</span>
        </button>
      </div>

      <p class="text-neutral-400 leading-snug">
        <template v-if="tab === 'sample'">The samples on your MicroFreak, by slot, and the presets that play each one. <b>▶</b> plays a sample on the MicroFreak: a test preset set to it{{ auditionSlot ? ` (slot ${auditionSlot})` : '' }}, middle C; a preset's name plays that preset.</template>
        <template v-else>The user wavetables on your MicroFreak (WaveUser). <b>▶</b> plays one here, in the browser: its frames in turn, read from the synth.</template>
        Reads only{{ tab === 'sample' ? ' — but the test preset' : '' }} (beta).
      </p>

      <div class="flex flex-wrap items-center gap-2">
        <button @click="readList" data-mf-audio-list :disabled="busy || !device" class="flex items-center gap-1 px-3 py-1.5 rounded bg-sky-700/80 hover:bg-sky-600 text-white font-bold disabled:opacity-40"
          title="Every sample and wavetable slot on the MicroFreak: name, length, free — read over SysEx (a few seconds)">
          <ListMusic class="w-3 h-3" /> {{ unit ? 'Read the list again' : 'Read the list' }}
        </button>
        <button @click="readPresets" data-mf-audio-read :disabled="busy || !device" class="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-sky-300 font-bold disabled:opacity-40"
          :title="`Which slot each preset plays — ${presetCount} preset${presetCount === 1 ? '' : 's'}${toRead ? ' with a sample or wavetable oscillator' : ' (no bank list with oscillators: every slot)'}, about 0.5 s each`">
          {{ scan ? 'Presets again' : 'Read the presets' }}
        </button>
        <span class="ml-auto text-[9px] text-neutral-600 text-right leading-tight">
          <span v-if="unit">list {{ when(unit.at) }}</span><br v-if="unit && scan" /><span v-if="scan">presets {{ when(scan.at) }}</span>
        </span>
      </div>

      <div v-if="unit || scan" class="max-h-[44vh] overflow-y-auto custom-scrollbar border border-neutral-800 rounded">
        <div v-for="r in shown" :key="r.slot" class="flex items-start gap-2 px-2 py-1.5 border-b border-neutral-900"
          :class="isPlayed(r) ? 'bg-sky-500/10' : 'hover:bg-white/5'" data-mf-audio-slot>
          <button v-if="r.kind === 'wavetable'" @click="playWavetable(r)" :disabled="busy || !device || r.empty" data-mf-audio-play
            class="mt-0.5 p-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white disabled:opacity-30" :title="`Play wavetable ${r.slot} here, in the browser`">
            <Play class="w-3 h-3" />
          </button>
          <button v-else @click="playSample(r)" :disabled="busy || auditioning || !device || r.empty || r.hash == null" data-mf-audio-play
            class="mt-0.5 p-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white disabled:opacity-30"
            :title="r.hash == null ? 'Read the list first: the MicroFreak knows a sample by its checksum, read with the list' : auditionSlot ? `Play it on the MicroFreak: the test preset on slot ${auditionSlot} set to this sample, middle C` : 'Play it on the MicroFreak: a test preset on an Init slot (asked first), middle C'">
            <Play class="w-3 h-3" />
          </button>
          <span class="font-mono text-neutral-500 w-7 mt-0.5 text-right">{{ slotLabel(r.slot) }}</span>
          <div class="flex-1 min-w-0">
            <div class="flex items-baseline gap-2">
              <span :class="r.empty ? 'text-neutral-600 italic' : 'text-neutral-100'">{{ r.empty ? 'empty' : (r.name || '—') }}</span>
              <span v-if="r.seconds" class="text-[9px] font-mono text-neutral-500">{{ r.seconds.toFixed(1) }} s</span>
            </div>
            <div v-if="r.presets.length" class="mt-1 flex flex-wrap gap-1">
              <button v-for="p in r.presets" :key="p.preset" @click="playOnSynth(r, p)" :disabled="busy || !device"
                class="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 hover:border-sky-500/60 text-[10px] disabled:opacity-40"
                :class="played && played.preset === p.preset ? 'border-sky-500 text-sky-200' : 'text-neutral-400'" :title="`Play preset ${p.preset} (${p.osc}) on the MicroFreak`">
                <span class="font-mono text-neutral-600">{{ p.preset }}</span> {{ p.name }}
              </button>
            </div>
          </div>
        </div>
        <div v-if="tab === 'sample' && usage.missing.length" class="px-2 py-1.5 border-b border-neutral-900" data-mf-audio-missing>
          <div class="text-amber-300/90">Sample not on this MicroFreak <span class="text-neutral-500">— these presets play the first sample instead</span></div>
          <div class="mt-1 flex flex-wrap gap-1">
            <button v-for="p in usage.missing" :key="p.preset" @click="playOnSynth({ kind: 'sample', slot: -1 }, p)" :disabled="busy || !device"
              class="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 hover:border-sky-500/60 text-[10px] text-neutral-400 disabled:opacity-40" :title="`Play preset ${p.preset} (${p.osc}) on the MicroFreak`">
              <span class="font-mono text-neutral-600">{{ p.preset }}</span> {{ p.name }}
            </button>
          </div>
        </div>
        <button v-if="emptyCount" @click="showEmpty = !showEmpty" class="w-full px-2 py-1.5 text-left text-[10px] text-neutral-500 hover:text-neutral-300">
          {{ showEmpty ? 'Hide' : 'Show' }} {{ emptyCount }} empty slot{{ emptyCount === 1 ? '' : 's' }}
        </button>
        <p v-if="!shown.length && !emptyCount" class="px-2 py-3 text-neutral-500">Nothing here yet.</p>
      </div>
      <p v-else class="text-[10px] text-neutral-500">Read the list to see what is on the MicroFreak; read the presets to see which ones play each slot.</p>

      <div v-if="played && played.preset && current && played.preset !== current" class="flex items-center gap-2 text-[10px] text-neutral-400">
        The MicroFreak is on preset {{ played.preset }}.
        <button @click="back" data-mf-audio-back class="flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-teal-300">
          <RotateCcw class="w-3 h-3" /> Back to {{ current }}
        </button>
      </div>

      <div v-if="auditioning" class="flex items-center gap-2 text-[10px] text-teal-300"><Loader2 class="w-3 h-3 animate-spin" /> Writing the test preset…</div>
      <div v-if="busy" class="flex items-center gap-2 text-[10px] text-sky-300">
        <Loader2 class="w-3 h-3 animate-spin" /> <span class="flex-1 truncate">{{ progress }}</span>
        <button @click="stop" class="flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300"><Square class="w-2.5 h-2.5" /> Stop</button>
      </div>
      <p v-if="message" class="text-[10px] text-amber-200/90 leading-snug">{{ message }}</p>
      <p v-if="!device" class="text-[10px] text-neutral-500">Plug the MicroFreak in to read and play.</p>
    </div>
  </ModalShell>
</template>
