<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { RefreshCw, Cable, Network, Check, Cpu, X , Gamepad2, Save, FolderOpen, ChevronDown, Trash2, ExternalLink, Activity, Filter, Settings, Power, SlidersHorizontal } from 'lucide-vue-next'
import { useVirtualDeviceStore } from '@/stores/useVirtualDeviceStore'
import { MIDI_APPS, APP_PANEL_ID, isNoteLatchSourceKey, nextLatchSourceKey, latchInstanceSuffix, isKeyboardSplitSourceKey, nextKeyboardSplitSourceKey, keyboardSplitName } from '@/lib/midi-apps'
import { useKeyboardSplitStore } from '@/stores/useKeyboardSplitStore'
import { useKeyboardSplitEngine } from '@/core/engines/keyboard-split'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import { useDeviceRegistry } from '@/composables/useDeviceRegistry'
import { useMidiContextMenu } from '@/composables/useMidiContextMenu'
import { useMidiStore } from '@/stores/useMidiStore'
import { useUiStore } from '@/stores/useUiStore'
import { useNoteLatchStore } from '@/stores/useNoteLatchStore'
import { useMidiFlowConfigsStore } from '@/stores/useMidiFlowConfigsStore'
import { midiService, MidiSource } from '@/core/midi/midi-service'
import { dispatch } from '@/types/events'
import { FM1_OUTPUT } from '@/lib/fm1-bridge'
import { DEVICE_TYPE_META, typeMeta } from '@/lib/device-type-meta'
import { loadControllerPresets, AUTOSAVE_CONTROLLER_ID } from '@/lib/midi-controller-presets'
import { designerPresets } from '@/core/midi/designer-presets'
import { currentProject, saveSetupAsProject } from '@/core/projects'
import MidiSyncFlow from '@/components/MidiSyncFlow.vue'
import { noteLabel } from '@/lib/chord-detector'
import ControlFlowView from '@/components/ControlFlowView.vue'
import PanelHeader from '@/components/ui/PanelHeader.vue'
import MidiMapContextMenu from '@/components/ui/MidiMapContextMenu.vue'

const midiStore  = useMidiStore()
const uiStore    = useUiStore()
const noteLatchStore = useNoteLatchStore()
const keyboardSplitStore = useKeyboardSplitStore()
const midiFlowConfigsStore = useMidiFlowConfigsStore()
const { devices: registryDevices } = useDeviceRegistry()
const { openMenu } = useMidiContextMenu()
// 'routing' (who plays what) | 'control' (what the controllers do, ControlFlowView) | 'sync'
const activeTab  = computed({ get: () => uiStore.midiFlowTab, set: v => { uiStore.midiFlowTab = v } })

function deviceType(name) {
  if (midiStore.virtualInstruments.some(v => v.name === name)) return 'virtual'
  return registryDevices.value.find(d => d.name === name)?.type ?? 'instrument-single'
}

// Whether a registered device belongs in the "add to canvas" sidebar list.
// Real hardware needs an actual live connection — a registration can
// outlive the device it was created for (unplugged, a loopback driver no
// longer running), leaving nothing for a canvas node to reach. Virtual
// instruments have no such requirement: they're just a named routing
// target you can wire up regardless of whether the app they stand for is
// currently running. Their own online/offline toggle (which the Program
// Change panel and DECK do respect) represents "is that app running right
// now" — unrelated to whether you should be able to set up routing for it
// here, often done in advance of actually launching it.
function canAddToCanvas(name) {
  if (midiStore.virtualInstruments.some(v => v.name === name)) return true
  // a panel's own output (FM-1 Emulator) — only while its panel is open
  if (midiStore.panelOutputs.includes(name)) return true
  return registryDevices.value.some(d => d.name === name && d.online)
}

const { panelStyle, onDragStart, onResizeStart, isMinimized, toggleMinimize, bringToFront, maximize } = useDraggableResizable({
  storageKey:    'SYCORE_POS_MIDI_FLOW',
  initialWidth:  900,
  initialHeight: 580,
  minWidth:      640,
  minHeight:     400,
  zIndex:        130,
  minimizeLabel: 'MIDI Flow',
  openRef:       () => uiStore.isMidiFlowOpen,
  panelId:       'midi-flow',
})

// ── Registered AND online devices (matches DeviceListPanel source of truth) ──
// Registered alone isn't enough — a registration can outlive the device it
// was created for (unplugged, a loopback driver no longer running, etc.),
// and such an entry has no live connection for anything dropped onto the
// canvas to actually reach. Those entries also have no visible card in
// MIDI Devices (which only lists what deviceRegistry currently sees), so
// there'd be no way to even inspect/clean them up from here either.
const allDevices = computed(() =>
  Object.values(midiStore.routingConfig?.registrations ?? {})
    .filter(reg => canAddToCanvas(reg.name))
    .map(reg => ({
      name:   reg.name,
      hasIn:  reg.inEnabled,
      hasOut: reg.outEnabled,
      type:   deviceType(reg.name),
    }))
)

// The sidebar's devices grouped by kind; the apps (right pane) in alphabetical order.
const DEVICE_GROUPS = [
  { key: 'instruments', label: 'Instruments', types: ['instrument-single', 'instrument-multi'] },
  { key: 'virtual', label: 'Virtual Instruments', types: ['virtual'] },
  { key: 'controller', label: 'Controllers', types: ['controller'] },
]
const deviceGroups = computed(() => DEVICE_GROUPS
  .map(g => ({ ...g, devices: allDevices.value.filter(d => g.types.includes(d.type)).sort((a, b) => a.name.localeCompare(b.name)) }))
  .filter(g => g.devices.length))
const sortedApps = computed(() => [...MIDI_APPS].sort((a, b) => a.name.localeCompare(b.name)))

// ── Canvas state ──
const canvasEl    = ref(null)
// Lives in useMidiFlowConfigsStore (not a local ref) so other components
// (e.g. InstrumentCockpitPanel.vue) can reactively read what's actually on
// the canvas right now — see that store's liveNodes/liveCables comment.
const { liveNodes: canvasNodes, liveCables: cables } = storeToRefs(midiFlowConfigsStore)
let nextId = 1
// A new node / cable id: never one already on the canvas — nodes can come from outside this panel
// (lib/microfreak/first-setup.ts puts the MicroFreak on its setup's canvas), with ids this counter didn't give.
function newId() {
  const top = Math.max(0, ...canvasNodes.value.map(n => n.id ?? 0), ...cables.value.map(c => c.id ?? 0))
  if (nextId <= top) nextId = top + 1
  return nextId++
}

const NODE_W = 220
const APP_NODE_W = 160
function nodeWidth(node) { return node.sourceId ? APP_NODE_W : NODE_W }
const PORT_Y = 16  // port dot center Y within node (center of header row)

const CHANNELS = Array.from({ length: 16 }, (_, i) => i + 1)

const FLAGS = [
  { key: 'sync',      label: 'SYNC' },
  { key: 'transport', label: 'TRSP' },
  { key: 'notes',     label: 'NOTE' },
  { key: 'cc',        label: 'CC'   },
  { key: 'pc',        label: 'PC'   },
]

const appIconMap = Object.fromEntries(MIDI_APPS.map(a => [a.sourceId, a.icon]))
// Note Latch / Keyboard Split instance nodes (NOTE_LATCH:1, KEYBOARD_SPLIT:1, ...) aren't in
// MIDI_APPS, so they fall back to their base app's icon.
function appIconFor(sourceId) {
  if (!appIconMap[sourceId] && isKeyboardSplitSourceKey(sourceId)) return appIconMap[MidiSource.KEYBOARD_SPLIT]
  return appIconMap[sourceId] ?? appIconMap[MidiSource.NOTE_LATCH]
}

// ── App node "open app" shortcut — maps a MIDI_APPS sourceId to the uiStore panel id ──
function openApp(sourceId) {
  // Multi-instance Note Latch: open that instance's own panel instead of the
  // shared one.
  if (isNoteLatchSourceKey(sourceId)) {
    uiStore.setNoteLatchInstanceOpen(sourceId, true)
    return
  }
  // Multi-instance Keyboard Split: that instance's own panel.
  if (isKeyboardSplitSourceKey(sourceId)) {
    keyboardSplitStore.ensureInstance(sourceId)
    uiStore.setKeyboardSplitInstanceOpen(sourceId, true)
    return
  }
  const panelId = APP_PANEL_ID[sourceId]
  if (panelId) uiStore.openPanel(panelId)
}

// ── Instrument device node "open Program Change panel" shortcut ──
function openDevicePc(deviceName) {
  dispatch('device-pc-open', { deviceName })
}

// ── Header "MIDI Settings" shortcut — opens the MIDI Manager window
// (MacOsButtons chrome, draggable/resizable) straight to its Settings tab,
// which hosts MidiSettingsPanel.vue.
function openMidiSettings() {
  uiStore.unifiedMidiManagerTab = 'settings'
  uiStore.showUnifiedMidiManager = true
}

function virtualInstrumentPort(name) {
  return midiStore.virtualInstruments.find(v => v.name === name)?.midiOutputPort ?? ''
}

const FADER_DEAD_ZONES = [1, 2, 3, 4, 5, 6, 8, 10]

function faderDeadZone(name) {
  return midiStore.routingConfig?.registrations?.[name]?.faderDeadZone ?? 0
}

function setFaderDeadZone(name, zone) {
  midiStore.addRegistration(name)
  midiStore.updateRegistration(name, 'faderDeadZone', zone || 0)
}

// Virtual instruments have no real WebMIDI connection to detect — undefined
// (pre-existing instruments, never toggled) reads as online, matching the
// old always-online behavior.
function isVirtualInstrumentOnline(name) {
  return midiStore.virtualInstruments.find(v => v.name === name)?.online !== false
}

function toggleVirtualInstrumentOnline(node) {
  midiStore.updateVirtualInstrument(node.name, { online: !isVirtualInstrumentOnline(node.name) })
}

function toggleNodeCollapsed(node) {
  node.collapsed = !node.collapsed
}

function toggleNodeOutChannel(node, ch) {
  if (isMultiChBlocked(node)) return
  if (!node.outChannels) node.outChannels = []
  const i = node.outChannels.indexOf(ch)
  if (i === -1) node.outChannels.push(ch)
  else node.outChannels.splice(i, 1)
}

// Returns true when another canvas node for the same virtual instrument
// already has outChannels configured — prevents two nodes from both writing
// multichannel assignments to the same single registration, which causes a
// MIDI feedback loop on loopback ports (e.g. LoopBe1).
function isMultiChBlocked(node) {
  return canvasNodes.value.some(
    n => n.id !== node.id && n.name === node.name && n.type === 'virtual' && (n.outChannels?.length ?? 0) > 0
  )
}

// ── Sidebar drag-to-canvas ──
function onSidebarDragStart(e, device) {
  e.dataTransfer.setData('midi-device', JSON.stringify(device))
  e.dataTransfer.effectAllowed = 'copy'
}

function onCanvasDrop(e) {
  e.preventDefault()
  const raw = e.dataTransfer.getData('midi-device')
  if (!raw) return
  const device = JSON.parse(raw)
  const rect = canvasEl.value.getBoundingClientRect()

  // Multi-instance Note Latch: each dropped node gets its own unique source
  // key (NOTE_LATCH, NOTE_LATCH:1, NOTE_LATCH:2, ...) so routing is distinct
  // per instance and its panel owns separate latch state.
  let sourceId = device.sourceId ?? null
  if (isNoteLatchSourceKey(device.sourceId)) {
    const existing = [
      ...canvasNodes.value.map(n => n.sourceId),
      ...Object.keys(noteLatchStore.instances),
    ].filter(Boolean)
    sourceId = nextLatchSourceKey(existing)
    noteLatchStore.ensureInstance(sourceId, device.name)
  }
  // Multi-instance Keyboard Split: the first node is the original KEYBOARD_SPLIT, the next ones
  // KEYBOARD_SPLIT:1, :2, ... — each with its own splits, IN and OUT.
  let nodeName = device.name
  if (isKeyboardSplitSourceKey(device.sourceId)) {
    sourceId = nextKeyboardSplitSourceKey(canvasNodes.value.map(n => n.sourceId).filter(Boolean))
    keyboardSplitStore.ensureInstance(sourceId)
    nodeName = keyboardSplitName(sourceId)
  }

  canvasNodes.value.push({
    id: newId(),
    name: nodeName,
    sourceId: sourceId,          // null = hardware device
    type: sourceId ? null : (device.type ?? deviceType(device.name)),
    hasIn:  device.hasIn,
    hasOut: true,
    x: Math.max(0, e.clientX - rect.left - NODE_W / 2),
    y: Math.max(0, e.clientY - rect.top - PORT_Y),
    inChannel:  -1,
    outChannel: -1,
    outChannels: [],
    sync: true, transport: true, notes: true, cc: true, pc: true,
    latchEnabled: false, latchMaxNotes: 4, latchReplace: true,
    viaLink: false,
    collapsed: false,
  })
}

function removeNode(id) {
  const node = canvasNodes.value.find(n => n.id === id)
  canvasNodes.value = canvasNodes.value.filter(n => n.id !== id)
  cables.value      = cables.value.filter(c => c.fromId !== id && c.toId !== id)
  // The removed node no longer appears in canvasNodes for finish() to walk,
  // so its routing keys need clearing explicitly (otherwise a stale route
  // to/from a deleted node would keep sending after auto-apply). Both
  // directions: output routing (it was a source of hardware/app output)
  // and input routing (it was a source of device/app→app input routing —
  // e.g. removing an app after wiring it into another app's IN).
  if (node) {
    midiStore.setRouting(node.sourceId ?? node.name, [])
    midiStore.setInputRouting(node.sourceId ?? node.name, [])
    // Drop the latch instance's panel state when its canvas node is removed.
    if (node.sourceId && isNoteLatchSourceKey(node.sourceId)) {
      noteLatchStore.removeInstance(node.sourceId)
      uiStore.setNoteLatchInstanceOpen(node.sourceId, false)
    }
    // An extra Keyboard Split instance: its notes off, its splits forgotten (the original keeps its own).
    if (node.sourceId && isKeyboardSplitSourceKey(node.sourceId) && node.sourceId !== MidiSource.KEYBOARD_SPLIT) {
      useKeyboardSplitEngine().releaseAll(node.sourceId)
      keyboardSplitStore.removeInstance(node.sourceId)
      uiStore.setKeyboardSplitInstanceOpen(node.sourceId, false)
    }
  }
}

// ── Node input reconnect ──
const reconnectingNodes = ref(new Set())

async function reconnectDevice(node) {
  if (reconnectingNodes.value.has(node.id)) return
  reconnectingNodes.value.add(node.id)
  try {
    await midiService.reconnectInput(node.name)
    // Also send any controller preset SysEx init associated with this device
    const presets = await loadControllerPresets()
    const preset  = presets.find(p => p.assignedDevice === node.name && p.sysexInit)
    if (preset) {
      await midiService.sendSysEx(node.name, preset.sysexInit)
    }
  } finally {
    reconnectingNodes.value.delete(node.id)
  }
}

// ── Node dragging ──
const draggingNode = ref(null)  // { id, ox, oy }

// The node last touched is drawn above the others (overlapping cards stay readable).
const topNodeId = ref(null)

function onNodeMousedown(e, node) {
  topNodeId.value = node.id
  if (['SELECT', 'BUTTON'].includes(e.target.tagName)) return
  e.preventDefault()
  e.stopPropagation()
  const rect = canvasEl.value.getBoundingClientRect()
  draggingNode.value = {
    id: node.id,
    ox: e.clientX - rect.left - node.x,
    oy: e.clientY - rect.top  - node.y,
  }
}

// ── Port positions (canvas-relative coords) ──
const outPos = (n) => ({ x: n.x + nodeWidth(n), y: n.y + PORT_Y })
const inPos  = (n) => ({ x: n.x,          y: n.y + PORT_Y })

// ── Cable drawing ──
const pendingCable = ref(null)  // { fromId, mx, my }

function onOutPortMousedown(e, node) {
  e.preventDefault()
  e.stopPropagation()
  const rect = canvasEl.value.getBoundingClientRect()
  pendingCable.value = {
    fromId: node.id,
    mx: e.clientX - rect.left,
    my: e.clientY - rect.top,
  }
}

function onInPortMouseup(e, node) {
  if (!pendingCable.value || pendingCable.value.fromId === node.id) {
    pendingCable.value = null
    return
  }
  const exists = cables.value.some(c => c.fromId === pendingCable.value.fromId && c.toId === node.id)
  if (!exists) cables.value.push({ id: newId(), fromId: pendingCable.value.fromId, toId: node.id })
  pendingCable.value = null
}

function removeCable(id) { cables.value = cables.value.filter(c => c.id !== id) }

function finish() {
  // For virtual instruments, the same registration is shared by all canvas
  // nodes with the same name. Once a non-empty outChannels is written for a
  // canonical name, subsequent writes (from other nodes with []) are skipped
  // so they don't clobber the multi-channel assignment.
  const outChannelsLocked = new Set()
  function writeOutChannels(canonicalName, channels) {
    if (outChannelsLocked.has(canonicalName)) return
    midiStore.updateRegistration(canonicalName, 'outChannels', channels)
    if (channels.length > 0) outChannelsLocked.add(canonicalName)
  }

  // Group destinations by source, keeping the whole cable object (not just
  // the target id) so the app-routing branch below can read cable.filter.
  const bySource = new Map()
  for (const cable of cables.value) {
    if (!bySource.has(cable.fromId)) bySource.set(cable.fromId, [])
    bySource.get(cable.fromId).push(cable)
  }

  const outputPorts = midiService.getOutputs()

  // Device→device Thru filters (MIDI Flow's "MIDI Controller → Instrument"
  // note-range splits) — rebuilt fresh from the whole canvas each apply,
  // same as routingMatrix/inputRouting, then committed once at the end.
  const newOutputFilters = {}

  // Walk every node still on the canvas (not just ones with active cables)
  // so a source that just lost its last cable gets its routing explicitly
  // cleared instead of left stale from a previous apply.
  for (const src of canvasNodes.value) {
    const dstCables = bySource.get(src.id) ?? []
    const hwCables  = dstCables.filter(c => !canvasNodes.value.find(n => n.id === c.toId)?.sourceId)
    const appCables = dstCables.filter(c =>  canvasNodes.value.find(n => n.id === c.toId)?.sourceId)

    if (!src.sourceId && hwCables.length > 0) {
      midiStore.addRegistration(src.name)
      midiStore.updateRegistration(src.name, 'inEnabled', true)
      midiStore.updateRegistration(src.name, 'inChannel', src.inChannel)
    }

    const outputNames = []
    for (const cable of hwCables) {
      const dst = canvasNodes.value.find(n => n.id === cable.toId)
      if (!dst) continue
      // Resolve the canonical Web MIDI port name so the routing matrix
      // entry matches the exact name that Web MIDI reports at send time.
      const webMidiPort = outputPorts.find(p => p.name === dst.name)
      const canonicalName = webMidiPort?.name ?? dst.name
      midiStore.addRegistration(canonicalName)
      midiStore.updateRegistration(canonicalName, 'outEnabled',  true)
      midiStore.updateRegistration(canonicalName, 'outChannel',  dst.outChannel)
      writeOutChannels(canonicalName, dst.outChannels ?? [])
      midiStore.updateRegistration(canonicalName, 'clock',       dst.sync)
      midiStore.updateRegistration(canonicalName, 'transport',   dst.transport)
      midiStore.updateRegistration(canonicalName, 'notes',       dst.notes)
      midiStore.updateRegistration(canonicalName, 'cc',          dst.cc)
      midiStore.updateRegistration(canonicalName, 'pc',          dst.pc)
      midiStore.updateRegistration(canonicalName, 'pcEnabled',   dst.pc)
      midiStore.updateRegistration(canonicalName, 'latchEnabled',  dst.latchEnabled  ?? false)
      midiStore.updateRegistration(canonicalName, 'latchMaxNotes', dst.latchMaxNotes ?? 4)
      midiStore.updateRegistration(canonicalName, 'latchReplace',  dst.latchReplace  ?? true)
      midiStore.updateRegistration(canonicalName, 'viaLink',       !!dst.viaLink)
      outputNames.push(canonicalName)

      // Note-range filter for device→device cables (Controller → Instrument,
      // real or virtual) — app-sourced cables use inputRouting instead (see
      // appCables below), so this only applies when the source is hardware.
      if (!src.sourceId && cableHasActiveFilter(cable)) {
        newOutputFilters[`${src.name}→${canonicalName}`] = routedFilter(cable, dst)
      }

      // Note-range + channel filter for app→device cables (e.g. Sequencer →
      // Instrument In) — enforced in broadcast() the same way the Thru path
      // enforces device→device filters. Source key is the MidiSource enum.
      if (src.sourceId && cableHasActiveFilter(cable)) {
        newOutputFilters[`${src.sourceId}→${canonicalName}`] = routedFilter(cable, dst)
      }
    }

    // Wire the routing matrix: apps use MidiSource enum, hardware uses device name
    midiStore.setRouting(src.sourceId ?? src.name, outputNames)

    // Device/app → app input routing (MIDI FLOW's MIDI IN to apps). Keyed by
    // the source's routing key — a hardware/virtual device name, or another
    // app's MidiSource id when the source is itself an app (app-to-app
    // routing, e.g. Chord Sequencer → Virtual Keyboard). inputRouting is
    // just string-keyed so both share one data model and one gate
    // (isDeviceRoutedToApp) — see useMidiStore.ts's app-note broadcast for
    // how an app's generated notes reach a downstream app's listener.
    const inputEntries = appCables.map(cable => {
      const dst = canvasNodes.value.find(n => n.id === cable.toId)
      return { app: dst.sourceId, filter: cable.filter }
    })
    midiStore.setInputRouting(src.sourceId ?? src.name, inputEntries)
  }

  // Sync each device/virtual-instrument node's own settings (channel
  // config, flags) even when nothing is cabled to it on the canvas — the
  // loop above only ever touches a dst node's settings as a side effect of
  // walking hwCables, so a device relying on Broadcast Mode (the default —
  // actively receiving notes with zero explicit cables) never got its
  // Multi-CH out / OUT ch / flag changes committed at all.
  for (const node of canvasNodes.value) {
    if (node.sourceId) continue
    const webMidiPort = outputPorts.find(p => p.name === node.name)
    const canonicalName = webMidiPort?.name ?? node.name
    const isRegistered = !!midiStore.routingConfig?.registrations?.[canonicalName]
    if (!isRegistered) continue
    midiStore.updateRegistration(canonicalName, 'outChannel',  node.outChannel)
    writeOutChannels(canonicalName, node.outChannels ?? [])
    midiStore.updateRegistration(canonicalName, 'clock',       node.sync)
    midiStore.updateRegistration(canonicalName, 'transport',   node.transport)
    midiStore.updateRegistration(canonicalName, 'notes',       node.notes)
    midiStore.updateRegistration(canonicalName, 'cc',          node.cc)
    midiStore.updateRegistration(canonicalName, 'pc',          node.pc)
    midiStore.updateRegistration(canonicalName, 'pcEnabled',   node.pc)
    midiStore.updateRegistration(canonicalName, 'latchEnabled',  node.latchEnabled  ?? false)
    midiStore.updateRegistration(canonicalName, 'latchMaxNotes', node.latchMaxNotes ?? 4)
    midiStore.updateRegistration(canonicalName, 'latchReplace',  node.latchReplace  ?? true)
    midiStore.updateRegistration(canonicalName, 'viaLink',       !!node.viaLink)
  }

  midiStore.setOutputRouteFilters(newOutputFilters)
}

// ── Canvas mouse events ──
function onCanvasMousemove(e) {
  if (!draggingNode.value && !pendingCable.value) return
  const rect = canvasEl.value.getBoundingClientRect()
  const cx = e.clientX - rect.left
  const cy = e.clientY - rect.top
  if (draggingNode.value) {
    const n = canvasNodes.value.find(n => n.id === draggingNode.value.id)
    if (n) { n.x = Math.max(0, cx - draggingNode.value.ox); n.y = Math.max(0, cy - draggingNode.value.oy) }
  }
  if (pendingCable.value) { pendingCable.value.mx = cx; pendingCable.value.my = cy }
}

function onCanvasMouseup() { draggingNode.value = null; pendingCable.value = null }

function initFromStore() {
  const regs         = midiStore.routingConfig?.registrations ?? {}
  const matrix       = midiStore.routingMatrix ?? {}
  const inputRouting = midiStore.inputRouting ?? {}
  const hasInputRouting = Object.values(inputRouting).some(v => v?.length)
  if (!Object.keys(regs).length && !Object.values(matrix).some(v => v?.length) && !hasInputRouting) return

  const appNames   = new Set(MIDI_APPS.map(a => a.name))
  const nodeMap    = new Map()
  const sourceKeys = new Set(Object.keys(matrix).filter(k => matrix[k]?.length))
  const destNames  = new Set(Object.values(matrix).flat().filter(Boolean))

  // Device/app → app input routing (MIDI FLOW's MIDI IN to apps): any
  // source with input-routing entries — a hardware device, or another app
  // (app-to-app routing) — is also a canvas "source" (it now originates a
  // cable, even if it has no hardware-output cables); an app fed by any
  // source becomes a valid node too, even with zero outgoing routing.
  const inputSourceKeys = new Set(Object.keys(inputRouting).filter(k => inputRouting[k]?.length))
  const inputDestApps = new Set(Object.values(inputRouting).flat().map(e => e.app))

  const sourceNodes = []  // left column — things that send MIDI out
  const destNodes   = []  // right column — things that receive MIDI in

  // Hardware device nodes — skip unconnected ones and any app names leaked in
  for (const reg of Object.values(regs)) {
    if (appNames.has(reg.name)) { midiStore.removeRegistration(reg.name); continue }
    const isSource = sourceKeys.has(reg.name) || inputSourceKeys.has(reg.name)
    const isDest   = destNames.has(reg.name)
    if (!isSource && !isDest) continue

    const id = newId()
    nodeMap.set(reg.name, id)
    const node = {
      id, name: reg.name, sourceId: null,
      type: deviceType(reg.name),
      hasIn: reg.inEnabled, hasOut: reg.outEnabled,
      x: 0, y: 0,
      inChannel: reg.inChannel ?? -1, outChannel: reg.outChannel ?? -1,
      // Copy, not reference — node.outChannels is mutated in place by
      // toggleNodeOutChannel (splice/push). Sharing the store's own array
      // here would let that mutation silently corrupt the live registration
      // before finish()/updateRegistration ever runs its before/after diff.
      outChannels: [...(reg.outChannels ?? [])],
      sync: reg.clock ?? true, transport: reg.transport ?? true,
      notes: reg.notes ?? true, cc: reg.cc ?? true, pc: reg.pc ?? true,
      latchEnabled: reg.latchEnabled ?? false,
      latchMaxNotes: reg.latchMaxNotes ?? 4,
      latchReplace: reg.latchReplace ?? true,
      viaLink: !!reg.viaLink,
      collapsed: false,
    }
    if (isDest) destNodes.push(node)
    else sourceNodes.push(node)
  }

  // MIDI App nodes — placed if they have active output routing (source),
  // route their own notes into another app (also a source — app-to-app
  // routing), or are fed by a device/app's input routing (destination); an
  // app that's any kind of source stays on the source side, matching
  // hardware's isDest-takes-priority convention above.
  for (const app of MIDI_APPS) {
    const isOutputSource = sourceKeys.has(app.sourceId)
    const isInputSource  = inputSourceKeys.has(app.sourceId)
    const isInputDest    = inputDestApps.has(app.sourceId)
    if (!isOutputSource && !isInputSource && !isInputDest) continue

    const id = newId()
    nodeMap.set(app.sourceId, id)
    const node = {
      id, name: app.name, sourceId: app.sourceId,
      hasIn: app.hasIn ?? false, hasOut: true,
      x: 0, y: 0,
      inChannel: -1, outChannel: -1,
      sync: true, transport: true, notes: true, cc: true, pc: true,
    }
    if (isOutputSource || isInputSource) sourceNodes.push(node)
    else destNodes.push(node)
  }

  // Multi-instance Note Latch nodes — any source key matching the latch
  // convention beyond the base one (NOTE_LATCH:1, ...) gets its own canvas
  // node and a registered latch instance, so saved flows with several
  // latches rebuild faithfully.
  const extraLatchKeys = new Set([...sourceKeys, ...inputSourceKeys, ...inputDestApps].filter(isNoteLatchSourceKey))
  for (const app of MIDI_APPS) extraLatchKeys.delete(app.sourceId)
  for (const sourceKey of extraLatchKeys) {
    noteLatchStore.ensureInstance(sourceKey, `Note Latch ${latchInstanceSuffix(sourceKey)}`)
    const id = newId()
    nodeMap.set(sourceKey, id)
    const node = {
      id, name: `Note Latch ${latchInstanceSuffix(sourceKey)}`, sourceId: sourceKey,
      hasIn: true, hasOut: true,
      x: 0, y: 0,
      inChannel: -1, outChannel: -1,
      sync: true, transport: true, notes: true, cc: true, pc: true,
    }
    if (sourceKeys.has(sourceKey) || inputSourceKeys.has(sourceKey)) sourceNodes.push(node)
    else destNodes.push(node)
  }
  // Extra Keyboard Split instances (KEYBOARD_SPLIT:1, ...), the same way.
  const extraSplitKeys = new Set([...sourceKeys, ...inputSourceKeys, ...inputDestApps].filter(isKeyboardSplitSourceKey))
  extraSplitKeys.delete(MidiSource.KEYBOARD_SPLIT)
  for (const sourceKey of extraSplitKeys) {
    keyboardSplitStore.ensureInstance(sourceKey)
    const id = newId()
    nodeMap.set(sourceKey, id)
    const node = {
      id, name: keyboardSplitName(sourceKey), sourceId: sourceKey,
      hasIn: true, hasOut: true,
      x: 0, y: 0,
      inChannel: -1, outChannel: -1,
      sync: true, transport: true, notes: true, cc: true, pc: true,
    }
    if (sourceKeys.has(sourceKey) || inputSourceKeys.has(sourceKey)) sourceNodes.push(node)
    else destNodes.push(node)
  }

  // Layout: sources on left, destinations on right
  const HW_ROW_H  = 140
  const APP_ROW_H = 52
  const LEFT_X    = 20
  const RIGHT_X   = NODE_W + 140

  let leftY = 20
  sourceNodes.forEach(node => {
    node.x = LEFT_X; node.y = leftY
    leftY += node.sourceId ? APP_ROW_H : HW_ROW_H
    canvasNodes.value.push(node)
  })
  let rightY = 20
  destNodes.forEach(node => {
    node.x = RIGHT_X; node.y = rightY
    rightY += node.sourceId ? APP_ROW_H : HW_ROW_H
    canvasNodes.value.push(node)
  })

  // Cables from routing matrix
  for (const [sourceKey, outputNames] of Object.entries(matrix)) {
    const fromId = nodeMap.get(sourceKey)
    if (!fromId) continue
    for (const outName of (outputNames ?? [])) {
      const toId = nodeMap.get(outName)
      if (toId) cables.value.push({ id: newId(), fromId, toId })
    }
  }

  // Cables from device/app → app input routing (sourceKey is a device name
  // or, for app-to-app routing, another app's MidiSource id — nodeMap holds
  // both kinds of node under the same key space, so this needs no branching)
  for (const [sourceKey, entries] of Object.entries(inputRouting)) {
    const fromId = nodeMap.get(sourceKey)
    if (!fromId) continue
    for (const entry of (entries ?? [])) {
      const toId = nodeMap.get(entry.app)
      if (toId) cables.value.push({ id: newId(), fromId, toId, filter: entry.filter })
    }
  }
}

// Bulk canvas repopulation (initial load, reload) shouldn't trigger the
// auto-apply watcher below — it would just write the same state straight
// back to the store it was just read from. Only genuine edits (cable
// connect/disconnect, channel/flag changes, node add/remove) should apply.
let suppressAutoApply = false
function withSuppressedAutoApply(fn) {
  suppressAutoApply = true
  fn()
  nextTick(() => { suppressAutoApply = false })
}

function reloadConfig() {
  withSuppressedAutoApply(() => {
    canvasNodes.value = []
    cables.value = []
    nextId = 1
    initFromStore()
  })
  currentConfigName.value = ''
}

// ── Auto-apply routing on any Input/Output change in the canvas ──
const routingSignature = computed(() => JSON.stringify([
  canvasNodes.value.map(n => ({
    id: n.id, name: n.name, sourceId: n.sourceId,
    inChannel: n.inChannel, outChannel: n.outChannel, outChannels: n.outChannels,
    sync: n.sync, transport: n.transport, notes: n.notes, cc: n.cc, pc: n.pc,
    latchEnabled: n.latchEnabled, latchMaxNotes: n.latchMaxNotes, latchReplace: n.latchReplace,
    viaLink: n.viaLink,
  })),
  cables.value.map(c => ({ fromId: c.fromId, toId: c.toId, filter: c.filter })),
]))

watch(routingSignature, () => {
  if (suppressAutoApply) return
  finish()
})

// A virtual instrument's outChannels can also change from outside this
// canvas — a MIDI Learn-mapped Multi-CH out button firing (see vi_multich_
// fields in useMidiCCListener.js) writes straight to the store's
// registration. That bypasses each canvas node's own outChannels copy
// (only ever loaded from the store at mount/reload), so the grid's ON/OFF
// highlighting would otherwise go stale until the canvas reloads. Mirror
// the store's value back in whenever it disagrees with the canvas.
const viOutChannelsSignature = computed(() => {
  const regs = midiStore.routingConfig?.registrations ?? {}
  return JSON.stringify(midiStore.virtualInstruments.map(v => regs[v.name]?.outChannels ?? []))
})
watch(viOutChannelsSignature, () => {
  const regs = midiStore.routingConfig?.registrations ?? {}
  for (const node of canvasNodes.value) {
    if (node.type !== 'virtual') continue
    const storeChannels = regs[node.name]?.outChannels ?? []
    if (JSON.stringify(storeChannels) !== JSON.stringify(node.outChannels ?? [])) {
      node.outChannels = [...storeChannels]
    }
  }
})

// ── Sidebar section collapse state ──
const showDevicesSection = ref(true)
const showAppsSection    = ref(true)

// ── Named saved canvas configurations ──
const showConfigsMenu  = ref(false)
const newConfigName    = ref('')
const currentConfigName = ref('')   // name of the loaded/last-saved config, shown in the footer

// Persist whichever config is active so a page reload can restore the label
// (not the canvas — initFromStore() already correctly rebuilds the canvas
// from the live routing state, which reflects any edits made after loading
// this config; re-loading the named config's own saved snapshot here could
// silently discard those). Whatever sets currentConfigName — load, save,
// overwrite, or clearing it — flows through this one watcher instead of
// each call site remembering to persist it individually.
watch(currentConfigName, (name) => {
  midiFlowConfigsStore.setLastConfigName(name)
})

function cloneCanvas() {
  return {
    nodes:  JSON.parse(JSON.stringify(canvasNodes.value)),
    cables: JSON.parse(JSON.stringify(cables.value)),
  }
}

function saveCurrentConfig() {
  const name = newConfigName.value.trim()
  if (!name) return
  const { nodes, cables: c } = cloneCanvas()
  midiFlowConfigsStore.saveConfig(name, nodes, c)
  currentConfigName.value = name
  newConfigName.value = ''
  askControllers(name)
}

// Overwrite an existing saved config with the current canvas state — the
// floppy-icon "quick save" action, as opposed to saveCurrentConfig()'s
// "save as" (which names a new or different entry).
function overwriteConfig(name) {
  const { nodes, cables: c } = cloneCanvas()
  midiFlowConfigsStore.saveConfig(name, nodes, c)
  currentConfigName.value = name
  askControllers(name)
}

// ── Projects (core/projects.ts): saving a setup asks which controllers go with it ──
// The answer updates the current project (same name) or makes a new one (another name).
// The same setup can be in several projects, with different controllers.
const currentProjectName = computed(() => currentProject.value?.name ?? '')
const controllerPresetChoices = computed(() => designerPresets.value.filter(p => p.id !== AUTOSAVE_CONTROLLER_ID))
/** The "controllers for this setup" step of the menu: { setup, name, ids } or null. */
const associating = ref(null)

function askControllers(setup) {
  const existing = new Set(controllerPresetChoices.value.map(p => p.id))
  associating.value = {
    setup,
    name: currentProjectName.value || setup,
    ids: uiStore.enabledControllerDesignerPresetIds.filter(id => existing.has(id)),
  }
  showConfigsMenu.value = true
}

function toggleAssociated(id) {
  const a = associating.value
  if (!a) return
  a.ids = a.ids.includes(id) ? a.ids.filter(x => x !== id) : [...a.ids, id]
}

function saveProjectFromStep() {
  const a = associating.value
  if (!a || !a.name.trim()) return
  saveSetupAsProject(a.name, a.setup, a.ids)
  associating.value = null
  showConfigsMenu.value = false
}

function skipProjectStep() {
  associating.value = null
  showConfigsMenu.value = false
}

// A setup picked in the menu: loaded in the canvas (the current project now uses it).
function pickConfig(name) {
  loadConfig(name)
}

// A setup to load asked from outside (a project loaded from the footer).
watch(() => midiFlowConfigsStore.loadRequest, (req) => {
  if (req && midiFlowConfigsStore.hasConfig(req.name)) loadConfig(req.name)
})

function loadConfig(name) {
  const entry = midiFlowConfigsStore.getConfig(name)
  if (!entry) return
  canvasNodes.value = JSON.parse(JSON.stringify(entry.nodes))
  cables.value      = JSON.parse(JSON.stringify(entry.cables))
  // Register any Note Latch instance nodes in the store so their panels and
  // per-instance state exist even before anything is cabled.
  for (const node of canvasNodes.value) {
    if (node.sourceId && isNoteLatchSourceKey(node.sourceId)) {
      noteLatchStore.ensureInstance(node.sourceId, node.name)
    }
    if (node.sourceId && isKeyboardSplitSourceKey(node.sourceId)) keyboardSplitStore.ensureInstance(node.sourceId)
  }
  // If a stale save has two virtual nodes for the same instrument with
  // outChannels set on both, keep only the first one's channels so that
  // isMultiChBlocked is correctly one-sided and finish() doesn't overwrite.
  const seenVirtual = new Set()
  for (const node of canvasNodes.value) {
    if (node.type !== 'virtual' || !(node.outChannels?.length > 0)) continue
    if (seenVirtual.has(node.name)) node.outChannels = []
    else seenVirtual.add(node.name)
  }
  let maxId = Math.max(0, ...canvasNodes.value.map(n => n.id), ...cables.value.map(c => c.id))
  // two nodes with one id (a node added from outside, then one here, before newId): the later one renumbered
  const seenIds = new Set()
  for (const node of canvasNodes.value) {
    if (seenIds.has(node.id)) node.id = ++maxId
    seenIds.add(node.id)
  }
  nextId = maxId + 1
  currentConfigName.value = name
  showConfigsMenu.value = false
}

watch(showConfigsMenu, open => { if (!open) associating.value = null })

function deleteConfigEntry(e, name) {
  e.stopPropagation()
  midiFlowConfigsStore.deleteConfig(name)
  if (currentConfigName.value === name) currentConfigName.value = ''
}

onMounted(() => {
  window.addEventListener('mouseup', onCanvasMouseup)
  // Reload the last-used saved configuration's own snapshot on startup —
  // takes priority over deriving the canvas from the live routing state,
  // so a reload always lands back on exactly what was last explicitly
  // saved/loaded, discarding any unsaved live edits from before the reload.
  const lastName = midiFlowConfigsStore.lastConfigName
  if (lastName && midiFlowConfigsStore.hasConfig(lastName)) {
    loadConfig(lastName)
  } else if (!canvasNodes.value.length) {
    withSuppressedAutoApply(() => initFromStore())
  }
  // the setup is loaded (main.js: the last workspace comes in, Home goes)
  nextTick(() => window.dispatchEvent(new CustomEvent('midi-flow-ready')))
})
onUnmounted(() => window.removeEventListener('mouseup', onCanvasMouseup))

// One-shot: silently activate (open hidden) any app panels — and the FM-1 Emulator — that have canvas
// nodes, so configured apps e.g. ChordProgSequencer process MIDI from the
// moment the flow loads without showing their UI windows.
const _silentActivated = ref(false)
watch(canvasNodes, (nodes) => {
  if (_silentActivated.value || !nodes?.length) return
  _silentActivated.value = true
  for (const node of nodes) {
    // Not loaded at startup (user's choice, 2026-11-09): the FM-1 Emulator (heavy; open it from the
    // launcher or the DECK when needed) and the Arpeggiator (its panel has no hidden mode: it showed
    // up as a modal). Their cables work once they are opened.
    if (node.name === FM1_OUTPUT && !node.sourceId) continue
    if (!node.sourceId) continue
    const panelId = APP_PANEL_ID[node.sourceId]
    // (Keyboard Split, Chord Root, MIDI Looper: their engines run without the panel — nothing to open)
    if (panelId && panelId !== 'arp' && panelId !== 'keyboard-split' && panelId !== 'chord-root' && panelId !== 'midi-looper') uiStore.openSilentPanel(panelId)
  }
}, { immediate: true })

// ── SVG bezier path ──
function bezier(x1, y1, x2, y2) {
  const cx = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${cx} ${y1} ${cx} ${y2} ${x2} ${y2}`
}

function cablePath(cable) {
  const from = canvasNodes.value.find(n => n.id === cable.fromId)
  const to   = canvasNodes.value.find(n => n.id === cable.toId)
  if (!from || !to) return ''
  const p1 = outPos(from), p2 = inPos(to)
  return bezier(p1.x, p1.y, p2.x, p2.y)
}

function isAppCable(cable) {
  return !!canvasNodes.value.find(n => n.id === cable.fromId)?.sourceId
}

// ── Note-range filter popover (any cable landing on an app's IN port —
// device→app or app→app — gets the editable filter instead of click-to-
// delete; "keyboard split" for device sources, same idea for app sources) ──
function isDeviceToAppCable(cable) {
  const to = canvasNodes.value.find(n => n.id === cable.toId)
  return !!(to && to.sourceId)
}

// Device→device cables (Controller → Instrument, real or virtual) — also
// filterable, enforced in the hardware Thru path (see
// MidiRouter.routeMessageToOutputs / MidiService.routeMessageToVirtualOutputs)
// rather than an app's own input gate, since neither end is an app.
function isHwToHwCable(cable) {
  return !isAppCable(cable) && !isDeviceToAppCable(cable)
}

// The note name of a Note Range value as typed (60 → C4), '—' while it isn't a valid note
const rangeNoteName = v => (Number.isInteger(v) && v >= 0 && v <= 127 ? noteLabel(v) : '—')

// A note range, a channel filter or the cable's own OUT channels (filter.outChannels, into a device only)
function cableHasActiveFilter(cable) {
  const f = cable.filter
  return !!f && (f.lowNote > 0 || f.highNote < 127 || (f.channels && f.channels.length > 0) || (f.outChannels && f.outChannels.length > 0))
}

// The cable is the routing unit: its OUT channels pick the parts of the device it lands on. A
// multipart device (virtual instrument, registry type instrument-multi, Multi-timbral on) takes
// several (layered); any other works as one part — one channel.
function isMultipartNode(node) {
  if (!node || node.sourceId) return false
  if (node.type === 'virtual' || node.type === 'instrument-multi') return true
  return !!midiStore.routingConfig?.registrations?.[node.name]?.isMulti
}

// The filter as routed: a single-part device keeps only the first OUT channel picked (e.g. one
// chosen while the device was still multipart).
function routedFilter(cable, dst) {
  const f = cable.filter
  if (!f?.outChannels || f.outChannels.length <= 1 || isMultipartNode(dst)) return f
  return { ...f, outChannels: [Math.min(...f.outChannels)] }
}

function openVirtualDevicePanel(name) {
  useVirtualDeviceStore().selectedDevice = name
  uiStore.openPanel('virtual-device')
}

const editingCableMultipart = computed(() =>
  !!editingCable.value && isMultipartNode(canvasNodes.value.find(n => n.id === editingCable.value.toId)))

function toggleCableOutChannel(ch) {
  const f = editingCable.value?.filter
  if (!f) return
  const current = f.outChannels ?? []
  if (current.includes(ch)) f.outChannels = current.filter(c => c !== ch)
  else f.outChannels = editingCableMultipart.value ? [...current, ch].sort((a, b) => a - b) : [ch]
}

function isCableFilterable(cable) {
  return isDeviceToAppCable(cable) || isHwToHwCable(cable) || (isAppCable(cable) && !isDeviceToAppCable(cable))
}

const editingCableId = ref(null)

function onCableClick(cable) {
  if (isCableFilterable(cable)) {
            if (!cable.filter) cable.filter = { lowNote: 0, highNote: 127 }
            editingCableId.value = editingCableId.value === cable.id ? null : cable.id
  } else {
    removeCable(cable.id)
  }
}

function cableMidpoint(cable) {
  const from = canvasNodes.value.find(n => n.id === cable.fromId)
  const to   = canvasNodes.value.find(n => n.id === cable.toId)
  if (!from || !to) return { x: 0, y: 0 }
  const p1 = outPos(from), p2 = inPos(to)
  return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
}

const editingCable = computed(() => cables.value.find(c => c.id === editingCableId.value) ?? null)
const editingCablePos = computed(() => editingCable.value ? cableMidpoint(editingCable.value) : { x: 0, y: 0 })

function removeEditingCable() {
  if (editingCable.value) removeCable(editingCable.value.id)
  editingCableId.value = null
}

function toggleCableChannel(ch) {
  if (!editingCable.value) return
  if (!editingCable.value.filter.channels) editingCable.value.filter.channels = []
  const idx = editingCable.value.filter.channels.indexOf(ch)
  if (idx === -1) editingCable.value.filter.channels.push(ch)
  else editingCable.value.filter.channels.splice(idx, 1)
}

// "From → To": the cable's ends by name (data-cable-filter, for the guide screenshots)
function cableEndNames(cable) {
  const name = id => canvasNodes.value.find(n => n.id === id)?.name ?? '?'
  return `${name(cable.fromId)} → ${name(cable.toId)}`
}

function pendingPath() {
  if (!pendingCable.value) return ''
  const from = canvasNodes.value.find(n => n.id === pendingCable.value.fromId)
  if (!from) return ''
  const p1 = outPos(from)
  return bezier(p1.x, p1.y, pendingCable.value.mx, pendingCable.value.my)
}
</script>

<template>
  <div v-show="uiStore.isMidiFlowOpen && !isMinimized" data-midi-flow class="fixed select-none" :style="panelStyle" @mousedown.capture="bringToFront">
    <!-- resize handles -->
    <div class="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize z-50" @mousedown.stop="onResizeStart($event, 'se')" />
    <div class="absolute bottom-0 left-3 right-4 h-1.5 cursor-s-resize z-50"  @mousedown.stop="onResizeStart($event, 's')" />
    <div class="absolute top-3 bottom-4 right-0 w-1.5 cursor-e-resize z-50"   @mousedown.stop="onResizeStart($event, 'e')" />

    <div class="h-full flex flex-col bg-neutral-950 border border-synth-neon/30 rounded-2xl overflow-hidden shadow-2xl">

      <!-- Header (ui/PanelHeader: the common header) -->
      <PanelHeader title="MIDI Flow" :icon="Cable" accent="text-synth-neon"
                   @mousedown="onDragStart" @close="uiStore.isMidiFlowOpen = false" @minimize="toggleMinimize" @maximize="maximize">
        <!-- Tabs: the project's two first parts -->
        <div class="flex gap-1 bg-neutral-900 border border-neutral-800 rounded-lg p-0.5 shrink-0" @mousedown.stop>
          <button
            @click="activeTab = 'routing'"
            class="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-md transition-colors"
            :class="activeTab === 'routing' ? 'bg-synth-neon text-black' : 'text-neutral-500 hover:text-white'"
            title="Routing: who plays what (devices, controllers, apps, cables)"
          >Routing</button>
          <button
            @click="activeTab = 'control'"
            data-flow-tab="control"
            class="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-md transition-colors"
            :class="activeTab === 'control' ? 'bg-violet-500 text-white' : 'text-neutral-500 hover:text-white'"
            title="Control: what each controller does, in the project's control sets"
          >Control</button>
        </div>
        <!-- <div class="flex gap-1 bg-neutral-900 border border-neutral-800 rounded-lg p-0.5" @mousedown.stop>
          <button
            @click="activeTab = 'routing'"
            class="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-md transition-colors"
            :class="activeTab === 'routing' ? 'bg-synth-neon text-black' : 'text-neutral-500 hover:text-white'"
          >Routing</button>
          <button
            @click="activeTab = 'sync'"
            class="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-md transition-colors"
            :class="activeTab === 'sync' ? 'bg-synth-neon text-black' : 'text-neutral-500 hover:text-white'"
          >Sync Flow</button>
        </div> -->
        <span v-if="activeTab === 'routing'" class="text-[9px] font-mono text-neutral-600 truncate min-w-0">
          Drag devices → canvas &nbsp;·&nbsp; OUT● → ●IN to connect &nbsp;·&nbsp; click cable to remove
        </span>
        <template #actions>

        <!-- Saved canvas configurations -->
        <div v-if="activeTab === 'routing'" class="relative shrink-0">
          <button
            @click="showConfigsMenu = !showConfigsMenu"
            data-flow-configs
            :class="showConfigsMenu ? 'text-synth-neon' : 'text-neutral-400 hover:text-synth-neon'"
            class="flex items-center gap-1 p-1 transition-colors"
            title="Saved configurations"
          >
            <FolderOpen class="w-4 h-4" />
            <ChevronDown class="w-3 h-3" />
          </button>

          <div v-if="showConfigsMenu">
            <div class="fixed inset-0 z-40" @click="showConfigsMenu = false" />
            <div data-flow-configs-menu class="absolute top-full right-0 mt-2 w-72 bg-neutral-900 border border-neutral-800 rounded-lg shadow-xl z-50 overflow-hidden">
              <!-- After a save: which controllers go with this setup (a project) -->
              <div v-if="associating" class="p-2.5 flex flex-col gap-2">
                <div class="text-[9px] font-black uppercase tracking-widest text-violet-400">Controllers for this setup</div>
                <div class="text-[9px] font-mono text-neutral-500">
                  Setup <span class="text-white">{{ associating.setup }}</span> saved. Tick the Controller Designer presets to use with it. The project's name: the current one to update it, another to make a new project.
                </div>
                <div class="max-h-40 overflow-y-auto custom-scrollbar flex flex-col border border-neutral-800 rounded">
                  <div v-if="!controllerPresetChoices.length" class="px-2 py-3 text-center text-[9px] font-mono text-neutral-700 uppercase tracking-widest">
                    No Controller Designer presets
                  </div>
                  <label
                    v-for="cp in controllerPresetChoices"
                    :key="cp.id"
                    class="flex items-center gap-2 px-2 py-1.5 cursor-pointer hover:bg-neutral-800/60"
                  >
                    <input type="checkbox" :checked="associating.ids.includes(cp.id)" @change="toggleAssociated(cp.id)" class="accent-violet-500" />
                    <span class="min-w-0 flex-1">
                      <span class="block text-[10px] font-bold text-white truncate">{{ cp.name }}</span>
                      <span class="block text-[8px] font-mono text-neutral-600 truncate">{{ cp.assignedDevice || 'no device' }}</span>
                    </span>
                  </label>
                </div>
                <div class="flex items-center gap-1.5">
                  <input
                    v-model="associating.name"
                    type="text"
                    placeholder="Project name…"
                    @keydown.enter="saveProjectFromStep"
                    class="flex-1 min-w-0 bg-black border border-neutral-700 rounded px-2 py-1 text-[10px] text-white font-mono outline-none focus:border-violet-500/60 placeholder:text-neutral-700"
                  />
                </div>
                <div class="flex items-center justify-end gap-1.5">
                  <button
                    @click="skipProjectStep"
                    class="px-2 py-1 rounded text-neutral-400 text-[9px] font-black uppercase tracking-wider hover:text-white transition-colors"
                    title="Keep the setup only, no project"
                  >Setup only</button>
                  <button
                    @click="saveProjectFromStep"
                    :disabled="!associating.name.trim()"
                    class="flex items-center gap-1 px-2 py-1 rounded bg-violet-500/10 border border-violet-500/30 text-violet-300 text-[9px] font-black uppercase tracking-wider hover:bg-violet-500/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Save the project (setup + these controllers); a project of the same name is updated"
                  >
                    <Save class="w-2.5 h-2.5" /> Save project
                  </button>
                </div>
              </div>
              <template v-else>
              <div class="p-2.5 border-b border-neutral-800 flex items-center gap-1.5">
                <input
                  v-model="newConfigName"
                  type="text"
                  placeholder="Config name…"
                  @keydown.enter="saveCurrentConfig"
                  class="flex-1 min-w-0 bg-black border border-neutral-700 rounded px-2 py-1 text-[10px] text-white font-mono outline-none focus:border-synth-neon/60 placeholder:text-neutral-700"
                />
                <button
                  @click="saveCurrentConfig"
                  :disabled="!newConfigName.trim()"
                  title="Save current canvas as a new configuration"
                  class="shrink-0 flex items-center gap-1 px-2 py-1 rounded bg-synth-neon/10 border border-synth-neon/30 text-synth-neon text-[9px] font-black uppercase tracking-wider hover:bg-synth-neon/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Save class="w-2.5 h-2.5" /> Save
                </button>
              </div>
              <div class="max-h-64 overflow-y-auto custom-scrollbar">
                <div v-if="!midiFlowConfigsStore.configs.length" class="px-3 py-4 text-center text-[9px] font-mono text-neutral-700 uppercase tracking-widest">
                  No saved configurations
                </div>
                <button
                  v-for="cfg in midiFlowConfigsStore.configs"
                  :key="cfg.name"
                  @click="pickConfig(cfg.name)"
                  class="group w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-neutral-800/60 transition-colors"
                >
                  <span class="min-w-0">
                    <span class="flex items-center gap-1 min-w-0">
                      <span class="block text-[10px] font-bold text-white truncate">{{ cfg.name }}</span>
                      <span v-if="cfg.name === currentConfigName" class="shrink-0 text-[7px] font-black uppercase tracking-wider px-1 py-0.5 rounded bg-synth-neon/15 text-synth-neon">Current</span>
                    </span>
                    <span class="block text-[8px] font-mono text-neutral-600">{{ cfg.nodes.length }} nodes · {{ cfg.cables.length }} cables</span>
                  </span>
                  <span class="shrink-0 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                    <span
                      @click.stop="overwriteConfig(cfg.name)"
                      class="text-neutral-600 hover:text-synth-neon transition-colors"
                      title="Overwrite with current canvas"
                    >
                      <Save class="w-3 h-3" />
                    </span>
                    <span
                      @click.stop="deleteConfigEntry($event, cfg.name)"
                      class="text-neutral-600 hover:text-red-400 transition-colors"
                      title="Delete this configuration"
                    >
                      <Trash2 class="w-3 h-3" />
                    </span>
                  </span>
                </button>
              </div>
              </template>
            </div>
          </div>
        </div>

        <button v-if="activeTab === 'routing'" @click="reloadConfig" title="Reload config" class="p-1 text-neutral-400 hover:text-synth-neon transition-colors shrink-0">
          <RefreshCw class="w-4 h-4" />
        </button>
        <button
          @click="uiStore.isMidiControllerDesignerOpen = !uiStore.isMidiControllerDesignerOpen"
          :class="uiStore.isMidiControllerDesignerOpen ? 'text-violet-400' : 'text-neutral-400 hover:text-violet-400'"
          class="p-1 transition-colors shrink-0"
          title="Controller Designer"
        >
          <Gamepad2 class="w-4 h-4 hover:text-synth-neon" />
        </button>
        <button
          @click="openMidiSettings"
          class="p-1 text-neutral-400 hover:text-synth-neon transition-colors shrink-0"
          title="MIDI Settings"
        >
          <Settings class="w-4 h-4" />
        </button>
        </template>
      </PanelHeader>

      <!-- Control tab -->
      <div v-if="activeTab === 'control'" class="flex-1 overflow-hidden flex flex-col min-h-0">
        <ControlFlowView :canvas-nodes="canvasNodes" />
      </div>

      <!-- Sync Flow tab -->
      <div v-show="activeTab === 'sync'" class="flex-1 overflow-hidden">
        <MidiSyncFlow />
      </div>

      <!-- Routing tab body -->
      <div v-show="activeTab === 'routing'" class="flex flex-1 overflow-hidden">

        <!-- Sidebar -->
        <div class="w-44 shrink-0 bg-neutral-900/40 border-r border-neutral-800 flex flex-col overflow-y-auto custom-scrollbar p-3 gap-1.5">

          <!-- MIDI Devices -->
          <div class="flex items-center justify-between px-1 group bg-red-900/60 p-1 rounded">
            <button
              @click="showDevicesSection = !showDevicesSection"
              class="flex items-center gap-1 flex-1 min-w-0"
            >
              <span class="text-[8px] font-bold uppercase tracking-widest text-neutral-300 group-hover:text-neutral-400 transition-colors">MIDI Devices</span>
              <ChevronDown
                class="w-3 h-3 text-neutral-600 group-hover:text-neutral-400 transition-transform shrink-0"
                :class="showDevicesSection ? '' : '-rotate-90'"
              />
            </button>
            <button
              @click.stop="uiStore.openPanel('midi-devices')"
              class="shrink-0 text-neutral-400 hover:text-synth-neon transition-colors"
              title="Open MIDI Devices panel"
            >
              <Network class="w-3 h-3" />
            </button>
          </div>
          <template v-if="showDevicesSection">
            <div v-if="!allDevices.length" class="text-[9px] text-neutral-700 font-mono text-center pt-2">
              No devices detected
            </div>
            <template v-for="g in deviceGroups" :key="g.key">
              <div class="flex items-center gap-1.5 px-1 mt-1.5 text-[8px] font-black uppercase tracking-widest" :class="typeMeta(g.types[0]).text">
                <component :is="typeMeta(g.types[0]).icon" class="w-2.5 h-2.5" />{{ g.label }}
                <span class="text-neutral-600 font-mono">{{ g.devices.length }}</span>
              </div>
              <div
                v-for="dev in g.devices"
                :key="dev.name"
                draggable="true"
                @dragstart="onSidebarDragStart($event, dev)"
                class="flex flex-col gap-1 px-3 py-2 rounded-lg border border-l-2 border-neutral-800 bg-neutral-900 hover:bg-neutral-800/60 cursor-grab active:cursor-grabbing transition-colors"
                :class="typeMeta(dev.type).accent"
                :title="typeMeta(dev.type).label + ' — drag onto the canvas'"
              >
                <span class="flex items-center gap-1.5 min-w-0">
                  <component :is="typeMeta(dev.type).icon" class="w-2.5 h-2.5 shrink-0" :class="typeMeta(dev.type).text" />
                  <span class="text-[9px] font-mono font-bold text-white truncate leading-tight">{{ dev.name }}</span>
                </span>
                <div class="flex gap-1">
                  <span v-if="dev.hasIn"  class="text-[7px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 uppercase tracking-wide">IN</span>
                  <span v-if="dev.hasOut" class="text-[7px] font-bold px-1.5 py-0.5 rounded bg-synth-neon/20 text-synth-neon uppercase tracking-wide">OUT</span>
                </div>
              </div>
            </template>
          </template>
        </div>

        <!-- Canvas -->
        <div
          ref="canvasEl"
          class="relative flex-1 overflow-auto custom-scrollbar"
          style="background-color:#09090b; background-image:radial-gradient(circle,#121212 1px,transparent 1px); background-size:24px 24px;"
          @dragover.prevent
          @drop="onCanvasDrop"
          @mousemove="onCanvasMousemove"
          @mouseup="onCanvasMouseup"
        >
          <!-- Empty hint -->
          <div v-if="!canvasNodes.length" class="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span class="text-[10px] font-mono text-neutral-700 uppercase tracking-widest">Drag devices here to build your routing</span>
          </div>

          <!-- SVG cable layer -->
          <svg
            class="absolute inset-0 w-full h-full overflow-visible"
            style="pointer-events:none; z-index:1"
          >
            <g v-for="cable in cables" :key="cable.id">
              <!-- wide invisible hit area -->
              <path
                :d="cablePath(cable)"
                fill="none" stroke="transparent" stroke-width="14"
                style="pointer-events:stroke; cursor:pointer;"
                @click="onCableClick(cable)"
              />
              <!-- visible cable -->
              <path
                :d="cablePath(cable)"
                fill="none"
                :stroke="isDeviceToAppCable(cable) ? '#3b82f6' : (isAppCable(cable) ? '#8b5cf6' : '#a3e635')"
                stroke-width="2" stroke-opacity="0.65"
                :stroke-dasharray="isCableFilterable(cable) && cableHasActiveFilter(cable) ? '5 3' : null"
                style="pointer-events:none;"
              />
            </g>
            <!-- pending cable while dragging -->
            <path
              v-if="pendingCable"
              :d="pendingPath()"
              fill="none" stroke="#a3e635" stroke-width="2" stroke-opacity="0.4" stroke-dasharray="6 4"
            />
          </svg>

          <!-- Filter icon — a dedicated, always-visible click target for each
               device→app cable's note-range popover. Clicking the thin cable
               line itself can be finicky near the ports (a mousedown that
               starts on/near a port is a drag gesture, not a click), so this
               gives a reliable button instead. -->
          <button
            v-for="cable in cables.filter(isCableFilterable)"
            :key="'filter:' + cable.id"
            @click.stop="onCableClick(cable)"
            @mousedown.stop
            :data-cable-filter="cableEndNames(cable)"
            class="absolute z-20 w-5 h-5 rounded-full border flex items-center justify-center transition-colors"
            :class="cableHasActiveFilter(cable)
              ? 'bg-blue-500/30 border-blue-400/60 text-blue-200 hover:bg-blue-500/50'
              : 'bg-neutral-900 border-neutral-700 text-neutral-500 hover:text-blue-300 hover:border-blue-400/50'"
            :style="{ left: cableMidpoint(cable).x + 'px', top: cableMidpoint(cable).y + 'px', transform: 'translate(-50%, -50%)' }"
            title="Set note-range / channel filter"
          >
            <Filter class="w-2.5 h-2.5" />
          </button>

          <!-- Note-range + channel filter popover (device→app and hw→hw cables) -->
          <template v-if="editingCable">
            <div class="fixed inset-0 z-30" @click="editingCableId = null" />
            <div
              data-cable-popover
              class="absolute z-40 bg-neutral-900 border border-neutral-700 rounded-lg shadow-xl p-2.5 flex flex-col gap-2"
              :style="{ left: editingCablePos.x + 'px', top: editingCablePos.y + 'px', transform: 'translate(-50%, -50%)' }"
              @mousedown.stop
            >
              <div class="flex items-center justify-between gap-4">
                <span class="text-[8px] font-mono text-neutral-500 uppercase tracking-widest">Note Range</span>
                <button @click="editingCableId = null" class="text-neutral-600 hover:text-white transition-colors">
                  <X class="w-3 h-3" />
                </button>
              </div>
              <div class="flex items-end gap-2">
                <div class="flex flex-col gap-0.5">
                  <span class="text-[7px] font-bold uppercase tracking-widest text-neutral-500">Low
                    <span class="ml-1 normal-case tracking-normal text-[9px] font-mono text-synth-neon/80" title="The note of this value (60 = C4)">{{ rangeNoteName(editingCable.filter.lowNote) }}</span></span>
                  <input
                    type="number" min="0" max="127" v-model.number="editingCable.filter.lowNote"
                    class="w-14 bg-black border border-neutral-700 rounded px-1.5 py-1 text-[10px] text-white font-mono outline-none focus:border-synth-neon/60"
                  />
                </div>
                <span class="text-neutral-700 pb-1.5">–</span>
                <div class="flex flex-col gap-0.5">
                  <span class="text-[7px] font-bold uppercase tracking-widest text-neutral-500">High
                    <span class="ml-1 normal-case tracking-normal text-[9px] font-mono text-synth-neon/80" title="The note of this value (60 = C4)">{{ rangeNoteName(editingCable.filter.highNote) }}</span></span>
                  <input
                    type="number" min="0" max="127" v-model.number="editingCable.filter.highNote"
                    class="w-14 bg-black border border-neutral-700 rounded px-1.5 py-1 text-[10px] text-white font-mono outline-none focus:border-synth-neon/60"
                  />
                </div>
              </div>
              <div class="border-t border-neutral-800 pt-2 flex flex-col gap-1.5">
                <div class="flex items-center justify-between gap-4">
                  <span class="text-[8px] font-mono text-neutral-500 uppercase tracking-widest">MIDI Ch.</span>
                  <button
                    v-if="editingCable.filter.channels && editingCable.filter.channels.length > 0"
                    @click="editingCable.filter.channels = []"
                    class="text-[7px] font-black uppercase tracking-wider text-neutral-600 hover:text-white transition-colors"
                    title="Clear channel filter (pass all)"
                  >Clear</button>
                </div>
                <div class="flex gap-1 flex-wrap max-w-[300px]">
                  <button
                    v-for="ch in 16" :key="ch"
                    @click="toggleCableChannel(ch - 1)"
                    class="w-8 h-7 rounded text-[10px] font-mono font-bold transition-colors"
                    :class="(editingCable.filter.channels || []).includes(ch - 1)
                      ? 'bg-blue-500/40 text-blue-200 border border-blue-400/50'
                      : 'bg-black text-neutral-400 border border-neutral-800 hover:border-neutral-600'"
                  >{{ ch }}</button>
                </div>
              </div>
              <!-- The cable's own OUT channels: what this connection sends on, over the device's OUT ch /
                   Multi-CH (e.g. Sequencer → FM-1 on CH 2 and a keyboard → FM-1 on CH 3). Several
                   (layered parts) on a multipart device, one on any other. -->
              <div v-if="!isDeviceToAppCable(editingCable)" class="border-t border-neutral-800 pt-2 flex flex-col gap-1.5">
                <div class="flex items-center justify-between gap-4">
                  <span class="text-[8px] font-mono text-neutral-500 uppercase tracking-widest"
                    :title="editingCableMultipart ? 'Channels this connection sends on (several: layered parts). None: the device OUT ch' : 'Channel this connection sends on (single-part device). None: the device OUT ch'"
                  >Out Ch.{{ editingCableMultipart ? ' · multipart' : '' }}</span>
                  <button
                    v-if="editingCable.filter.outChannels && editingCable.filter.outChannels.length > 0"
                    @click="editingCable.filter.outChannels = []"
                    class="text-[7px] font-black uppercase tracking-wider text-neutral-600 hover:text-white transition-colors"
                    title="Back to the device's OUT ch"
                  >Device</button>
                  <span v-else class="text-[7px] font-mono uppercase tracking-wider text-neutral-600">Device</span>
                </div>
                <div class="flex gap-1 flex-wrap max-w-[300px]">
                  <button
                    v-for="ch in 16" :key="ch"
                    @click="toggleCableOutChannel(ch - 1)"
                    class="w-8 h-7 rounded text-[10px] font-mono font-bold transition-colors"
                    :class="(editingCable.filter.outChannels || []).includes(ch - 1)
                      ? 'bg-amber-500/40 text-amber-200 border border-amber-400/50'
                      : 'bg-black text-neutral-400 border border-neutral-800 hover:border-neutral-600'"
                  >{{ ch }}</button>
                </div>
              </div>
              <button
                @click="removeEditingCable"
                class="flex items-center justify-center gap-1 text-[8px] font-black uppercase tracking-wider text-red-400/80 hover:text-red-400 transition-colors pt-1.5 border-t border-neutral-800"
              >
                <X class="w-2.5 h-2.5" /> Remove Connection
              </button>
            </div>
          </template>

          <!-- Nodes -->
          <div
            v-for="node in canvasNodes"
            :key="node.id"
            :data-flow-node="node.name"
            class="absolute rounded-xl bg-neutral-950"
            :style="{ left: node.x + 'px', top: node.y + 'px', width: nodeWidth(node) + 'px', zIndex: node.id === topNodeId ? 10 : 2 }"
            @mousedown="onNodeMousedown($event, node)"
          >
            <!-- IN port (hardware, or an app that supports MIDI IN) -->
            <svg
              v-if="!node.sourceId || node.hasIn"
              class="absolute"
              :style="{ left: '-9px', top: (PORT_Y - 10) + 'px', width: '18px', height: '18px', zIndex: 3, pointerEvents: 'all', cursor: 'crosshair' }"
              @mouseup.stop="onInPortMouseup($event, node)"
            >
              <circle cx="9" cy="9" r="5" fill="#0f172a" stroke="#3b82f6" stroke-width="2" />
              <title>IN</title>
            </svg>

            <!-- Card -->
            <div
              class="rounded-xl overflow-hidden shadow-xl transition-colors cursor-grab active:cursor-grabbing border"
              :class="node.sourceId
                ? 'bg-purple-950/30 border-purple-800/50 w-[160px] hover:border-purple-500/50'
                : typeMeta(node.type).card"
            >
              <!-- Card header -->
              <div
                class="flex items-center justify-between border-b"
                :class="node.sourceId
                  ? 'bg-purple-900/30 border-purple-900/50 px-2 py-1.5'
                  : typeMeta(node.type).header + ' px-3 py-2'"
              >
                <span class="flex items-center gap-1.5 flex-1 pr-2 min-w-0">
                  <component v-if="node.sourceId" :is="appIconFor(node.sourceId)" class="w-3 h-3 text-purple-400 shrink-0" />
                  <component v-else :is="typeMeta(node.type).icon" class="w-3 h-3 shrink-0" :class="typeMeta(node.type).text" />
                  <span class="text-[9px] font-mono font-bold truncate leading-tight"
                    :class="node.sourceId ? 'text-purple-200' : 'text-white'"
                  >{{ node.name }}</span>
                </span>
                <span class="flex items-center gap-1.5 shrink-0">
                  <button
                    v-if="node.sourceId && (APP_PANEL_ID[node.sourceId] || isNoteLatchSourceKey(node.sourceId) || isKeyboardSplitSourceKey(node.sourceId))"
                    @click.stop="openApp(node.sourceId)"
                    class="text-purple-400/70 hover:text-purple-300 transition-colors"
                    title="Open app"
                  >
                    <ExternalLink class="w-3 h-3" />
                  </button>
                  <button
                    v-if="!node.sourceId && node.type !== 'controller'"
                    @click.stop="openDevicePc(node.name)"
                    class="transition-colors"
                    :class="typeMeta(node.type).text + ' opacity-70 hover:opacity-100'"
                    title="Open Program Change panel"
                  >
                    <ExternalLink class="w-3 h-3" />
                  </button>
                  <button
                    v-if="!node.sourceId && node.hasIn"
                    @click.stop="reconnectDevice(node)"
                    :disabled="reconnectingNodes.has(node.id)"
                    :title="reconnectingNodes.has(node.id) ? 'Reconnecting…' : 'Reconnect MIDI input (fixes stale connection after reload)'"
                    class="transition-colors disabled:opacity-40"
                    :class="typeMeta(node.type).text + ' opacity-70 hover:opacity-100'"
                  >
                    <RefreshCw class="w-3 h-3" :class="reconnectingNodes.has(node.id) ? 'animate-spin' : ''" />
                  </button>
                  <button
                    v-if="node.type === 'virtual'"
                    @click.stop="toggleVirtualInstrumentOnline(node)"
                    class="transition-colors"
                    :class="isVirtualInstrumentOnline(node.name) ? 'text-emerald-400 hover:text-emerald-300' : 'text-neutral-600 hover:text-neutral-400'"
                    :title="isVirtualInstrumentOnline(node.name) ? 'Online — click to mark offline' : 'Offline — click to mark online'"
                  >
                    <Power class="w-3 h-3" />
                  </button>
                  <button
                    v-if="node.type === 'virtual'"
                    @click.stop="openVirtualDevicePanel(node.name)"
                    class="transition-colors"
                    :class="typeMeta(node.type).text + ' opacity-70 hover:opacity-100'"
                    title="Open in Virtual Device (preset, controls, sounds)"
                  >
                    <SlidersHorizontal class="w-3 h-3" />
                  </button>
                  <button
                    v-if="!node.sourceId"
                    @click.stop="toggleNodeCollapsed(node)"
                    class="transition-colors"
                    :class="typeMeta(node.type).text + ' opacity-70 hover:opacity-100'"
                    :title="node.collapsed ? 'Show full device card' : 'Show header only'"
                  >
                    <ChevronDown class="w-3 h-3 transition-transform" :class="node.collapsed ? '-rotate-90' : ''" />
                  </button>
                  <button
                    @click.stop="removeNode(node.id)"
                    class="text-neutral-600 hover:text-red-400 transition-colors"
                  >
                    <X class="w-3 h-3" />
                  </button>
                </span>
              </div>
              <!-- Hardware-only: flags + channels -->
              <template v-if="!node.sourceId && !node.collapsed">
                <div class="flex gap-1 px-3 pt-2 flex-wrap" @mousedown.stop>
                  <button
                    v-for="flag in FLAGS" :key="flag.key"
                    @click.stop="node[flag.key] = !node[flag.key]"
                    class="px-1.5 py-0.5 text-[7px] font-black uppercase tracking-widest rounded border transition-colors"
                    :class="node[flag.key] ? 'bg-synth-neon/10 border-synth-neon/50 text-synth-neon' : 'bg-neutral-900 border-neutral-700 text-neutral-600'"
                  >{{ flag.label }}</button>
                </div>
                <!-- Timing: the apps' messages to this port played by SY.CORE Link on Live's beat -->
                <div v-if="node.hasOut" class="flex items-center gap-2 px-3 pt-1 flex-wrap" @mousedown.stop>
                  <span class="text-[7px] font-bold uppercase tracking-widest text-neutral-600 shrink-0 w-8">TIME</span>
                  <button
                    @click.stop="node.viaLink = !node.viaLink"
                    :class="node.viaLink ? 'bg-violet-500/20 border-violet-500/40 text-violet-300' : 'bg-neutral-900 border-neutral-700 text-neutral-600 hover:border-neutral-600'"
                    class="text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border transition-colors"
                    title="VIA LINK: while Live plays, the apps' notes to this port are played by the SY.CORE Link device (bridge 1.4+) on Live's beat — steady timing, also with SY.CORE busy or in the background (e.g. Emulator X3 on a Windows MIDI Services loopback). Live stopped or no bridge: sent directly, as with DIRECT. The keyboard's Thru to this port stays direct."
                  >{{ node.viaLink ? 'VIA LINK' : 'DIRECT' }}</button>
                </div>
                <!-- Per-device note latch row -->
                <div class="flex items-center gap-2 px-3 pt-1 pb-1 flex-wrap" @mousedown.stop>
                  <span class="text-[7px] font-bold uppercase tracking-widest text-neutral-600 shrink-0 w-8">LATCH</span>
                  <button
                    @click.stop="node.latchEnabled = !node.latchEnabled"
                    @contextmenu.prevent="openMenu($event, { name: 'latch_enable_' + node.name, label: node.name + ': Latch' })"
                    :class="node.latchEnabled ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300' : 'bg-neutral-900 border-neutral-700 text-neutral-600 hover:border-neutral-600'"
                    class="text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border transition-colors"
                    title="Hold notes after key release. Right-click to MIDI Learn"
                  >{{ node.latchEnabled ? 'ON' : 'OFF' }}</button>
                  <template v-if="node.latchEnabled">
                    <span class="text-[7px] font-mono text-neutral-600 shrink-0">MAX</span>
                    <input
                      type="number" min="1" max="16"
                      :value="node.latchMaxNotes ?? 4"
                      @change="e => node.latchMaxNotes = Math.max(1, Math.min(16, parseInt(e.target.value) || 4))"
                      @contextmenu.prevent="openMenu($event, { name: 'latch_maxnotes_' + node.name, label: node.name + ': Latch Max Notes' })"
                      class="w-8 bg-neutral-950 border border-neutral-700 rounded text-[9px] font-mono text-center focus:outline-none"
                      @mousedown.stop @click.stop
                      title="Max notes held simultaneously (1–16). Right-click to MIDI Learn"
                    />
                    <button
                      @click.stop="node.latchReplace = !node.latchReplace"
                      @contextmenu.prevent="openMenu($event, { name: 'latch_replace_' + node.name, label: node.name + ': Latch Replace' })"
                      :class="node.latchReplace ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'bg-neutral-900 border-neutral-700 text-neutral-500 hover:border-neutral-600'"
                      class="text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border transition-colors"
                      title="FIFO: oldest note dropped when full. BLOCK: new notes rejected. Right-click to MIDI Learn"
                    >{{ node.latchReplace ? 'FIFO' : 'BLOCK' }}</button>
                  </template>
                </div>
                <!-- Virtual instruments aren't real WebMIDI ports — bind which
                     real output physically carries their MIDI data. -->
                <div v-if="node.type === 'virtual'" class="flex flex-col gap-0.5 px-3 pt-2" @mousedown.stop>
                  <span class="text-[7px] font-bold uppercase tracking-widest text-amber-400/70">Output port</span>
                  <select
                    :value="virtualInstrumentPort(node.name)"
                    @change="e => midiStore.setVirtualInstrumentPort(node.name, e.target.value)"
                    class="bg-neutral-950 border border-neutral-700 rounded text-[9px] font-mono focus:outline-none cursor-pointer px-1 py-0.5 w-full"
                  >
                    <option value="" class="bg-neutral-950">— none —</option>
                    <option v-for="p in midiStore.outputs" :key="p.name" :value="p.name" class="bg-neutral-950">{{ p.name }}</option>
                  </select>
                </div>
                <div class="flex items-start gap-2 px-3 py-2">
                  <div class="flex flex-col gap-0.5 flex-1">
                    <span class="text-[7px] font-bold uppercase tracking-widest text-blue-400/70">IN ch</span>
                    <select v-model.number="node.inChannel" class="bg-neutral-950 border border-neutral-700 rounded text-[9px] font-mono focus:outline-none cursor-pointer px-1 py-0.5 w-full" @mousedown.stop>
                      <option :value="-1" class="bg-neutral-950">OMNI</option>
                      <option v-for="ch in CHANNELS" :key="ch" :value="ch - 1" class="bg-neutral-950">{{ ch }}</option>
                    </select>
                  </div>
                  <div class="flex flex-col gap-0.5 flex-1">
                    <span class="text-[7px] font-bold uppercase tracking-widest text-synth-neon/70 text-right">OUT ch</span>
                    <select
                      v-model.number="node.outChannel"
                      :disabled="node.outChannels?.length > 0"
                      :title="node.outChannels?.length > 0 ? 'Overridden by the multi-channel selection below' : ''"
                      class="bg-neutral-950 border border-neutral-700 rounded text-[9px] font-mono focus:outline-none cursor-pointer px-1 py-0.5 w-full disabled:opacity-30 disabled:cursor-not-allowed"
                      @mousedown.stop
                    >
                      <option :value="-1" class="bg-neutral-950">OMNI</option>
                      <option v-for="ch in CHANNELS" :key="ch" :value="ch - 1" class="bg-neutral-950">{{ ch }}</option>
                    </select>
                  </div>
                </div>
                <!-- Fader end-of-travel snap for controllers whose sliders never reach 0/127.
                     Stored straight on the registration (not part of the canvas apply). -->
                <div v-if="node.hasIn" class="flex items-center gap-2 px-3 pb-2" @mousedown.stop
                  title="Incoming CC values within this many steps of 0 / 127 snap to 0 / 127 — for faders that don't reach the end. Leave OFF on devices with relative (endless) encoders.">
                  <span class="text-[7px] font-bold uppercase tracking-widest text-neutral-600 shrink-0">FADER SNAP</span>
                  <select
                    :value="faderDeadZone(node.name)"
                    @change="e => setFaderDeadZone(node.name, parseInt(e.target.value))"
                    class="bg-neutral-950 border border-neutral-700 rounded text-[9px] font-mono focus:outline-none cursor-pointer px-1 py-0.5 flex-1"
                  >
                    <option :value="0" class="bg-neutral-950">OFF</option>
                    <option v-for="z in FADER_DEAD_ZONES" :key="z" :value="z" class="bg-neutral-950">±{{ z }}</option>
                  </select>
                </div>
                <!-- Multi-timbral fanout — duplicate outgoing notes/CC/PC onto
                     every selected channel instead of just one (e.g. a 16-part
                     virtual rack split across CH 1, 2, 4). Overrides OUT ch
                     above when at least one channel is selected. -->
                <div v-if="node.type === 'virtual'" class="flex flex-col gap-1 px-3 pb-2" @mousedown.stop>
                  <span class="text-[7px] font-bold uppercase tracking-widest"
                    :class="isMultiChBlocked(node) ? 'text-rose-400/70' : 'text-amber-400/70'">
                    Multi-CH out{{ node.outChannels?.length ? ` (${node.outChannels.length})` : '' }}
                    <span v-if="isMultiChBlocked(node)"> — locked</span>
                  </span>
                  <div v-if="isMultiChBlocked(node)"
                    class="text-[8px] text-rose-400/80 leading-tight px-0.5">
                    Another instance of this virtual instrument already uses Multi-CH. Use CH IN + CH OUT here instead.
                  </div>
                  <div v-else class="grid grid-cols-8 gap-0.5">
                    <button
                      v-for="ch in CHANNELS" :key="ch"
                      @click.stop="toggleNodeOutChannel(node, ch - 1)"
                      @contextmenu.prevent="openMenu($event, { name: 'vi_multich_' + (ch - 1) + '_' + node.name, label: node.name + ': Ch ' + ch + ' Multi-Out' })"
                      :title="`Duplicate onto channel ${ch}. Right-click to MIDI Learn`"
                      class="text-[8px] font-mono py-0.5 rounded border transition-colors"
                      :class="node.outChannels?.includes(ch - 1)
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                        : 'bg-neutral-900 border-neutral-700 text-neutral-600 hover:border-neutral-600'"
                    >{{ ch }}</button>
                  </div>
                </div>
              </template>
            </div>

            <!-- OUT port -->
            <svg
              class="absolute"
              :style="{ right: '-9px', top: (PORT_Y - 10) + 'px', width: '18px', height: '18px', zIndex: 3, pointerEvents: 'all', cursor: 'crosshair' }"
              @mousedown.stop="onOutPortMousedown($event, node)"
            >
              <circle cx="9" cy="9" r="5" fill="#0f172a" stroke="#a3e635" stroke-width="2" />
              <title>OUT — drag to connect</title>
            </svg>
          </div>
        </div>
        <!-- Right pane: the apps, A–Z -->
        <div class="w-44 shrink-0 bg-neutral-900/40 border-l border-neutral-800 flex flex-col overflow-y-auto custom-scrollbar p-3 gap-1.5">
          <!-- MIDI Apps -->
          <button
            @click="showAppsSection = !showAppsSection"
            class="flex items-center justify-between px-1 group bg-emerald-900/60 p-1 rounded"
          >
            <span class="text-[8px] font-bold uppercase tracking-widest text-white-600 group-hover:text-neutral-400 transition-colors">MIDI Apps</span>
            <ChevronDown
              class="w-3 h-3 text-neutral-600 group-hover:text-neutral-400 transition-transform"
              :class="showAppsSection ? '' : '-rotate-90'"
            />
          </button>
          <template v-if="showAppsSection">
            <div
              v-for="app in sortedApps"
              :key="app.sourceId"
              draggable="true"
              @dragstart="onSidebarDragStart($event, { name: app.name, sourceId: app.sourceId, hasIn: app.hasIn ?? false, hasOut: true })"
              class="flex items-center gap-2 px-3 py-2 rounded-lg border border-purple-900/50 bg-purple-950/20 hover:border-purple-500/50 hover:bg-purple-900/20 cursor-grab active:cursor-grabbing transition-colors"
            >
              <component :is="app.icon" class="w-3 h-3 text-purple-400 shrink-0" />
              <span class="text-[9px] font-mono font-bold text-purple-200 truncate leading-tight flex-1">{{ app.name }}</span>
              <button
                v-if="APP_PANEL_ID[app.sourceId]"
                @click.stop="openApp(app.sourceId)"
                class="text-purple-400/50 hover:text-purple-300 transition-colors cursor-pointer shrink-0"
                title="Open app"
              >
                <ExternalLink class="w-3 h-3" />
              </button>
            </div>
          </template>
        </div>
      </div>

      <!-- Footer (routing tab only) -->
      <div v-show="activeTab === 'routing'" class="flex items-center justify-between px-4 py-2.5 border-t border-neutral-800 bg-neutral-900/40 shrink-0">
        <span class="flex items-center gap-2 text-[9px] font-mono text-neutral-600 min-w-0">
          <span class="flex items-center gap-1 text-emerald-400 font-black uppercase tracking-wider shrink-0" title="Routing changes apply automatically">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />Live
          </span>
          <span class="shrink-0">{{ cables.length }} connection{{ cables.length !== 1 ? 's' : '' }}</span>
          <template v-if="currentConfigName">
            <span class="text-neutral-700 shrink-0">·</span>
            <FolderOpen class="w-3 h-3 text-neutral-600 shrink-0" />
            <span class="truncate text-neutral-400">{{ currentConfigName }}</span>
            <span v-if="currentProjectName" class="truncate text-violet-400" title="Current project (setup + controllers)">· {{ currentProjectName }}</span>
            <button
              @click="overwriteConfig(currentConfigName)"
              title="Save changes to this configuration"
              class="shrink-0 text-neutral-600 hover:text-synth-neon transition-colors"
            >
              <Save class="w-3 h-3" />
            </button>
          </template>
        </span>
        <span class="flex items-center gap-2 shrink-0">
          <button
            @click="uiStore.openPanel('midi-monitor')"
            title="Open MIDI Monitor — watch live MIDI messages while you configure routing"
            class="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest rounded-lg border border-neutral-700 text-neutral-400 hover:text-synth-neon hover:border-synth-neon/50 transition-colors"
          >
            <Activity class="w-3.5 h-3.5" /> Monitor
          </button>
          <button
            :disabled="!cables.length"
            @click="finish"
            title="Routing already applies automatically — use this to force a re-sync"
            class="flex items-center gap-2 px-4 py-1.5 text-xs font-black uppercase tracking-widest rounded-lg transition-colors"
            :class="cables.length
              ? 'bg-synth-neon text-black hover:bg-synth-neon/80'
              : 'bg-neutral-800 text-neutral-600 cursor-not-allowed'"
          >
            <Check class="w-3.5 h-3.5" /> Re-apply
          </button>
        </span>
      </div>
    </div>
  </div>
  <MidiMapContextMenu />
</template>
