/**
 * first-setup.ts — SY.CORE opened by /microfreak: no setup screens (docs/plans/microfreak-onboarding.md, M2).
 *
 * - No project yet: the project "MicroFreak" is created by itself, with its MIDI Flow setup "MicroFreak"
 *   (instead of the first-project modal asking for a name and opening MIDI Flow).
 * - The MicroFreak plugged in (now or later): on that setup's canvas, as an instrument (no cable: SY.CORE's
 *   apps are cabled to it when the user wants them to play it), saved in the setup.
 * - Sound Design: the MicroFreak picked (Sound Devices, Multi Sound), unless another device is picked and online.
 * A setup the user made is never changed: only the one created here gets the MicroFreak by itself.
 */
import { watch } from 'vue'
import { needsFirstProject, projectsLoaded, newProject } from '@/core/projects'
import { useMidiFlowConfigsStore } from '@/stores/useMidiFlowConfigsStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { soundDesignDevice, soundDesignPort } from '@/lib/sound-design'
import { isMicroFreakPort } from './autoconfig'

export const MF_SETUP = 'MicroFreak'

/** A canvas node for a device, as MIDI Flow builds it from a registration (MidiWizardFlow initFromStore). */
export function deviceNode(id: number, reg: any, at = { x: 420, y: 120 }) {
  return {
    id, name: reg.name, sourceId: null, type: 'instrument-single',
    hasIn: reg.inEnabled ?? true, hasOut: reg.outEnabled ?? true,
    x: at.x, y: at.y,
    inChannel: reg.inChannel ?? -1, outChannel: reg.outChannel ?? -1, outChannels: [...(reg.outChannels ?? [])],
    sync: reg.clock ?? true, transport: reg.transport ?? true,
    notes: reg.notes ?? true, cc: reg.cc ?? true, pc: reg.pc ?? true,
    latchEnabled: false, latchMaxNotes: 4, latchReplace: true, viaLink: false, collapsed: false,
  }
}

/** The nodes with the device added (once), the next free id. */
export function withDeviceNode(nodes: any[], cables: any[], reg: any): any[] {
  if (nodes.some(n => n.name === reg.name && !n.sourceId)) return nodes
  const id = Math.max(0, ...nodes.map(n => n.id ?? 0), ...cables.map(c => c.id ?? 0)) + 1
  return [...nodes, deviceNode(id, reg)]
}

export function startMicroFreakSetup(): void {
  const flow = useMidiFlowConfigsStore()
  const midi = useMidiStore()

  // 1. the project, once the projects are read
  const stopProject = watch(projectsLoaded, loaded => {
    if (!loaded) return
    queueMicrotask(() => stopProject())
    if (!needsFirstProject.value) return
    if (!flow.hasConfig(MF_SETUP)) flow.saveConfig(MF_SETUP, [...flow.liveNodes], [...flow.liveCables])
    flow.setLastConfigName(MF_SETUP)
    newProject(MF_SETUP)
  }, { immediate: true })

  // 2. the MicroFreak on the canvas of the setup created here, and picked in Sound Design
  const port = () => midi.outputs.map(o => o.name).find(n => isMicroFreakPort(n)) ?? null
  watch(() => [port(), midi.routingConfig?.registrations, flow.lastConfigName] as const, () => {
    const name = port()
    const reg = name ? midi.routingConfig?.registrations?.[name] : null
    if (!name || !reg) return
    if (flow.lastConfigName === MF_SETUP) {
      const nodes = withDeviceNode(flow.liveNodes, flow.liveCables, reg)
      if (nodes !== flow.liveNodes) {
        flow.liveNodes = nodes
        flow.saveConfig(MF_SETUP, JSON.parse(JSON.stringify(nodes)), JSON.parse(JSON.stringify(flow.liveCables)))
      }
    }
    const picked = soundDesignDevice.value
    if (!picked || !midi.isOutputOnline?.(picked)) {
      soundDesignDevice.value = name
      soundDesignPort.value = name
    }
  }, { immediate: true, deep: true })
}
