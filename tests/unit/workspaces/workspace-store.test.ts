import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { useUiStore } from '@/stores/useUiStore'
import { useMidiStore } from '@/stores/useMidiStore'
import { tileToPx, WORKSPACES, PANEL_STORAGE_KEYS } from '@/core/workspaces/registry'
import { userKey } from '@/lib/userKey'
import { useLinkStore } from '@/stores/useLinkStore'

describe('workspaces', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    Object.defineProperty(window, 'innerWidth', { value: 1920, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 1080, configurable: true })
    document.documentElement.classList.remove('low-effects')
  })

  it('tiles: a 2×2 grid over the area, 4 px between tiles, no overlap', () => {
    const area = { w: 1920, h: 1040 }
    const a = tileToPx({ x: 0, y: 0, w: 0.5, h: 0.5 }, area)
    const b = tileToPx({ x: 0.5, y: 0, w: 0.5, h: 0.5 }, area)
    expect(a).toEqual({ x: 0, y: 0, w: 958, h: 518 })
    expect(b).toEqual({ x: 962, y: 0, w: 958, h: 518 })
    expect(a.x + a.w).toBeLessThan(b.x)
  })

  it('Arrange: the Session Browser alone, full screen, in EDIT; the order Classic, Studio, Arrange, Performance', () => {
    const ui = useUiStore()
    const ws = useWorkspaceStore()
    ws.switchTo('arrange')
    expect(ui.isPanelOpen('session-browser')).toBe(true)
    for (const id of ['rig-controls', 'rig-controller', 'drum-machine', 'chord-prog', 'sequencer2']) expect(ui.isPanelOpen(id)).toBe(false)
    expect(usePlayView('session-browser').play.value).toBe(false) // EDIT: its Slots pane there
    expect(JSON.parse(localStorage.getItem(userKey('SYCORE_POS_SESSION_BROWSER'))!)).toMatchObject({ x: 0, y: 0, w: 1920, h: 1040 })
    expect(WORKSPACES.map(w => w.id)).toEqual(['midi-flow', 'studio', 'arrange', 'performance', 'sound-design', 'classic'])
  })

  it('Sound Design: devices, Multi Sound and the slot (one editor at a time, remembered); MIDI Flow: projects', () => {
    const ui = useUiStore()
    const ws = useWorkspaceStore()
    ui.openPanel('drum-machine'); ui.openPanel('sound-folder-browser')
    ws.switchTo('sound-design')
    for (const id of ['sound-devices', 'device-program-change', 'virtual-device']) expect(ui.isPanelOpen(id)).toBe(true) // the slot's default
    expect(ui.isPanelOpen('drum-machine')).toBe(false)
    expect(ui.isPanelOpen('sound-folder-browser')).toBe(false) // floating here, but open from before: closed on entering
    ui.openPanel('sound-folder-browser')
    ws.switchTo('sound-design') // applied again while in it: opened here, it stays
    expect(ui.isPanelOpen('sound-folder-browser')).toBe(true)
    ws.showInSlot('sound-engine')
    expect(ui.isPanelOpen('sound-engine')).toBe(true)
    expect(ui.isPanelOpen('virtual-device')).toBe(false)
    expect(JSON.parse(localStorage.getItem(userKey('SYCORE_POS_SOUND_ENGINE'))!)).toMatchObject({ x: Math.round(0.14 * 1920 + 2), y: 0 })
    ws.switchTo('midi-flow')
    for (const id of ['midi-flow', 'projects-list']) expect(ui.isPanelOpen(id)).toBe(true)
    for (const id of ['sound-engine', 'sound-devices', 'sound-folder-browser']) expect(ui.isPanelOpen(id)).toBe(false)
    ui.openPanel('midi-monitor')
    ws.apply(true) // applied again (a layout change) while in it: the MIDI Monitor floats on
    expect(ui.isPanelOpen('midi-monitor')).toBe(true)
    ws.switchTo('sound-design')
    expect(ui.isPanelOpen('sound-engine')).toBe(true) // the slot remembered
    expect(ui.isPanelOpen('virtual-device')).toBe(false)
  })

  it('every managed panel has a storage key and a tile', () => {
    for (const ws of WORKSPACES) for (const id of ws.panels ?? []) {
      expect(PANEL_STORAGE_KEYS[id]).toBeTruthy()
      expect(ws.tiles?.[id]).toBeTruthy()
    }
  })

  it('Studio: opens its panels in their tiles (players left, Rig Controls, Rig right), closes the others, low effects on', () => {
    const ui = useUiStore()
    ui.openPanel('midi-flow')
    const ws = useWorkspaceStore()
    ws.switchTo('studio')
    for (const id of ['rig-controller', 'rig-controls', 'chord-prog', 'drum-machine', 'sequencer2']) expect(ui.isPanelOpen(id)).toBe(true)
    expect(ui.isPanelOpen('chord-now')).toBe(false) // Now / Next is in Rig Controls, above Play
    expect(ui.isPanelOpen('midi-flow')).toBe(false)
    // panels not mounted: their place written where they read it at mount
    const saved = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_CHORD_PROG'))!)
    expect(saved).toMatchObject({ x: 0, y: 548, w: 910, h: 214, minimized: false })
    const controls = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_RIG_CONTROLS'))!)
    const rig = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_RIG_CONTROLLER'))!)
    expect(controls).toMatchObject({ x: 914, y: 0, h: 1040 })
    expect(rig.x).toBe(controls.x + controls.w + 4)
    expect(rig.h).toBe(1040)
    expect(document.documentElement.classList.contains('low-effects')).toBe(true)
  })

  it('back to Desktop (was Classic): empty, the free places as they were left, effects back to normal', () => {
    const ui = useUiStore()
    localStorage.setItem(userKey('SYCORE_POS_CHORD_PROG'), JSON.stringify({ x: 100, y: 50, w: 900, h: 640, minimized: false }))
    ui.openPanel('midi-flow')
    ui.openPanel('chord-prog')
    const ws = useWorkspaceStore()
    ws.switchTo('performance')
    expect(ui.isPanelOpen('midi-flow')).toBe(false)
    ws.switchTo('classic')
    expect(ui.isPanelOpen('midi-flow')).toBe(false)
    expect(ui.isPanelOpen('chord-prog')).toBe(false)
    expect(ui.isPanelOpen('drum-machine')).toBe(false)
    expect(JSON.parse(localStorage.getItem(userKey('SYCORE_POS_CHORD_PROG'))!)).toMatchObject({ x: 100, y: 50, w: 900, h: 640 })
    expect(document.documentElement.classList.contains('low-effects')).toBe(false)
  })

  it('remembered across sessions: the active workspace', () => {
    useWorkspaceStore().switchTo('performance')
    setActivePinia(createPinia())
    expect(useWorkspaceStore().active).toBe('performance')
  })
  it('Studio with Live (M4L) set up in MIDI Flow: not connected, the Virtual Device under the Rig', () => {
    const ui = useUiStore()
    useMidiStore().addRegistration('Live (M4L)')
    useWorkspaceStore().switchTo('studio')
    expect(ui.isPanelOpen('live-map')).toBe(false)
    expect(ui.isPanelOpen('virtual-device')).toBe(true)
    const vd = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_VIRTUAL_DEVICE'))!)
    const rig = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_RIG_CONTROLLER'))!)
    expect(vd.x).toBe(rig.x)
    expect(vd.y).toBe(rig.y + rig.h + 4)
    expect(vd.y + vd.h).toBe(1040)
  })
  it('Studio with Live (M4L) set up and SY.CORE Link connected: Map · Live Instruments under the Rig', () => {
    const ui = useUiStore()
    useMidiStore().addRegistration('Live (M4L)')
    useLinkStore().state = 'connected'
    useWorkspaceStore().switchTo('studio')
    expect(ui.isPanelOpen('live-map')).toBe(true)
    expect(ui.isPanelOpen('virtual-device')).toBe(false)
    const map = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_LIVE_MAP'))!)
    const rig = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_RIG_CONTROLLER'))!)
    expect(map.x).toBe(rig.x)
    expect(map.y).toBe(rig.y + rig.h + 4)
    expect(map.y + map.h).toBe(1040)
  })
})

describe('Performance (four contexts C1): the song on stage', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  it('opens the song (Session Browser), Rig Controls, the Rig and the Virtual Device — no players', () => {
    const ui = useUiStore()
    ui.openPanel('drum-machine')
    useWorkspaceStore().switchTo('performance')
    for (const id of ['session-browser', 'rig-controls', 'rig-controller', 'virtual-device']) expect(ui.isPanelOpen(id)).toBe(true)
    expect(ui.isPanelOpen('audio-mixer')).toBe(false)
    for (const id of ['drum-machine', 'chord-prog', 'sequencer2']) expect(ui.isPanelOpen(id)).toBe(false)
    const song = JSON.parse(localStorage.getItem(userKey('SYCORE_POS_SESSION_BROWSER'))!)
    expect(song).toMatchObject({ x: 0, y: 0 })
  })
  it('the Audio Mixer floats over it: opened (Rig Controls\' Mixer), it stays open when the layout is applied again', () => {
    const ui = useUiStore()
    const ws = useWorkspaceStore()
    ws.switchTo('performance')
    ui.openPanel('audio-mixer')
    ws.apply()
    expect(ui.isPanelOpen('audio-mixer')).toBe(true)
    expect(ui.isPanelOpen('virtual-device')).toBe(true)
    expect(ws.floatingPanels).toEqual(['audio-mixer', 'capture'])
  })
  it('the Map only with SY.CORE Link connected (Live set up in MIDI Flow is not enough)', () => {
    const ui = useUiStore()
    useMidiStore().addRegistration('Live (M4L)')
    useWorkspaceStore().switchTo('performance')
    expect(ui.isPanelOpen('live-map')).toBe(false)
  })
  it('the places moved by hand in the old Performance go to Studio (once)', () => {
    localStorage.setItem(userKey('SYCORE_WORKSPACE_LAYOUTS'), JSON.stringify({ performance: { 'rig-controller': { x: 1, y: 2, w: 3, h: 4 } } }))
    const ws = useWorkspaceStore()
    expect(ws.layouts.studio).toEqual({ 'rig-controller': { x: 1, y: 2, w: 3, h: 4 } })
    expect(ws.layouts.performance).toBeUndefined()
  })
})

import { usePlayView } from '@/composables/usePlayView'
describe('play views', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  it('Performance shows what plays (settings folded); EDIT unfolds them; Classic: always the full panel', () => {
    const ws = useWorkspaceStore()
    const v = usePlayView('drum-machine')
    expect(v.play.value).toBe(false) // Classic
    ws.switchTo('performance')
    expect(v.play.value).toBe(true)
    v.toggleEdit()
    expect(v.play.value).toBe(false)
    v.toggleEdit()
    expect(v.play.value).toBe(true)
  })
})
