<script setup>
// MIDI Diagnostics: a test of the user's real MIDI ports (lib/midi-diagnostics), to tell a MIDI-system
// problem (a device stuck, a doubled clock, an echo loop, a note left on) from an SY.CORE one —
// and a JSON report to export and send for analysis.
import { ref, computed } from 'vue'
import { Stethoscope, Play, Download, Loader2 } from 'lucide-vue-next'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import MacOsButtons from '@/components/ui/MacOsButtons.vue'
import { useMidiStore } from '@/stores/useMidiStore'
import { midiService } from '@/core/midi/midi-service'
import { runMidiDiagnostics, outTracker } from '@/lib/midi-diagnostics'

const emit = defineEmits(['close'])
const midiStore = useMidiStore()

const { panelStyle, onDragStart, isMinimized, toggleMinimize, bringToFront, maximize } = useDraggableResizable({
  storageKey: 'SYCORE_POS_MIDI_DIAGNOSTICS',
  minimizeLabel: 'MIDI Diagnostics',
  initialWidth: 560,
  initialHeight: 640,
  minWidth: 420,
  minHeight: 360,
  zIndex: 160,
  panelId: 'midi-diagnostics',
})

// outputs left out of the tests that send (Identity Request, probe note) — remembered
const LS_SKIP = 'SYCORE_MIDI_DIAG_SKIP'
const skip = ref(new Set(JSON.parse(localStorage.getItem(LS_SKIP) || '[]')))
const outputNames = ref(midiService.getOutputs().map(o => o.name))
function toggleSkip(name) {
  const s = new Set(skip.value)
  s.has(name) ? s.delete(name) : s.add(name)
  skip.value = s
  localStorage.setItem(LS_SKIP, JSON.stringify([...s]))
}
const showPorts = ref(false)

const running = ref(false)
const step = ref('')
const report = ref(null)
const error = ref('')
const STEPS = { ports: 'Ports', clock: 'Listening (5 s) — press a pad or key on each controller now', identity: 'Asking each device who it is', echo: 'Sending a silent probe note', notes: 'Notes left on' }

function buildIO() {
  return {
    outputs: () => midiService.getOutputs().map(o => ({ name: o.name, state: o.state, connection: o.connection, send: d => o.send(d) })),
    inputs: () => midiService.getInputs().map(i => ({ name: i.name, state: i.state, connection: i.connection })),
    listen: cb => {
      const ins = midiService.getInputs()
      const fns = ins.map(i => { const f = e => e.data && cb(i.name, e.data); i.addEventListener('midimessage', f); return [i, f] })
      return () => fns.forEach(([i, f]) => i.removeEventListener('midimessage', f))
    },
    sleep: ms => new Promise(r => setTimeout(r, ms)),
    sysex: () => midiService.isSysExEnabled(),
    transport: () => ({ bpm: midiService.transport.bpm, running: midiService.isClockRunning, sendClock: !!midiStore.sendClock }),
    incomingBpm: () => midiService.getIncomingBpm(),
    outClockCounts: () => outTracker.clockCounts(),
    sounding: () => outTracker.sounding(),
    now: () => performance.now(),
    loopbacks: () => midiService.getLoopbackInputNames(),
  }
}

async function run() {
  if (running.value) return
  running.value = true
  error.value = ''
  try {
    // the device test needs SysEx: the browser asks once
    if (!midiService.isSysExEnabled()) await midiService.enableSysEx()
    outputNames.value = midiService.getOutputs().map(o => o.name)
    const r = await runMidiDiagnostics(buildIO(), { skip: [...skip.value] }, s => { step.value = STEPS[s] ?? s })
    // what the report needs to be read without the user's screen: their MIDI setup, the last messages
    const regs = midiStore.routingConfig?.registrations ?? {}
    r.extra = {
      userAgent: navigator.userAgent,
      registrations: Object.fromEntries(Object.entries(regs).map(([n, c]) => [n, {
        inEnabled: c.inEnabled, outEnabled: c.outEnabled, inChannel: c.inChannel, outChannel: c.outChannel, outChannels: c.outChannels,
        clock: c.clock, transport: c.transport, midiThru: c.midiThru, receiveSyncIn: c.receiveSyncIn,
        latchEnabled: c.latchEnabled, smartLatch: c.smartLatch,
      }])),
      cables: midiStore.outputRouteFilters,
      monitor: midiService.getMonitorBuffer().slice(-300).map(e => ({ t: e.timestamp, dir: e.direction, dev: e.device, data: e.data })),
    }
    report.value = r
  } catch (e) {
    error.value = e?.message ?? String(e)
  } finally {
    running.value = false
    step.value = ''
  }
}

function exportReport() {
  if (!report.value) return
  const blob = new Blob([JSON.stringify(report.value, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  const d = new Date(report.value.at)
  const pad = n => String(n).padStart(2, '0')
  a.download = `sycore-midi-diagnostics-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const STATE_CLASS = { ok: 'bg-emerald-400', warn: 'bg-amber-400', bad: 'bg-rose-500', info: 'bg-sky-400' }
const fmt = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d))
const r = computed(() => report.value)
</script>

<template>
  <div class="bg-neutral-950 border border-white/10 rounded-xl shadow-2xl flex flex-col overflow-hidden relative" :style="panelStyle" v-show="!isMinimized" @mousedown.capture="bringToFront" data-midi-diagnostics>
    <div class="flex items-center justify-between gap-3 px-4 py-2 bg-gradient-to-b from-white/5 to-transparent shrink-0 cursor-grab active:cursor-grabbing select-none" @mousedown="onDragStart">
      <div class="flex items-center gap-3">
        <div class="p-1.5 bg-sky-500/20 rounded-lg border border-sky-500/20">
          <Stethoscope class="w-4 h-4 text-sky-400" />
        </div>
        <h2 class="text-sm font-black text-white tracking-[0.1em] uppercase">MIDI Diagnostics</h2>
      </div>
      <div class="flex items-center gap-2" @mousedown.stop>
        <MacOsButtons @close="emit('close')" @minimize="toggleMinimize" @maximize="maximize" />
      </div>
    </div>

    <div class="flex-1 overflow-y-auto px-4 pb-4 space-y-4 text-xs">
      <p class="text-neutral-400 leading-relaxed">
        Tests your MIDI ports: the <b class="text-neutral-200">clock</b> in and out (a doubled tempo), whether each <b class="text-neutral-200">device answers</b>
        (one stuck), which <b class="text-neutral-200">controllers send</b> when touched (press a pad or key on each during the first 5 s), whether what is sent <b class="text-neutral-200">comes back</b> (a loop), and the <b class="text-neutral-200">notes left on</b>.
        Run it while the problem is there — with the transport playing if it is about tempo — then <b class="text-neutral-200">Export</b> the report.
      </p>
      <p class="text-[10px] text-neutral-500">It sends each output a SysEx Identity Request and a silent note (CH 16, note 0, velocity 1). Leave a port out below if it shouldn't get them.</p>

      <div class="flex items-center gap-2">
        <button data-midi-diag-run :disabled="running" @click="run"
                class="flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold uppercase text-[11px]">
          <Loader2 v-if="running" class="w-3.5 h-3.5 animate-spin" /><Play v-else class="w-3.5 h-3.5" /> {{ running ? 'Running…' : 'Run test' }}
        </button>
        <button data-midi-diag-export :disabled="!report || running" @click="exportReport"
                class="flex items-center gap-1.5 px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 font-bold uppercase text-[11px]">
          <Download class="w-3.5 h-3.5" /> Export JSON
        </button>
        <span v-if="step" class="text-neutral-400">{{ step }}…</span>
        <button class="ml-auto text-[10px] text-neutral-500 hover:text-neutral-300 underline" @click="showPorts = !showPorts">Outputs tested ({{ outputNames.length - outputNames.filter(n => skip.has(n)).length }}/{{ outputNames.length }})</button>
      </div>
      <div v-if="showPorts" class="grid grid-cols-2 gap-1 p-2 rounded-lg bg-white/[0.03] border border-white/5">
        <label v-for="n in outputNames" :key="n" class="flex items-center gap-1.5 text-neutral-300 truncate" :title="n">
          <input type="checkbox" :checked="!skip.has(n)" @change="toggleSkip(n)" /> {{ n }}
        </label>
      </div>
      <p v-if="error" class="text-rose-400">{{ error }}</p>

      <template v-if="r">
        <section class="space-y-1.5" data-midi-diag-checks>
          <div v-for="c in r.checks" :key="c.id" class="flex items-start gap-2.5 p-2 rounded-lg bg-white/[0.03] border border-white/5">
            <span class="mt-1 w-2 h-2 rounded-full shrink-0" :class="STATE_CLASS[c.state]" />
            <div class="flex-1 min-w-0">
              <div class="text-neutral-200 font-semibold">{{ c.label }}</div>
              <div class="text-[11px] text-neutral-400 break-words">{{ c.detail }}</div>
            </div>
          </div>
        </section>

        <section>
          <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-1">Clock ({{ r.clock.secs }} s)</h3>
          <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 font-mono">
            <dt class="text-neutral-500">SY.CORE</dt><dd class="text-right text-white">{{ fmt(r.clock.transport.bpm) }} BPM · clock out {{ r.clock.transport.running ? 'running' : 'off' }} · Send Clock {{ r.clock.transport.sendClock ? 'on' : 'off' }}</dd>
            <template v-if="r.clock.incomingBpm > 0"><dt class="text-neutral-500">Clock source</dt><dd class="text-right text-white">{{ fmt(r.clock.incomingBpm) }} BPM</dd></template>
            <template v-for="c in r.clock.inputs" :key="'i' + c.name"><dt class="text-neutral-400 truncate">in ← {{ c.name }}</dt><dd class="text-right" :class="c.verdict === 'double' ? 'text-rose-400' : c.verdict === 'off' ? 'text-amber-400' : 'text-neutral-300'">{{ fmt(c.bpm) }} BPM</dd></template>
            <template v-for="c in r.clock.outputs" :key="'o' + c.name"><dt class="text-neutral-400 truncate">out → {{ c.name }}</dt><dd class="text-right" :class="c.verdict === 'double' ? 'text-rose-400' : c.verdict === 'off' ? 'text-amber-400' : 'text-neutral-300'">{{ fmt(c.bpm) }} BPM</dd></template>
          </dl>
        </section>

        <section>
          <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-1">Devices</h3>
          <div class="font-mono space-y-0.5">
            <div v-for="o in r.identity.outputs" :key="o.name" class="flex justify-between gap-3">
              <span class="text-neutral-400 truncate" :title="o.input ? `input: ${o.input}` : 'no input with its name'">{{ o.name }}</span>
              <span v-if="o.reply" class="text-emerald-300 shrink-0">{{ o.reply.manufacturer }} · {{ o.reply.ms }} ms</span>
              <span v-else class="text-neutral-600 shrink-0">{{ skip.has(o.name) ? 'left out' : r.identity.sysex ? 'no answer' : '—' }}</span>
            </div>
          </div>
        </section>

        <section v-if="r.echo.outputs.some(o => o.cameBackOn.length)">
          <h3 class="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-1">Echo</h3>
          <div class="font-mono space-y-0.5">
            <div v-for="o in r.echo.outputs.filter(o => o.cameBackOn.length)" :key="o.name" :class="o.loopback ? 'text-neutral-500' : 'text-amber-300'">
              {{ o.name }} → {{ o.cameBackOn.join(', ') }}<span v-if="o.loopback"> (loopback port, expected)</span>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
