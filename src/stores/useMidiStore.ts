import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { midiService, MidiSource, type BroadcastOptions } from '@/core/midi/midi-service'
import { deviceRegistry } from '@/core/midi/DeviceRegistry'
import { FIELD_TO_CC } from '@/constants/s1-config'
import { useAuthStore } from './useAuthStore'
import { userKey } from '@/lib/userKey'
import { useMappingStore } from './useMappingStore'
import { useArpStore } from './useArpStore'
import { useAudioMixerStore } from './useAudioMixerStore'
import { useMidiFlowConfigsStore } from './useMidiFlowConfigsStore'
import { useDeviceImages } from '@/composables/useDeviceImages'
import {
  loadConfigPresets as fetchConfigPresets,
  persistConfigPresets,
  createConfigPreset,
  AUTOSAVE_CONFIG_ID,
  type MidiConfigSnapshot,
  type SmartLatchConfig,
} from '@/lib/midi-config-presets'
import type { DeviceRegistration, RoutingConfig, SplitConfig, VirtualRegistration, VirtualCcMapping, MidiSource as MidiSourceType, InputRouteEntry, InputRouteFilter } from '@/types/midi'
import { cableOutChannels } from '@/types/midi'

// ---------------------------------------------------------------------------
// LocalStorage keys
// ---------------------------------------------------------------------------

const LS_CHANNEL = 'midiChannel'
const LS_ACTIVE_CONFIG_PRESET = 'SYCORE_ACTIVE_CONFIG_PRESET'
const LS_IN_CHANNEL = 'midiInputChannel'
const LS_SEND_CLOCK = 'midiSendClock'
const LS_SYNC_TRANSPORT = 'midiSyncTransport'
const LS_SYNC_SEQUENCER_TRANSPORT = 'midiSyncSequencerTransport'
const LS_SYNC_CHORDPROG_TRANSPORT = 'midiSyncChordProgTransport'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function defaultSplit(): SplitConfig {
  return {
    enabled: false,
    splitNote: 60,
    lowDevice: '',
    highDevice: '',
    lowTranspose: 0,
    highTranspose: 0,
  }
}

function defaultRegistration(name = ''): DeviceRegistration {
  return {
    name,
    inEnabled: true,
    inChannel: -1,
    outEnabled: true,
    outChannel: -1,
    outChannels: [],
    clock: true,
    transport: true,
    notes: true,
    cc: true,
    pc: true,
    isMulti: false,
    smartLatch: false,
    midiThru: true,
    velocityMin: 0,
    velocityMax: 127,
    velocityMap: 'linear',
    receiveSyncIn: false,
  }
}

function defaultRoutingConfig(): RoutingConfig {
  return {
    registrations: {},
    globalThruEnabled: true,
    thruFilters: { notes: true, cc: true },
    blockIncomingClockThru: true,
  }
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useMidiStore = defineStore('midi', () => {
  const authStore = useAuthStore()
  const uid = computed(() => authStore.user?.uid)

  // ── State ────────────────────────────────────────────────────────────────
  const midiReady = ref(false)
  const outputs = ref<MIDIOutput[]>([])
  const inputs = ref<MIDIInput[]>([])
  const incomingBpm = ref(0)
  const sysexEnabled = ref(midiService.isSysExEnabled())
  const midiChannel = ref(parseInt(localStorage.getItem(userKey(LS_CHANNEL)) || '1'))
  const midiInputChannel = ref(parseInt(localStorage.getItem(userKey(LS_IN_CHANNEL)) || '-1'))
  const sendClock = ref(localStorage.getItem(userKey(LS_SEND_CLOCK)) === 'true')
  const syncMidiTransport = ref(localStorage.getItem(userKey(LS_SYNC_TRANSPORT)) === 'true')
  const syncSequencerTransport = ref(localStorage.getItem(userKey(LS_SYNC_SEQUENCER_TRANSPORT)) === 'true')
  const syncChordProgTransport = ref(localStorage.getItem(userKey(LS_SYNC_CHORDPROG_TRANSPORT)) === 'true')
  const isTransportPlaying = ref(false)
  const currentBpm = ref(120)

  // Smart Latch State
  const isSmartLatchActive = ref(localStorage.getItem(userKey('SYCORE_SMARTLATCH_ACTIVE')) === 'true')
  const smartLatchMaxNotes = ref(parseInt(localStorage.getItem(userKey('SYCORE_SMARTLATCH_MAX')) || '4'))
  const smartLatchReplaceMode = ref(localStorage.getItem(userKey('SYCORE_SMARTLATCH_REPLACE')) !== 'false')
  const smartLatchFadeTime = ref(parseInt(localStorage.getItem(userKey('SYCORE_SMARTLATCH_FADE')) || '0'))

  // Keyboard Split Config
  let initialSplit = defaultSplit()
  try {
    const raw = localStorage.getItem(userKey('SYCORE_KEYBOARD_SPLIT'))
    if (raw) initialSplit = { ...defaultSplit(), ...JSON.parse(raw) }
  } catch {}
  const splitConfig = ref<SplitConfig>(initialSplit)

  watch(splitConfig, (val) => {
    localStorage.setItem(userKey('SYCORE_KEYBOARD_SPLIT'), JSON.stringify(val))
    midiService.setSplitConfig(val.enabled ? val : null)
  }, { deep: true, immediate: true })

  function setSplitConfig(patch: Partial<SplitConfig>) {
    splitConfig.value = { ...splitConfig.value, ...patch }
  }

  // Advanced Routing Config
  let initialConfig: RoutingConfig = defaultRoutingConfig()
  try {
    const saved = localStorage.getItem(userKey('SYCORE_ADVANCED_MIDI_ROUTING'))
    if (saved) initialConfig = JSON.parse(saved)
  } catch {
    console.error('[MIDI Store] Failed to parse routing config')
  }
  const routingConfig = ref<RoutingConfig>(initialConfig)

  // Source-based Routing Matrix
  const broadcastMode = ref(midiService.getBroadcastMode())
  const initialMatrix: Record<string, string[]> = {
    [MidiSource.SEQUENCER]: midiService.getRouting(MidiSource.SEQUENCER),
    [MidiSource.KEYBOARD]: midiService.getRouting(MidiSource.KEYBOARD),
    [MidiSource.ARP]: midiService.getRouting(MidiSource.ARP),
    [MidiSource.UI]: midiService.getRouting(MidiSource.UI),
    [MidiSource.TRANSPORT]: midiService.getRouting(MidiSource.TRANSPORT),
  }
  try {
    const rawMatrix = localStorage.getItem(userKey('S1_MIDI_ROUTING'))
    if (rawMatrix) {
      const data = JSON.parse(rawMatrix)
      Object.keys(data).forEach(key => {
        initialMatrix[key] = midiService.getRouting(key)
      })
    }
  } catch {}
  const routingMatrix = ref<Record<string, string[]>>(initialMatrix)

  // Device → App input routing (MIDI FLOW's "MIDI IN to apps" feature).
  // Keyed by input device name — the inverse direction of routingMatrix.
  let initialInputRouting: Record<string, InputRouteEntry[]> = {}
  try {
    const rawInputRouting = localStorage.getItem(userKey('SYCORE_INPUT_ROUTING'))
    if (rawInputRouting) initialInputRouting = JSON.parse(rawInputRouting)
  } catch {}
  const inputRouting = ref<Record<string, InputRouteEntry[]>>(initialInputRouting)

  // Note-range filters for device→device Thru cables (MIDI FLOW's "MIDI
  // Controller → Instrument" connections, real or virtual) — kept separate
  // from inputRouting so it can never affect apps' own fail-open input
  // gating. Keyed by `${sourceDeviceName}→${destDeviceName}`.
  let initialOutputRouteFilters: Record<string, InputRouteFilter> = {}
  try {
    const rawOutputFilters = localStorage.getItem(userKey('SYCORE_OUTPUT_ROUTE_FILTERS'))
    if (rawOutputFilters) initialOutputRouteFilters = JSON.parse(rawOutputFilters)
  } catch {}
  const outputRouteFilters = ref<Record<string, InputRouteFilter>>(initialOutputRouteFilters)

  // ── Virtual Instruments ──────────────────────────────────────────────────
  const VIRTUAL_INSTRUMENTS_KEY = 'S1_VIRTUAL_INSTRUMENTS'

  function loadVirtualInstruments(): VirtualRegistration[] {
    try {
      const raw = localStorage.getItem(userKey(VIRTUAL_INSTRUMENTS_KEY))
      return raw ? JSON.parse(raw) : []
    } catch { return [] }
  }

  function persistVirtualInstruments() {
    try {
      localStorage.setItem(userKey(VIRTUAL_INSTRUMENTS_KEY), JSON.stringify(virtualInstruments.value))
    } catch {}
  }

  const virtualInstruments = ref<VirtualRegistration[]>(loadVirtualInstruments())

  function addVirtualInstrument(name: string, midiOutputPort?: string) {
    if (!name || virtualInstruments.value.some(v => v.name === name)) return
    virtualInstruments.value.push({
      name,
      channel: 0,
      bankMsb: 0,
      bankLsb: 0,
      program: 0,
      midiOutputPort: midiOutputPort ?? '',
    })
    persistVirtualInstruments()
    // Register with the MIDI service — forward data to the real MIDI output port
    midiService.registerVirtualOutput(name, (data, at) => {
      const v = virtualInstruments.value.find(x => x.name === name)
      if (v && v.midiOutputPort) {
        midiService.sendRawToDeviceByName(v.midiOutputPort, data, at)
      }
    }, midiOutputPort)
    // Add a registration in the routing config so it behaves like a real device
    if (!routingConfig.value.registrations[name]) {
      addRegistration(name)
    }
    refreshDevices()
  }

  // Virtual outputs owned by an open panel (FM-1 Emulator): unlike virtual
  // instruments they aren't persisted and have no real port — they exist,
  // and are routable in MIDI Flow, only while the panel that plays them is
  // mounted. The registration (routing flags) is kept across reopenings.
  // panelOutputPanels: output name → id of the panel that owns it (DECK opens it).
  const panelOutputs = ref<string[]>([])
  const panelOutputPanels = ref<Record<string, string>>({})

  /** Panel outputs that are bridges, not instruments ("Live (M4L)": SY.CORE Link): left out of the
   *  Program Change list and the DECK's instruments. */
  const bridgeOutputs = ref<string[]>([])
  const isBridgeOutput = (name: string) => bridgeOutputs.value.includes(name)
  function registerPanelOutput(name: string, sendFn: (data: number[], at?: number, beat?: number) => void, panelId?: string, opts?: { timestamped?: boolean | (() => boolean); bridge?: boolean }) {
    if (opts?.bridge && !bridgeOutputs.value.includes(name)) bridgeOutputs.value.push(name)
    if (!routingConfig.value.registrations[name]) {
      addRegistration(name)
      // an instrument, not a controller: never treated as an input
      updateRegistration(name, 'inEnabled', false)
    }
    midiService.registerVirtualOutput(name, sendFn, undefined, opts && { timestamped: opts.timestamped })
    if (!panelOutputs.value.includes(name)) panelOutputs.value.push(name)
    if (panelId) panelOutputPanels.value = { ...panelOutputPanels.value, [name]: panelId }
  }

  // Can a message to this output go out right now? A real port, an online
  // virtual instrument, or a panel output whose panel is open (FM-1 Emulator).
  function isOutputOnline(name: string): boolean {
    return outputs.value.some(o => o.name === name)
      || virtualInstruments.value.some(v => v.name === name && v.online !== false)
      || panelOutputs.value.includes(name)
  }

  function unregisterPanelOutput(name: string) {
    midiService.unregisterVirtualOutput(name)
    panelOutputs.value = panelOutputs.value.filter(n => n !== name)
  }

  function removeVirtualInstrument(name: string) {
    virtualInstruments.value = virtualInstruments.value.filter(v => v.name !== name)
    persistVirtualInstruments()
    midiService.unregisterVirtualOutput(name)
    removeRegistration(name)
    refreshDevices()
  }

  function updateVirtualInstrument(name: string, data: Partial<VirtualRegistration>) {
    const idx = virtualInstruments.value.findIndex(v => v.name === name)
    if (idx < 0) return
    virtualInstruments.value[idx] = { ...virtualInstruments.value[idx], ...data }
    persistVirtualInstruments()
  }

  // Named CC table for a virtual instrument — surfaced as assignable entries
  // in the MIDI Controller Designer's action picker (see app-midi-actions.ts's
  // vi_cc: dynamic action ids).
  function setVirtualInstrumentCcTable(name: string, table: VirtualCcMapping[]) {
    updateVirtualInstrument(name, { ccTable: table })
  }

  // Rebind a virtual instrument's underlying real MIDI output port — the
  // physical hop a virtual instrument name can't have on its own, since it
  // isn't a real WebMIDI port. Re-registers the virtual output handler so
  // the new port takes effect immediately. Shared by MidiDevices.vue's
  // dropdown and the equivalent control on the node's MIDI Flow canvas card.
  function setVirtualInstrumentPort(name: string, port: string) {
    updateVirtualInstrument(name, { midiOutputPort: port })
    midiService.unregisterVirtualOutput(name)
    midiService.registerVirtualOutput(name, (data: number[]) => {
      if (port) midiService.sendRawToDeviceByName(port, data)
    }, port)
  }

  // Renames a virtual instrument everywhere its name is used as a key:
  // its own registration (routing/PC/patch data — routingConfig's deep
  // watcher persists + syncs midiService automatically), routingMatrix,
  // device→app input routing, device→device Thru filters, the keyboard
  // split config, the virtual MIDI output registered with midiService,
  // mixer faders/mutes/solo/channel-slots, and its uploaded device image.
  // Returns false (no-op) if the name is empty, unchanged, or already taken
  // by another virtual instrument, registration, or real hardware device.
  //
  // Deliberately NOT migrated: MIDI Controller Designer's saved
  // `vi_cc:<name>:...` CC action bindings, and named MIDI Flow canvas
  // snapshots (useMidiFlowConfigsStore.configs). Both are explicit,
  // point-in-time saves — same as what already happens if a real hardware
  // device is renamed or swapped, the user re-picks it there if it doesn't
  // match afterward. The *live* canvas (liveNodes) is migrated below, since
  // that's active state, not a saved snapshot.
  function renameVirtualInstrument(oldName: string, rawNewName: string): boolean {
    const newName = rawNewName.trim()
    if (!newName || newName === oldName) return false
    const nameTaken =
      virtualInstruments.value.some(v => v.name === newName) ||
      !!routingConfig.value.registrations[newName] ||
      !!deviceRegistry.get(newName)
    if (nameTaken) return false

    const vi = virtualInstruments.value.find(v => v.name === oldName)
    if (!vi) return false
    const midiOutputPort = vi.midiOutputPort
    vi.name = newName
    persistVirtualInstruments()

    const reg = routingConfig.value.registrations[oldName]
    if (reg) {
      const nextRegs = { ...routingConfig.value.registrations }
      delete nextRegs[oldName]
      nextRegs[newName] = { ...reg, name: newName }
      routingConfig.value.registrations = nextRegs
    }

    Object.keys(routingMatrix.value).forEach(source => {
      if (routingMatrix.value[source]?.includes(oldName)) {
        setRouting(source, routingMatrix.value[source].map(n => n === oldName ? newName : n))
      }
    })

    if (oldName in inputRouting.value) {
      const nextInput = { ...inputRouting.value }
      nextInput[newName] = nextInput[oldName]
      delete nextInput[oldName]
      inputRouting.value = nextInput
    }

    const filterKeys = Object.keys(outputRouteFilters.value)
    if (filterKeys.some(k => k.startsWith(`${oldName}→`) || k.endsWith(`→${oldName}`))) {
      const nextFilters: Record<string, InputRouteFilter> = {}
      filterKeys.forEach(key => {
        const [src, dst] = key.split('→')
        const newKey = `${src === oldName ? newName : src}→${dst === oldName ? newName : dst}`
        nextFilters[newKey] = outputRouteFilters.value[key]
      })
      setOutputRouteFilters(nextFilters)
    }

    if (splitConfig.value.lowDevice === oldName)  setSplitConfig({ lowDevice: newName })
    if (splitConfig.value.highDevice === oldName) setSplitConfig({ highDevice: newName })

    midiService.unregisterVirtualOutput(oldName)
    midiService.registerVirtualOutput(newName, (data: number[]) => {
      const v = virtualInstruments.value.find(x => x.name === newName)
      if (v?.midiOutputPort) midiService.sendRawToDeviceByName(v.midiOutputPort, data)
    }, midiOutputPort)

    useAudioMixerStore().renameInstrument(oldName, newName)
    useDeviceImages().renameImage(oldName, newName)

    const flowConfigsStore = useMidiFlowConfigsStore()
    flowConfigsStore.liveNodes.forEach((node: any) => {
      if (!node.sourceId && node.name === oldName) node.name = newName
    })
    // liveNodes above only covers the canvas as currently mounted — a saved
    // config (loaded later, including the auto-restore-on-mount for
    // lastConfigName) is a separate, independently persisted copy of the
    // node list that this doesn't touch. Left unpatched, reloading it would
    // resurrect a node under the old name, which no longer matches anything
    // in virtualInstruments — the canvas's own sync logic then re-registers
    // it as a brand new, non-virtual device the next time it syncs that node.
    flowConfigsStore.configs.forEach((cfg: any) => {
      cfg.nodes.forEach((node: any) => {
        if (!node.sourceId && node.name === oldName) node.name = newName
      })
    })

    refreshDevices()
    return true
  }

  // Register all virtual instruments with the MIDI service on init
  function registerAllVirtualInstruments() {
    virtualInstruments.value.forEach(v => {
      midiService.registerVirtualOutput(v.name, (data) => {
        if (v.midiOutputPort) {
          midiService.sendRawToDeviceByName(v.midiOutputPort, data)
        }
      }, v.midiOutputPort)
    })
  }

  // ── Watchers ─────────────────────────────────────────────────────────────
  watch(routingConfig, (newVal) => {
    if (!newVal || !newVal.registrations) return
    localStorage.setItem(userKey('SYCORE_ADVANCED_MIDI_ROUTING'), JSON.stringify(newVal))
    midiService.setRoutingConfig(JSON.parse(JSON.stringify(newVal)))
  }, { deep: true, immediate: true })

  watch(inputRouting, (newVal) => {
    localStorage.setItem(userKey('SYCORE_INPUT_ROUTING'), JSON.stringify(newVal))
  }, { deep: true, immediate: true })

  watch(outputRouteFilters, (newVal) => {
    localStorage.setItem(userKey('SYCORE_OUTPUT_ROUTE_FILTERS'), JSON.stringify(newVal))
    midiService.setOutputRouteFilters(newVal)
  }, { deep: true, immediate: true })

  watch(midiChannel, (newVal) => {
    midiService.setGlobalChannel(newVal - 1)
  }, { immediate: true })

  // Smart Latch watchers
  watch(isSmartLatchActive, (val) => {
    localStorage.setItem(userKey('SYCORE_SMARTLATCH_ACTIVE'), val.toString())
    midiService.setSmartLatchActive(val)
  })

  watch([smartLatchMaxNotes, smartLatchReplaceMode, smartLatchFadeTime], ([max, replace, fade]) => {
    localStorage.setItem(userKey('SYCORE_SMARTLATCH_MAX'), max.toString())
    localStorage.setItem(userKey('SYCORE_SMARTLATCH_REPLACE'), replace.toString())
    localStorage.setItem(userKey('SYCORE_SMARTLATCH_FADE'), fade.toString())
    midiService.setSmartLatchConfig(max, replace, fade)
  }, { immediate: true })

  // ── Computed ─────────────────────────────────────────────────────────────
  const isDeviceConnected = computed(() => outputs.value.length > 0)

  // ── Smart Latch actions ──────────────────────────────────────────────────

  function toggleSmartLatch(active?: boolean) {
    if (typeof active === 'boolean') isSmartLatchActive.value = active
    else isSmartLatchActive.value = !isSmartLatchActive.value
    localStorage.setItem(userKey('SYCORE_SMARTLATCH_ACTIVE'), String(isSmartLatchActive.value))
  }

  function toggleDeviceLatch(deviceName: string) {
    const reg = routingConfig.value.registrations[deviceName]
    if (reg) {
      reg.smartLatch = !reg.smartLatch
      saveRoutingConfig()
    }
  }

  // ── Device registration ──────────────────────────────────────────────────

  function addRegistration(name: string) {
    if (!name || routingConfig.value.registrations[name]) return
    routingConfig.value.registrations[name] = defaultRegistration(name)
    saveRoutingConfig()
  }

  function removeRegistration(name: string) {
    if (routingConfig.value.registrations[name]) {
      delete routingConfig.value.registrations[name]
      saveRoutingConfig()
    }
  }

  function clearRegistrations() {
    routingConfig.value.registrations = {}
    saveRoutingConfig()
  }

  function updateRegistration(name: string, field: string, value: any) {
    const reg = routingConfig.value.registrations[name]
    if (reg) {
      // Dropping a channel from a multi-timbral instrument's outChannels
      // stops us ever talking to it again — silence it first so any notes
      // or FX sends (delay/reverb tails) still active there at the synth
      // don't get stuck ringing forever.
      if (field === 'outChannels') {
        const oldChannels: number[] = (reg as any).outChannels ?? []
        const newChannels: number[] = value ?? []
        const removed = oldChannels.filter(ch => !newChannels.includes(ch))
        removed.forEach(ch => midiService.resetChannel(name, ch))
      }
      if (field === 'latchEnabled' && !value) {
        midiService.clearLatchForDevice(name)
      }
      // Copy arrays rather than store the caller's reference — MidiWizardFlow
      // passes its own canvas node's outChannels array here on every apply.
      // Storing it by reference means a later in-place mutation of that same
      // node (toggleNodeOutChannel's splice/push) silently rewrites this
      // registration too, so the very next updateRegistration call reads an
      // already-corrupted "old" value and the before/after diff above can
      // never detect a real change.
      (reg as any)[field] = Array.isArray(value) ? [...value] : value
      saveRoutingConfig()
    }
  }

  function saveRoutingConfig() {
    routingConfig.value = { ...routingConfig.value }
  }

  function setBlockIncomingClockThru(enabled: boolean) {
    routingConfig.value.blockIncomingClockThru = enabled
    saveRoutingConfig()
  }

  // ── Device refresh ───────────────────────────────────────────────────────

  function refreshDevices() {
    outputs.value = midiService.getOutputs() as MIDIOutput[]
    inputs.value = midiService.getInputs() as MIDIInput[]

    deviceRegistry.sync(inputs.value, outputs.value)

    broadcastMode.value = midiService.getBroadcastMode()
    Object.keys(routingMatrix.value).forEach(source => {
      routingMatrix.value[source] = midiService.getRouting(source)
    })
  }

  // ── Init ─────────────────────────────────────────────────────────────────

  async function init(): Promise<boolean> {
    // Must run before midiService.init() — registerVirtualOutput() is what
    // blocks a virtual instrument's bound output port from ever being opened
    // as an input. midiService.init() calls reScanInputs() synchronously as
    // part of granting MIDI access, so registering after await'ing it left a
    // window where a loopback port (e.g. LoopBe) got opened as an input and
    // then closed a moment later, instead of never being opened at all — a
    // race that's enough to trip LoopBe's own "MIDI Feedback" detector.
    registerAllVirtualInstruments()

    const ok = await midiService.init()
    midiReady.value = ok
    if (!ok) return midiReady.value

    refreshDevices()

    midiService.addStateChangeListener(() => refreshDevices())

    // Fires on every incoming clock tick (24 PPQN, ~100/s at 240 BPM): a store write per
    // tick queued work ahead of note messages. It's display-only — 4 updates/s is plenty.
    let lastIncomingBpmAt = 0
    midiService.addClockBpmListener((bpm: number) => {
      const now = performance.now()
      if (now - lastIncomingBpmAt < 250) return
      lastIncomingBpmAt = now
      const rounded = Math.round(bpm * 10) / 10
      if (rounded !== incomingBpm.value) incomingBpm.value = rounded
    })

    midiService.addNoteListener((type, note, velocity, chan) => {
      if (type === 'on') {
        const mappingStore = useMappingStore()
        mappingStore.handleVelocity(velocity, chan)
      }
    })

    if (sendClock.value) {
      startClock()
    }
    return midiReady.value
  }

  // ── MIDI channel ─────────────────────────────────────────────────────────

  function setMidiChannel(ch: number) {
    midiChannel.value = ch
    midiService.setGlobalChannel(ch - 1)
    localStorage.setItem(userKey(LS_CHANNEL), String(ch))
  }

  function setMidiInputChannel(ch: number) {
    midiInputChannel.value = ch
    localStorage.setItem(userKey(LS_IN_CHANNEL), String(ch))
  }

  // ── Clock / Transport ────────────────────────────────────────────────────

  function setSendClock(enabled: boolean) {
    sendClock.value = enabled
    localStorage.setItem(userKey(LS_SEND_CLOCK), String(enabled))
    if (enabled) {
      midiService.setBpm(currentBpm.value)
      midiService.startClock()
    } else {
      midiService.stopClock()
    }
  }

  function setSyncMidiTransport(enabled: boolean) {
    syncMidiTransport.value = enabled
    localStorage.setItem(userKey(LS_SYNC_TRANSPORT), String(enabled))
  }

  function setSyncSequencerTransport(enabled: boolean) {
    syncSequencerTransport.value = enabled
    localStorage.setItem(userKey(LS_SYNC_SEQUENCER_TRANSPORT), String(enabled))
  }

  function setSyncChordProgTransport(enabled: boolean) {
    syncChordProgTransport.value = enabled
    localStorage.setItem(userKey(LS_SYNC_CHORDPROG_TRANSPORT), String(enabled))
  }

  function toggleGlobalTransport() {
    if (isTransportPlaying.value) sendStop()
    else sendStart()
  }

  // ── MIDI Send ────────────────────────────────────────────────────────────

  function sendProgramChange(pcValue: number, source: MidiSourceType = MidiSource.UI) {
    const programNumber = Math.max(0, Math.min(127, pcValue - 1))
    midiService.sendProgramChange(programNumber, 15, source)
  }

  // Reactive twin of midiService.isRoutedInFlow(): is this device the
  // destination of at least one MIDI Flow cable?
  function isDeviceRoutedInFlow(deviceName: string): boolean {
    return Object.values(routingMatrix.value).some(targets => targets?.includes(deviceName))
  }

  function setRouting(source: string, outputNames: string[]) {
    routingMatrix.value[source] = outputNames
    midiService.setRouting(source, outputNames)
  }

  function toggleRouting(source: string, outputName: string) {
    midiService.toggleRouting(source, outputName)
    routingMatrix.value[source] = midiService.getRouting(source)
  }

  function setInputRouting(deviceName: string, entries: InputRouteEntry[]) {
    if (entries.length === 0) {
      // Nothing to clear — skip the reactive write. finish() calls this
      // unconditionally for every canvas node on every edit, so avoiding a
      // no-op churn here matters.
      if (!(deviceName in inputRouting.value)) return
      const next = { ...inputRouting.value }
      delete next[deviceName]
      inputRouting.value = next
    } else {
      inputRouting.value[deviceName] = entries
    }
  }

  // Wholesale-replaces the device→device Thru filter map — called once per
  // MidiWizardFlow.vue finish() with a freshly-rebuilt map, same pattern as
  // routingMatrix/inputRouting being fully rebuilt from the canvas each time.
  // A device's parts: the channels it's driven on — its own Multi-CH (outChannels) plus the OUT
  // channels of every cable into it (MIDI Flow; outputRouteFilters keys are `${source}→${name}`),
  // sorted. [] = no explicit parts (one channel: the device's OUT ch). Read by the DECK, Audio
  // Mixer, Program Change and Performance Sets.
  // Channels an app drives a device on outside MIDI Flow's cables (the MIDI Looper's track targets):
  // app → device → channels (0-based). Part of the device's parts (partChannels).
  const appPartChannels = ref<Record<string, Record<string, number[]>>>({})
  function setAppPartChannels(app: string, byDevice: Record<string, number[]>) {
    appPartChannels.value = { ...appPartChannels.value, [app]: byDevice }
  }

  function partChannels(name: string): number[] {
    const set = new Set<number>(routingConfig.value.registrations[name]?.outChannels ?? [])
    for (const byDevice of Object.values(appPartChannels.value)) for (const ch of byDevice[name] ?? []) set.add(ch)
    const suffix = `→${name}`
    for (const [key, f] of Object.entries(outputRouteFilters.value)) {
      if (key.endsWith(suffix)) for (const ch of cableOutChannels(f)) set.add(ch)
    }
    return [...set].sort((a, b) => a - b)
  }

  function setOutputRouteFilters(filters: Record<string, InputRouteFilter>) {
    outputRouteFilters.value = filters
  }

  // No explicit routing configured for a source yet = legacy "open to
  // everything" default — preserves zero-config behavior for every app that
  // already worked without MIDI FLOW, until the user wires at least one
  // explicit cable for that specific source, at which point it becomes
  // exclusive to what's wired. `sourceKey` is a hardware/virtual device
  // name for device→app routing, or another app's MidiSource id for
  // app-to-app routing — inputRouting is just string-keyed, so both share
  // this one function and one data model.
  function isDeviceRoutedToApp(sourceKey: string, appSourceId: string, note?: number, channel?: number): boolean {
    const entries = inputRouting.value[sourceKey]
    if (!entries || entries.length === 0) return true
    const entry = entries.find(e => e.app === appSourceId)
    if (!entry) return false
    if (!entry.filter) return true
    if (note != null) {
      const lo = entry.filter.lowNote  ?? 0
      const hi = entry.filter.highNote ?? 127
      if (note < lo || note > hi) return false
    }
    if (channel != null && entry.filter.channels && entry.filter.channels.length > 0) {
      if (!entry.filter.channels.includes(channel)) return false
    }
    return true
  }

  // isDeviceRoutedToApp's fail-open default (unwired source = open to
  // everyone) is right for one-shot actions like sounding a note (Virtual
  // Keyboard, Sampler) but wrong for auto-starting an app's own ongoing
  // playback/transport (Chord Sequencer, Drum Machine) — that should never
  // happen just because MIDI Flow hasn't been configured yet. Call sites
  // that auto-start playback on an incoming note should require this to be
  // true (i.e. at least one explicit cable exists for this source) *in
  // addition to* isDeviceRoutedToApp, instead of relying on it alone.
  function hasExplicitInputRouting(sourceKey: string): boolean {
    return (inputRouting.value[sourceKey]?.length ?? 0) > 0
  }

  // ── App-to-app note routing (MIDI FLOW app→app cables) ────────────────────
  // Apps generate notes via sendNoteOn/sendNoteOff below, which is a separate
  // pipeline from midiService.addNoteListener (that one only ever sees real/
  // virtual MIDI *input ports* — hardware controllers, not another app's
  // internally-generated notes). This is the missing link: any app's send
  // also notifies these listeners, tagged with its MidiSource id as the
  // "source", so a downstream app can gate on it via isDeviceRoutedToApp
  // exactly like it already does for a physical device's inputId.
  type AppNoteListener = (type: 'on' | 'off', note: number, velocity: number, channel: number, sourceApp: string) => void
  const _appNoteListeners: AppNoteListener[] = []

  function addAppNoteListener(cb: AppNoteListener): () => void {
    _appNoteListeners.push(cb)
    return () => {
      const idx = _appNoteListeners.indexOf(cb)
      if (idx !== -1) _appNoteListeners.splice(idx, 1)
    }
  }

  // A listener may re-send the note as its own source (Arpeggiator thru,
  // Note Latch, Sequencer overdub), which notifies again synchronously. A
  // MIDI Flow cable loop (e.g. Arp → Note Latch → Arp) would recurse without
  // bound and flood the MIDI driver until the browser crashes — cap the chain.
  const MAX_APP_NOTE_DEPTH = 8
  let _appNoteDepth = 0
  let _appNoteLoopWarned = false

  function notifyAppNoteListeners(type: 'on' | 'off', note: number, velocity: number, channel: number, sourceApp: string) {
    if (_appNoteDepth >= MAX_APP_NOTE_DEPTH) {
      if (!_appNoteLoopWarned) {
        _appNoteLoopWarned = true
        console.warn(`[MIDI] App→app note loop detected (last source: ${sourceApp}) — check MIDI Flow for a cable cycle`)
      }
      return
    }
    _appNoteDepth++
    try {
      _appNoteListeners.forEach(l => l(type, note, velocity, channel, sourceApp))
    } finally {
      _appNoteDepth--
    }
  }

  function toggleBroadcastMode() {
    midiService.toggleBroadcastMode()
    broadcastMode.value = midiService.getBroadcastMode()
  }

  function sendCC(cc: number, value: number, channel: number | null = null, source: MidiSourceType = MidiSource.UI, skipDeviceId: string | null = null, opts?: BroadcastOptions) {
    const targetChannel = channel !== null ? channel - 1 : midiChannel.value - 1
    midiService.sendCC(cc, value, targetChannel, source, skipDeviceId, opts)
  }

  function sendNRPN(param: number, value: number, channel: number | null = null, source: MidiSourceType = MidiSource.UI) {
    const targetChannel = channel !== null ? channel - 1 : midiChannel.value - 1
    midiService.sendNRPN(param, value, targetChannel, source)
  }

  function sendAllCCs(ccMap: Record<number, number>, nrpnCCs: number[], source: MidiSourceType = MidiSource.UI) {
    midiService.sendAllCCs(ccMap, midiChannel.value - 1, nrpnCCs, source)
  }

  // `at`: optional play time (performance.now() ms) for notes scheduled ahead (Arpeggiator).
  // MIDI outputs get it as a send timestamp; app listeners are notified at that time.
  function runAt(at: number | undefined, fn: () => void) {
    const delay = at != null ? at - performance.now() : 0
    if (delay > 1) setTimeout(fn, delay)
    else fn()
  }

  function sendNoteOn(note: number, velocity = 100, channel: number | null = null, source: MidiSourceType = MidiSource.UI, skipDeviceId: string | null = null, at?: number, opts?: BroadcastOptions) {
    const targetChannel = channel !== null ? channel - 1 : midiChannel.value - 1
    midiService.sendNoteOn(note, velocity, targetChannel, source, skipDeviceId, at, opts)
    runAt(at, () => {
      const mappingStore = useMappingStore()
      mappingStore.handleVelocity(velocity, targetChannel)
      notifyAppNoteListeners('on', note, velocity, targetChannel, source)
    })
  }

  function sendNoteOff(note: number, velocity = 0, channel: number | null = null, source: MidiSourceType = MidiSource.UI, skipDeviceId: string | null = null, at?: number, opts?: BroadcastOptions) {
    const targetChannel = channel !== null ? channel - 1 : midiChannel.value - 1
    midiService.sendNoteOff(note, velocity, targetChannel, source, skipDeviceId, at, opts)
    runAt(at, () => notifyAppNoteListeners('off', note, velocity, targetChannel, source))
  }

  function sendPitchBend(value: number, channel: number | null = null, source: MidiSourceType = MidiSource.UI, skipDeviceId: string | null = null) {
    const targetChannel = channel !== null ? channel - 1 : midiChannel.value - 1
    midiService.sendPitchBend(value, targetChannel, source, skipDeviceId)
  }

  function allNotesOff(channel: number | null = null) {
    const targetChannel = channel !== null ? channel - 1 : midiChannel.value - 1
    midiService.allNotesOff(targetChannel)
  }

  function sendControlValue(field: string, value: number, source: MidiSourceType = MidiSource.UI) {
    const cc = (FIELD_TO_CC as Record<string, number>)[field]
    if (cc !== undefined) {
      sendCC(cc, value, null, source)
    }
  }

  function startClock() { if (sendClock.value) midiService.startClock() }
  function stopClock() { midiService.stopClock() }
  function setBpm(bpm: number) { midiService.setBpm(bpm) }

  // Single choke point for a global tempo change — fans out to every BPM
  // copy in the app (arpStore.arpBpm, currentBpm, outgoing MIDI clock timing)
  // so callers don't have to remember to touch each one by hand. Sequencer
  // components (StepSequencer/ChordProgSequencer/DrumMachine) each already
  // watch arpStore.arpBpm or currentBpm and retune their own Tone.js
  // transport from that, so this alone is enough to keep everything in sync.
  function setGlobalBpm(bpm: number) {
    const clamped = Math.round(Math.max(20, Math.min(300, bpm)))
    useArpStore().arpBpm = clamped
    currentBpm.value = clamped
    midiService.setBpm(clamped)
  }

  function sendStart() {
    isTransportPlaying.value = true
    midiService.sendStart()
  }

  function sendStop() {
    isTransportPlaying.value = false
    midiService.sendStop()
  }

  function sendContinue() { midiService.sendContinue() }
  function panic() { midiService.panic() }

  async function toggleSysEx() {
    if (sysexEnabled.value) {
      midiService.disableSysEx()
      sysexEnabled.value = false
    } else {
      const ok = await midiService.enableSysEx()
      sysexEnabled.value = ok
    }
  }

  // ── Config Presets ──────────────────────────────────────────────────────

  const configPresets = ref<MidiConfigSnapshot[]>([])
  const activeConfigPresetId = ref<string | null>(localStorage.getItem(userKey(LS_ACTIVE_CONFIG_PRESET)) || null)

  async function loadConfigPresets() {
    configPresets.value = await fetchConfigPresets()
  }

  function _snapshotState() {
    const mappingStore = useMappingStore()
    return {
      routingMatrix: Object.fromEntries(
        Object.entries(routingMatrix.value).map(([k, v]) => [k, [...(v || [])]])
      ),
      registrations: JSON.parse(JSON.stringify(routingConfig.value.registrations || {})),
      broadcastMode: broadcastMode.value,
      smartLatch: {
        active: isSmartLatchActive.value,
        maxNotes: smartLatchMaxNotes.value,
        replaceMode: smartLatchReplaceMode.value,
        fadeTime: smartLatchFadeTime.value,
      },
      activeMappingPresetId: mappingStore.activePresetId ?? null,
      splitConfig: JSON.parse(JSON.stringify(splitConfig.value)),
      midiChannel: midiChannel.value,
      midiInputChannel: midiInputChannel.value,
      sendClock: sendClock.value,
      syncMidiTransport: syncMidiTransport.value,
      syncSequencerTransport: syncSequencerTransport.value,
      syncChordProgTransport: syncChordProgTransport.value,
    }
  }

  async function saveConfigPreset(name: string): Promise<string | undefined> {
    const isAutosave = name === AUTOSAVE_CONFIG_ID
    const existingIdx = isAutosave
      ? configPresets.value.findIndex(p => p.id === AUTOSAVE_CONFIG_ID)
      : -1

    const snapshot = createConfigPreset(name, {
      id: isAutosave ? AUTOSAVE_CONFIG_ID : undefined,
      ..._snapshotState(),
      updatedAt: Date.now(),
    })

    if (existingIdx >= 0) {
      configPresets.value = configPresets.value.map((p, i) => i === existingIdx ? snapshot : p)
    } else {
      configPresets.value = [...configPresets.value, snapshot]
    }

    activeConfigPresetId.value = snapshot.id
    localStorage.setItem(userKey(LS_ACTIVE_CONFIG_PRESET), snapshot.id)
    await persistConfigPresets(configPresets.value)
    return snapshot.id
  }

  async function loadConfigPreset(id: string) {
    const preset = configPresets.value.find(p => p.id === id)
    if (!preset) return

    if (preset.midiChannel !== undefined) setMidiChannel(preset.midiChannel)
    if (preset.midiInputChannel !== undefined) setMidiInputChannel(preset.midiInputChannel)
    if (preset.sendClock !== undefined) setSendClock(preset.sendClock)
    if (preset.syncMidiTransport !== undefined) setSyncMidiTransport(preset.syncMidiTransport)
    if (preset.syncSequencerTransport !== undefined) setSyncSequencerTransport(preset.syncSequencerTransport)
    if (preset.syncChordProgTransport !== undefined) setSyncChordProgTransport(preset.syncChordProgTransport)

    if (preset.smartLatch) {
      isSmartLatchActive.value = preset.smartLatch.active
      smartLatchMaxNotes.value = preset.smartLatch.maxNotes
      smartLatchReplaceMode.value = preset.smartLatch.replaceMode
      smartLatchFadeTime.value = preset.smartLatch.fadeTime
    }

    if (preset.splitConfig) {
      splitConfig.value = { ...splitConfig.value, ...preset.splitConfig }
    }

    if (preset.routingMatrix) {
      Object.entries(preset.routingMatrix).forEach(([source, targets]) => {
        setRouting(source, targets)
      })
    }

    if (preset.registrations) {
      routingConfig.value = {
        ...routingConfig.value,
        registrations: JSON.parse(JSON.stringify(preset.registrations)),
      }
    }

    if (preset.activeMappingPresetId) {
      const mappingStore = useMappingStore()
      await mappingStore.loadPreset(preset.activeMappingPresetId)
    }

    activeConfigPresetId.value = id
    localStorage.setItem(userKey(LS_ACTIVE_CONFIG_PRESET), id)
  }

  async function deleteConfigPreset(id: string) {
    configPresets.value = configPresets.value.filter(p => p.id !== id)
    if (activeConfigPresetId.value === id) {
      activeConfigPresetId.value = null
      localStorage.removeItem(userKey(LS_ACTIVE_CONFIG_PRESET))
    }
    await persistConfigPresets(configPresets.value)
  }

  // Debounced auto-save
  let _cfgAutoSaveTimer: ReturnType<typeof setTimeout> | null = null

  function _scheduleConfigAutoSave() {
    clearTimeout(_cfgAutoSaveTimer!)
    _cfgAutoSaveTimer = setTimeout(async () => {
      if (!activeConfigPresetId.value || activeConfigPresetId.value === AUTOSAVE_CONFIG_ID) return
      const idx = configPresets.value.findIndex(p => p.id === activeConfigPresetId.value)
      if (idx < 0) return
      const updated = { ...configPresets.value[idx], ..._snapshotState(), updatedAt: Date.now() }
      configPresets.value = configPresets.value.map((p, i) => i === idx ? updated : p)
      await persistConfigPresets(configPresets.value)
    }, 1000)
  }

  watch(
    [routingConfig, splitConfig, isSmartLatchActive, smartLatchMaxNotes, smartLatchFadeTime] as const,
    _scheduleConfigAutoSave,
    { deep: true },
  )

  // ── Auth watcher ─────────────────────────────────────────────────────────

  watch(uid, async (newUid) => {
    if (!newUid) {
      setMidiChannel(1)
      setMidiInputChannel(-1)
      setSendClock(false)
      setSyncMidiTransport(false)
      setSyncSequencerTransport(false)
      setSyncChordProgTransport(false)
      isSmartLatchActive.value = false
      smartLatchMaxNotes.value = 4
      smartLatchReplaceMode.value = true
      smartLatchFadeTime.value = 0
      splitConfig.value = defaultSplit()
      routingConfig.value = defaultRoutingConfig()
      activeConfigPresetId.value = null
      configPresets.value = []
    } else {
      setMidiChannel(parseInt(localStorage.getItem(userKey(LS_CHANNEL)) || '1'))
      setMidiInputChannel(parseInt(localStorage.getItem(userKey(LS_IN_CHANNEL)) || '-1'))
      setSendClock(localStorage.getItem(userKey(LS_SEND_CLOCK)) === 'true')
      setSyncMidiTransport(localStorage.getItem(userKey(LS_SYNC_TRANSPORT)) === 'true')
      setSyncSequencerTransport(localStorage.getItem(userKey(LS_SYNC_SEQUENCER_TRANSPORT)) === 'true')
      setSyncChordProgTransport(localStorage.getItem(userKey(LS_SYNC_CHORDPROG_TRANSPORT)) === 'true')
      isSmartLatchActive.value = localStorage.getItem(userKey('SYCORE_SMARTLATCH_ACTIVE')) === 'true'
      smartLatchMaxNotes.value = parseInt(localStorage.getItem(userKey('SYCORE_SMARTLATCH_MAX')) || '4')
      smartLatchReplaceMode.value = localStorage.getItem(userKey('SYCORE_SMARTLATCH_REPLACE')) !== 'false'
      smartLatchFadeTime.value = parseInt(localStorage.getItem(userKey('SYCORE_SMARTLATCH_FADE')) || '0')
      try {
        const raw = localStorage.getItem(userKey('SYCORE_KEYBOARD_SPLIT'))
        splitConfig.value = raw ? { ...defaultSplit(), ...JSON.parse(raw) } : defaultSplit()
      } catch { splitConfig.value = defaultSplit() }
      try {
        const saved = localStorage.getItem(userKey('SYCORE_ADVANCED_MIDI_ROUTING'))
        routingConfig.value = saved ? JSON.parse(saved) : defaultRoutingConfig()
      } catch { routingConfig.value = defaultRoutingConfig() }
      activeConfigPresetId.value = localStorage.getItem(userKey(LS_ACTIVE_CONFIG_PRESET)) || null
      await loadConfigPresets()
    }
  })

  return {
    midiReady, outputs, inputs,
    midiChannel, midiInputChannel,
    isDeviceConnected, broadcastMode, routingMatrix,
    inputRouting, setInputRouting, isDeviceRoutedToApp, isDeviceRoutedInFlow, hasExplicitInputRouting, addAppNoteListener,
    outputRouteFilters, setOutputRouteFilters, partChannels, setAppPartChannels,
    init, refreshDevices,
    setMidiChannel, setMidiInputChannel,
    setRouting, toggleRouting, toggleBroadcastMode,
    sendProgramChange, sendCC, sendNRPN, sendAllCCs, sendControlValue,
    sendNoteOn, sendNoteOff, sendPitchBend,
    allNotesOff, panic, startClock, stopClock, setBpm, setGlobalBpm, sendStart, sendStop, sendContinue,
    incomingBpm, sysexEnabled, toggleSysEx,
    sendClock, setSendClock, currentBpm,
    syncMidiTransport, setSyncMidiTransport,
    syncSequencerTransport, setSyncSequencerTransport,
    syncChordProgTransport, setSyncChordProgTransport,
    isTransportPlaying, toggleGlobalTransport,
    routingConfig,
    saveRoutingConfig,
    setBlockIncomingClockThru,
    addRegistration,
    removeRegistration,
    updateRegistration,
    clearRegistrations,
    isSmartLatchActive,
    smartLatchMaxNotes,
    smartLatchReplaceMode,
    smartLatchFadeTime,
    toggleSmartLatch,
    toggleDeviceLatch,
    splitConfig,
    setSplitConfig,
    configPresets,
    activeConfigPresetId,
    loadConfigPresets,
    saveConfigPreset,
    loadConfigPreset,
    deleteConfigPreset,
    MidiSource,
    // Virtual Instruments
    virtualInstruments,
    addVirtualInstrument,
    removeVirtualInstrument,
    updateVirtualInstrument,
    setVirtualInstrumentPort,
    setVirtualInstrumentCcTable,
    panelOutputs,
    panelOutputPanels,
    registerPanelOutput,
    bridgeOutputs,
    isBridgeOutput,
    isOutputOnline,
    unregisterPanelOutput,
    renameVirtualInstrument,
  }
})