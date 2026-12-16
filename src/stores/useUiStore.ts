import { defineStore } from 'pinia'
import { seqKeyModeOf, type SeqKeyMode } from '@/lib/seq-key-mode'
import { seqScaleOf, DEFAULT_SEQ_SCALE, type SeqScale } from '@/lib/seq-scale'
import { ref, reactive, computed, watch, type Ref, type ComputedRef } from 'vue'
import { useAuthStore } from './useAuthStore'
import { useConfigStore } from './useConfigStore'
import { userKey } from '@/lib/userKey'
import { readStoredTheme, storeTheme, applyTheme, type ThemeMode } from '@/lib/theme'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** All boolean panel-visibility flags exposed by the UI store */
export interface PanelVisibility {
  isHistoryOpen: boolean
  isTypesOpen: boolean
  isKeyboardOpen: boolean
  isSequencerOpen: boolean
  isSequencerModalOpen: boolean
  isArpOpen: boolean
  isNoteLatchOpen: boolean
  isKeyboardSplitOpen: boolean
  isChordRootOpen: boolean
  isMidiLooperOpen: boolean
  isSequencer2Open: boolean
  isMidiPortOpen: boolean
  isMidiMappingOpen: boolean
  isProfileOpen: boolean
  isAuthModalOpen: boolean
  isAdminPanelOpen: boolean
  isPushNotificationsOpen: boolean
  isModuleManagerOpen: boolean
  isHelpOpen: boolean
  isManualOpen: boolean
  isSupportOpen: boolean
  isVisualizerOpen: boolean
  isCaptureOpen: boolean
  isAudioCaptureOpen: boolean
  isRoutingOpen: boolean
  isBackingTrackOpen: boolean
  isTracksPlayerOpen: boolean
  isLiveSetOpen: boolean
  isAppMidiMapperOpen: boolean
  isPatchNotesOpen: boolean
  isVelocityMapOpen: boolean
  isLfo1Open: boolean
  isLfo2Open: boolean
  isAdminLoggerOpen: boolean
  isFavoritesOpen: boolean
  isPortalOpen: boolean
  isMidiActionsOpen: boolean
  isPanicOpen: boolean
  isMainMenuOpen: boolean
  isSideMenuOpen: boolean
  isSessionOpen: boolean
  isLooperOpen: boolean
  isMidiMatrixOpen: boolean
  isAboutOpen: boolean
  isMidiPerformanceOpen: boolean
  isProgramChangeBrowserOpen: boolean
  isDeviceProgramChangePanelOpen: boolean
  isFreesoundBrowserOpen: boolean
  isLoopMachineOpen: boolean
  isDrumMachineOpen: boolean
  isSamplerOpen: boolean
  isLiveInputOpen: boolean
  isLivePerformancePadOpen: boolean
  isLiveTimelineOpen: boolean
  isCaptureRecording: boolean
  isMidiMonitorOpen: boolean
  isHelpSlideshowOpen: boolean
  isSoundEngineOpen: boolean
  isGuidesOpen: boolean
  isChordProgOpen: boolean
  isAudioMixerOpen: boolean
  isSoundFolderBrowserOpen: boolean
  showUnifiedMidiManager: boolean
  isMidiWizardOpen: boolean
  isMidiFlowOpen: boolean
  isMidiControllerDesignerOpen: boolean
  isMidiDevicesOpen: boolean
  isInstrumentCockpitOpen: boolean
  isAiAgentOpen: boolean
  isFm1EmulatorOpen: boolean
  isAudioDiagnosticsOpen: boolean
  isMidiDiagnosticsOpen: boolean
  isVirtualDevicePanelOpen: boolean
  isRigControllerOpen: boolean
  isLiveMapOpen: boolean
  isRigControlsOpen: boolean
  isChordNowOpen: boolean
  isSessionTakesOpen: boolean
  isSessionBrowserOpen: boolean
  isMicroFreakEditorOpen: boolean
  isSoundDevicesOpen: boolean
  isProjectsListOpen: boolean
  isHomeOpen: boolean
}

/** A sound-folder-assign target descriptor */
interface SoundFolderAssignTarget {
  label: string
  trackLabels?: string[]
  onAssign: (file: File) => Promise<void>
  onAssignRandom?: (files: File[], slotIndices?: number[]) => Promise<void>
}

/** Toolbar icon size options */
type IconSize = 'sm' | 'md' | 'lg'

/** Modal cycle registry entry — a key and its open-check function */
type ModalRegistryEntry = () => boolean

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useUiStore = defineStore('ui', () => {
  const isAppInitializing = ref(true)

  // ── Panel visibility ─────────────────────────────────────────────────────
  const isHistoryOpen      = ref(false)
  const isTypesOpen        = ref(false)
  const isKeyboardOpen     = ref(false)
  const isSequencerOpen    = ref(false)
  const isSequencerModalOpen = ref(false)
  const isArpOpen          = ref(false)
  const isNoteLatchOpen    = ref(false)
  const isKeyboardSplitOpen = ref(false)
  const isChordRootOpen = ref(false)
  const isMidiLooperOpen = ref(false)
  // Additional Note Latch instance panels (source keys NOTE_LATCH:1, ...),
  // keyed by their source key. The base instance still uses isNoteLatchOpen.
  const noteLatchOpen = ref<Record<string, boolean>>({})
  // Additional Keyboard Split instance panels (KEYBOARD_SPLIT:1, ...); the base uses isKeyboardSplitOpen.
  const keyboardSplitOpen = ref<Record<string, boolean>>({})
  const isSequencer2Open   = ref(false)
  const isMidiPortOpen     = ref(false)
  const isMidiMappingOpen  = ref(false)
  const isProfileOpen      = ref(false)
  const isAuthModalOpen    = ref(false)
  const isAdminPanelOpen   = ref(false)
  const isPushNotificationsOpen = ref(false)
  const isModuleManagerOpen = ref(false)
  const isHelpOpen         = ref(false)
  const isManualOpen       = ref(false)
  const isSupportOpen      = ref(false)
  const isVisualizerOpen   = ref(false)
  const isCaptureOpen       = ref(false)
  const isAudioCaptureOpen  = ref(false)
  const isRoutingOpen       = ref(false)
  const isBackingTrackOpen  = ref(false)
  const isTracksPlayerOpen  = ref(false)
  const isLiveSetOpen       = ref(false)
  const isAppMidiMapperOpen = ref(false)
  const isPatchNotesOpen   = ref(false)
  const isVelocityMapOpen  = ref(false)
  const isLfo1Open         = ref(false)
  const isLfo2Open         = ref(false)
  const isAdminLoggerOpen  = ref(false)
  const isFavoritesOpen    = ref(false)
  const isPortalOpen       = ref(false)
  const isMidiActionsOpen  = ref(false)
  const isPanicOpen        = ref(false)
  const isMainMenuOpen     = ref(false)
  const mainMenuSelectedIndex = ref(-1)
  const isSideMenuOpen     = ref(false)
  const isSessionOpen      = ref(false)
  const isLooperOpen       = ref(false)
  const isMidiMatrixOpen   = ref(false)
  const isAboutOpen        = ref(false)
  const isMidiPerformanceOpen = ref(false)
  const isProgramChangeBrowserOpen = ref(false)
  const isDeviceProgramChangePanelOpen = ref(false)
  const isFreesoundBrowserOpen   = ref(false)
  const isLoopMachineOpen        = ref(false)
  const isDrumMachineOpen        = ref(false)
  const isSamplerOpen            = ref(false)
  const isLiveInputOpen          = ref(false)
  const isLivePerformancePadOpen = ref(false)
  const isLiveTimelineOpen       = ref(false)
  const isCaptureRecording       = ref(false)
  const isMidiMonitorOpen        = ref(false)
  const isHelpSlideshowOpen      = ref(false)
  const isSoundEngineOpen        = ref(false)
  const isGuidesOpen             = ref(false)
  const isChordProgOpen          = ref(false)
  const isAudioMixerOpen         = ref(false)
  const isSoundFolderBrowserOpen = ref(false)
  const soundFolderAssignTarget  = ref<SoundFolderAssignTarget | null>(null)
  const showUnifiedMidiManager   = ref(false)
  const unifiedMidiManagerTab    = ref('devices')
  const isMidiWizardOpen              = ref(false)
  const isMidiFlowOpen                = ref(false)
  /** MIDI Flow's tab: 'routing' (who plays what) | 'control' (what the controllers do) | 'sync'. */
  const midiFlowTab                   = ref<'routing' | 'control' | 'sync'>('routing')
  const isMidiControllerDesignerOpen  = ref(false)
  const isMidiDevicesOpen             = ref(false)
  const isInstrumentCockpitOpen       = ref(false)
  const isAiAgentOpen                 = ref(false)
  const isFm1EmulatorOpen             = ref(false)
  const isAudioDiagnosticsOpen        = ref(false)
  const isMidiDiagnosticsOpen         = ref(false)
  const isVirtualDevicePanelOpen      = ref(false)
  const isRigControllerOpen           = ref(false)
  const isLiveMapOpen                 = ref(false)
  const isRigControlsOpen             = ref(false)
  const isChordNowOpen                = ref(false)
  const isMicroFreakEditorOpen        = ref(false)
  const isSoundDevicesOpen            = ref(false)
  const isProjectsListOpen            = ref(false)
  // Home (the workspaces, components/HomeWorkspaces.vue): at the first start (no workspace chosen yet), and the footer's Home
  const isHomeOpen                    = ref(false)
  const isSessionTakesOpen            = ref(false)
  const isSessionBrowserOpen          = ref(false)
  const midiActionsActiveTab = ref('mapper')
  const midiActionsSelectedDevice = ref('')
  const enabledControllerDesignerPresetIds = ref<string[]>([])

  // ── Background (silent) panels: open for MIDI processing but visually hidden ──
  const silentPanels = ref<Record<string, boolean>>({})

  function openSilentPanel(id: string): void {
    const ref$ = PANEL_ID_REF_LOOKUP[id]
    if (!ref$) return
    if (!ref$.value && !configStore.isModuleEnabled(id)) return
    silentPanels.value = { ...silentPanels.value, [id]: true }
    ref$.value = true
  }

  // ── UI state ─────────────────────────────────────────────────────────────
  const isPanelCollapsed   = ref(true)
  const showFavoritesOnly  = ref(false)
  const toolbarIconSize    = ref<IconSize>('md')
  const isFullscreen       = ref(false)
  const isPlayingPreview   = ref(false)
  const isPlayingBacking   = ref(false)
  const isSequencerPlaying = ref(false)
  const authStore = useAuthStore()
  const configStore = useConfigStore()
  const uid: ComputedRef<string | undefined> = computed(() => authStore.user?.uid)

  const seqAutoStart: Ref<boolean> = ref(localStorage.getItem(userKey('SYCORE_SEQ_AUTOSTART')) !== 'false')
  // How the Sequencer follows the chords / notes it receives: 'degree' (default: by scale degree, stays in
  // key — seq-gen/harmony.ts) or 'chromatic' (by semitones from the pattern's first note, as before).
  const readSeqFollow = (): 'degree' | 'chromatic' => (localStorage.getItem(userKey('SYCORE_SEQ_FOLLOW')) === 'chromatic' ? 'chromatic' : 'degree')
  const seqFollowMode: Ref<'degree' | 'chromatic'> = ref(readSeqFollow())
  // The Sequencer's Gen in the key of the Chord Prog's chords (chord-key.ts detectKey) — Performance's "Key: CP".
  // One per lane (main / bass / arp — lib/seq-lanes.ts keySuffix): CP / Own / Key / Stay (lib/seq-key-mode.ts).
  // A lane never set: its Key CP on / off of before (CP / Own), else the main lane's.
  const SEQ_KEY_LANES = { main: '', bass: '_BASS', arp: '_ARP' } as const
  type SeqKeyLane = keyof typeof SEQ_KEY_LANES
  const readSeqKeyMode = (lane: SeqKeyLane): SeqKeyMode => {
    try {
      const m = seqKeyModeOf(localStorage.getItem(userKey('SYCORE_SEQ_KEY_MODE' + SEQ_KEY_LANES[lane])))
      if (m) return m
      const v = localStorage.getItem(userKey('SYCORE_SEQ_GEN_KEY_CP' + SEQ_KEY_LANES[lane])) ?? localStorage.getItem(userKey('SYCORE_SEQ_GEN_KEY_CP'))
      return v === '1' ? 'cp' : 'own'
    } catch { return 'own' }
  }
  const readSeqKeyModeAll = () => ({ main: readSeqKeyMode('main'), bass: readSeqKeyMode('bass'), arp: readSeqKeyMode('arp') })
  const seqKeyMode = reactive<Record<SeqKeyLane, SeqKeyMode>>(readSeqKeyModeAll())
  // Mod (the Rig's Performance, under Intensity): the lane's P1 / P2 CCs go out (on) or not (off: an
  // external controller drives them). One per lane, on by default.
  const readSeqParamsOut = (lane: SeqKeyLane): boolean => {
    try { return localStorage.getItem(userKey('SYCORE_SEQ_PARAMS_OUT' + SEQ_KEY_LANES[lane])) !== '0' } catch { return true }
  }
  const readSeqParamsOutAll = () => ({ main: readSeqParamsOut('main'), bass: readSeqParamsOut('bass'), arp: readSeqParamsOut('arp') })
  const seqParamsOut = reactive<Record<SeqKeyLane, boolean>>(readSeqParamsOutAll())
  // The Sequencer Scale (lib/seq-scale.ts): one key + scale the lanes can share; per lane Own (false) or
  // Seq (true); seqOwnScale: a lane's own key / scale while on Seq (given back on Own).
  const readJson = (k: string): unknown => { try { const v = localStorage.getItem(userKey(k)); return v ? JSON.parse(v) : null } catch { return null } }
  const seqScale = reactive<SeqScale>({ ...(seqScaleOf(readJson('SYCORE_SEQ_SCALE')) ?? DEFAULT_SEQ_SCALE) })
  const readScaleFollowAll = () => ({ main: readJson('SYCORE_SEQ_SCALE_FOLLOW') === true, bass: readJson('SYCORE_SEQ_SCALE_FOLLOW_BASS') === true, arp: readJson('SYCORE_SEQ_SCALE_FOLLOW_ARP') === true })
  const seqScaleFollow = reactive<Record<SeqKeyLane, boolean>>(readScaleFollowAll())
  const readOwnScaleAll = () => ({ main: seqScaleOf(readJson('SYCORE_SEQ_OWN_SCALE')), bass: seqScaleOf(readJson('SYCORE_SEQ_OWN_SCALE_BASS')), arp: seqScaleOf(readJson('SYCORE_SEQ_OWN_SCALE_ARP')) })
  const seqOwnScale = reactive<Record<SeqKeyLane, SeqScale | null>>(readOwnScaleAll())
  /** The main lane's Key: CP (as before the lanes had their own). */
  const seqGenKeyFromProg = computed<boolean>({ get: () => seqKeyMode.main === 'cp', set: v => { seqKeyMode.main = v ? 'cp' : 'own' } })
  // AUTO SEQ (the Chord Prog's header): the Sequencer's lanes generate again when the progression's key /
  // scale changes (core/engines/sequencer.js).
  const readSeqAutoRegen = (): boolean => { try { return localStorage.getItem(userKey('SYCORE_SEQ_AUTO_REGEN')) === '1' } catch { return false } }
  const seqAutoRegen: Ref<boolean> = ref(readSeqAutoRegen())
  // Sequencer decoupled from the Chord Prog for now (the Rig's Seq Free pad): its chords no longer move,
  // start, stop or switch the bank of the Sequencer, which plays on as it is. Temporary: not saved.
  const seqDecoupled: Ref<boolean> = ref(false)

  // ── Theme (light/dark) — applied to <html> synchronously at main.js's
  // first line, before this store even exists; this ref just mirrors that
  // state for reactive UI (ThemeToggle) and re-applies on change ──
  const theme: Ref<ThemeMode> = ref(readStoredTheme())
  function toggleTheme(): void {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
    storeTheme(theme.value)
    applyTheme(theme.value)
  }

  const isAudioPlaying: ComputedRef<boolean> = computed(() => isPlayingPreview.value || isPlayingBacking.value)
  const lastPlaylistName: Ref<string> = ref(localStorage.getItem(userKey('S1_LAST_PLAYLIST')) || '')
  const activeVisualizerCategory: Ref<string> = ref('FILTER')
  const seqCurrentConfig: Ref<any> = ref(null)
  const seqCurrentConfig2: Ref<any> = ref(null)
  /** The step sequencers' global transpose (semitones; set by a loaded pattern, CC 77). */
  const seqGlobalTranspose: Ref<number> = ref(0)
  const seqActiveSlot: Ref<number> = ref(1)

  // Global MIDI modifiers (shared between VirtualKeyboard and ArpeggiatorPanel)
  const globalModCC: Ref<number> = ref(1)
  const globalTranspose: Ref<number> = ref(0)   // semitones, -24..+24

  // ── Modal focus cycling (Ctrl+Tab) ───────────────────────────────────────
  const focusedModalKey = ref<string | null>(null)

  const MODAL_CYCLE_REGISTRY: Record<string, ModalRegistryEntry> = {
    auth:                () => isAuthModalOpen.value,
    types:               () => isTypesOpen.value,
    history:             () => isHistoryOpen.value,
    keyboard:            () => isKeyboardOpen.value,
    sequencer:           () => isSequencerOpen.value,
    sequencerModal:      () => isSequencerModalOpen.value,
    arp:                 () => isArpOpen.value,
    noteLatch:           () => isNoteLatchOpen.value,
    sequencer2:          () => isSequencer2Open.value,
    midiMapping:         () => isMidiMappingOpen.value,
    midiActions:         () => isMidiActionsOpen.value,
    midiMatrix:          () => isMidiMatrixOpen.value,
    midiPerformance:     () => isMidiPerformanceOpen.value,
    deviceProgramChange: () => isDeviceProgramChangePanelOpen.value,
    programChangeBrowser:() => isProgramChangeBrowserOpen.value,
    liveSet:             () => isLiveSetOpen.value,
    livePerformancePad:  () => isLivePerformancePadOpen.value,
    liveTimeline:        () => isLiveTimelineOpen.value,
    capture:             () => isCaptureOpen.value,
    audioCapture:        () => isAudioCaptureOpen.value,
    visualizer:          () => isVisualizerOpen.value,
    profile:             () => isProfileOpen.value,
    adminPanel:          () => isAdminPanelOpen.value,
    pushNotifications:   () => isPushNotificationsOpen.value,
    moduleManager:       () => isModuleManagerOpen.value,
    about:               () => isAboutOpen.value,
    helpSlideshow:       () => isHelpSlideshowOpen.value,
    velocityMap:         () => isVelocityMapOpen.value,
    lfo1:                () => isLfo1Open.value,
    lfo2:                () => isLfo2Open.value,
    session:             () => isSessionOpen.value,
    looper:              () => isLooperOpen.value,
    adminLogger:         () => isAdminLoggerOpen.value,
    midiMonitor:         () => isMidiMonitorOpen.value,
    soundEngine:         () => isSoundEngineOpen.value,
    guides:              () => isGuidesOpen.value,
    unifiedMidi:         () => showUnifiedMidiManager.value,
    chordProg:           () => isChordProgOpen.value,
    tracksPlayer:        () => isTracksPlayerOpen.value,
    freesoundBrowser:    () => isFreesoundBrowserOpen.value,
    loopMachine:         () => isLoopMachineOpen.value,
    drumMachine:         () => isDrumMachineOpen.value,
    sampler:             () => isSamplerOpen.value,
    midiControllerDesigner: () => isMidiControllerDesignerOpen.value,
    midiDevices:           () => isMidiDevicesOpen.value,
    aiAgent:               () => isAiAgentOpen.value,
    fm1Emulator:           () => isFm1EmulatorOpen.value,
    audioDiagnostics:      () => isAudioDiagnosticsOpen.value,
    midiDiagnostics:       () => isMidiDiagnosticsOpen.value,
    virtualDevice:         () => isVirtualDevicePanelOpen.value,
    rigController:         () => isRigControllerOpen.value,
    liveMap:               () => isLiveMapOpen.value,
    rigControls:           () => isRigControlsOpen.value,
    chordNow:              () => isChordNowOpen.value,
    sessionTakes:          () => isSessionTakesOpen.value,
    sessionBrowser:        () => isSessionBrowserOpen.value,
    microFreakEditor:      () => isMicroFreakEditorOpen.value,
    soundDevices:          () => isSoundDevicesOpen.value,
    projectsList:          () => isProjectsListOpen.value,
  }

  const openModalKeys: ComputedRef<string[]> = computed(() =>
    Object.entries(MODAL_CYCLE_REGISTRY)
      .filter(([, isOpen]) => isOpen())
      .map(([key]) => key)
  )

  // Refs keyed by MODAL_CYCLE_REGISTRY key — used to close others on open
  const MODAL_REFS: Record<string, Ref<boolean>> = {
    auth:                isAuthModalOpen,
    types:               isTypesOpen,
    history:             isHistoryOpen,
    keyboard:            isKeyboardOpen,
    sequencer:           isSequencerOpen,
    sequencerModal:      isSequencerModalOpen,
    arp:                 isArpOpen,
    noteLatch:           isNoteLatchOpen,
    sequencer2:          isSequencer2Open,
    midiMapping:         isMidiMappingOpen,
    midiActions:         isMidiActionsOpen,
    midiMatrix:          isMidiMatrixOpen,
    midiPerformance:     isMidiPerformanceOpen,
    deviceProgramChange: isDeviceProgramChangePanelOpen,
    programChangeBrowser:isProgramChangeBrowserOpen,
    liveSet:             isLiveSetOpen,
    livePerformancePad:  isLivePerformancePadOpen,
    liveTimeline:        isLiveTimelineOpen,
    capture:             isCaptureOpen,
    audioCapture:        isAudioCaptureOpen,
    visualizer:          isVisualizerOpen,
    profile:             isProfileOpen,
    adminPanel:          isAdminPanelOpen,
    pushNotifications:   isPushNotificationsOpen,
    moduleManager:       isModuleManagerOpen,
    about:               isAboutOpen,
    helpSlideshow:       isHelpSlideshowOpen,
    velocityMap:         isVelocityMapOpen,
    lfo1:                isLfo1Open,
    lfo2:                isLfo2Open,
    session:             isSessionOpen,
    looper:              isLooperOpen,
    adminLogger:         isAdminLoggerOpen,
    midiMonitor:         isMidiMonitorOpen,
    soundEngine:         isSoundEngineOpen,
    guides:              isGuidesOpen,
    unifiedMidi:         showUnifiedMidiManager,
    chordProg:           isChordProgOpen,
    tracksPlayer:        isTracksPlayerOpen,
    freesoundBrowser:    isFreesoundBrowserOpen,
    loopMachine:         isLoopMachineOpen,
    drumMachine:         isDrumMachineOpen,
    sampler:             isSamplerOpen,
    midiControllerDesigner: isMidiControllerDesignerOpen,
    midiDevices:           isMidiDevicesOpen,
    aiAgent:               isAiAgentOpen,
    fm1Emulator:           isFm1EmulatorOpen,
    audioDiagnostics:      isAudioDiagnosticsOpen,
    midiDiagnostics:       isMidiDiagnosticsOpen,
    virtualDevice:         isVirtualDevicePanelOpen,
    rigController:         isRigControllerOpen,
    liveMap:               isLiveMapOpen,
    rigControls:           isRigControlsOpen,
    chordNow:              isChordNowOpen,
    sessionTakes:          isSessionTakesOpen,
    sessionBrowser:        isSessionBrowserOpen,
    microFreakEditor:      isMicroFreakEditorOpen,
    soundDevices:          isSoundDevicesOpen,
    projectsList:          isProjectsListOpen,
  }

  function cycleFocusedModal(reverse = false) {
    const open = openModalKeys.value
    if (open.length === 0) { focusedModalKey.value = null; return }
    if (open.length === 1) { focusedModalKey.value = open[0]; return }
    const idx = focusedModalKey.value ? open.indexOf(focusedModalKey.value) : -1
    const next = reverse
      ? (idx <= 0 ? open.length - 1 : idx - 1)
      : (idx + 1) % open.length
    focusedModalKey.value = open[next]
  }

  // Only clear the stale key here — do NOT fall back to open[0]. That fallback
  // picked whichever panel happens to come first in MODAL_CYCLE_REGISTRY's
  // fixed declaration order, not whatever the user was actually last using.
  // In practice this meant closing any focused transient panel (Drum Machine,
  // Loop Machine, ...) while a persistently-open panel like ChordProgSequencer
  // sat earlier in that object's key order silently re-pinned focusedModalKey
  // (and therefore SynthApp.vue's focusStyle() z-index:399 override) back onto
  // it, making it look permanently stuck on top. Clearing to null instead
  // means the next real click/openPanel() call sets focus properly via
  // _bumpFocus(), and cycleFocusedModal() already handles a null key cleanly.
  watch(openModalKeys, (open) => {
    if (focusedModalKey.value && !open.includes(focusedModalKey.value)) {
      focusedModalKey.value = null
    }
  })

  function closeAll() {
    isHistoryOpen.value      = false
    isTypesOpen.value        = false
    isKeyboardOpen.value     = false
    isSequencerOpen.value    = false
    isSequencerModalOpen.value = false
    isArpOpen.value          = false
    isNoteLatchOpen.value    = false
    isKeyboardSplitOpen.value = false
    isChordRootOpen.value = false
    isMidiLooperOpen.value = false
    noteLatchOpen.value = {}
    keyboardSplitOpen.value = {}
    isSequencer2Open.value   = false
    isMidiPortOpen.value     = false
    isMidiMappingOpen.value  = false
    isProfileOpen.value      = false
    isAuthModalOpen.value    = false
    isAdminPanelOpen.value   = false
    isPushNotificationsOpen.value = false
    isModuleManagerOpen.value = false
    isHelpOpen.value         = false
    isManualOpen.value       = false
    isSupportOpen.value      = false
    isVisualizerOpen.value   = false
    isCaptureOpen.value       = false
    isAudioCaptureOpen.value  = false
    isRoutingOpen.value       = false
    isBackingTrackOpen.value = false
    isLiveSetOpen.value      = false
    isAppMidiMapperOpen.value = false
    isPatchNotesOpen.value   = false
    isVelocityMapOpen.value  = false
    isLfo1Open.value         = false
    isLfo2Open.value         = false
    isAdminLoggerOpen.value  = false
    isFavoritesOpen.value    = false
    isPortalOpen.value       = false
    isMidiActionsOpen.value  = false
    isPanicOpen.value        = false
    isMainMenuOpen.value     = false
    mainMenuSelectedIndex.value = -1
    isOpenAppsDockOpen.value = false
    isSideMenuOpen.value     = false
    isSessionOpen.value      = false
    isMidiMatrixOpen.value   = false
    isAboutOpen.value        = false
    isMidiPerformanceOpen.value = false
    isProgramChangeBrowserOpen.value = false
    isDeviceProgramChangePanelOpen.value = false
    isLivePerformancePadOpen.value = false
    isLiveTimelineOpen.value       = false
    isHelpSlideshowOpen.value      = false
    isSoundEngineOpen.value        = false
    isGuidesOpen.value             = false
    isLoopMachineOpen.value        = false
    isDrumMachineOpen.value        = false
    isSamplerOpen.value                   = false
    isLiveInputOpen.value                 = false
    isMidiControllerDesignerOpen.value    = false
    isMidiDevicesOpen.value               = false
    isAiAgentOpen.value = false
    isFm1EmulatorOpen.value = false
    isAudioDiagnosticsOpen.value = false
    isMidiDiagnosticsOpen.value = false
    isVirtualDevicePanelOpen.value = false
    isRigControllerOpen.value = false
    isLiveMapOpen.value = false
    isRigControlsOpen.value = false
    isChordNowOpen.value = false
    isSessionTakesOpen.value = false
    isSessionBrowserOpen.value = false
    isMicroFreakEditorOpen.value = false
    isSoundDevicesOpen.value = false
    isProjectsListOpen.value = false
    isChordProgOpen.value                 = false
    isSoundFolderBrowserOpen.value = false
    soundFolderAssignTarget.value  = null
    midiActionsActiveTab.value = 'mapper'
    midiActionsSelectedDevice.value = ''
    enabledControllerDesignerPresetIds.value = []
    focusedModalKey.value = null
  }

  // ── Generic per-id panel API (canonical toolbar/module ids — kebab-case) ──
  // Single source of truth for "which flag does this id toggle", mirroring the
  // mapping previously copy-pasted across AppFooter.vue, SideBar.vue,
  // MainMenuDial.vue (each had their own ACTION_MAP) and SynthApp.vue's
  // toolbarButtonMap. New code should prefer isPanelOpen/togglePanel over the
  // named isXOpen refs above. See docs/plans/modular-panel-system.md.
  const PANEL_ID_REF_LOOKUP: Record<string, Ref<boolean>> = {
    types: isTypesOpen,
    history: isHistoryOpen,
    liveset: isLiveSetOpen,
    tracks: isBackingTrackOpen,
    sequencer: isSequencerOpen,
    'sequencer-modal': isSequencerModalOpen,
    'audio-capture': isAudioCaptureOpen,
    visualizer: isVisualizerOpen,
    keyboard: isKeyboardOpen,
    arp: isArpOpen,
    'note-latch': isNoteLatchOpen,
    'keyboard-split': isKeyboardSplitOpen,
    'chord-root': isChordRootOpen,
    'midi-looper': isMidiLooperOpen,
    sequencer2: isSequencer2Open,
    favorites: isFavoritesOpen,
    profile: isProfileOpen,
    'push-notifications': isPushNotificationsOpen,
    help: isHelpOpen,
    guides: isGuidesOpen,
    support: isSupportOpen,
    manual: isGuidesOpen,
    portal: isPortalOpen,
    panic: isPanicOpen,
    midilogger: isAdminLoggerOpen,
    routing: isMidiPortOpen,
    midiactions: isMidiActionsOpen,
    midilearn: isMidiMappingOpen,
    session: isSessionOpen,
    looper: isLooperOpen,
    'audio-looper': isLooperOpen,
    admin: isAdminPanelOpen,
    'module-manager': isModuleManagerOpen,
    midi_matrix: isMidiMatrixOpen,
    'midi-performance': isMidiPerformanceOpen,
    'midi-manager': showUnifiedMidiManager,
    capture: isCaptureOpen,
    'live-timeline': isLiveTimelineOpen,
    'sound-engine': isSoundEngineOpen,
    'tracks-player': isTracksPlayerOpen,
    'chord-prog': isChordProgOpen,
    'live-performance-pad': isLivePerformancePadOpen,
    'loop-machine': isLoopMachineOpen,
    'drum-machine': isDrumMachineOpen,
    sampler: isSamplerOpen,
    'live-input': isLiveInputOpen,
    'device-program-change': isDeviceProgramChangePanelOpen,
    'freesound-browser': isFreesoundBrowserOpen,
    'audio-mixer': isAudioMixerOpen,
    'sound-folder-browser': isSoundFolderBrowserOpen,
    'midi-flow': isMidiFlowOpen,
    'controller-designer': isMidiControllerDesignerOpen,
    'midi-devices': isMidiDevicesOpen,
    'instrument-cockpit': isInstrumentCockpitOpen,
    'program-change': isProgramChangeBrowserOpen,
    'midi-monitor': isMidiMonitorOpen,
    about: isAboutOpen,
    'ai-agent': isAiAgentOpen,
    'fm1-emulator': isFm1EmulatorOpen,
    'audio-diagnostics': isAudioDiagnosticsOpen,
    'midi-diagnostics': isMidiDiagnosticsOpen,
    'virtual-device': isVirtualDevicePanelOpen,
    'rig-controller': isRigControllerOpen,
    'live-map': isLiveMapOpen,
    'rig-controls': isRigControlsOpen,
    'chord-now': isChordNowOpen,
    'session-takes': isSessionTakesOpen,
    'session-browser': isSessionBrowserOpen,
    'microfreak-editor': isMicroFreakEditorOpen,
    'sound-devices': isSoundDevicesOpen,
    'projects-list': isProjectsListOpen,
  }

  function isPanelOpen(id: string): boolean {
    return PANEL_ID_REF_LOOKUP[id]?.value ?? false
  }

  // ── Focus-on-demand (launcher tiles / open-apps dock / MIDI dial) ────────
  // A plain boolean transition (false→true) only fires once per open; this
  // nonce always changes so "bring an already-open panel to front" works too.
  const focusRequest = ref<{ id: string; nonce: number }>({ id: '', nonce: 0 })

  function _bumpFocus(id: string, ref: Ref<boolean>): void {
    // Bridge into the separate MODAL_CYCLE_REGISTRY/focusedModalKey namespace
    // (Ctrl+Tab's z-9999 override) by ref identity, since the two id spaces
    // aren't otherwise reconciled. Not every panel has a MODAL_REFS entry or
    // even a focusStyle() wrapper in SynthApp.vue (e.g. AudioMixerPanel is
    // mounted in App.vue, MidiWizardFlow/MidiMonitorPanel/MidiDevices are
    // mounted bare) — when focusing one of those, focusedModalKey MUST be
    // cleared rather than left pointing at whatever was focused previously,
    // or that stale panel's z-9999 override lingers forever and permanently
    // shadows every panel outside the legacy cycle system.
    const cycleEntry = Object.entries(MODAL_REFS).find(([, r]) => r === ref)
    focusedModalKey.value = cycleEntry ? cycleEntry[0] : null
    focusRequest.value = { id, nonce: focusRequest.value.nonce + 1 }
  }

  // Closing is always allowed (even a since-disabled module can be closed);
  // opening is gated on configStore.isModuleEnabled — this is the defense-in-
  // depth backstop so a disabled module can't be opened via a MIDI action
  // mapping, keyboard shortcut, or stale deep link that bypasses the UI
  // (launcher/toolbar) which already filters disabled modules out visually.
  function togglePanel(id: string): void {
    const ref = PANEL_ID_REF_LOOKUP[id]
    if (!ref) { console.warn(`[useUiStore] togglePanel: unknown panel id "${id}"`); return }
    const next = !ref.value
    if (next && !configStore.isModuleEnabled(id)) {
      console.warn(`[useUiStore] togglePanel: "${id}" is disabled`)
      return
    }
    ref.value = next
    if (next) _bumpFocus(id, ref)
  }
  // Sets the panel open (if not already) and always bumps focusRequest, so
  // it also re-focuses a panel that's already open (dock/launcher clicks).
  function focusPanel(id: string): void {
    const ref = PANEL_ID_REF_LOOKUP[id]
    if (!ref) return
    if (!ref.value) {
      if (!configStore.isModuleEnabled(id)) {
        console.warn(`[useUiStore] focusPanel: "${id}" is disabled`)
        return
      }
      ref.value = true
    }
    _bumpFocus(id, ref)
  }
  function openPanel(id: string): void {
    delete silentPanels.value[id]
    focusPanel(id)
  }
  function closePanel(id: string): void {
    const ref = PANEL_ID_REF_LOOKUP[id]
    if (ref) ref.value = false
  }

  // Dedup by ref identity — several ids alias the same underlying ref
  // (looper/audio-looper, guides/manual).
  const openPanelIds = computed<string[]>(() => {
    const seenRefs = new Set<Ref<boolean>>()
    const ids: string[] = []
    for (const [id, ref] of Object.entries(PANEL_ID_REF_LOOKUP)) {
      if (!ref.value || seenRefs.has(ref)) continue
      seenRefs.add(ref)
      ids.push(id)
    }
    return ids
  })

  function toggleMainMenu() {
    isMainMenuOpen.value = !isMainMenuOpen.value
    if (isMainMenuOpen.value) {
      isSideMenuOpen.value = false
      isOpenAppsDockOpen.value = false
      mainMenuSelectedIndex.value = -1
    } else {
      mainMenuSelectedIndex.value = -1
    }
  }

  watch(isMainMenuOpen, (isOpen) => {
    if (!isOpen) {
      mainMenuSelectedIndex.value = -1
    }
  })

  function toggleSideMenu() {
    isSideMenuOpen.value = !isSideMenuOpen.value
    if (isSideMenuOpen.value) isMainMenuOpen.value = false
  }

  // ── Open-apps dial (footer icon -> radial fan-out of open panels) ───────
  const isOpenAppsDockOpen = ref(false)
  const openAppsDockAnchor = ref<{ x: number; y: number }>({ x: 0, y: 0 })

  function toggleOpenAppsDock(anchor?: { x: number; y: number }): void {
    isOpenAppsDockOpen.value = !isOpenAppsDockOpen.value
    if (isOpenAppsDockOpen.value) {
      if (anchor) openAppsDockAnchor.value = anchor
      isMainMenuOpen.value = false
    }
  }

  watch(lastPlaylistName, (v) => {
    localStorage.setItem(userKey('S1_LAST_PLAYLIST'), v)
  })

  watch(seqAutoStart, (v) => {
    localStorage.setItem(userKey('SYCORE_SEQ_AUTOSTART'), String(v))
  })
  watch(seqFollowMode, (v) => {
    try { localStorage.setItem(userKey('SYCORE_SEQ_FOLLOW'), v) } catch {}
  })
  watch(() => ({ ...seqKeyMode }), (v) => {
    try { for (const l of Object.keys(SEQ_KEY_LANES) as SeqKeyLane[]) localStorage.setItem(userKey('SYCORE_SEQ_KEY_MODE' + SEQ_KEY_LANES[l]), v[l]) } catch {}
  })
  watch(() => ({ ...seqParamsOut }), (v) => {
    try { for (const l of Object.keys(SEQ_KEY_LANES) as SeqKeyLane[]) localStorage.setItem(userKey('SYCORE_SEQ_PARAMS_OUT' + SEQ_KEY_LANES[l]), v[l] ? '1' : '0') } catch {}
  })
  watch(() => ({ ...seqScale }), v => { try { localStorage.setItem(userKey('SYCORE_SEQ_SCALE'), JSON.stringify(v)) } catch {} })
  watch(() => ({ ...seqScaleFollow }), v => {
    try { for (const l of Object.keys(SEQ_KEY_LANES) as SeqKeyLane[]) localStorage.setItem(userKey('SYCORE_SEQ_SCALE_FOLLOW' + SEQ_KEY_LANES[l]), JSON.stringify(v[l])) } catch {}
  })
  watch(() => JSON.stringify(seqOwnScale), () => {
    try { for (const l of Object.keys(SEQ_KEY_LANES) as SeqKeyLane[]) localStorage.setItem(userKey('SYCORE_SEQ_OWN_SCALE' + SEQ_KEY_LANES[l]), JSON.stringify(seqOwnScale[l])) } catch {}
  })
  watch(seqAutoRegen, (v) => {
    try { localStorage.setItem(userKey('SYCORE_SEQ_AUTO_REGEN'), v ? '1' : '0') } catch {}
  })

  watch(uid, (newUid) => {
    if (!newUid) {
      lastPlaylistName.value = ''
      seqAutoStart.value = false
    } else {
      lastPlaylistName.value = localStorage.getItem(userKey('S1_LAST_PLAYLIST')) || ''
      seqAutoStart.value = localStorage.getItem(userKey('SYCORE_SEQ_AUTOSTART')) !== 'false'
      seqFollowMode.value = readSeqFollow()
      Object.assign(seqKeyMode, readSeqKeyModeAll())
      Object.assign(seqParamsOut, readSeqParamsOutAll())
      Object.assign(seqScale, seqScaleOf(readJson('SYCORE_SEQ_SCALE')) ?? DEFAULT_SEQ_SCALE)
      Object.assign(seqScaleFollow, readScaleFollowAll())
      Object.assign(seqOwnScale, readOwnScaleAll())
      seqAutoRegen.value = readSeqAutoRegen()
    }
  })

  watch(isSoundFolderBrowserOpen, (open) => {
    if (!open) soundFolderAssignTarget.value = null
  })

  // ── Note Latch instance panels (NOTE_LATCH, NOTE_LATCH:1, ...) ─────────
  function isNoteLatchInstanceOpen(sourceKey: string): boolean {
    if (sourceKey === 'NOTE_LATCH') return isNoteLatchOpen.value
    return noteLatchOpen.value[sourceKey] ?? false
  }
  function setNoteLatchInstanceOpen(sourceKey: string, open: boolean) {
    if (sourceKey === 'NOTE_LATCH') {
      isNoteLatchOpen.value = open
      return
    }
    noteLatchOpen.value = { ...noteLatchOpen.value, [sourceKey]: open }
  }
  function closeNoteLatchInstances() {
    noteLatchOpen.value = {}
  }

  // ── Keyboard Split instance panels (KEYBOARD_SPLIT, KEYBOARD_SPLIT:1, ...) ─
  function isKeyboardSplitInstanceOpen(sourceKey: string): boolean {
    if (sourceKey === 'KEYBOARD_SPLIT') return isKeyboardSplitOpen.value
    return keyboardSplitOpen.value[sourceKey] ?? false
  }
  function setKeyboardSplitInstanceOpen(sourceKey: string, open: boolean) {
    if (sourceKey === 'KEYBOARD_SPLIT') { isKeyboardSplitOpen.value = open; return }
    keyboardSplitOpen.value = { ...keyboardSplitOpen.value, [sourceKey]: open }
  }

  return {
    isAppInitializing,
    isHistoryOpen, isTypesOpen, isKeyboardOpen, isSequencerOpen, isSequencerModalOpen,
    isArpOpen, isNoteLatchOpen, isKeyboardSplitOpen, isChordRootOpen, isMidiLooperOpen, noteLatchOpen, keyboardSplitOpen, isSequencer2Open, isMidiPortOpen, isMidiMappingOpen, isProfileOpen,
    isAuthModalOpen, isAdminPanelOpen, isPushNotificationsOpen, isModuleManagerOpen, isHelpOpen, isManualOpen,
    isSupportOpen, isVisualizerOpen, isCaptureOpen, isAudioCaptureOpen, isRoutingOpen,
    isBackingTrackOpen, isTracksPlayerOpen, isLiveSetOpen, isAppMidiMapperOpen,
    isPatchNotesOpen, isVelocityMapOpen, isLfo1Open, isLfo2Open, isAdminLoggerOpen,
    isFavoritesOpen, isPortalOpen, isMidiActionsOpen, isPanicOpen,
    isMainMenuOpen, mainMenuSelectedIndex, isSideMenuOpen, isSessionOpen, isLooperOpen, isMidiMatrixOpen, isAboutOpen,
    isMidiPerformanceOpen, isProgramChangeBrowserOpen, isDeviceProgramChangePanelOpen, isMidiMonitorOpen, isSoundEngineOpen, isGuidesOpen, isChordProgOpen, isAudioMixerOpen, isSoundFolderBrowserOpen, soundFolderAssignTarget,
    isFreesoundBrowserOpen, isLoopMachineOpen, isDrumMachineOpen, isSamplerOpen, isLiveInputOpen, isMidiControllerDesignerOpen,
    isMidiDevicesOpen, isInstrumentCockpitOpen, isAiAgentOpen, isFm1EmulatorOpen, isAudioDiagnosticsOpen, isMidiDiagnosticsOpen, isVirtualDevicePanelOpen, isRigControllerOpen, isLiveMapOpen, isRigControlsOpen, isChordNowOpen, isSessionTakesOpen, isSessionBrowserOpen, isMicroFreakEditorOpen, isSoundDevicesOpen, isProjectsListOpen, isHomeOpen,
    isLivePerformancePadOpen, isLiveTimelineOpen, isHelpSlideshowOpen, isCaptureRecording,
    showUnifiedMidiManager, unifiedMidiManagerTab, isMidiWizardOpen, isMidiFlowOpen, midiFlowTab,
    midiActionsActiveTab, midiActionsSelectedDevice, enabledControllerDesignerPresetIds,
    isPanelCollapsed, showFavoritesOnly, toolbarIconSize, isFullscreen,
    isPlayingPreview, isPlayingBacking, isSequencerPlaying, seqAutoStart, seqFollowMode, seqGenKeyFromProg, seqKeyMode, seqParamsOut, seqScale, seqScaleFollow, seqOwnScale, seqAutoRegen, seqDecoupled, isAudioPlaying, lastPlaylistName,
    activeVisualizerCategory, seqCurrentConfig, seqCurrentConfig2, seqGlobalTranspose, seqActiveSlot,
    globalModCC, globalTranspose,
    theme, toggleTheme,
    focusedModalKey, openModalKeys, cycleFocusedModal,
    closeAll, toggleMainMenu, toggleSideMenu,
    isNoteLatchInstanceOpen, setNoteLatchInstanceOpen, closeNoteLatchInstances,
    isKeyboardSplitInstanceOpen, setKeyboardSplitInstanceOpen,
    isPanelOpen, togglePanel, openPanel, closePanel,
    silentPanels, openSilentPanel,
    focusRequest, focusPanel, openPanelIds,
    isOpenAppsDockOpen, openAppsDockAnchor, toggleOpenAppsDock,
  }
})