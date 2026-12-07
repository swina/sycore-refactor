<script setup>
// The Rig Controller's controls (Transport / Clock, Performance, Safety, Controller template), one
// section per `only`. The state and actions are the Rig engine's (core/engines/rig.js): shown in the
// Rig panel's layout and in the Rig Controls panel (Performance), either open without the other.
import { ref, computed } from 'vue'
import { undo } from '@/lib/rig-controller'
import { transposeParam } from '@/lib/rig-actions'
import { HARMONY_LANES, HARMONY_LANE_LABEL } from '@/lib/capture-harmony'
import { SEQ_KEY_MODES, SEQ_KEY_MODE_LABEL, SEQ_KEY_MODE_HINT } from '@/lib/seq-key-mode'
import { rigFollowPlay } from '@/lib/rig-live'
import { useRigEngine } from '@/core/engines/rig'
import { useUiStore } from '@/stores/useUiStore'
import { useSessionTakesStore } from '@/stores/useSessionTakesStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { chordRootInFlow } from '@/lib/chord-root'
import ChordRootControls from '@/components/ChordRootControls.vue'

defineProps({ only: { type: String, required: true } }) // transport | template | performance | safety
const {
  s, live, focused, btn, btnIdle, btnOn, tap, cycleSync, SYNC_SHORT, syncButton, fadesOpen, isRigApp, learnMenu,
  tplDevice, refreshInputs, tplDevices, mappedDevices, tplLeds, tplCount, exportTemplate, importTemplate, clearTemplate, tplMsg,
  onFill, setFocus, learnedRing, onKeyShift, tempoStep, tempoDrag, tempoRound, drumStore, fillClass, toggleAutoFill, autoFillEvery, cycleAutoFillEvery, toggleFollowPlay, keyText, onKeyMode,
  knobLabel, knobTitle, knobValue, knobMenu, knobParam, toggleGenMode, holding, holdStart, holdEnd, doPanic, doInt, toggleShift,
  setSeqKey, seqKeyModeOfRow, seqModOfRow, toggleSeqMod, transposeOf, transposeNext, perfSlot, focusStep,
  captures, sMode, harmonySlot, harmonySlotNext, harmonyLanes, toggleHarmony,
} = useRigEngine()
// Transpose (a press: the next step) under the knobs of the app picked (not the Drums); Seq Key on the Seq lanes
const TRANSPOSE_IDS = ['chord', 'seq', 'bass', 'arp']
const SEQ_KEY_IDS = ['seq', 'bass', 'arp']
const seg = on => ['px-1.5 font-bold', on ? 'bg-amber-600 text-black' : 'text-neutral-500 hover:text-neutral-300']
const stepText = n => (n > 0 ? `+${n}` : String(n))
const tplFile = ref(null)
// the knobs' app buttons: short names (they fit the column)
const KNOB_APP_SHORT = { drum: 'DR', chord: 'CHR', seq: 'SEQ', bass: 'BAS', arp: 'ARP' }
const uiStore = useUiStore()
const takes = useSessionTakesStore()
// CHR picked and Chord Root cabled in MIDI Flow: its controls (compact) under the knobs
const midiStore = useMidiStore()
const showChordRoot = computed(() => chordRootInFlow(midiStore.routingMatrix, midiStore.inputRouting))
</script>

<template>
  <template v-if="only === 'transport'">
    <section class="p-3 rounded-lg bg-white/[0.03] border border-white/10">
      <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-2">Transport / Clock</h3>
      <div class="flex items-center justify-between">
        <span class="px-2 py-0.5 rounded text-[10px] font-black" :class="s.clock.source === 'EXT' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'">{{ s.clock.source }}</span>
        <!-- the tempo knob: drag up / down (EXT over SY.CORE Link: Live's tempo) · right-click: MIDI Learn -->
        <span class="font-mono text-2xl text-white touch-none cursor-ns-resize select-none rounded px-0.5 hover:bg-white/5" :class="learnedRing('rig_tempo')"
              title="Tempo: drag up / down (0.1 BPM per 2 px) · right-click: MIDI Learn a knob (0.5 BPM per step, no jumps)"
              @pointerdown="tempoDrag" @contextmenu="learnMenu($event, 'rig_tempo', 'Rig Tempo (knob)')">{{ s.clock.bpm.toFixed(1) }}</span>
      </div>
      <div class="flex gap-1.5 mt-2">
        <button :class="[btn, btnIdle, 'flex-1', learnedRing('rig_tempo_down')]" title="Tempo − 1 BPM (Shift: 0.1) · right-click: MIDI Learn"
                @click="tempoStep(-1)" @contextmenu="learnMenu($event, 'rig_tempo_down', 'Rig Tempo −')">−</button>
        <button :class="[btn, btnIdle, 'flex-1', learnedRing('rig_tempo_round')]" title="Round the tempo to a whole BPM · right-click: MIDI Learn"
                @click="tempoRound" @contextmenu="learnMenu($event, 'rig_tempo_round', 'Rig Tempo round')">Round</button>
        <button :class="[btn, btnIdle, 'flex-1', learnedRing('rig_tempo_up')]" title="Tempo + 1 BPM (Shift: 0.1) · right-click: MIDI Learn"
                @click="tempoStep(1)" @contextmenu="learnMenu($event, 'rig_tempo_up', 'Rig Tempo +')">+</button>
      </div>
      <div class="flex items-center justify-between mt-2">
        <span class="font-mono text-neutral-300">{{ s.clock.bar }}.{{ s.clock.beat }}</span>
        <div class="flex gap-1">
          <span v-for="b in 4" :key="b" class="w-2.5 h-2.5 rounded-full"
                :class="s.clock.running && s.clock.beat === b ? (b === 1 ? 'bg-emerald-400' : 'bg-amber-400') : 'bg-neutral-700'" />
        </div>
      </div>
      <div class="flex gap-1.5 mt-2">
        <button :class="[btn, btnIdle, 'flex-1', learnedRing('rig_tap')]" title="Tap the tempo (EXT over SY.CORE Link: Live's) · right-click: MIDI Learn"
                @click="tap" @contextmenu="learnMenu($event, 'rig_tap', 'Rig Tap tempo')">Tap</button>
        <button :class="[btn, 'flex-1 min-w-0 whitespace-nowrap truncate', btnIdle]" :title="syncButton.title" @click="cycleSync"
                @contextmenu="isRigApp(focused.id) && learnMenu($event, `rig_sync_${focused.id}`, `${focused.label} Trigger sync`)">Sync {{ syncButton.text }}</button>
      </div>
      <div class="flex gap-1.5 mt-1.5">
        <button :class="[btn, 'flex-1 min-w-0 whitespace-nowrap truncate', btnIdle]" title="Fade In on the Play, Fade Out on the Stop — per MIDI channel" @click="fadesOpen = true">Fades</button>
        <!-- Live's Play starts the armed slots — off to listen back to a take in Live (lib/rig-live.ts rigFollowPlay) -->
        <button :class="[btn, 'flex-1 min-w-0 whitespace-nowrap truncate', rigFollowPlay ? btnIdle : 'bg-red-600/30 border-red-500/60 text-red-200']"
                title="Live Play — On: Live's Play starts the armed slots · Off (listen back): Live's Play starts nothing, to listen back to a take — the clock stays locked, pads still start their slots"
                @click="toggleFollowPlay">Live Play {{ rigFollowPlay ? 'On' : 'Off' }}</button>
      </div>
    </section>
  </template>
  <template v-else-if="only === 'template'">
    <section class="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
      <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500"
          title="A controller's rig controls (learned with right-click › MIDI Learn) as a JSON file: export it, import it on another computer, or import a ready template">Controller template</h3>
      <select v-model="tplDevice" @focus="refreshInputs" class="w-full bg-black/40 border border-white/10 rounded px-1 py-0.5 text-[10px] text-white">
        <option v-if="!tplDevices.length" value="">No MIDI controller</option>
        <option v-for="d in tplDevices" :key="d" :value="d">{{ d }}{{ mappedDevices.find(x => x.device === d) ? ` · ${mappedDevices.find(x => x.device === d).count} rig controls` : '' }}{{ tplLeds[d]?.name ? ` · ${tplLeds[d].name}` : '' }}</option>
      </select>
      <div class="flex gap-1">
        <button :class="[btn, 'flex-1', btnIdle]" :disabled="!tplCount" @click="exportTemplate">Export</button>
        <button :class="[btn, 'flex-1', btnIdle]" @click="tplFile?.click()">Import</button>
        <button :class="[btn, btnIdle]" :disabled="!tplCount" title="Forget this controller's rig controls" @click="clearTemplate">✕</button>
        <input ref="tplFile" type="file" accept=".json,application/json" class="hidden" @change="importTemplate" />
      </div>
      <div v-if="tplMsg" class="text-[10px] text-neutral-400 break-words">{{ tplMsg }}</div>
    </section>
  </template>
  <template v-else-if="only === 'performance'">
    <section class="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
      <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Performance</h3>
      <div class="flex gap-1">
        <button :class="[btn, 'flex-1', fillClass]" @click="onFill">Fill</button>
        <!-- the Drum Machine's Autofill (a fill every N bars) -->
        <button :class="[btn, drumStore.autofillEnabled ? btnOn : btnIdle]" title="Auto Fill: the Drum Machine's Autofill on / off (a fill every N bars: the button next to it)"
                @click="toggleAutoFill">Auto</button>
        <!-- Auto Fill's bar: on every 4th / 8th / 12th / 16th bar (click: the next) -->
        <button data-autofill-every :class="[btn, drumStore.autofillEnabled ? btnOn : btnIdle]"
                :title="`Auto Fill on bar ${autoFillEvery} (every ${autoFillEvery} bars, the whole bar) · click: 4 → 8 → 12 → 16`"
                @click="cycleAutoFillEvery">{{ autoFillEvery }}</button>
        <!-- the Drum Machine's Fill: now (to the end of this bar) or the whole next bar -->
        <button :class="[btn, drumStore.fillWhen === 'bar' ? btnOn : btnIdle]" title="Fill: Now = at once, to the end of this bar · Bar = armed, the whole next bar"
                @click="drumStore.fillWhen = drumStore.fillWhen === 'bar' ? 'now' : 'bar'">{{ drumStore.fillWhen === 'bar' ? 'Bar' : 'Now' }}</button>
      </div>
      <div class="flex items-center justify-between">
        <button :class="[btn, btnIdle, learnedRing('rig_key_down')]" @click="onKeyShift(-1)" @contextmenu="learnMenu($event, 'rig_key_down', 'Key −')">◀</button>
        <span class="font-mono text-white">Key {{ keyText }}</span>
        <button v-if="live" :class="[btn, btnIdle]" title="Major / minor on the same tonic" @click="onKeyMode" @contextmenu="learnMenu($event, 'rig_key_mode', 'Key Maj/Min')">Maj/Min</button>
        <button :class="[btn, btnIdle, learnedRing('rig_key_up')]" @click="onKeyShift(1)" @contextmenu="learnMenu($event, 'rig_key_up', 'Key +')">▶</button>
      </div>
      <!-- the app the knobs act on: picked here (or by a press on one of its pads) -->
      <div class="flex items-center gap-2">
        <!-- right-click: MIDI Learn the previous / next lane -->
        <button :class="[btn, btnIdle, 'px-1', learnedRing('rig_focus_prev')]" title="Knobs → previous lane · right-click: MIDI Learn"
                @click="focusStep(-1)" @contextmenu="learnMenu($event, 'rig_focus_prev', 'Knobs → previous lane')">◀</button>
        <span class="text-[10px] uppercase tracking-widest text-neutral-500">Knobs →</span>
        <span class="text-base font-black text-amber-300">{{ focused.label }}</span>
        <button :class="[btn, btnIdle, 'px-1', learnedRing('rig_focus_next')]" title="Knobs → next lane · right-click: MIDI Learn"
                @click="focusStep(1)" @contextmenu="learnMenu($event, 'rig_focus_next', 'Knobs → next lane')">▶</button>
        <!-- the slot these settings belong to (each slot keeps its own: lib/rig-slot-perf.ts) -->
        <span class="ml-auto px-1.5 rounded border text-[10px] font-bold"
              :class="perfSlot[focused.id] == null ? 'border-white/10 text-neutral-500' : focused.playing === perfSlot[focused.id] ? 'border-emerald-400/50 text-emerald-300' : 'border-amber-500/40 text-amber-300'"
              :title="perfSlot[focused.id] == null ? 'No slot played yet: the settings are the row\'s (the first slot to play takes them)' : `Knobs, Transpose${['seq', 'bass', 'arp'].includes(focused.id) ? ', Key' : ''}: slot ${'ABCDEFGH'[perfSlot[focused.id]]}'s — each slot keeps its own (${focused.playing === perfSlot[focused.id] ? 'playing' : 'the last that played'})`">
          {{ perfSlot[focused.id] == null ? 'Row' : `Slot ${'ABCDEFGH'[perfSlot[focused.id]]}` }}</span>
      </div>
      <div class="grid grid-cols-5 gap-1">
        <button v-for="(a, i) in s.apps" :key="a.id" :title="`Knobs on ${a.label} · PC key ${i + 1} · right-click: MIDI Learn`"
                :class="[btn, 'px-0', focused.id === a.id ? 'bg-amber-500 border-amber-300 text-black' : btnIdle, learnedRing(`rig_focus_${a.id}`)]"
                @click="setFocus(a.id)" @contextmenu="learnMenu($event, `rig_focus_${a.id}`, `Knobs → ${a.label}`)">{{ KNOB_APP_SHORT[a.id] ?? a.label }}</button>
      </div>
      <div v-for="k in [['Density', 'density'], ['Swing', 'swing'], ['Gate', 'gate'], ['Intensity', 'intensity']]" :key="k[1]" class="flex items-center gap-2">
        <span class="w-14 text-[10px] text-neutral-400">{{ knobLabel(k) }}</span>
        <input v-model.number="focused[k[1]]" type="range" min="0" max="127" :class="['flex-1 accent-amber-400 rounded', knobParam(focused, k[1]) ? learnedRing(knobParam(focused, k[1])) : '']"
               :title="knobTitle(k[1]) || (knobParam(focused, k[1]) ? 'Right-click: MIDI Learn' : '')"
               @contextmenu="knobMenu($event, focused, k[1])" />
        <span class="w-9 text-right font-mono text-neutral-300">{{ knobValue(k[1]) }}</span>
      </div>
      <!-- Chord Root (MIDI Flow app): the Chord Prog's chords → their root as bass -->
      <div v-if="focused.id === 'chord' && showChordRoot" class="pt-1 space-y-1">
        <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500" title="Chord Root (MIDI Flow): the chord on its IN → its root as a bass note on its OUT">Chord Root</h3>
        <ChordRootControls compact />
      </div>
      <!-- Mod (Seq, Bass, Arp: each its own): the lane's P1 / P2 CCs out on / off — off leaves them to an
           external controller -->
      <div v-if="SEQ_KEY_IDS.includes(focused.id)" class="flex items-center gap-2">
        <span class="w-14 text-[10px] text-neutral-400">Mod</span>
        <button :class="[btn, 'flex-1', seqModOfRow(focused.id) ? btnOn : btnIdle, learnedRing(`rig_seq_mod_${focused.id}`)]"
                :title="`${focused.label} lane's Mod — ON: its P1 / P2 CCs go out on every step · OFF: they don't, an external controller can drive them · right-click: MIDI Learn`"
                @click="toggleSeqMod(focused.id)"
                @contextmenu="learnMenu($event, `rig_seq_mod_${focused.id}`, `${focused.label} Mod P1 / P2`)">{{ seqModOfRow(focused.id) ? 'ON' : 'OFF' }}</button>
      </div>
      <!-- Transpose (not the Drums): each click the next step, 0 +12 +24 +12 0 −12 −24 −12 0… -->
      <div v-if="TRANSPOSE_IDS.includes(focused.id)" class="flex items-center gap-2">
        <span class="w-14 text-[10px] text-neutral-400">Transpose</span>
        <button :class="[btn, 'flex-1 font-mono', transposeOf(focused.id) ? 'bg-amber-500 border-amber-300 text-black' : btnIdle, learnedRing(transposeParam(focused.id))]"
                :title="`${focused.label} Transpose: each click the next step — 0 +12 +24 +12 0 −12 −24 −12 0…${focused.id === 'bass' ? ' (Bass lane only: not on the Drum Machine bassline)' : ''} · right-click: MIDI Learn`"
                @click="transposeNext(focused.id)"
                @contextmenu="learnMenu($event, transposeParam(focused.id), `${focused.label} Transpose`)">{{ stepText(transposeOf(focused.id)) }}</button>
      </div>
      <!-- the lane's Key (Seq, Bass, Arp: each its own): CP / Own / Key / Stay (lib/seq-key-mode.ts) -->
      <div v-if="SEQ_KEY_IDS.includes(focused.id)" class="flex items-center gap-2"
           :title="`${focused.label} lane's Key — CP: the Chord Prog's key and chords · Own: its bank key, it follows the notes routed to it · Key: only a note / chord played into it · Stay: as written, it follows nothing · right-click: MIDI Learn (a button steps CP → Own → Key → Stay)`"
           @contextmenu.prevent="learnMenu($event, `rig_seq_key_${focused.id}`, `${focused.label} Key CP / Own`)">
        <span class="w-14 text-[10px] text-neutral-400">Key</span>
        <div class="flex rounded bg-black/40 border border-neutral-800 p-0.5 text-[10px]" :class="learnedRing(`rig_seq_key_${focused.id}`)">
          <button v-for="m in SEQ_KEY_MODES" :key="m" :class="seg(seqKeyModeOfRow(focused.id) === m)" :title="SEQ_KEY_MODE_HINT[m]"
                  @click="setSeqKey(focused.id, m)">{{ SEQ_KEY_MODE_LABEL[m] }}</button>
        </div>
      </div>
      <!-- Harmony (Captures on): a capture slot drives the Seq / Bass / Arp lanes picked, in place of the
           Chord Prog (lib/capture-harmony.ts) — each slot its own, kept on its clip (the Piano Roll too) -->
      <div v-if="sMode === 'captures'" class="pt-2 space-y-1.5">
        <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500"
            title="Harmony: while a capture slot plays, the lanes picked follow its notes (the lowest the root, three or more the chord) instead of the Chord Prog; the clip plays as recorded">Harmony</h3>
        <div class="flex items-center gap-1.5">
          <button :class="[btn, btnIdle, 'font-mono w-12', captures.state.clips[harmonySlot] ? '' : 'opacity-50']"
                  :title="`Capture slot C${harmonySlot + 1}${captures.state.clips[harmonySlot] ? '' : ' (empty)'} · click: the next · a capture pad picks it too`"
                  @click="harmonySlotNext">C{{ harmonySlot + 1 }}</button>
          <div class="flex-1" />
          <button v-for="l in HARMONY_LANES" :key="l" :disabled="!captures.state.clips[harmonySlot]"
                  :class="[btn, 'w-12', harmonyLanes.includes(l) ? 'bg-amber-500 border-amber-300 text-black' : btnIdle]"
                  :title="`C${harmonySlot + 1} drives the ${HARMONY_LANE_LABEL[l]} lane while it plays (not the Chord Prog)`"
                  @click="toggleHarmony(l)">{{ HARMONY_LANE_LABEL[l] }}</button>
        </div>
      </div>
      <div class="flex gap-1.5" :class="sMode === 'captures' ? 'pt-2' : ''">
        <button :class="[btn, 'flex-1', s.generateMode === 'ai' ? btnOn : btnIdle]" @click="toggleGenMode">Generate: {{ s.generateMode === 'ai' ? 'AI' : 'built-in' }}</button>
        <!-- the session takes: what each Generate wrote over and made (SessionTakesPanel) -->
        <button :class="[btn, uiStore.isSessionTakesOpen ? btnOn : btnIdle]" title="History: the slots each Generate wrote over and what it made — load them back, export / import them as MIDI"
                @click="uiStore.togglePanel('session-takes')">History <span class="font-mono opacity-60">{{ takes.takes.length }}</span></button>
      </div>
    </section>
  </template>
  <template v-else-if="only === 'safety'">
    <section class="p-3 rounded-lg bg-red-950/20 border border-red-500/20 space-y-1.5">
      <h3 class="text-[10px] font-bold uppercase tracking-widest text-red-300/70">Safety</h3>
      <button :class="[btn, 'w-full relative overflow-hidden', holding.panic ? 'bg-red-500 border-red-300 text-white' : 'bg-red-600/30 border-red-500/50 text-red-200']"
              @pointerdown="holdStart('panic', doPanic)" @pointerup="holdEnd('panic')" @pointerleave="holdEnd('panic')">Panic (hold)</button>
      <button :class="[btn, 'w-full', holding.int ? 'bg-amber-500 border-amber-300 text-black' : btnIdle]"
              @pointerdown="holdStart('int', doInt)" @pointerup="holdEnd('int')" @pointerleave="holdEnd('int')">{{ s.clock.source === 'EXT' ? '→ INT' : '→ EXT' }} (hold)</button>
      <div class="grid grid-cols-2 gap-1.5">
        <button :class="[btn, btnIdle]" @click="undo(s)">Undo</button>
        <button :class="[btn, s.shift ? btnOn : btnIdle]" @click="toggleShift">Shift</button>
      </div>
    </section>
  </template>
</template>
