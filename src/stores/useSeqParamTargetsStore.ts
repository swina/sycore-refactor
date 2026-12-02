// Sequencer P1–P8 → targets (lib/seq-param-targets.ts): a table per lane — device of MIDI Flow, its MIDI
// channel, the CC of each parameter. Per user, for every bank. Replaces the old P1 / P2 → MIDI Flow device
// routes (SYCORE_SEQ_DEVICE_PARAMS), moved into the Main lane's table once (migrateLegacy).
import { defineStore } from 'pinia'
import { computed, reactive, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import { useMidiStore } from '@/stores/useMidiStore'
import { deviceCcTable, type DeviceParamRoutes } from '@/lib/seq-device-params'
import {
  normalizeTables, rowsFromDeviceRoutes, tableActive, emptyCcs,
  type ParamLane, type ParamTargetTables,
} from '@/lib/seq-param-targets'

const LS_KEY = 'SYCORE_SEQ_PARAM_TARGETS'
const LEGACY_KEY = 'SYCORE_SEQ_DEVICE_PARAMS'

export const useSeqParamTargetsStore = defineStore('seqParamTargets', () => {
  const midiStore = useMidiStore()
  const tables = reactive<ParamTargetTables>((() => {
    try { return normalizeTables(JSON.parse(localStorage.getItem(userKey(LS_KEY)) || '{}')) } catch { return normalizeTables({}) }
  })())
  watch(tables, v => { try { localStorage.setItem(userKey(LS_KEY), JSON.stringify(v)) } catch {} }, { deep: true })

  /** The devices of MIDI Flow a row can pick: the registered ones with an output. */
  const devices = computed<string[]>(() =>
    Object.values<any>(midiStore.routingConfig?.registrations ?? {})
      .filter(r => r?.outEnabled && r?.name)
      .map(r => r.name as string)
      .sort((a, b) => a.localeCompare(b)))
  const tableOf = (device: string) => deviceCcTable(device, midiStore.virtualInstruments, midiStore.routingConfig?.registrations as any)

  const active = (lane: ParamLane) => tableActive(tables[lane])
  function addRow(lane: ParamLane, device = '', ch = 1) {
    tables[lane].push({ device, ch, ccs: emptyCcs() })
  }
  function removeRow(lane: ParamLane, i: number) { tables[lane].splice(i, 1) }

  /** The old P1 / P2 device routes → the Main table (once; only when it is still empty). */
  function migrateLegacy(o: { cabled: string[]; p1: number | null; p2: number | null; chOf: (device: string) => number }) {
    let legacy: DeviceParamRoutes | null = null
    try { legacy = JSON.parse(localStorage.getItem(userKey(LEGACY_KEY)) || 'null') } catch { legacy = null }
    if (!legacy || typeof legacy !== 'object') return
    const withRoute = Object.entries(legacy).filter(([, r]) => (r?.p1 ?? null) !== null || (r?.p2 ?? null) !== null).map(([d]) => d)
    if (withRoute.length && !tables.main.length) {
      tables.main.push(...rowsFromDeviceRoutes([...o.cabled, ...withRoute], legacy, o.p1, o.p2, o.chOf))
    }
    try { localStorage.removeItem(userKey(LEGACY_KEY)) } catch {}
  }

  return { tables, devices, tableOf, active, addRow, removeRow, migrateLegacy }
})
