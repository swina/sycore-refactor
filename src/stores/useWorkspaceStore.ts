/**
 * The active workspace (core/workspaces/registry.ts): which panels are shown, tiled, and the
 * visual effects level. Switching never stops an engine — the players play on (core/engines/*).
 * Remembered per user: the active workspace and, per workspace, the panels' places moved by hand.
 * Desktop: the user's desktops (lib/desktops.ts) — saved arrangements of apps; the last one used comes back.
 */
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import { useUiStore } from '@/stores/useUiStore'
import { setPanelGeometry, getPanelGeometry, getPanelStorageKey, onPanelGeometryChange, setResizeMinimum } from '@/composables/useDraggableResizable'
import { standalonePlay, setStandalonePlay, STANDALONE_PLAY_PANELS } from '@/composables/usePlayView'
import { captureDesktop, parseDesktops, toPx, uniqueName, cleanName, MAX_DESKTOPS, type Desktop } from '@/lib/desktops'
import { WORKSPACES, workspaceById, layoutOf, PANEL_STORAGE_KEYS, tileToPx, type TileRect } from '@/core/workspaces/registry'
import { useMidiStore } from '@/stores/useMidiStore'
import { LINK_OUTPUT_NAME, useLinkStore } from '@/stores/useLinkStore'

const LS_ACTIVE = 'SYCORE_WORKSPACE'
const LS_LAYOUTS = 'SYCORE_WORKSPACE_LAYOUTS'
const LS_CLASSIC = 'SYCORE_WORKSPACE_CLASSIC'
const LS_SLOTS = 'SYCORE_WORKSPACE_SLOTS'
const LS_DESKTOPS = 'SYCORE_DESKTOPS'
const LS_DESKTOP_CURRENT = 'SYCORE_DESKTOP_CURRENT'
const FOOTER_H = 40 // AppFooter h-10
/** Open in every workspace when opened (the footer's Mixer button): never closed by a switch. */
const GLOBAL_FLOATING = ['audio-mixer']

type Layouts = Record<string, Record<string, TileRect>> // workspace → panel → px rect
/** Classic as it was left: the panels open and the managed panels' places (a workspace moves them). */
interface ClassicSnapshot { open: string[]; rects: Record<string, (TileRect & { minimized?: boolean }) | null> }

function load<T>(key: string, def: T): T {
  try { const v = localStorage.getItem(userKey(key)); return v == null ? def : JSON.parse(v) } catch { return def }
}
function save(key: string, v: unknown) { try { localStorage.setItem(userKey(key), JSON.stringify(v)) } catch {} }

// Four contexts (2026-11-24): the Performance workspace before them is Studio now — the places moved
// by hand in it go with it (once; the new Performance starts from its tiles).
const LS_LAYOUTS_V = 'SYCORE_WORKSPACE_LAYOUTS_V'
function migrateLayouts(l: Layouts): Layouts {
  if (load(LS_LAYOUTS_V, 0) >= 2) return l
  const out = { ...l }
  for (const [from, to] of [['performance', 'studio'], ['performance+live', 'studio+live']]) {
    if (out[from] && !out[to]) out[to] = out[from]
    delete out[from]
  }
  save(LS_LAYOUTS, out)
  save(LS_LAYOUTS_V, 2)
  return out
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const uiStore = useUiStore()
  const midiStore = useMidiStore()
  /** Ableton Live set up in MIDI Flow: the "Live (M4L)" destination exists (SY.CORE Link). */
  const liveConfigured = () => !!midiStore.routingConfig?.registrations?.[LINK_OUTPUT_NAME] || midiStore.panelOutputs.includes(LINK_OUTPUT_NAME)
  const linkStore = useLinkStore()
  const layout = (wsId: string) => layoutOf(workspaceById(wsId), liveConfigured(), { linked: linkStore.connected })
  const active = ref<string>(workspaceById(load(LS_ACTIVE, 'classic')).id)
  const layouts = ref<Layouts>(migrateLayouts(load(LS_LAYOUTS, {})))
  let classic: ClassicSnapshot | null = load(LS_CLASSIC, null)
  /** Per workspace with a slot: the panel it shows there (Sound Design: the device's editor). */
  const slots = ref<Record<string, string>>(load(LS_SLOTS, {}))
  function slotPanelOf(wsId: string): string | null {
    const s = workspaceById(wsId).slot
    if (!s) return null
    const id = slots.value[wsId]
    return id && s.panels.includes(id) ? id : s.default
  }

  const managedPanels = () => [...new Set(WORKSPACES.flatMap(w => [...(w.panels ?? []), ...(w.withLive?.panels ?? []), ...(w.withLive?.unlinked?.panels ?? []), ...(w.slot?.panels ?? [])]))]
  function snapshotClassic() {
    const rects: ClassicSnapshot['rects'] = {}
    for (const id of managedPanels()) rects[id] = getPanelGeometry(id, PANEL_STORAGE_KEYS[id])
    classic = { open: [...uiStore.openPanelIds], rects }
    save(LS_CLASSIC, classic)
  }
  /** Desktop (was Classic): the last desktop used (its apps in their places); none: empty — every panel closed
   *  (the Audio Mixer stays, as in every workspace); the panels managed by the workspaces back to their free
   *  places, for when they are opened from the launcher. */
  function restoreClassic() {
    const d = currentDesktop.value
    if (d) { openDesktop(d); return }
    for (const id of [...uiStore.openPanelIds]) if (!GLOBAL_FLOATING.includes(id) && !uiStore.silentPanels[id]) uiStore.closePanel(id)
    if (!classic) return
    for (const [id, r] of Object.entries(classic.rects)) {
      if (r) setPanelGeometry(id, PANEL_STORAGE_KEYS[id], r)
      // never placed in Classic: its default place again (not the workspace's tile)
      else if (!uiStore.isPanelOpen(id)) try { localStorage.removeItem(userKey(PANEL_STORAGE_KEYS[id])) } catch {}
    }
  }

  // ── Desktops: saved arrangements of apps (lib/desktops.ts) ──
  const desktops = ref<Desktop[]>(parseDesktops(load(LS_DESKTOPS, [])))
  const currentDesktopId = ref<string | null>(load(LS_DESKTOP_CURRENT, null))
  const currentDesktop = computed(() => desktops.value.find(d => d.id === currentDesktopId.value) ?? null)
  const persistDesktops = () => { save(LS_DESKTOPS, desktops.value); save(LS_DESKTOP_CURRENT, currentDesktopId.value) }
  const shownPanels = () => uiStore.openPanelIds.filter(id => !uiStore.silentPanels[id])
  function captureNow(): Pick<Desktop, 'panels' | 'play'> {
    const panels = captureDesktop(shownPanels(), id => getPanelGeometry(id, getPanelStorageKey(id) ?? PANEL_STORAGE_KEYS[id]), area(),
      id => getPanelStorageKey(id) ?? PANEL_STORAGE_KEYS[id])
    const play: Record<string, boolean> = {}
    for (const p of panels) if (STANDALONE_PLAY_PANELS.includes(p.id) && standalonePlay[p.id]) play[p.id] = true
    return { panels, play }
  }
  /** The desktop's apps opened in their places; every other panel closed (the Audio Mixer and the panels
   *  open hidden for MIDI stay). */
  function openDesktop(d: Desktop) {
    const keep = new Set(d.panels.map(p => p.id))
    for (const id of [...uiStore.openPanelIds]) if (!keep.has(id) && !GLOBAL_FLOATING.includes(id) && !uiStore.silentPanels[id]) uiStore.closePanel(id)
    const a = area()
    const place = () => { for (const p of d.panels) setPanelGeometry(p.id, p.storageKey ?? PANEL_STORAGE_KEYS[p.id], toPx(p.rect, a)) }
    for (const p of d.panels) if (STANDALONE_PLAY_PANELS.includes(p.id)) setStandalonePlay(p.id, !!d.play?.[p.id])
    place() // mounted: at once; not mounted: written to its storage key for its mount
    for (const p of d.panels) uiStore.openPanel(p.id)
    // a panel whose storage key isn't known yet (never mounted in this run): placed once it has mounted
    requestAnimationFrame(() => requestAnimationFrame(place))
  }
  /** Save the apps open now: into the current desktop (`asNew` or none yet: a new one, `name`). */
  function saveDesktop(opts: { name?: string; asNew?: boolean } = {}): Desktop | null {
    const snap = captureNow()
    const cur = currentDesktop.value
    if (cur && !opts.asNew) {
      const d = { ...cur, ...snap, name: opts.name ? cleanName(opts.name) : cur.name, savedAt: Date.now() }
      desktops.value = desktops.value.map(x => (x.id === cur.id ? d : x))
      persistDesktops()
      return d
    }
    if (desktops.value.length >= MAX_DESKTOPS) return null
    const d: Desktop = { id: Math.random().toString(36).slice(2, 10), name: uniqueName(opts.name || 'Desktop', desktops.value.map(x => x.name)), ...snap, savedAt: Date.now() }
    desktops.value = [...desktops.value, d]
    currentDesktopId.value = d.id
    persistDesktops()
    return d
  }
  /** Load a desktop (into Desktop: switched to it first). */
  function loadDesktop(id: string) {
    const d = desktops.value.find(x => x.id === id)
    if (!d) return
    currentDesktopId.value = d.id
    persistDesktops()
    if (active.value !== 'classic') { active.value = 'classic'; save(LS_ACTIVE, active.value); applyEffects() }
    openDesktop(d)
  }
  function renameDesktop(id: string, name: string) {
    const taken = desktops.value.filter(x => x.id !== id).map(x => x.name)
    desktops.value = desktops.value.map(x => (x.id === id ? { ...x, name: uniqueName(name, taken) } : x))
    persistDesktops()
  }
  function deleteDesktop(id: string) {
    desktops.value = desktops.value.filter(x => x.id !== id)
    if (currentDesktopId.value === id) currentDesktopId.value = null
    persistDesktops()
  }
  /** A new, empty desktop: every app closed, nothing current (Save then asks a name). */
  function clearDesktop() {
    currentDesktopId.value = null
    persistDesktops()
    for (const id of [...uiStore.openPanelIds]) if (!GLOBAL_FLOATING.includes(id) && !uiStore.silentPanels[id]) uiStore.closePanel(id)
  }
  function area() {
    return { w: window.innerWidth, h: Math.max(200, window.innerHeight - FOOTER_H) }
  }

  /** Each managed panel's place: moved by hand in this layout, else its tile. */
  function rectOf(wsId: string, panelId: string): TileRect | null {
    const l = layout(wsId)
    if (!l) return null
    const saved = layouts.value[l.key]?.[panelId]
    if (saved) return saved
    const slot = workspaceById(wsId).slot
    const tile = l.tiles[panelId] ?? (slot?.panels.includes(panelId) ? slot.tile : undefined)
    return tile ? tileToPx(tile, area()) : null
  }

  function applyEffects() {
    document.documentElement.classList.toggle('low-effects', !!workspaceById(active.value).lowEffects)
  }

  /** Show the workspace: its panels opened in their places, the other panels closed. `keepFloating`: the
   *  panels it lets float (MIDI Capture in Studio…) stay open — applied again while in it; entering it
   *  (a switch, the start) closes them, so one left open elsewhere doesn't cover its tiles. The Audio
   *  Mixer always stays. */
  function apply(keepFloating = false) {
    const ws = workspaceById(active.value)
    applyEffects()
    const l = layout(ws.id)
    if (!l) return
    const floating = [...(keepFloating ? ws.floating ?? [] : []), ...GLOBAL_FLOATING]
    const inSlot = slotPanelOf(ws.id)
    const shown = inSlot ? [...l.panels, inSlot] : l.panels
    // (the panels open hidden for MIDI — MIDI Flow's apps — stay: they process in the background)
    for (const id of [...uiStore.openPanelIds]) if (!shown.includes(id) && !floating.includes(id) && !uiStore.silentPanels[id]) uiStore.closePanel(id)
    for (const id of shown) {
      const r = rectOf(ws.id, id)
      if (r) setPanelGeometry(id, PANEL_STORAGE_KEYS[id], r)
      uiStore.openPanel(id)
    }
  }

  /** The active workspace shown again (at start, once the setup is loaded): its panels, or Desktop empty. */
  function enter() {
    if (active.value === 'classic') { applyEffects(); restoreClassic(); return }
    apply()
  }

  function switchTo(id: string) {
    const next = workspaceById(id).id
    if (next === active.value) { apply(true); return }
    if (active.value === 'classic') snapshotClassic()
    active.value = next
    save(LS_ACTIVE, active.value)
    if (next === 'classic') { applyEffects(); restoreClassic(); return }
    apply()
  }

  /** A panel into the active workspace's slot (the others of the slot closed), in its place; with no slot for
   *  it (Classic, another workspace): just opened. */
  function showInSlot(id: string) {
    const ws = workspaceById(active.value)
    if (!ws.slot?.panels.includes(id)) { uiStore.openPanel(id); return }
    slots.value = { ...slots.value, [ws.id]: id }
    save(LS_SLOTS, slots.value)
    for (const other of ws.slot.panels) if (other !== id) uiStore.closePanel(other)
    const r = rectOf(ws.id, id)
    if (r) setPanelGeometry(id, PANEL_STORAGE_KEYS[id], r)
    uiStore.openPanel(id)
  }

  /** Back to the tiles (forget the places moved by hand) and show them. */
  function resetLayout() {
    const l = { ...layouts.value }
    const key = layout(active.value)?.key
    if (key) delete l[key]
    layouts.value = l
    save(LS_LAYOUTS, l)
    apply(true)
  }

  // Resized by hand in a workspace with play views: small minimums (the play views fit; the
  // Classic minimums are for the full settings).
  // Elsewhere, a panel in its own play view (the Rig Controller's Launchpad, usePlayView): the same.
  setResizeMinimum((panelId?: string) => workspaceById(active.value).playViews || (panelId && standalonePlay[panelId]) ? { w: 160, h: 36 } : null)

  // A managed panel moved / resized by hand: remembered for the active workspace.
  onPanelGeometryChange((panelId: string, rect: TileRect) => {
    const l = layout(active.value)
    if (!l || !(l.panels.includes(panelId) || slotPanelOf(active.value) === panelId)) return
    layouts.value = { ...layouts.value, [l.key]: { ...(layouts.value[l.key] ?? {}), [panelId]: rect } }
    save(LS_LAYOUTS, layouts.value)
  })

  /** Rig Controls' Mixer: the floating panels this workspace allows (Performance: the Audio Mixer). */
  const floatingPanels = computed(() => workspaceById(active.value).floating ?? [])
  // SY.CORE Link connecting / dropping in a workspace whose Map needs it: the Map comes / goes
  watch(() => layout(active.value)?.key, (k, old) => { if (k && old && k !== old) apply(true) })

  return { active, layouts, workspaces: WORKSPACES, switchTo, apply, enter, resetLayout, rectOf, floatingPanels, showInSlot, slotPanelOf,
    desktops, currentDesktopId, currentDesktop, saveDesktop, loadDesktop, renameDesktop, deleteDesktop, clearDesktop }
})
