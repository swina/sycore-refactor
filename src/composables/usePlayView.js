import { computed, reactive } from 'vue'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { workspaceById } from '@/core/workspaces/registry'
import { setEditFullscreen } from './useDraggableResizable'
import { userKey } from '@/lib/userKey'

// Per panel: its settings opened with EDIT while in a workspace with play views (not remembered).
const editing = reactive({})

// Panels with a play view of their own outside the play-view workspaces (Desktop, Arranger…): PLAY / EDIT
// in their header there too, the choice remembered (and saved in a Desktop, lib/desktops.ts).
// (not Map · Live Instruments: its header follows the workspace's play views)
export const STANDALONE_PLAY_PANELS = ['rig-controller', 'drum-machine', 'chord-prog', 'sequencer2', 'session-browser', 'audio-mixer']
const LS_STANDALONE = 'SYCORE_STANDALONE_PLAY'
export const standalonePlay = reactive((() => {
  try { const v = JSON.parse(localStorage.getItem(userKey(LS_STANDALONE)) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
})())
const persistStandalone = () => { try { localStorage.setItem(userKey(LS_STANDALONE), JSON.stringify(standalonePlay)) } catch {} }
/** A panel's play view outside the play-view workspaces, on / off (a Desktop loaded sets it). */
export function setStandalonePlay(panelId, on) {
  if (!STANDALONE_PLAY_PANELS.includes(panelId)) return
  if (on) standalonePlay[panelId] = true
  else delete standalonePlay[panelId]
  persistStandalone()
}

/**
 * A player's play view (workspaces with `playViews`, e.g. Performance): `play` true = show what
 * plays, the settings folded away (`v-if="!play"` on them). EDIT (toggleEdit) opens them again.
 * Elsewhere, a panel of STANDALONE_PLAY_PANELS: its own Play view / Edit (no full screen).
 */
export function usePlayView(panelId) {
  const ws = useWorkspaceStore()
  const wsPlayViews = computed(() => !!workspaceById(ws.active).playViews)
  const standalone = STANDALONE_PLAY_PANELS.includes(panelId)
  const playViews = computed(() => wsPlayViews.value || standalone)
  const isEditing = computed(() => (wsPlayViews.value ? !!editing[panelId] : !standalonePlay[panelId]))
  const play = computed(() => playViews.value && !isEditing.value)
  // EDIT: the panel full screen; Play view: back to its place and size (useDraggableResizable)
  const toggleEdit = () => {
    if (!wsPlayViews.value) { setStandalonePlay(panelId, !standalonePlay[panelId]); return }
    editing[panelId] = !editing[panelId]
    setEditFullscreen(panelId, editing[panelId])
  }
  return { play, playViews, isEditing, toggleEdit }
}
