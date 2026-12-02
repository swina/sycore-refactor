<script setup>
// Sequencer P1–P8 → targets (useSeqParamTargetsStore, lib/seq-param-targets.ts): per lane (Seq, Bass, Arp;
// every bank) a row per device of MIDI Flow — its MIDI channel and the CC each parameter moves on it
// (0 = not sent: the steps still have it, Generate makes it). A lane with rows: the table decides where
// its parameters go; with none, P1 / P2 go out as before (the bank's CC, the lane's channel, every cable).
import ModalShell from '@/components/ui/ModalShell.vue'
import { useSeqParamTargetsStore } from '@/stores/useSeqParamTargetsStore'
import { PARAM_LANES, PARAM_NUMBERS } from '@/lib/seq-param-targets'

const props = defineProps({ lane: { type: String, default: 'main' } })
const emit = defineEmits(['close'])
const store = useSeqParamTargetsStore()

const LANE_LABEL = { main: 'Sequencer', bass: 'Bass', arp: 'Arp' }
// the lane the modal was opened from first
const lanes = [props.lane, ...PARAM_LANES.filter(l => l !== props.lane)]
const CHANNELS = Array.from({ length: 16 }, (_, i) => i + 1)

/** The device's CC names (its CC table, or its model's), for the hint under a CC. */
const ccName = (device, cc) => (cc >= 1 ? store.tableOf(device).find(r => r.cc === cc)?.name ?? '' : '')
/** The devices a row can pick: every one of MIDI Flow, its own kept even if no longer registered. */
const deviceOpts = row => (row.device && !store.devices.includes(row.device) ? [row.device, ...store.devices] : store.devices)
function setCc(row, i, v) {
  const n = Math.round(Number(v))
  row.ccs[i] = Number.isFinite(n) ? Math.max(0, Math.min(127, n)) : 0
}
const sel = 'bg-neutral-950 border border-neutral-800 text-sky-300 rounded px-1 py-1 text-xs font-mono outline-none cursor-pointer [color-scheme:dark]'
const num = 'w-11 bg-neutral-950 border border-neutral-800 rounded px-1 py-1 text-xs font-mono text-center outline-none focus:border-synth-amber [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none'
</script>

<template>
  <ModalShell title="P1–P8 → Targets" size="lg" z-class="z-[1100]" @close="emit('close')">
    <div class="p-4 flex flex-col gap-4 text-xs overflow-y-auto">
      <p class="text-neutral-400">
        Per lane, for every bank: a row per device of MIDI Flow, on its MIDI channel — the CC each parameter moves on it.
        <span class="text-neutral-300">0</span> = not sent (the steps still have the parameter: Generate makes it).
        A lane with rows sends only what the table says; with none, P1 / P2 go out as before (the bank's CC, the lane's CH, its cables).
      </p>

      <section v-for="l in lanes" :key="l" class="flex flex-col gap-1.5 border-t border-neutral-800 pt-3">
        <div class="flex items-center gap-2">
          <span class="font-bold font-mono uppercase" :class="l === lane ? 'text-synth-amber' : 'text-neutral-300'">{{ LANE_LABEL[l] }}</span>
          <span class="text-[10px] font-mono" :class="store.active(l) ? 'text-emerald-400' : 'text-neutral-600'">
            {{ store.active(l) ? `${store.tables[l].filter(r => r.device).length} target(s)` : 'no targets: P1 / P2 as before' }}
          </span>
          <button type="button" class="ml-auto px-2 py-1 rounded border border-sky-500/50 text-sky-300 font-mono hover:bg-sky-500/10 disabled:opacity-40"
                  :disabled="!store.devices.length" @click="store.addRow(l)">+ Target</button>
        </div>
        <table v-if="store.tables[l].length" class="w-full border-separate border-spacing-y-1">
          <thead>
            <tr class="text-[10px] font-mono uppercase text-neutral-500 text-left">
              <th class="font-normal px-1">Target</th>
              <th class="font-normal px-1 w-12">CH</th>
              <th v-for="k in PARAM_NUMBERS" :key="k" class="font-normal px-0.5 text-center w-11">P{{ k }}</th>
              <th class="w-5" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in store.tables[l]" :key="i" class="align-top">
              <td class="px-1">
                <select :value="row.device" :class="[sel, 'w-full max-w-[150px]']" @change="row.device = $event.target.value">
                  <option value="" class="bg-neutral-950 text-neutral-500">— device —</option>
                  <option v-for="d in deviceOpts(row)" :key="d" :value="d" class="bg-neutral-950 text-sky-300">{{ d }}</option>
                </select>
              </td>
              <td class="px-1">
                <select :value="row.ch" :class="sel" @change="row.ch = Number($event.target.value)">
                  <option v-for="c in CHANNELS" :key="c" :value="c" class="bg-neutral-950">{{ c }}</option>
                </select>
              </td>
              <td v-for="(cc, ci) in row.ccs" :key="ci" class="px-0.5 text-center">
                <input :value="cc" type="number" min="0" max="127" :class="[num, cc ? 'text-synth-amber' : 'text-neutral-600']"
                       :title="cc ? `P${ci + 1} → CC ${cc}${ccName(row.device, cc) ? ` · ${ccName(row.device, cc)}` : ''} on CH ${row.ch}` : `P${ci + 1}: not sent to this device`"
                       @change="setCc(row, ci, $event.target.value)" />
                <span class="block text-[8px] text-neutral-500 truncate w-11 mx-auto" :title="ccName(row.device, cc)">{{ ccName(row.device, cc) }}</span>
              </td>
              <td class="px-1">
                <button type="button" class="text-neutral-500 hover:text-red-400 py-1" title="Remove this target" @click="store.removeRow(l, i)">✕</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <p v-if="!store.devices.length" class="text-neutral-600">No devices with an output in MIDI Flow.</p>
    </div>
  </ModalShell>
</template>
