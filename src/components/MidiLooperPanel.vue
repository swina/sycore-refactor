<script setup>
// MIDI Looper — 8 tracks (core/engines/midi-looper.js; plan docs/plans/midi-looper.md): arm one, play, it
// loops. The engine runs with the panel closed too (SynthApp starts it); this is its UI only.
import { computed, ref, watch, onUnmounted } from 'vue'
import { X, Repeat2, Circle, Play, Square, Trash2, Ear } from 'lucide-vue-next'
import { useDraggable } from '@/composables/useDraggable'
import { useMidiLooper } from '@/core/engines/midi-looper'
import { useMidiStore } from '@/stores/useMidiStore'
import { useArpStore } from '@/stores/useArpStore'
import { useCaptureStore } from '@/stores/useCaptureStore'
import { useUiStore } from '@/stores/useUiStore'
import { LOOPER_SYNCS, LP_BARS, BEATS_BARS, BAR, TRACK_NAME_MAX, PART_LABELS, LOOPER_LINKS, linkLabel, presetLabel, partChannel, loopSummary, loopPos, barBeatSix, trackLabel } from '@/lib/midi-looper'

const props = defineProps({ isOpen: { type: Boolean, default: false } })
const emit = defineEmits(['close'])

const looper = useMidiLooper()
const st = looper.state
const midiStore = useMidiStore()
const arpStore = useArpStore()

const { x, y, startDrag } = useDraggable(Math.max(16, (window.innerWidth - 1440) / 2), 90, 'SYCORE_POS_MIDI_LOOPER')
function onHeaderMouseDown(e) {
  if (e.target.closest('button, input, select, a, [role="button"]')) return
  startDrag(e)
}

const inputs = computed(() => [...new Set((midiStore.inputs || []).map(i => i?.name).filter(Boolean))])
const outputs = computed(() => {
  const names = new Set()
  for (const o of midiStore.outputs || []) if (o?.name) names.add(o.name)
  for (const v of midiStore.virtualInstruments || []) if (v?.name) names.add(v.name)
  for (const n of midiStore.panelOutputs || []) if (n) names.add(n)
  return [...names]
})
// the tempo the engine counts with (core/engines/midi-looper.js bpm())
const bpm = computed(() => Math.round(arpStore.arpBpm || midiStore.currentBpm || 120))

// ── the timeline now, for the bars and the bar.beat.sixteenth (on screen, not the scheduler's 200 ms ahead)
const now = ref(null)
let raf = 0
function frame() { now.value = looper.posNow(); raf = requestAnimationFrame(frame) }
watch(() => props.isOpen, (open) => {
  cancelAnimationFrame(raf)
  if (open) raf = requestAnimationFrame(frame)
}, { immediate: true })
onUnmounted(() => cancelAnimationFrame(raf))

const recording = (i, p = st.tracks[i].sel) => st.armed === i && st.armedPart === p && (st.rec === 'recording' || st.rec === 'tail')
const waiting = (i, p = st.tracks[i].sel) => st.armed === i && st.armedPart === p && st.rec === 'waiting'
/** The track's selected part (Mode, Bars, Rec, Play, Clear act on it). */
const selPart = (t) => t.parts[t.sel]

/** A part's button: empty · recorded · queued · playing · stopping · armed · recording; the selected one ringed. */
function partClass(t, i, p) {
  const ring = t.sel === p ? ' ring-1 ring-white/70' : ''
  if (recording(i, p)) return 'bg-red-600 border-red-400 text-white' + ring
  if (waiting(i, p)) return 'bg-red-500/15 border-red-500 text-red-300 animate-pulse' + ring
  if (t.next === p) return 'bg-synth-neon/30 border-synth-neon text-synth-neon animate-pulse' + ring
  if (t.cur === p) return (t.stop ? 'bg-amber-500/40 border-amber-300 text-amber-100 animate-pulse' : 'bg-synth-neon border-synth-neon text-black') + ring
  if (t.parts[p].loop) return 'bg-amber-500/25 border-amber-400/50 text-amber-200' + ring
  return 'bg-neutral-950 border-neutral-800 text-neutral-600 hover:text-neutral-300' + ring
}
function partTitle(t, i, p) {
  const part = t.parts[p]
  const what = part.loop ? loopSummary(part.loop) : 'empty'
  const how = `${part.mode === 'beats' ? `Beats ${part.bars}` : 'Free'} · CH${partChannel(part, t.config) + 1}${part.preset ? ` · ${presetLabel(part.preset)}${part.pc ? '' : ' (PC off)'}` : ''}`
  const nx = looper.syncNext()
  const st = t.cur === p ? (t.stop ? ` — stops on ${nx}` : ' — playing') : t.next === p ? ` — starts on ${nx}` : ''
  return `Part ${PART_LABELS[p]}: ${what} (${how})${st} · click: select · double-click: play / stop · right-click: Piano Roll`
}

/** A part right-clicked: its recorded notes in the Piano Roll (MIDI Capture) to correct; Save there writes them back. */
function openInPianoRoll(t, i, p) {
  const part = t.parts[p]
  if (!part.loop) { st.message = `T${i + 1}·${PART_LABELS[p]} is empty: record it first`; return }
  if (recording(i, p)) return
  useCaptureStore().openLoop(i, p, `T${i + 1}·${PART_LABELS[p]}`, part.loop, 60000 / bpm.value / 4, partChannel(part, t.config) + 1)
  useUiStore().openPanel('capture')
  st.message = `T${i + 1}·${PART_LABELS[p]} in the Piano Roll: correct it, then Save to T${i + 1}·${PART_LABELS[p]}`
}

/**
 * A track's meter: bars (segments), how far each is filled, and the position as text.
 * Recording: from its bar line (Beats: its bars; Free: the bars so far). Playing: the loop's position.
 */
function meter(t, i) {
  if (st.armed === i && (st.rec === 'recording' || st.rec === 'tail') && st.recStart != null && st.rec === 'recording') {
    const part = t.parts[st.armedPart]
    const p = now.value != null ? Math.max(0, now.value - st.recStart) : 0
    const bars = part.mode === 'beats' ? part.bars : Math.max(1, Math.floor(p / BAR) + 1)
    const total = bars * BAR
    return { bars, p: Math.min(p, total - 0.001), text: barBeatSix(Math.min(p, total - 1)), of: `${PART_LABELS[st.armedPart]} · ${part.mode === 'beats' ? `of ${bars}` : 'free'}`, rec: true }
  }
  if (st.armed === i && st.rec === 'waiting') {
    const part = t.parts[st.armedPart]
    const bars = part.mode === 'beats' ? part.bars : 1
    return { bars, p: 0, text: '—', of: `${PART_LABELS[st.armedPart]} · ${part.mode === 'beats' ? `of ${bars}` : 'free'} · play to start`, rec: true }
  }
  // the part playing, else the selected one
  const pi = t.cur ?? t.sel
  const loop = t.parts[pi].loop
  if (loop) {
    const bars = loop.steps / BAR
    const on = t.cur != null && now.value != null
    const p = on ? loopPos(now.value, t.origin, loop.steps) : 0
    const snd = t.parts[pi].preset && t.parts[pi].pc ? ` · ${t.parts[pi].preset.soundName || presetLabel(t.parts[pi].preset)}` : ''
    return { bars, p, text: on ? barBeatSix(p) : '', of: `${PART_LABELS[pi]} · ${loopSummary(loop)}${snd}`, rec: false }
  }
  return null
}
const fill = (m, b) => Math.max(0, Math.min(1, (m.p - b * BAR) / BAR)) * 100

const recClass = (i) => (recording(i)
  ? 'border-red-500 text-white bg-red-600'
  : waiting(i) ? 'border-red-500 text-red-400 bg-red-500/10 animate-pulse'
    : 'border-neutral-700 text-neutral-500 hover:border-red-500/60 hover:text-red-400')
/** The Play button: the selected part's state. */
const playClass = (t) => ({
  idle: 'border-neutral-700 text-neutral-400 hover:text-white hover:border-synth-neon/50',
  queued: 'border-synth-neon/60 text-synth-neon animate-pulse',
  playing: 'border-synth-neon bg-synth-neon/20 text-synth-neon',
  stopping: 'border-amber-500/60 text-amber-400 animate-pulse',
})[t.next === t.sel ? 'queued' : t.cur === t.sel ? (t.stop ? 'stopping' : 'playing') : 'idle']

const num = (e) => Number(e.target.value)
const missing = (name, list) => name && !list.includes(name)
const SEL = 'bg-neutral-950 border border-neutral-700 rounded px-1 py-1 text-[10px] font-mono text-neutral-100 outline-none focus:border-synth-neon/60 disabled:opacity-40'
const COLS = 'grid-cols-[22px_36px_minmax(80px,120px)_104px_164px_214px_1fr_1fr_36px_190px_36px_30px]'
</script>

<template>
  <Transition name="sy-modal">
    <div v-if="isOpen" data-midi-looper
      class="fixed z-[600] w-[min(1440px,calc(100vw-32px))] bg-neutral-950/95 backdrop-blur-xl border border-neutral-800 rounded-2xl shadow-2xl"
      :style="{ left: x + 'px', top: y + 'px' }">
      <!-- Header -->
      <div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-neutral-800 cursor-grab active:cursor-grabbing select-none" @mousedown="onHeaderMouseDown">
        <div class="flex items-center gap-3">
          <div class="p-2 bg-synth-neon/10 rounded-lg"><Repeat2 class="w-5 h-5 text-synth-neon" /></div>
          <div>
            <h3 class="text-xs font-black text-white uppercase tracking-wider">MIDI Looper</h3>
            <p class="text-[8px] font-mono text-neutral-500 uppercase tracking-tighter">8 tracks · arm one, play — it loops · {{ bpm }} BPM</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <!-- Settings -->
          <div data-looper-settings class="flex items-center gap-3 mr-2 text-[8px] font-black uppercase tracking-widest text-neutral-500">
            <div class="flex items-center gap-1.5" title="Sync start: a part started or stopped takes effect on the next beat, bar or 4-bar phrase (the recording always starts on its first note's bar)">
              <span>Sync start</span>
              <div class="flex rounded-lg border border-neutral-700 overflow-hidden">
                <button v-for="o in LOOPER_SYNCS" :key="o.id" :data-looper-sync="o.id" @click="looper.setSettings({ sync: o.id })"
                  :class="['px-2 py-1 text-[9px] font-black font-mono', st.settings.sync === o.id ? 'bg-synth-neon text-black' : 'text-neutral-400 hover:text-white']">{{ o.label }}</button>
              </div>
            </div>
            <div class="flex items-center gap-1.5" title="Launchpad › Looper page: an empty pad records this many bars (the Song button: 4 green · 8 amber · 16 red)">
              <span>LP bars</span>
              <div class="flex rounded-lg border border-neutral-700 overflow-hidden">
                <button v-for="b in LP_BARS" :key="b" :data-looper-lp-bars="b" @click="looper.setSettings({ lpBars: b })"
                  :class="['px-2 py-1 text-[9px] font-black font-mono', st.settings.lpBars === b ? { 4: 'bg-green-500 text-black', 8: 'bg-amber-500 text-black', 16: 'bg-red-600 text-white' }[b] : 'text-neutral-400 hover:text-white']">{{ b }}</button>
              </div>
            </div>
          </div>
          <button data-looper-stop-all @click="looper.stopAll()" title="Stop every track now (the loops stay)"
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 text-neutral-300 hover:text-white hover:border-red-500/50 text-[10px] font-black uppercase tracking-wider">
            <Square class="w-3 h-3" /> Stop all
          </button>
          <button @click="emit('close')" class="p-1 text-neutral-500 hover:text-white transition-colors"><X class="w-5 h-5" /></button>
        </div>
      </div>

      <!-- Tracks -->
      <div class="p-3 space-y-1.5">
        <div :class="['grid gap-2 px-2 text-[8px] font-black uppercase tracking-widest text-neutral-500', COLS]">
          <span>#</span><span>Rec</span><span>Name</span><span>Type</span><span>Parts</span><span>Part: mode · bars · ch · PC</span><span>Source</span><span>Target</span><span>Thru</span><span>Bars · position</span><span></span><span></span>
        </div>
        <div v-for="(t, i) in st.tracks" :key="i" :data-looper-track="i + 1"
          :class="['grid gap-2 items-center px-2 py-1.5 rounded-xl border transition-colors', COLS,
            st.armed === i ? 'border-red-500/40 bg-red-500/5' : t.play === 'playing' ? 'border-synth-neon/25 bg-synth-neon/[0.03]' : 'border-neutral-800/80 bg-neutral-900/40']">
          <span class="text-xs font-black font-mono text-neutral-400 text-center">{{ i + 1 }}</span>

          <button data-looper-rec @click="looper.arm(i)" :disabled="!!t.config.link"
            :title="waiting(i) ? 'Armed — play to record; click to disarm' : recording(i) ? (selPart(t).mode === 'beats' ? 'Recording — it stops by itself; click to stop now' : 'Recording — click to stop (rounded to whole bars)') : `Arm part ${PART_LABELS[t.sel]}: the next notes from the Source are recorded (the Thru stays where it is: 👂 or the Launchpad\'s Track moves it)`"
            :class="['w-9 h-8 flex items-center justify-center rounded-lg border transition-colors disabled:opacity-20', recClass(i)]">
            <Circle class="w-3.5 h-3.5 fill-current" />
          </button>

          <input data-looper-name :value="t.config.name" @change="looper.setConfig(i, { name: $event.target.value })"
            @keydown.enter="$event.target.blur()" :maxlength="TRACK_NAME_MAX" :placeholder="trackLabel(null, i)"
            class="min-w-0 bg-neutral-950 border border-neutral-800 rounded px-1.5 py-1 text-[11px] font-bold text-white placeholder-neutral-600 outline-none focus:border-synth-neon/60" />

          <select data-looper-link :value="t.config.link" @change="looper.setConfig(i, { link: $event.target.value })"
            :class="['min-w-0', SEL, t.config.link ? '!text-amber-300' : '']"
            title="Looper: the track records and loops · a sequence: on the Launchpad's Looper page its column plays that sequence's slots A–H (as its row on the Rig page)">
            <option value="">Looper</option>
            <option v-for="l in LOOPER_LINKS" :key="l.id" :value="l.id">{{ l.label }}</option>
          </select>

          <!-- linked to a Rig sequence: no loops here -->
          <div v-if="t.config.link" class="col-span-8 flex items-center gap-2 h-8 px-3 rounded-lg border border-amber-500/20 bg-amber-500/[0.04] text-[10px] font-mono text-amber-200/90 truncate">
            Launchpad › Looper page: column {{ i + 1 }} plays the {{ linkLabel(t.config.link) }}'s slots A–H — as its row on the Rig page (its Press mode, Trigger sync).
          </div>

          <template v-else>
          <div class="flex gap-[3px]" :data-looper-parts="i + 1">
            <button v-for="(lbl, p) in PART_LABELS" :key="p" :data-looper-part="lbl"
              @click="looper.selectPart(i, p)" @dblclick="looper.toggle(i, p)" @contextmenu.prevent="openInPianoRoll(t, i, p)" :title="partTitle(t, i, p)"
              :class="['flex-1 h-7 rounded border text-[9px] font-black font-mono transition-colors', partClass(t, i, p)]">{{ lbl }}</button>
          </div>

          <div class="flex gap-1">
            <select :value="selPart(t).mode" @change="looper.setPart(i, t.sel, { mode: $event.target.value })" :disabled="recording(i)"
              :class="['flex-1 min-w-0', SEL]" :title="`Part ${PART_LABELS[t.sel]} — Beats: stops by itself after its bars · Free: until you stop it`">
              <option value="beats">Beats</option>
              <option value="free">Free</option>
            </select>
            <select v-if="selPart(t).mode === 'beats'" :value="selPart(t).bars" @change="looper.setPart(i, t.sel, { bars: num($event) })" :disabled="recording(i)"
              :class="['w-11', SEL]" :title="`Part ${PART_LABELS[t.sel]}: bars`">
              <option v-for="b in BEATS_BARS" :key="b" :value="b">{{ b }}</option>
            </select>
            <!-- the part's own channel (a multitimbral device: a sound per part) -->
            <select data-looper-part-ch :value="selPart(t).channel ?? -1" @change="looper.setPart(i, t.sel, { channel: num($event) < 0 ? null : num($event) })"
              :class="['w-[50px]', SEL, selPart(t).channel != null ? '!text-emerald-300' : '']"
              :title="`Part ${PART_LABELS[t.sel]}: its channel — Trk: the track's (CH${t.config.target.channel + 1}); a channel of its own: another sound of a multitimbral device (X3), set while another part plays`">
              <option :value="-1">Trk</option>
              <option v-for="c in 16" :key="c" :value="c - 1">CH{{ c }}</option>
            </select>
            <!-- the preset recorded with it: sent on the bar it starts on -->
            <button data-looper-pc @click="looper.setPart(i, t.sel, { pc: !selPart(t).pc })" :disabled="!selPart(t).preset"
              :title="selPart(t).preset ? `Part ${PART_LABELS[t.sel]}: ${presetLabel(selPart(t).preset)} — ${selPart(t).pc ? 'sent on the bar it starts on (click: off)' : 'not sent (click: on)'}` : `Part ${PART_LABELS[t.sel]}: no preset recorded (a device target with a Program Change set: its preset is kept with the recording)`"
              :class="['w-8 rounded border text-[9px] font-black transition-colors disabled:opacity-25', selPart(t).preset && selPart(t).pc ? 'border-violet-400 bg-violet-500/25 text-violet-200' : 'border-neutral-700 text-neutral-500']">PC</button>
            <!-- quantize on playback (the recording stays as played): the Launchpad's Q -->
            <button data-looper-quant @click="looper.setPart(i, t.sel, { quant: selPart(t).quant ? 0 : 1 })"
              :title="`Part ${PART_LABELS[t.sel]}: ${selPart(t).quant ? 'quantized on playback to 1/16 (click: as played)' : 'played as recorded (click: quantize on playback, 1/16)'} — the recording is kept as played`"
              :class="['w-6 rounded border text-[9px] font-black transition-colors', selPart(t).quant ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200' : 'border-neutral-700 text-neutral-500']">Q</button>
          </div>

          <div class="flex gap-1 min-w-0">
            <select :value="t.config.source.device" @change="looper.setConfig(i, { source: { device: $event.target.value } })"
              :class="['flex-1 min-w-0 truncate', SEL]" title="What is recorded (and played through with the Thru)">
              <option value="">MIDI Flow IN</option>
              <option v-if="missing(t.config.source.device, inputs)" :value="t.config.source.device">{{ t.config.source.device }} (offline)</option>
              <option v-for="n in inputs" :key="n" :value="n">{{ n }}</option>
            </select>
            <select :value="t.config.source.channel" @change="looper.setConfig(i, { source: { channel: num($event) } })"
              :class="['w-[52px]', SEL]" title="Source channel">
              <option :value="-1">Omni</option>
              <option v-for="c in 16" :key="c" :value="c - 1">CH{{ c }}</option>
            </select>
          </div>

          <div class="flex gap-1 min-w-0">
            <select :value="t.config.target.device" @change="looper.setConfig(i, { target: { device: $event.target.value } })"
              :class="['flex-1 min-w-0 truncate', SEL, t.config.target.device ? '!text-emerald-300' : '']" title="Where the loop plays">
              <option value="">MIDI Flow OUT</option>
              <option v-if="missing(t.config.target.device, outputs)" :value="t.config.target.device">{{ t.config.target.device }} (offline)</option>
              <option v-for="n in outputs" :key="n" :value="n">{{ n }}</option>
            </select>
            <select :value="t.config.target.channel" @change="looper.setConfig(i, { target: { channel: num($event) } })"
              :class="['w-[52px] !text-emerald-300', SEL]" title="Target channel">
              <option v-for="c in 16" :key="c" :value="c - 1">CH{{ c }}</option>
            </select>
          </div>

          <button data-looper-thru @click="looper.setThru(st.thru === i ? null : i)"
            :title="st.thru === i ? 'Thru (this track only): what its Source plays sounds on its Target — click: off' : 'Thru here: what its Source plays sounds on its Target, armed or not (one track at a time)'"
            :class="['w-9 h-8 flex items-center justify-center rounded-lg border transition-colors', st.thru === i ? 'border-sky-400 text-sky-200 bg-sky-500/25' : 'border-neutral-800 text-neutral-600 hover:text-sky-300 hover:border-sky-500/40']">
            <Ear class="w-3.5 h-3.5" />
          </button>

          <!-- bars (one segment each) and the position: bar.beat.sixteenth -->
          <div class="min-w-0" :data-looper-meter="i + 1">
            <template v-if="meter(t, i)">
              <div class="flex items-baseline justify-between gap-2">
                <span :class="['text-[11px] font-black font-mono tabular-nums', meter(t, i).rec ? 'text-red-300' : 'text-synth-neon']">{{ meter(t, i).text }}</span>
                <span class="text-[9px] font-mono text-neutral-400 truncate">{{ meter(t, i).of }}</span>
              </div>
              <div class="mt-1 flex gap-[3px]">
                <div v-for="b in Math.min(meter(t, i).bars, 16)" :key="b" class="flex-1 h-1.5 rounded-sm bg-neutral-800 overflow-hidden">
                  <div :class="['h-full', meter(t, i).rec ? 'bg-red-500' : 'bg-synth-neon/80']" :style="{ width: fill(meter(t, i), b - 1) + '%' }" />
                </div>
              </div>
            </template>
            <p v-else class="text-[10px] font-mono text-neutral-600">empty</p>
          </div>

          <button data-looper-play @click="looper.toggle(i)" :disabled="!selPart(t).loop || recording(i)"
            :title="t.cur === t.sel && !t.stop ? `Stop part ${PART_LABELS[t.sel]} on ${looper.syncNext()}` : t.next === t.sel ? `Starts on ${looper.syncNext()} (click: cancel)` : t.cur === t.sel ? `Stops on ${looper.syncNext()} (click: keep playing)` : `Play part ${PART_LABELS[t.sel]} on ${looper.syncNext()}`"
            :class="['w-9 h-8 flex items-center justify-center rounded-lg border transition-colors disabled:opacity-30', playClass(t)]">
            <Square v-if="t.cur === t.sel" class="w-3.5 h-3.5" />
            <Play v-else class="w-3.5 h-3.5" />
          </button>

          <button @click="looper.clear(i)" :disabled="!selPart(t).loop && !(st.armed === i && st.armedPart === t.sel)" :title="`Clear part ${PART_LABELS[t.sel]}`"
            class="w-8 h-8 flex items-center justify-center rounded-lg text-neutral-600 hover:text-red-400 disabled:opacity-30">
            <Trash2 class="w-3.5 h-3.5" />
          </button>
          </template>
        </div>
      </div>

      <div class="px-4 pb-3 flex items-center justify-between gap-3 text-[10px] font-mono">
        <span class="text-neutral-300 truncate">{{ st.message || 'Pick a part (A–H), arm (●), play: Beats stops by itself, Free when you arm again. Launchpad: Rig › Looper page.' }}</span>
        <span class="text-neutral-500 shrink-0">MIDI Flow: the Looper's IN / OUT for tracks on "MIDI Flow"</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* the dropdown lists: dark, the text readable (the browser's default list is light grey) */
select option { background-color: #0a0a0a; color: #f5f5f5; }
</style>
