<script setup>
import ResizeHandles from '@/components/ui/ResizeHandles.vue'
// History panel (was "Session"): the session takes (stores/useSessionTakesStore.ts, lib/session-takes.ts) — each
// slot's content before a Generate ('start' the first of the session) and each Generate's result,
// newest first. Load one back into its slot or into another (e.g. a free one, to keep it), delete
// it, or clear the session. Preview: A/B in the chosen slot — heard as that slot plays, then Revert
// (the slot as it was) or Keep (as a Load); closing the panel reverts it. Export: every take as a MIDI file,
// one zip, a folder per kind; Import: MIDI files / a zip back as takes (lib/session-midi-export.ts,
// lib/midi-import-takes.ts) — empty ones left out both ways.
import { computed, ref, onUnmounted } from 'vue'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import PlayPanelHeader from '@/components/play/PlayPanelHeader.vue'
import { useSessionTakesStore } from '@/stores/useSessionTakesStore'
import { useDrumMachineStore } from '@/stores/useDrumMachineStore'
import { useChordProgStore } from '@/stores/useChordProgStore'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'
import { useArpStore } from '@/stores/useArpStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { takesMidiFiles } from '@/lib/session-midi-export'
import { midiToTake } from '@/lib/midi-import-takes'
import { applyTake, takeSummary, takeTargets, targetLabel, TAKE_APP_LABELS, takePreview, previewTake, revertPreview, keepPreview } from '@/lib/session-takes'

const emit = defineEmits(['close'])
const { panelStyle, onDragStart, onResizeStart, isMinimized, toggleMinimize, bringToFront, maximize } = useDraggableResizable({
  storageKey: 'SYCORE_POS_SESSION_TAKES',
  minimizeLabel: 'History',
  initialWidth: 560,
  initialHeight: 420,
  minWidth: 380,
  minHeight: 200,
  zIndex: 165,
  panelId: 'session-takes',
})

const takes = useSessionTakesStore()
const filter = ref('all')
// bass: the Drum Machine's bassline (DM Bass); seq / seqbass / arp: the Sequencer's Main / Bass / Arp lanes
const FILTERS = [['all', 'All'], ['drum', 'Drum'], ['bass', 'DM Bass'], ['chord', 'Chord'], ['seq', 'Seq'], ['seqbass', 'Bass'], ['arp', 'Arp'], ['capt', 'Capt']]
const APP_CLASS = { drum: 'text-amber-300', bass: 'text-violet-300', chord: 'text-emerald-300', seq: 'text-sky-300', seqbass: 'text-indigo-300', arp: 'text-pink-300' }

const rows = computed(() => takes.takes
  .filter(t => filter.value === 'all' || t.app === filter.value)
  .slice().reverse())
const count = (app) => takes.takes.filter(t => app === 'all' || t.app === app).length

// per take: the slot to load it into (its own unless changed)
const dest = ref({})
const destOf = (t) => dest.value[t.id] ?? t.target
const msg = ref('')
let msgTimer = null
function say(text) { msg.value = text; clearTimeout(msgTimer); msgTimer = setTimeout(() => { msg.value = '' }, 2500) }

function load(t) {
  if (takePreview.value) revertPreview()
  const to = destOf(t)
  say(applyTake(t, to) ? `${targetLabel(t.app, t.target)} ${kindLabel(t)} → ${targetLabel(t.app, to)}` : 'Could not load it')
}

const inPreview = (t) => takePreview.value?.takeId === t.id
function preview(t) {
  const to = destOf(t)
  say(previewTake(t, to) ? `Preview in ${targetLabel(t.app, to)} — Revert or Keep` : 'Could not preview it')
}
function revert() {
  const p = takePreview.value
  if (p && revertPreview()) say(`${targetLabel(p.app, p.target)} back as it was`)
}
function keep() {
  const p = takePreview.value
  if (p && keepPreview()) say(`Kept in ${targetLabel(p.app, p.target)}`)
}
function remove(t) {
  if (inPreview(t)) revertPreview()
  takes.remove(t.id)
}
// closing the panel: the slot goes back as it was
onUnmounted(() => { if (takePreview.value) revertPreview() })

function kindLabel(t) { return t.kind === 'start' ? 'Start' : t.kind === 'before' ? 'Before' : t.kind === 'import' ? 'Imp' : t.source === 'ai' ? 'AI' : 'Gen' }
const KIND_CLASS = { start: 'bg-sky-500/20 text-sky-300', before: 'bg-neutral-700/60 text-neutral-300', gen: 'bg-amber-500/20 text-amber-300', ai: 'bg-emerald-500/20 text-emerald-300', import: 'bg-fuchsia-500/20 text-fuchsia-300' }
const kindClass = (t) => KIND_CLASS[t.kind === 'gen' && t.source === 'ai' ? 'ai' : t.kind]
// the style it was made with — not when the summary already says it (Drum: its style, Seq: style · key)
const styleChip = (t) => !!t.style && !takeSummary(t).includes(t.style.split(' · ')[0])
const time = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

const confirmClear = ref(false)
let clearTimer = null
function clearAll() {
  if (!confirmClear.value) { confirmClear.value = true; clearTimeout(clearTimer); clearTimer = setTimeout(() => { confirmClear.value = false }, 3000); return }
  confirmClear.value = false
  if (takePreview.value) revertPreview()
  takes.clear()
  say('History cleared')
}
// ── Export / Import (MIDI) ──
const dm = useDrumMachineStore()
const busy = ref(false)
const fileIn = ref(null)
function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
async function exportZip() {
  if (busy.value) return
  busy.value = true
  try {
    const midi = useMidiStore()
    const laneCh = l => { const s = useSeqLaneStore(l); return s.midiChannel >= 1 ? s.midiChannel : midi.midiChannel || 1 }
    const bpm = Math.round(useArpStore().arpBpm || 120)
    const list = filter.value === 'all' ? takes.takes : takes.takes.filter(t => t.app === filter.value)
    const files = takesMidiFiles({
      bpm, takes: list,
      drumTracks: dm.sequences, bassVoices: dm.basslineSequences,
      bassSourceSlots: dm.basslineEnabled ? dm.basslineSourceSlots : [],
      drumTranspose: dm.midiTranspose, swing: dm.swing,
      chordChannel: useChordProgStore().midiChannel || 1,
      seqChannel: laneCh('main'), seqBassChannel: laneCh('bass'), arpChannel: laneCh('arp'),
      bassChannel: dm.basslineMidiChannel || 2,
    })
    const paths = Object.keys(files)
    if (!paths.length) { say('Nothing to export (the takes are empty)'); return }
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (const p of paths) zip.file(p, files[p])
    const d = new Date()
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    download(await zip.generateAsync({ type: 'blob' }), `History_${filter.value === 'all' ? '' : `${filter.value}_`}${day}_${bpm}bpm_MIDI.zip`)
    say(`Exported ${paths.length} MIDI file${paths.length === 1 ? '' : 's'}`)
  } catch (e) {
    console.error('[History] export failed', e)
    say(`Export failed: ${e?.message ?? e}`)
  } finally {
    busy.value = false
  }
}
async function importFiles(ev) {
  const picked = [...(ev.target.files ?? [])]
  ev.target.value = ''
  if (!picked.length || busy.value) return
  busy.value = true
  try {
    const entries = [] // [path, bytes]
    for (const f of picked) {
      if (/\.zip$/i.test(f.name)) {
        const { default: JSZip } = await import('jszip')
        const zip = await JSZip.loadAsync(f)
        const mids = Object.values(zip.files).filter(z => !z.dir && /\.midi?$/i.test(z.name) && !z.name.startsWith('__MACOSX'))
        mids.sort((a, b) => a.name.localeCompare(b.name))
        for (const z of mids) entries.push([z.name, await z.async('uint8array')])
      } else if (/\.midi?$/i.test(f.name)) entries.push([f.name, new Uint8Array(await f.arrayBuffer())])
    }
    const ctx = {
      drumPadNotes: k => (dm.sequences[k] ?? []).map(t => t.midiNote ?? 36),
      drumTranspose: dm.midiTranspose,
      bassVoices: k => (dm.basslineSequences[k] ?? []).length || 1,
    }
    const list = []
    let skipped = 0
    for (const [path, bytes] of entries) {
      try {
        const t = midiToTake(path, bytes, ctx)
        if (t) list.push({ ...t, note: path.split('/').pop() })
        else skipped++
      } catch (e) { console.warn('[History] import: not read', path, e); skipped++ }
    }
    if (list.length) takes.imported(list)
    say(list.length ? `Imported ${list.length} take${list.length === 1 ? '' : 's'}${skipped ? ` (${skipped} empty / not read)` : ''} — Preview or Load them` : 'Nothing imported (no notes)')
  } catch (e) {
    console.error('[History] import failed', e)
    say(`Import failed: ${e?.message ?? e}`)
  } finally {
    busy.value = false
  }
}

const since = computed(() => new Date(takes.startedAt).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))
</script>

<template>
  <div class="bg-neutral-950 border border-white/10 rounded-xl shadow-2xl flex flex-col overflow-hidden relative" :style="panelStyle" v-show="!isMinimized" @mousedown.capture="bringToFront">
    <PlayPanelHeader title="History" panel-id="session-takes" :edit="false" accent="text-sky-300"
                     @pointerdown="onDragStart" @close="emit('close')" @minimize="toggleMinimize" @maximize="maximize">
      <span class="text-[10px] text-neutral-500 font-mono">since {{ since }}</span>
    </PlayPanelHeader>
    <div class="shrink-0 flex items-center gap-1 px-2 py-1.5 border-b border-neutral-800">
      <button v-for="f in FILTERS" :key="f[0]" @click="filter = f[0]"
              class="px-2 py-0.5 rounded text-[10px] font-bold border"
              :class="filter === f[0] ? 'bg-sky-500/20 border-sky-400/60 text-sky-200' : 'bg-white/[0.03] border-white/10 text-neutral-400 hover:text-white'">
        {{ f[1] }} <span class="font-mono opacity-60">{{ count(f[0]) }}</span>
      </button>
      <div class="flex-1" />
      <span v-if="msg" class="text-[10px] text-emerald-300 truncate">{{ msg }}</span>
      <input ref="fileIn" type="file" accept=".mid,.midi,.zip" multiple class="hidden" @change="importFiles" />
      <button class="px-2 py-0.5 rounded text-[10px] font-bold border bg-white/[0.03] border-fuchsia-400/40 text-fuchsia-200 hover:bg-fuchsia-600/30" :disabled="busy"
              title="Import: MIDI files (.mid, several, or a zip — the History's or the Session's export) as takes, a folder (Drum, DM_Bass, Chord, Seq, Bass, Arp, Capt) or the file's name tells the kind and slot; then Preview / Load them. Files without notes are left out" @click="fileIn?.click()">Import</button>
      <button class="px-2 py-0.5 rounded text-[10px] font-bold border bg-white/[0.03] border-amber-400/40 text-amber-200 hover:bg-amber-600/30" :disabled="busy || !rows.length"
              title="Export: the takes shown (the filter's) as MIDI files in one zip, a folder per kind — Drum, DM_Bass, Chord, Seq, Bass, Arp, Capt; empty takes left out" @click="exportZip">Export</button>
      <button class="px-2 py-0.5 rounded text-[10px] font-bold border"
              :class="confirmClear ? 'bg-red-600 border-red-400 text-white' : 'bg-white/[0.03] border-white/10 text-neutral-400 hover:text-red-300'"
              title="Empty the history (a new one starts)" :disabled="!takes.takes.length" @click="clearAll">{{ confirmClear ? 'Sure? Clear' : 'Clear' }}</button>
    </div>
    <div class="flex-1 min-h-0 overflow-y-auto">
      <div v-if="!rows.length" class="p-4 text-[11px] text-neutral-500 leading-relaxed">
        Nothing yet. Each Generate (Drum, Bass, Chord Prog, Sequencer — from the panels, the Rig or MIDI) keeps
        here the slot it writes over and what it made, until you clear the session.
      </div>
      <div v-for="t in rows" :key="t.id" class="flex items-center gap-2 px-2 py-1 border-b border-white/5 text-[11px]"
           :class="inPreview(t) ? 'bg-sky-500/10' : 'hover:bg-white/[0.03]'">
        <span class="font-mono text-[10px] text-neutral-500 w-14 shrink-0">{{ time(t.at) }}</span>
        <span class="w-16 shrink-0 font-bold" :class="APP_CLASS[t.app]">{{ targetLabel(t.app, t.target) }}</span>
        <span class="px-1.5 py-px rounded text-[9px] font-black uppercase shrink-0" :class="kindClass(t)">{{ kindLabel(t) }}</span>
        <span v-if="styleChip(t)" class="px-1.5 py-px rounded text-[9px] font-bold shrink-0 max-w-[11rem] truncate bg-white/[0.06] text-neutral-300 border border-white/10"
              :title="`Made with: ${t.style}${t.kind === 'before' ? ' (the slot\'s last take; maybe edited since)' : ''}`">{{ t.style }}</span>
        <span class="flex-1 min-w-0 truncate text-neutral-300 font-mono" :title="t.kind === 'import' && t.note ? `${t.note} · ${takeSummary(t)}` : takeSummary(t)">{{ takeSummary(t) }}<span v-if="t.kind === 'import' && t.note" class="text-neutral-500"> · {{ t.note }}</span></span>
        <select :value="destOf(t)" :disabled="inPreview(t)" @change="dest[t.id] = t.app === 'drum' || t.app === 'bass' ? $event.target.value : Number($event.target.value)"
                class="bg-black/40 border border-white/10 rounded px-1 py-0.5 text-[10px] text-white shrink-0" :title="`Load into (${TAKE_APP_LABELS[t.app]})`">
          <option v-for="o in takeTargets(t.app)" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <template v-if="inPreview(t)">
          <button class="px-2 py-0.5 rounded text-[10px] font-bold border bg-sky-600/30 border-sky-400/60 text-sky-100 hover:bg-sky-600/50 shrink-0"
                  title="Revert: the slot back as it was before the preview" @click="revert">■ Revert</button>
          <button class="px-2 py-0.5 rounded text-[10px] font-bold border bg-emerald-600/20 border-emerald-500/50 text-emerald-200 hover:bg-emerald-600/40 shrink-0"
                  title="Keep: the take stays in the slot (what was there is kept as a take)" @click="keep">✓ Keep</button>
        </template>
        <template v-else>
          <button class="px-2 py-0.5 rounded text-[10px] font-bold border bg-white/[0.03] border-sky-500/40 text-sky-200 hover:bg-sky-600/30 shrink-0"
                  title="Preview: the take in the chosen slot, heard as that slot plays — then Revert or Keep (another Preview, or closing the panel, reverts it)" @click="preview(t)">▶ Preview</button>
          <button class="px-2 py-0.5 rounded text-[10px] font-bold border bg-emerald-600/20 border-emerald-500/50 text-emerald-200 hover:bg-emerald-600/40 shrink-0"
                  title="Load this take into the chosen slot (what is there now is kept as a take first)" @click="load(t)">Load</button>
        </template>
        <button class="px-1.5 py-0.5 rounded text-[10px] text-neutral-500 hover:text-red-300 shrink-0" title="Delete this take" @click="remove(t)">✕</button>
      </div>
    </div>
    <ResizeHandles :start="onResizeStart" />
  </div>
</template>
