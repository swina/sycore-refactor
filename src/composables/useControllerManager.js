import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useMidiStore }    from '@/stores/useMidiStore'
import { useUiStore }      from '@/stores/useUiStore'
import { useArpStore }     from '@/stores/useArpStore'
import { useMappingStore } from '@/stores/useMappingStore'
import { midiService }     from '@/core/midi/midi-service'
import { useLivePadStore } from '@/stores/useLivePadStore'
import { useAppActions }   from './useAppActions'
import { isContinuousAction, actionLabel } from '@/lib/app-midi-actions'
import { isVirtualDeviceControl } from './useMidiCCListener'
import { loopMachineState } from '@/core/state/loopMachineState'
import { rigLaunchpad, isLaunchpadName } from '@/lib/rig-launchpad'

// Profiles
import { LaunchpadMiniMK1 } from '../core/controllers/profiles/LaunchpadMiniMK1'

const AVAILABLE_PROFILES = [
  LaunchpadMiniMK1
]

// Helper for logging to the UI panel
const log = (msg) => {
  if (window.SY_LOG) window.SY_LOG(msg)
  console.log(`[ControllerManager] ${msg}`)
}

export function useControllerManager() {
  const midiStore    = useMidiStore()
  const uiStore      = useUiStore()
  const arpStore     = useArpStore()
  const mappingStore = useMappingStore()
  const livePadStore = useLivePadStore()
  const { dispatchAction } = useAppActions()

  const activeControllers = ref([])
  const lastTriggerTimes = new Map()
  const lastCCValuePerMapping = new Map() // tracks last CC value per mapping id for rising-edge detection
  // IDs of controllers that have already received onInit — prevents re-sending the
  // hardware reset sequence when an unrelated device connects/disconnects.
  const initializedControllerIds = new Set()
  let stopWatch = null
  let lastInputCount = 0

  log('Module Loaded')

  function getAppState() {
    return {
      ui: uiStore,
      arp: arpStore,
      livePad: livePadStore,
      mappings: mappingStore.appMidiMappings,
      midiMappings: mappingStore.midiMappings,
      lpp: {
        activePerfSetIdx:  livePadStore.activePerfSetIdx,
        activeDevicePcIdx: livePadStore.activeDevicePcIdx,
        playlistIdx:       livePadStore.playlistIdx,
      },
      getActionStatus: (action) => {
        // Map action string to boolean state
        switch(action) {
          case 'toggle_visualizer': return uiStore.isVisualizerOpen
          case 'toggle_sequencer':  return uiStore.isSequencerOpen
          case 'toggle_arp':        return arpStore.arpEnabled
          case 'toggle_liveset':    return uiStore.isLiveSetOpen
          case 'toggle_looper':     return uiStore.isLooperOpen
          case 'toggle_main_menu':  return uiStore.isMainMenuOpen
          case 'open_midi_matrix':  return uiStore.isMidiMatrixOpen
          case 'toggle_midi_performance': return uiStore.isMidiPerformanceOpen
          case 'toggle_midi_capture': return uiStore.isCaptureOpen
          case 'toggle_panel':      return !uiStore.isPanelCollapsed
          case 'panel_tab_grid':      return uiStore.activeVisualizerCategory === null && !uiStore.isPanelCollapsed
          case 'panel_tab_flow':      return uiStore.activeVisualizerCategory === 'FLOW' && !uiStore.isPanelCollapsed
          case 'panel_tab_lfo':       return uiStore.activeVisualizerCategory === 'LFO' && !uiStore.isPanelCollapsed
          case 'panel_tab_osc':       return uiStore.activeVisualizerCategory === 'OSCILLATOR' && !uiStore.isPanelCollapsed
          case 'panel_tab_env':       return uiStore.activeVisualizerCategory === 'ENV' && !uiStore.isPanelCollapsed
          case 'panel_tab_filter':    return uiStore.activeVisualizerCategory === 'FILTER' && !uiStore.isPanelCollapsed
          case 'panel_tab_efx':       return uiStore.activeVisualizerCategory === 'EFX' && !uiStore.isPanelCollapsed
          case 'panel_tab_poly':      return uiStore.activeVisualizerCategory === 'POLY' && !uiStore.isPanelCollapsed
          case 'panel_tab_advanced':  return uiStore.activeVisualizerCategory === 'ADVANCED' && !uiStore.isPanelCollapsed
          case 'panel_tab_dynamic':   return uiStore.activeVisualizerCategory === 'DYNAMIC' && !uiStore.isPanelCollapsed
          case 'toggle_types':      return uiStore.isTypesOpen
          case 'toggle_history':    return uiStore.isDeviceProgramChangePanelOpen
          case 'toggle_keyboard':   return uiStore.isKeyboardOpen
          case 'toggle_midilearn':  return uiStore.isMidiMappingOpen
          case 'toggle_manual':    return uiStore.isManualOpen
          case 'toggle_help':      return uiStore.isHelpOpen
          case 'toggle_support':   return uiStore.isSupportOpen
          case 'toggle_profile':   return uiStore.isProfileOpen
          case 'toggle_admin':     return uiStore.isAdminPanelOpen
          default:
            if (action.startsWith('liveset_pad_')) {
              const idx = parseInt(action.replace('liveset_pad_', ''), 10) - 1
              return livePadStore.activePadIndex === idx
            }
            if (action.startsWith('lpp_set_')) {
              const idx = parseInt(action.slice('lpp_set_'.length), 10)
              return livePadStore.activePerfSetIdx === idx
            }
            if (action.startsWith('lpp_devpc_')) {
              const idx = parseInt(action.slice('lpp_devpc_'.length), 10)
              return livePadStore.activeDevicePcIdx === idx
            }
            if (action.startsWith('lpp_bt_')) {
              const idx = parseInt(action.slice('lpp_bt_'.length), 10)
              return livePadStore.playlistIdx === idx
            }
            if (action.startsWith('lpp_loop_')) {
              const idx = parseInt(action.slice('lpp_loop_'.length), 10)
              return livePadStore.loopActivePads[idx] === true
            }
            if (action.startsWith('lm_pad_')) {
              const idx = parseInt(action.slice('lm_pad_'.length), 10)
              return loopMachineState.activePads[idx] === true
            }
            if (action === 'lm_sync') return loopMachineState.syncEnabled
            if (action === 'lm_rec_sync') return loopMachineState.recSyncEnabled
            if (action === 'lm_rec') return uiStore.isCaptureRecording ?? false
            return false
        }
      },
      getDeviceChannel: (name, type) => {
        const reg = midiStore.routingConfig.registrations[name]
        if (!reg) return 0
        return type === 'input' ? reg.inChannel : reg.outChannel
      }
    }
  }

  function setupControllers() {
    // Capture which controllers were previously active so we can skip re-init.
    // A controller that was already initialized keeps its LED state and doesn't
    // receive the hardware reset sequence just because an unrelated device changed.
    const previousIds = new Set(activeControllers.value.map(c => c.input.id))

    activeControllers.value = []
    const inputs = midiService.getInputs()

    // Evict IDs that are no longer connected so a re-plug triggers a fresh onInit.
    const liveIds = new Set(inputs.map(i => i.id))
    for (const id of initializedControllerIds) {
      if (!liveIds.has(id)) initializedControllerIds.delete(id)
    }
    const outputs = midiService.getOutputs()

    log(`Scanning ${inputs.length} inputs: [${inputs.map(i => i.name || i.id).join(', ')}]`)
    log(`Available outputs: [${outputs.map(o => o.name || o.id).join(', ')}]`)

    inputs.forEach(input => {
      const name = input.name || input.id
      const profile = AVAILABLE_PROFILES.find(p => p.matchName.test(name))

      if (!profile) {
        log(`No profile match for input: "${name}"`)
        return
      }

      log(`Matched profile: ${profile.name} for "${name}"`)

      // Match output by profile regex (not strict name equality) to handle OS port name differences
      const output = outputs.find(o => profile.matchName.test(o.name || o.id))
      if (output) log(`Found matching output: "${output.name}" ID=${output.id}`)
      else log(`WARNING: No output found for "${name}" — feedback disabled, onInit will still run`)

      const sendFn = output ? (data) => midiService.sendRawToDevice(output.id, data) : () => {}

      const isNew = !previousIds.has(input.id) && !initializedControllerIds.has(input.id)
      log(`isNew=${isNew} (previousIds has=${previousIds.has(input.id)}, initializedIds has=${initializedControllerIds.has(input.id)})`)

      if (isNew) {
        log(`Calling onInit for ${name}`)
        profile.onInit(sendFn)
        if (output) {
          sendFn([0xB0, 111, 63])
          setTimeout(() => sendFn([0xB0, 111, 0]), 200)
        }
        initializedControllerIds.add(input.id)
      } else {
        log(`Skipping onInit for "${name}" (already initialized)`)
      }

      activeControllers.value.push({ input, output, profile, sendFn })
    })
  }

  // Returns true if the CC or Note has a user MIDI-Learn mapping in midiMappings,
  // meaning the ingress filter should not consume it so useMidiCCListener can fire too.
  function hasMidiLearnMapping(midiMappings, cc, note, deviceName, chan) {
    if (cc !== null) {
      const preciseKey = deviceName ? `${deviceName}:CH${chan + 1}:CC${cc}` : `CH${chan + 1}:CC${cc}`
      const deviceCCKey = deviceName ? `${deviceName}:${cc}` : null
      return !!(midiMappings[preciseKey] || (deviceCCKey && midiMappings[deviceCCKey]) || midiMappings[String(cc)])
    }
    if (note !== null) {
      const frag = `NOTE${note}`
      const preciseKey = deviceName ? `${deviceName}:CH${chan + 1}:${frag}` : `CH${chan + 1}:${frag}`
      const deviceKey = deviceName ? `${deviceName}:${frag}` : null
      return !!(midiMappings[preciseKey] || (deviceKey && midiMappings[deviceKey]) || midiMappings[frag])
    }
    return false
  }

  // Define the ingress filter once
  const handleIngress = (e) => {
    const input = e.target
    const inputId = input?.id
    const deviceName = input?.name || midiStore.inputs.find(i => i.id === inputId)?.name || inputId || 'Unknown'
    const data = e.data
    if (!data || data.length < 2) return false


    const status = data[0]
    const type = status & 0xF0
    const chan = status & 0x0F
    const cc   = type === 0xB0 ? data[1] : null
    const note = (type === 0x90 || type === 0x80) ? data[1] : null
    const val  = data[2]
    // 0x80 or running-status 0x90 vel=0 — 0x80 may carry a non-zero release
    // velocity, so `val === 0` alone misreads it as a press.
    const isRelease = note !== null && (type === 0x80 || val === 0)

    // A control learned on a Virtual Device control (vdp_*) belongs to it alone: no MIDI Action
    // (e.g. channel_cc / channel_up changing the MIDI channel) — pass it on to useMidiCCListener.
    if ((cc !== null || note !== null) &&
      isVirtualDeviceControl(mappingStore.midiMappings, input?.name, chan, cc !== null ? 'cc' : 'note', cc ?? note)) return false

    // Same device/channel/note test for press and release — if they
    // disagree, the note-on passes through but its note-off is consumed
    // (or vice versa) and the synth is left with a stuck note.
    const matchesNote = (m) => {
      if (m.note === undefined || m.note !== note) return false
      const mName = (m.device || '').toLowerCase()
      if (!mName) return false
      const dName = deviceName.toLowerCase()
      if (mName !== dName && !dName.includes(mName)) return false
      return m.channel === -1 || m.channel === chan
    }

    // 1. Check Custom App Mappings FIRST (User Override)
    const mappings = mappingStore.appMidiMappings

    // Rising-edge tracking: read previous CC values and update for this event.
    // Keyed by mapping id so each mapping tracks its own last-seen value independently.
    const prevCCValues = new Map()
    if (cc !== null) {
      for (const m of mappings) {
        if (m.cc !== cc) continue
        if (m.channel !== -1 && m.channel !== chan) continue
        const mName = (m.device || '').toLowerCase()
        const dName = deviceName.toLowerCase()
        if (mName !== dName && !dName.includes(mName)) continue
        prevCCValues.set(m.id, lastCCValuePerMapping.get(m.id) ?? 0)
        lastCCValuePerMapping.set(m.id, val)
      }
    }

    const matchedMapping = mappings.find(m => {
      // A mapping with neither note nor cc set is malformed — without this
      // guard it would fall through both checks below and match every
      // incoming message, on every channel. Reject rather than treat as a
      // wildcard; there's no UI concept of an intentional "any message" mapping.
      if (m.note === undefined && m.cc === undefined) return false

      // Robust device matching: partial and case-insensitive. A blank/missing
      // device is also malformed, not a wildcard — dName.includes('') is
      // always true, so without this guard an empty m.device would silently
      // match every connected device.
      const mName = (m.device || '').toLowerCase()
      if (!mName) return false
      const dName = deviceName.toLowerCase()
      if (mName !== dName && !dName.includes(mName)) return false

      if (m.channel !== -1 && m.channel !== chan) return false
      if (m.note !== undefined && m.note !== note) return false
      if (m.cc !== undefined && m.cc !== cc) return false
      
      // For Notes: Only trigger on Press
      if (m.note !== undefined && isRelease) return false

      // For CCs: Check trigger mode (Exact, Min threshold, or default > 63)
      if (m.cc !== undefined && !isContinuousAction(m.action)) {
         const mv = m.value ?? -1
         if (mv !== -1 && val !== mv) return false
         if (mv === -1 && m.minValue !== undefined && val < m.minValue) return false
         if (mv === -1 && m.minValue === undefined && val <= 63) return false
      }
      return true
    })

    if (!matchedMapping && (note !== null || cc !== null)) {
       // log(`No mapping found for ${deviceName} ${note !== null ? 'Note '+note : 'CC '+cc}`)
    }

    if (matchedMapping) {
      const action = matchedMapping.action
      // Shown in the MIDI Monitor with who took the message
      midiService.claimIngress('action', action === 'pass_thru' ? 'pass-through' : actionLabel(action, midiStore.virtualInstruments))
      const now = Date.now()
      if (now - (lastTriggerTimes.get(action) || 0) < 50) return true

      // Rising-edge guard for CC discrete (non-continuous) mappings:
      // Only fire when the value transitions INTO the triggered zone.
      // This prevents double-fire when a controller sends the same CC value
      // on both press and release (e.g. 127 + 127 instead of 127 + 0).
      if (cc !== null && matchedMapping.cc !== undefined && !isContinuousAction(action)) {
        const prevVal = prevCCValues.get(matchedMapping.id) ?? 0
        const mv = matchedMapping.value ?? -1
        const wasTrig = mv !== -1
          ? prevVal === mv
          : (matchedMapping.minValue !== undefined ? prevVal >= matchedMapping.minValue : prevVal > 63)
        if (wasTrig) {
          // Value was already in the triggered zone — consume but do not re-fire.
          updateFeedback()
          return matchedMapping.consume !== false
        }
      }

      lastTriggerTimes.set(action, now)

      if (action !== 'pass_thru') {
        // Note mappings: normalize velocity so any press passes the >63 threshold
        const effectiveVal = matchedMapping.note !== undefined ? Math.max(data[2], 64) : data[2]
        dispatchAction(action, effectiveVal)
      }
      // updateFeedback() does a full LED/display resync across every active
      // controller — every mapping, every send() call. Continuous actions
      // (faders/knobs: vi_cc, mixer volumes, BPM, transpose, etc.) have no
      // on/off LED state tied to their value, so that resync is pure wasted
      // work on every tick of a sweep — up to ~20/sec per the throttle above.
      // At best it's wasted CPU; at worst (many mappings, many controllers)
      // it's enough main-thread work to stall Tone.js Transport scheduling
      // and cause audible sequencer stutter while a fader is moving.
      if (!isContinuousAction(action)) updateFeedback()

      // If this CC/Note also has a MIDI Learn mapping, don't consume it —
      // let it pass through to useMidiCCListener so both systems fire.
      if (hasMidiLearnMapping(mappingStore.midiMappings, cc, note, deviceName, chan)) return false

      return matchedMapping.consume !== false
    }

    // Special case: release of a mapped note — consume it exactly when its
    // press was consumed, to prevent fallthrough to native profiles or synth.
    if (isRelease) {
       const mapped = mappings.find(matchesNote)
       if (mapped) {
         midiService.claimIngress('action', `${actionLabel(mapped.action, midiStore.virtualInstruments)} (release)`)
         updateFeedback()
         if (hasMidiLearnMapping(mappingStore.midiMappings, cc, note, deviceName, chan)) return false
         return mapped.consume !== false
       }
    }

    // 2. Fallback to Native Controller Profiles
    const ctrl = activeControllers.value.find(c => (c.input.id === inputId || (c.input.name || c.input.id) === deviceName))
    if (ctrl) {
      const handled = ctrl.profile.onMidi(data, (action, val) => {
         const now = Date.now()
         if (now - (lastTriggerTimes.get(action) || 0) < 50) return
         lastTriggerTimes.set(action, now)

         log(`Native Driver: Executing Action ${action}`)
         dispatchAction(action, val)
      }, getAppState())
      if (handled) { midiService.claimIngress('profile', ctrl.profile.name ?? 'controller profile'); return true }
    }

    return false
  }

  function updateFeedback() {
    activeControllers.value.forEach(ctrl => {
      // Rig mode: the Rig Controller drives the Launchpad's LEDs.
      if (rigLaunchpad.handler && isLaunchpadName(ctrl.input?.name)) return
      if (ctrl.sendFn) {
        ctrl.profile.updateFeedback(ctrl.sendFn, getAppState())
      }
    })
  }

  const _onLmStateChanged = () => updateFeedback()

  // Rig mode off: the Launchpad gets its usual layout and LEDs back.
  rigLaunchpad.restore = () => {
    activeControllers.value.forEach(ctrl => {
      if (isLaunchpadName(ctrl.input?.name) && ctrl.output) ctrl.profile.onInit(ctrl.sendFn)
    })
    updateFeedback()
  }

  onMounted(() => {
    log('Mounted')
    // Set filter immediately
    midiService.setIngressFilter(handleIngress)
    window.addEventListener('lm-state-changed', _onLmStateChanged)

    // Force one initial check if already ready
    if (midiStore.midiReady) {
      log('MIDI already ready on mount, triggering setup')
      setupControllers()
    }

    stopWatch = watch(
      [
        () => !!midiStore.midiReady,
        () => midiStore.inputs.length,
        () => uiStore.isSequencerOpen,
        () => uiStore.isVisualizerOpen,
        () => arpStore.arpEnabled,
        () => uiStore.isLiveSetOpen,
        () => uiStore.isMidiMatrixOpen,
        () => uiStore.isCaptureOpen,
        () => uiStore.isLooperOpen,
        () => uiStore.isPanelCollapsed,
        () => livePadStore.activePadIndex,
        () => livePadStore.activePerfSetIdx,
        () => livePadStore.activeDevicePcIdx,
        () => livePadStore.playlistIdx,
        () => livePadStore.loopActivePads,
        () => uiStore.activeVisualizerCategory
      ],
      ([ready, inputsLen]) => {
        if (!ready) return
        
        // Only rescan if input count changed or we have nothing yet
        const currentCount = activeControllers.value.length
        const totalInputs = midiService.getInputs().length
        
        if (currentCount === 0 || totalInputs !== lastInputCount) {
           log(`Device change detected (${totalInputs} inputs). Scanning...`)
           setupControllers()
           lastInputCount = totalInputs
        }
        updateFeedback()
      },
      { immediate: true, deep: true }
    )
  })

  onUnmounted(() => {
    log('Unmounted')
    window.removeEventListener('lm-state-changed', _onLmStateChanged)
    if (stopWatch) stopWatch()
    midiService.setIngressFilter(null)
    initializedControllerIds.clear()
  })

  return { setupControllers, updateFeedback }
}
