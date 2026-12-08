<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Square, Settings, AlertTriangle, RefreshCcwDot } from 'lucide-vue-next'
import { useGlobalTransportControls } from '@/composables/useGlobalTransportControls'
import { useSyncStore } from '@/stores/useSyncStore'
import { useArpStore } from '@/stores/useArpStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { useMidiContextMenu } from '@/composables/useMidiContextMenu'
import { useExternalClockSync } from '@/composables/useExternalClockSync'
import { useExternalClockStore } from '@/stores/useExternalClockStore'
import { useLinkStore } from '@/stores/useLinkStore'
import { controlMapRows as getControlMapRows } from '@/lib/control-map'
import { countIn } from '@/lib/count-in'
import { useMidiFlowConfigsStore } from '@/stores/useMidiFlowConfigsStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import ModalShell from '@/components/ui/ModalShell.vue'
import { midiService } from '@/core/midi/midi-service'
import { installClockFollowsPlay } from '@/core/midi/clock-follows-play'

const { transportManager, playAll, stopAll } = useGlobalTransportControls()
const syncStore = useSyncStore()   // still needed here for the sync-checkbox template bindings below
const arpStore = useArpStore()
const midiStore = useMidiStore()
const { openMenu } = useMidiContextMenu()
const clockStore = useExternalClockStore()
const linkStore = useLinkStore()
const linkStatus = computed(() => {
  if (!linkStore.active) return 'off'
  if (linkStore.ready) return `connected${linkStore.track ? ` · track "${linkStore.track}"` : ''}${linkStore.sim ? ' · simulated Live' : ''}`
  if (linkStore.state === 'connected') return 'connected, waiting for Live…'
  return linkStore.state === 'retrying' ? 'looking for the device…' : 'connecting…'
})
// Follow an external MIDI clock (e.g. Ableton Live on "SYC CTRL") when the
// clock source is a MIDI input: Start/Stop/SPP drive Play All / Stop All.
useExternalClockSync({ playAll: () => playAll({ countIn: false }), stopAll: () => stopAll() })
// MIDI Start + Clock out while any app plays (not only with an app's Sync Transport on); not while
// following an external clock (its clock is forwarded)
const uninstallClockFollowsPlay = installClockFollowsPlay({
  isRunning: transportManager.isRunning,
  isStarted: () => midiStore.isTransportPlaying,
  following: () => midiService.transport.isFollowingExternal || clockStore.mode === 'EXT',
  sendStart: () => midiStore.sendStart(),
  sendStop: () => midiStore.sendStop(),
})
const showSyncPanel = ref(false)
// Arm Record: on SY.CORE's own clock the recording starts when the transport does (any app playing; with
// an external clock its Start does it, useGlobalTransportControls' startAll) and stops with it
let armRecTimer = null
let armRecOn = false
watch(transportManager.isRunning, (running) => {
  const following = midiService.transport.isFollowingExternal || clockStore.mode === 'EXT'
  if (running) {
    if (following || !syncStore.syncRecordToTransport) return
    const beats = syncStore.appDelays['Arm Record'] ?? 0
    armRecOn = true
    armRecTimer = setTimeout(() => window.dispatchEvent(new CustomEvent('capture-start-rec', { detail: { background: true } })), beats * 60000 / (arpStore.arpBpm || 120))
  } else if (armRecOn) {
    armRecOn = false
    clearTimeout(armRecTimer)
    if (!following) window.dispatchEvent(new CustomEvent('capture-stop-rec'))
  }
})

// Who gets SY.CORE's clock / Start-Stop (the same rules as the transport), with the MIDI Flow canvas'
// devices that get neither: their SYNC / TRSP is set on their card in MIDI Flow
const flowStore = useMidiFlowConfigsStore()
const workspaceStore = useWorkspaceStore()
const receivers = ref([])
function refreshReceivers() {
  const rows = midiService.syncReceivers()
  const onCanvas = new Set(flowStore.liveNodes.filter(n => !n.sourceId).map(n => n.name))
  const shown = rows.filter(r => r.clock || r.transport || onCanvas.has(r.name))
    .map(r => ({ ...r, onCanvas: onCanvas.has(r.name) }))
  // a canvas device with no output now (offline, Out off)
  for (const name of onCanvas) if (!shown.some(r => r.name === name)) shown.push({ name, port: null, virtual: false, clock: false, transport: false, blocked: false, doubled: false, onCanvas: true, offline: true })
  receivers.value = shown.sort((a, b) => Number(b.clock || b.transport) - Number(a.clock || a.transport) || a.name.localeCompare(b.name))
}
let receiversTimer = null
watch(() => showSyncPanel.value, (open) => {
  clearInterval(receiversTimer); receiversTimer = null
  if (open) { refreshReceivers(); receiversTimer = setInterval(refreshReceivers, 1500) }
})
const receiversSummary = computed(() => {
  const clk = receivers.value.filter(r => r.clock).length, trsp = receivers.value.filter(r => r.transport).length
  return `${clk} get the clock · ${trsp} Start / Stop`
})
// the apps an external clock's Start starts (useGlobalTransportControls' startAll)
const EXT_START_APPS = [
  { key: 'syncSequencerToTransport', label: 'Step Sequencer' },
  { key: 'syncSequencer2ToTransport', label: 'Sequencer' },
  { key: 'syncChordProgToTransport', label: 'Chord Prog' },
  { key: 'syncLoopMachineToTransport', label: 'Samples Machine' },
  { key: 'syncDrumMachineToTransport', label: 'Drum Machine' },
  { key: 'syncBackingTrackToTransport', label: 'Backing Track' },
]
function openMidiFlow() { showSyncPanel.value = false; workspaceStore.switchTo('midi-flow') }

const inputNames = computed(() => midiStore.inputs.map(i => i.name).filter(Boolean))
const controlMapRows = getControlMapRows()
const diagCopied = ref(false)
async function copyClockDiag() {
  const text = [`Clock source: ${clockStore.source} · on loss: ${clockStore.lossBehavior} · forward: ${clockStore.forwardClock}`
    + ` · control map: ${clockStore.controlMapEnabled ? `ch ${clockStore.controlMapChannel + 1}` : 'off'}`,
    ...clockStore.diagHistory].join('\n')
  try { await navigator.clipboard.writeText(text) } catch { console.log(text) }
  diagCopied.value = true
  setTimeout(() => { diagCopied.value = false }, 1500)
}

const position = ref('001:1:1')

let rafId = null

function updatePosition() {
  // Always reschedule, even while stopped — this loop is what notices
  // isRunning flipping true later. Gating the reschedule on isRunning meant
  // the very first call (at mount, before playback starts) saw isRunning
  // false and let the loop die forever, so the position never updated once
  // playback actually began.
  if (transportManager.isRunning.value) {
    const p = transportManager.getBarPosition()
    position.value = `${String(p.bar).padStart(3, '0')}:${p.beat}:${p.sixteenth}`
  } else {
    position.value = '001:1:1'
  }
  rafId = requestAnimationFrame(updatePosition)
}

onMounted(() => {
  rafId = requestAnimationFrame(updatePosition)
  window.addEventListener('transport-play-all', _onTransportPlayAll)
  window.addEventListener('transport-stop-all', _onTransportStopAll)
})

onUnmounted(() => {
  uninstallClockFollowsPlay()
  clearInterval(receiversTimer)
  clearTimeout(armRecTimer)
  if (rafId) cancelAnimationFrame(rafId)
  window.removeEventListener('transport-play-all', _onTransportPlayAll)
  window.removeEventListener('transport-stop-all', _onTransportStopAll)
})

function handleBpmChange(e) {
  const v = parseInt(e.target.value)
  if (!isNaN(v) && v >= 20 && v <= 300) {
    midiStore.setGlobalBpm(v)
  }
}

const _onTransportPlayAll = () => { playAll() }
const _onTransportStopAll = () => { stopAll() }
</script>

<template>
  <div class="flex items-center gap-3">
    <!-- Stop (every app, MIDI Stop). Play is each workspace's own; the transport and the clock follow
         what plays (clock-follows-play.ts). Right-click: MIDI Learn (a Play All learned before still works). -->
    <button
      @click="stopAll(); if (midiStore.isTransportPlaying) midiStore.sendStop()"
      @contextmenu.prevent="openMenu($event, { name: 'transport_play_all', label: 'Play All / Stop All' })"
      class="flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all active:scale-95"
      :class="transportManager.isRunning.value || midiStore.isTransportPlaying
        ? 'text-red-400 border-red-500/40 bg-red-500/10 hover:bg-red-500/20'
        : 'text-neutral-500 border-neutral-700 hover:text-red-400 hover:border-red-500/40'"
      title="Stop: every app, and a MIDI Stop to the devices. Each workspace has its own Play"
    >
      <Square class="w-3 h-3 fill-current" />
      <span>{{ countIn.active ? `Count ${countIn.left}` : 'Stop' }}</span>
    </button>

    <!-- Clock & sync -->
    <div class="relative">
      <button
        @click="showSyncPanel = !showSyncPanel"
        :class="['p-1.5 rounded transition-colors', showSyncPanel ? 'text-synth-neon bg-synth-neon/10' : 'text-synth-neon']"
        class="hover:bg-synth-neon/30 rounded-full"
        title="Clock &amp; sync: source, Arm Record, SY.CORE Link, the devices that get the clock"
        data-clock-settings
      >
        <RefreshCcwDot class="w-5 h-5" />
      </button>

      <!-- Clock & sync: a modal as the others (settings left, the devices that get the clock right) -->
      <ModalShell v-if="showSyncPanel" title="Clock & sync" size="xl" z-class="z-[1100]" @close="showSyncPanel = false">
        <div class="p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 text-[12px]" data-clock-modal>
          <!-- Left: transport, clock source, SY.CORE Link -->
          <div class="flex flex-col gap-5 min-w-0">
            <p class="text-[11px] text-neutral-400 leading-relaxed">
              Each workspace has its own <span class="text-white">Play</span>. When an app plays, SY.CORE's clock and a MIDI Start go to the devices on the right;
              <span class="text-white">Stop</span> (footer) stops every app and sends a MIDI Stop.
            </p>

            <section class="flex flex-col gap-2.5">
              <h3 class="text-[10px] font-black uppercase tracking-widest text-neutral-500">Transport</h3>
              <label class="flex items-center justify-between gap-3 cursor-pointer"
                title="Record (MIDI Capture) when the transport starts: an app played, or the external clock's Start; it stops with the transport">
                <span class="text-neutral-200">Arm Record <span class="text-neutral-500 text-[11px]">— records from the first app playing</span></span>
                <span class="flex items-center gap-2 shrink-0">
                  <input type="number" min="0" max="64" v-model.number="syncStore.appDelays['Arm Record']" placeholder="0"
                    class="w-12 bg-black border border-neutral-700 rounded px-1 py-0.5 font-mono text-center text-neutral-300 outline-none"
                    title="Beats to wait" />
                  <input type="checkbox" v-model="syncStore.syncRecordToTransport" class="w-4 h-4 accent-synth-neon" />
                </span>
              </label>
              <label class="flex items-center justify-between gap-3"
                title="A Play on SY.CORE's own clock (Rig Controls, Instrument Cockpit): count these bars first, shown as a countdown on screen. Play again, Stop or a click on the countdown cancels it. Never on an external clock's Start (Live)">
                <span class="text-neutral-200">Count-in <span class="text-neutral-500 text-[11px]">— before a Play on INT</span></span>
                <select v-model.number="syncStore.countInBars"
                  class="bg-black border border-neutral-700 rounded px-1.5 py-0.5 font-mono text-neutral-300 outline-none">
                  <option :value="0">Off</option>
                  <option :value="1">1 bar</option>
                  <option :value="2">2 bars</option>
                </select>
              </label>
            </section>

            <!-- Clock source (P1: follow an external master such as Ableton Live) -->
            <section class="flex flex-col gap-2.5 pt-4 border-t border-neutral-800">
              <h3 class="text-[10px] font-black uppercase tracking-widest text-neutral-500">Clock</h3>
              <label class="flex items-center justify-between gap-3">
                <span class="text-neutral-200">Source</span>
                <select
                  :value="clockStore.source"
                  @change="clockStore.setSource($event.target.value)"
                  class="max-w-[16rem] bg-black border border-neutral-700 rounded px-1.5 py-0.5 font-mono text-neutral-300 outline-none"
                  title="INT: SY.CORE is the master. A MIDI input: follow its clock, Start/Stop and Song Position"
                >
                  <option value="internal">Internal (INT)</option>
                  <option value="link">EXT · Live (M4L) — SY.CORE Link</option>
                  <option v-for="name in inputNames" :key="name" :value="`midi:${name}`">EXT · {{ name }}</option>
                  <option v-if="clockStore.port && !inputNames.includes(clockStore.port)" :value="clockStore.source">
                    EXT · {{ clockStore.port }} (offline)
                  </option>
                </select>
              </label>
              <p v-if="!clockStore.isExternal" class="text-[11px] text-neutral-500">SY.CORE is the master, at the footer's BPM.</p>

              <div v-if="clockStore.isExternal" class="flex flex-col gap-1.5 rounded-lg border border-neutral-800 bg-black/30 p-3">
                <p class="text-[10px] font-black uppercase tracking-widest text-neutral-500">Start with the source's Play</p>
                <label v-for="a in EXT_START_APPS" :key="a.key" class="flex items-center justify-between gap-3 cursor-pointer">
                  <span class="text-neutral-300">{{ a.label }}</span>
                  <span class="flex items-center gap-2">
                    <input type="number" min="0" max="64" v-model.number="syncStore.appDelays[a.label]" placeholder="0"
                      class="w-12 bg-black border border-neutral-700 rounded px-1 py-0.5 font-mono text-center text-neutral-300 outline-none"
                      title="Beats to wait" />
                    <input type="checkbox" v-model="syncStore[a.key]" class="w-4 h-4 accent-synth-neon" />
                  </span>
                </label>
                <p class="text-[10px] text-neutral-600">The number: beats to wait. They start on the bar line.</p>
              </div>

              <label v-if="clockStore.isExternal" class="flex items-center justify-between gap-3">
                <span class="text-neutral-200">On clock loss</span>
                <select v-model="clockStore.lossBehavior"
                  class="bg-black border border-neutral-700 rounded px-1.5 py-0.5 font-mono text-neutral-300 outline-none">
                  <option value="stop">Stop the apps</option>
                  <option value="continue">Continue on INT</option>
                </select>
              </label>
              <label v-if="clockStore.isExternal && !clockStore.isLink" class="flex items-center justify-between gap-3 cursor-pointer"
                title="Send the source's clock, Start/Stop and Song Position to the outputs with Clock / Transport on. Leave off if an output loops back into the source.">
                <span class="text-neutral-200">Forward clock to devices</span>
                <input type="checkbox" v-model="clockStore.forwardClock" class="w-4 h-4 accent-synth-neon" />
              </label>
              <!-- Control Map (P3): Live's clips drive the apps through notes on one channel of the source port -->
              <div v-if="clockStore.isExternal && !clockStore.isLink" class="flex flex-col gap-1.5">
                <label class="flex items-center justify-between gap-3 cursor-pointer"
                  title="Notes on this channel of the clock source port select slots in the apps (Live's clips as the control sheet). The port is never forwarded to devices.">
                  <span class="text-neutral-200">Control Map</span>
                  <span class="flex items-center gap-2">
                    <select v-model.number="clockStore.controlMapChannel" :disabled="!clockStore.controlMapEnabled"
                      class="bg-black border border-neutral-700 rounded px-1.5 py-0.5 font-mono text-neutral-300 outline-none disabled:opacity-40">
                      <option v-for="c in 16" :key="c" :value="c - 1">ch {{ c }}</option>
                    </select>
                    <input type="checkbox" v-model="clockStore.controlMapEnabled" class="w-4 h-4 accent-synth-neon" />
                  </span>
                </label>
                <table v-if="clockStore.controlMapEnabled" class="w-full text-[10px] font-mono text-neutral-500">
                  <tr v-for="row in controlMapRows" :key="row.notes"><td class="pr-2 text-neutral-400 whitespace-nowrap">{{ row.notes }}</td><td>{{ row.action }}</td></tr>
                </table>
                <p v-if="clockStore.controlMapEnabled && clockStore.controlMapFlood" class="text-[11px] text-red-400 leading-snug">
                  ⚠ Too many control notes: notes are looping back into {{ clockStore.port }}. In Live, set the control track's MIDI From to "No Input" and Monitor to Off.
                </p>
                <p v-if="clockStore.controlMapEnabled && clockStore.lastControlAction" class="text-[11px] font-mono text-amber-300">
                  Last: {{ clockStore.lastControlAction }}
                </p>
              </div>
              <p v-if="clockStore.isExternal && clockStore.samePortInputs > 1" class="text-[11px] text-amber-400 leading-relaxed">
                {{ clockStore.samePortInputs }} inputs are named "{{ clockStore.port }}": the clock is taken from the first one only.
              </p>
              <p v-if="clockStore.isLink" class="text-[11px] text-neutral-500 leading-relaxed">
                Play, Stop, tempo and position read from Live by the SY.CORE Link device; the apps start on the next bar line.
                Last phase error: {{ clockStore.lastPhaseErrorMs }} ms.
              </p>
              <p v-if="clockStore.isExternal && !clockStore.isLink" class="text-[11px] text-neutral-500 leading-relaxed">
                Start, Stop and Song Position from the source drive the apps above; they start on the bar line.
                In Live set MIDI Clock Type to "Song". Last phase error: {{ clockStore.lastPhaseErrorMs }} ms.
              </p>
              <p v-if="clockStore.isExternal && clockStore.diag" class="text-[11px] font-mono text-neutral-400">
                {{ clockStore.diag }} · state {{ clockStore.state }}
              </p>
              <button v-if="clockStore.isExternal && clockStore.diagHistory.length"
                @click="copyClockDiag"
                class="self-start text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border border-neutral-700 text-neutral-300 hover:text-white hover:border-neutral-500">
                {{ diagCopied ? 'Copied ✓' : `Copy diagnostics (${clockStore.diagHistory.length} s)` }}
              </button>
            </section>

            <!-- SY.CORE Link (P11): Max for Live bridge — clock source and "Live (M4L)" MIDI Flow destination -->
            <section class="flex flex-col gap-1.5 pt-4 border-t border-neutral-800">
              <label class="flex items-center justify-between gap-3 cursor-pointer"
                title="Connect to the SY.CORE Link device in Ableton Live (ws://127.0.0.1:9400): Live's transport as clock source, and a &quot;Live (M4L)&quot; destination in MIDI Flow — no virtual MIDI ports">
                <h3 class="text-[10px] font-black uppercase tracking-widest text-neutral-500">SY.CORE Link</h3>
                <input type="checkbox" v-model="linkStore.enabled" :disabled="clockStore.isLink" class="w-4 h-4 accent-synth-neon" />
              </label>
              <p class="text-[11px] font-mono" :class="linkStore.ready ? 'text-cyan-300' : 'text-neutral-500'">
                {{ linkStatus }}<span v-if="linkStore.ready && linkStore.rttMs != null"> · RTT {{ linkStore.rttMs.toFixed(1) }} ms</span>
              </p>
              <p v-if="linkStore.ready && linkStore.stats" class="text-[10px] font-mono text-neutral-500">
                last s: {{ linkStore.stats.msgs }} msgs · {{ linkStore.stats.late }} late · {{ linkStore.stats.dropped }} dropped
                <span v-if="linkStore.stats.leadMinMs != null"> · lead min {{ linkStore.stats.leadMinMs }} ms</span>
                <span v-if="linkStore.stats.reportJitterMs != null" title="How late Live's position reports reached the device (filtered out of the note times)"> · Live report jitter {{ linkStore.stats.reportJitterMs }} ms</span>
              </p>
              <p v-if="linkStore.ready" class="text-[11px] text-neutral-500 leading-relaxed">
                Cable apps to "Live (M4L)" in MIDI Flow: their notes play on the device's track, on Live's beat.
              </p>
              <p v-if="linkStore.hint" class="text-[11px] text-amber-400 leading-relaxed">{{ linkStore.hint }}</p>
              <p v-if="linkStore.lastError" class="text-[11px] text-red-400">{{ linkStore.lastError }}</p>
            </section>
          </div>

          <!-- Right: who gets the clock / Start-Stop (the transport's own rules: midiService.syncReceivers) -->
          <section class="flex flex-col gap-2 min-w-0 lg:border-l lg:border-neutral-800 lg:pl-6" data-sync-receivers>
            <div class="flex items-baseline justify-between gap-3">
              <h3 class="text-[10px] font-black uppercase tracking-widest text-neutral-500">Devices that get SY.CORE's clock</h3>
              <span class="text-[10px] font-mono text-neutral-600">{{ receiversSummary }}</span>
            </div>
            <p v-if="clockStore.isExternal && !clockStore.isLink && !clockStore.forwardClock" class="text-[11px] text-amber-400 leading-snug">
              Following {{ clockStore.sourceLabel }} with "Forward clock to devices" off: none of them gets a clock now.
            </p>
            <p v-else-if="clockStore.isExternal" class="text-[11px] text-neutral-500 leading-snug">
              Following {{ clockStore.sourceLabel }}: these get its clock, forwarded.
            </p>
            <div class="rounded-lg border border-neutral-800 overflow-hidden">
              <table class="w-full text-[12px]">
                <thead class="bg-neutral-950/80 text-[10px] uppercase tracking-widest text-neutral-500">
                  <tr>
                    <th class="text-left font-black px-3 py-1.5">Device</th>
                    <th class="font-black px-2 py-1.5 w-16" title="SYNC on its MIDI Flow card: MIDI clock">Clock</th>
                    <th class="font-black px-2 py-1.5 w-20" title="TRSP on its MIDI Flow card: MIDI Start / Stop">Start/Stop</th>
                    <th class="text-left font-black px-3 py-1.5">Note</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="!receivers.length"><td colspan="4" class="px-3 py-4 text-center text-neutral-600">No device gets the clock: turn SYNC / TRSP on in MIDI Flow.</td></tr>
                  <tr v-for="r in receivers" :key="(r.virtual ? 'v:' : '') + r.name" class="border-t border-neutral-800/70"
                      :class="r.doubled ? 'bg-red-950/30' : ''">
                    <td class="px-3 py-1.5 min-w-0">
                      <span class="block truncate" :class="r.clock || r.transport ? 'text-white' : 'text-neutral-500'">{{ r.name }}</span>
                      <span v-if="r.virtual" class="block text-[10px] text-neutral-500 truncate">virtual instrument{{ r.port ? ' → ' + r.port : ', no output port' }}</span>
                    </td>
                    <td class="px-2 py-1.5 text-center"><span class="inline-block w-2.5 h-2.5 rounded-full" :class="r.clock ? 'bg-emerald-400' : 'bg-neutral-700'" /></td>
                    <td class="px-2 py-1.5 text-center"><span class="inline-block w-2.5 h-2.5 rounded-full" :class="r.transport ? 'bg-emerald-400' : 'bg-neutral-700'" /></td>
                    <td class="px-3 py-1.5 text-[11px]">
                      <span v-if="r.doubled" class="text-red-400 font-bold">Clock twice → double tempo: turn SYNC off on one</span>
                      <span v-else-if="r.blocked" class="text-amber-400">The clock source's loopback: nothing sent back</span>
                      <span v-else-if="r.offline" class="text-neutral-500">In MIDI Flow, not online</span>
                      <span v-else-if="!r.onCanvas" class="text-neutral-500">Not in MIDI Flow (set in MIDI Devices)</span>
                      <span v-else-if="!r.clock && !r.transport" class="text-amber-300/80">In MIDI Flow, SYNC / TRSP off</span>
                      <span v-else class="text-neutral-600">In MIDI Flow</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="text-[11px] text-neutral-500 leading-relaxed">
              A device that should follow and doesn't: turn on <span class="text-white">SYNC</span> (clock) and <span class="text-white">TRSP</span> (Start / Stop) on its card in
              <button class="underline decoration-dotted text-synth-neon hover:text-white" @click="openMidiFlow">MIDI Flow</button>.
              A controller that doesn't need the clock: turn it off in MIDI Devices.
            </p>
            <p class="text-[11px] text-amber-300/80 leading-relaxed">
              A device with its own sequencer (MicroFreak, FM-1, SEQTRAK, a drum machine): with Start/Stop on, its sequence starts at every Play.
              To start it yourself from its keys, keep <span class="text-white">SYNC</span> on and turn <span class="text-white">TRSP</span> off: on tempo, started by you.
            </p>
          </section>
        </div>
      </ModalShell>
    </div>

    <!-- Clock: EXT (following a MIDI master) / INT -->
    <button
      v-if="clockStore.isExternal"
      @click="showSyncPanel = !showSyncPanel"
      class="flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] font-black tracking-widest border"
      :class="clockStore.fallbackToInternal
        ? 'text-amber-400 border-amber-500/50 bg-amber-500/10 animate-pulse'
        : clockStore.state === 'playing' || clockStore.state === 'waiting-bar'
          ? 'text-cyan-300 border-cyan-500/50 bg-cyan-500/10'
          : 'text-neutral-400 border-neutral-700'"
      :title="clockStore.fallbackToInternal
        ? `Clock lost on ${clockStore.sourceLabel}: continuing on the internal clock`
        : `Following the clock on ${clockStore.sourceLabel}`"
    >
      <AlertTriangle v-if="clockStore.fallbackToInternal" class="w-3 h-3" />
      <span>{{ clockStore.mode }}</span>
      <span v-if="clockStore.bpm > 0" class="font-mono tabular-nums">{{ clockStore.bpm.toFixed(1) }}</span>
      <span class="font-mono tabular-nums text-neutral-400">{{ clockStore.position }}</span>
      <span v-if="clockStore.audioOverloaded && (clockStore.state === 'playing' || clockStore.fallbackToInternal)"
        class="ml-1 px-1 rounded bg-amber-500/20 text-amber-400"
        :title="`Audio overloaded: the audio clock runs at ${clockStore.audioClockPct}% of real time, so the apps can't keep Live's time. Close heavy panels (e.g. FM-1 Emulator).`">
        AUDIO
      </span>
    </button>

    <!-- Position -->
    <span class="text-[10px] font-mono text-neutral-400 tabular-nums w-16 text-center">
      {{ position }}
    </span>

    <!-- BPM -->
    <div class="flex items-center gap-1">
      <span class="text-[8px] text-neutral-600">BPM</span>
      <input
        type="number" min="20" max="300"
        :value="arpStore.arpBpm"
        @change="handleBpmChange"
        class="w-14 bg-black border border-neutral-800 rounded px-1 py-0.5 text-center text-synth-neon text-[12px] focus:outline-none focus:border-synth-neon transition-colors"
      />
    </div>

    
  </div>
</template>