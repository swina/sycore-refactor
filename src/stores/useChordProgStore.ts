import { customChordName, normalizeCustomStep } from '@/lib/chord-custom'
import { autoName, copySlotName, slotName } from '@/lib/slot-names'
import { isChordVariation, varyChords, cadenceFor, type ChordVariation } from '@/lib/chord-vary'
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { keyPhrase, keyRoot, progressionKey, NOTE_NAMES as KEY_NOTE_NAMES, type KeyMode } from '@/lib/chord-key'
import { generateStyled, isChordGenStyle, DEFAULT_CHORD_GEN_STYLE, MODAL_KEY_INDEX } from '@/lib/chord-gen-style'
import { useAuthStore } from './useAuthStore'
import { userKey } from '@/lib/userKey'
import { db, doc, collection, getDocs, setDoc, deleteDoc } from '@/lib/idb'
import { sendAiPrompt } from '@/lib/ai-service'
import { useAiAgentStore } from './useAiAgentStore'
import type { ArpMode } from '@/lib/arp-patterns'
import { detectChord, noteLabel } from '@/lib/chord-detector'
import { moveStepInList } from '@/lib/chord-step-move'

// ── Types ──────────────────────────────────────────────────────────────────

export type DurationOption = typeof DURATION_OPTIONS[number]

// A step's chord-strum direction, used when the slot's global playMode is
// 'chord'. Undefined/unset means "play simultaneously" — today's only
// behavior — so old saved progressions are unaffected until the user
// explicitly picks one of these 4 in the step-detail editor.
export type ChordStrumMode = 'up' | 'down' | 'up-down' | 'down-up'

export interface ChordStep {
  active: boolean
  chordName: string
  notes: number[]
  velocity: number
  duration: DurationOption
  gate: number
  transpose: number
  stepMode?: 'chord' | 'arp'   // per-step override of the slot's global playMode; unset = inherit playMode
  chordMode?: ChordStrumMode   // used when this step's effective mode is 'chord'; unset = simultaneous (today's behavior)
  arpMode?: ArpMode            // used when this step's effective mode is 'arp'; defaults to 'up' (today's hardcoded behavior)
  arpRate?: DurationOption     // per-step arp rate override; unset = inherit slot arpRate
}

export type PlayMode = 'chord' | 'arp' | 'bass'
/** The whole progression's mode (the play view's header): 'auto' = as written (each step's Mode, else
 *  its slot's Chord / Arp); 'chord' / 'arp' = every step so, its own Mode kept for when it's back on Auto. */
export type ProgMode = 'auto' | 'chord' | 'arp'
export const PROG_MODES: readonly ProgMode[] = ['auto', 'chord', 'arp']
/** A step's mode as played. */
export function stepPlayMode(progMode: ProgMode | undefined, stepMode: 'chord' | 'arp' | undefined, slotMode: PlayMode): PlayMode {
  return progMode === 'chord' || progMode === 'arp' ? progMode : stepMode ?? slotMode
}

export interface CapturedChord {
  chordName: string
  notes: number[]
}

export const CAPTURE_MAX = 64

// detectChord's name, else the note labels (single notes / unknown voicings).
export function nameCapturedChord(notes: number[]): string {
  return detectChord(notes)?.name ?? notes.map(noteLabel).join(' ')
}

export interface ChordProgAllSlotsSnapshot {
  type: 'all'
  slots: Array<{ steps: ChordStep[]; numSteps: number; playMode: PlayMode; arpRate: DurationOption }>
  activeSlotIndex: number
  chain: number[]
  chainEnabled: boolean
  selectedKey: number
  midiChannel: number
}
  export interface ChordProgSnapshot {
  steps: ChordStep[]
  numSteps: number
  selectedKey: number
  keyMode?: KeyMode
  /** Generate: the style, and Modal Chords' root (null = any). */
  genStyle?: string
  modalRoot?: number | null
  progMode?: ProgMode
  playMode: PlayMode
  arpRate: DurationOption
  midiChannel: number
}

// ── Constants ───────────────────────────────────────────────────────────────

export const DURATION_OPTIONS = [
  '8m', '4m', '2m', '1m',
  '2n.', '2n',
  '4n.', '4n', '4t',
  '8n.', '8n', '8t',
  '16n.', '16n', '16t',
  '32n', '64n', '128n',
] as const

export const DURATION_LABELS: Record<string, string> = {
  '8m': '8/1', '4m': '4/1', '2m': '2/1', '1m': '1/1',
  '2n.': '3/4', '2n': '1/2',
  '4n.': '3/8', '4n': '1/4', '4t': '1/4T',
  '8n.': '3/16', '8n': '1/8', '8t': '1/8T',
  '16n.': '3/32', '16n': '1/16', '16t': '1/16T',
  '32n': '1/32', '64n': '1/64', '128n': '1/128',
}

export const DEFAULT_CHORD_STEP: ChordStep = {
  active: false,
  chordName: '—',
  notes: [],
  velocity: 100,
  duration: '4n',
  gate: 90,
  transpose: 0,
  stepMode: undefined,
  chordMode: undefined,
  arpMode: 'up',
}

// ── Storage ─────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'SYCORE_CHORD_PROG_STATE'

function loadSaved(): ChordProgSnapshot | null {
  try {
    return JSON.parse(localStorage.getItem(userKey(STORAGE_KEY)) || 'null')
  } catch {
    return null
  }
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useChordProgStore = defineStore('chordProg', () => {
  const authStore = useAuthStore()
  const uid = computed(() => authStore.user?.uid)
  const saved = loadSaved()

  function ensureSteps16(arr: ChordStep[]): ChordStep[] {
    if (arr.length >= 16) return arr.slice(0, 16)
    return [...arr, ...Array(16 - arr.length).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP }))]
  }

  const steps = ref<ChordStep[]>(
    ensureSteps16(
      saved?.steps
        ? saved.steps.map(s => normalizeCustomStep({ ...DEFAULT_CHORD_STEP, ...s }))
        : Array(16).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP }))
    )
  )
  const numSteps = ref(saved?.numSteps ?? 8)
  const isPlaying = ref(false)
  const currentStep = ref(0)
  // Name of the chord sounding right now (sequencer step or manual/MIDI
  // trigger), '' when nothing is playing — shown in the toolbar.
  const playingChordName = ref('')
  // Its duration ('1m', '4n'… '' when nothing is playing) and the chord after it (chord-next.ts;
  // wraps = after the sequence restarts) — shown by the SY.CORE Rig device in Live.
  const playingChordDuration = ref('')
  const playingChordMs = ref(0)
  const playingChordBars = ref(0)
  const playingChordSeq = ref(0)
  const nextChord = ref<{ name: string; duration: string; wraps: boolean } | null>(null)
  // Latch (the Rig's row 8): chord 0–7 of the slot playing repeats instead of the progression going
  // on — from the end of the chord sounding; null = the progression (it goes on after the latched chord).
  const latchStep = ref<number | null>(null)
  // A song's section (Session > Songs): the slot loops on its first N chords (null = all of them).
  // Runtime only. stepLimitNext: the one adopted on the next bar line (a section launched in the
  // last bar of the one playing), then the progression restarts from its first chord.
  // latch: a section on 1 chord holds it with the Latch (latchStep 0) instead of looping; songLatch:
  // the Latch on is the song's (released by the next section / the song's end).
  const stepLimit = ref<number | null>(null)
  const stepLimitNext = ref<{ v: number | null; latch?: boolean } | null>(null)
  const songLatch = ref(false)
  const selectedStepIdx = ref(0)
  // Modal Chords is the default library (once for a state saved before, on another key file).
  const MODAL_DEFAULT_FLAG = 'SYCORE_CP_MODAL_DEFAULT'
  const takeModalDefault = () => {
    try {
      const k = userKey(MODAL_DEFAULT_FLAG)
      if (localStorage.getItem(k)) return false
      localStorage.setItem(k, '1')
      return true
    } catch { return false }
  }
  const startKey = (snap: ChordProgSnapshot | null) => (takeModalDefault() ? MODAL_KEY_INDEX : snap?.selectedKey ?? MODAL_KEY_INDEX)
  const selectedKey = ref(startKey(saved))
  // Generate: the style (chord-gen-style.ts) and, on Modal Chords, the root to stay on (null = any).
  const genStyle = ref<string>(isChordGenStyle(saved?.genStyle) ? saved!.genStyle! : DEFAULT_CHORD_GEN_STYLE)
  // Generate's Variation (chord-vary.ts): how the repeats change when the slot has more steps than the
  // progression has chords — Off as they are, Light (default), Strong. Remembered.
  const LS_GEN_VARIATION = 'SYCORE_CHORD_GEN_VARIATION'
  const genVariation = ref<ChordVariation>((() => { try { const v = localStorage.getItem(userKey(LS_GEN_VARIATION)); return isChordVariation(v) ? v : 'light' } catch { return 'light' as ChordVariation } })())
  watch(genVariation, v => { try { localStorage.setItem(userKey(LS_GEN_VARIATION), v) } catch {} })
  const validRoot = (v: unknown) => (typeof v === 'number' && v >= 0 && v < 12 ? v : null)
  const modalRoot = ref<number | null>(validRoot(saved?.modalRoot))
  // The key's mode for generating (chord-key.ts): 'major' / 'minor' = exactly that key of the
  // selectedKey pair (e.g. Cm), null = the pair (any progression of the file).
  const keyMode = ref<KeyMode>(saved?.keyMode ?? null)
  const playMode = ref<PlayMode>(saved?.playMode ?? 'chord')
  const progMode = ref<ProgMode>(PROG_MODES.includes(saved?.progMode as ProgMode) ? saved!.progMode! : 'auto')
  const arpRate = ref<DurationOption>(saved?.arpRate ?? '16n')
  const midiChannel = ref(saved?.midiChannel ?? 1)
  // ── Progression Slots (A-H) & Chain ─────────────────────────────────────
  const SLOT_COUNT = 8
  const CHAIN_MAX = 16

  function makeEmptySlot() {
    return {
      steps: Array(16).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP })),
      numSteps: 8,
      playMode: 'chord' as PlayMode,
      arpRate: '16n' as DurationOption,
    }
  }

  const slots = ref<Array<{ steps: ChordStep[]; numSteps: number; playMode: PlayMode; arpRate: DurationOption }>>(
    Array.from({ length: SLOT_COUNT }, () => makeEmptySlot())
  )
  const activeSlotIndex = ref(0)
  // Which slot is actually sounding right now — distinct from activeSlotIndex
  // (which slot's steps are loaded into the editable buffer/shown in the
  // grid). During chain playback these diverge as playback advances through
  // slots the user isn't looking at; null when not playing.
  const playingSlotIndex = ref<number | null>(null)
  const chain = ref<number[]>(Array(CHAIN_MAX).fill(-1))
  const chainEnabled = ref(false)
  // During chain playback: the chain position playing (0–15; -1 = none) — the play view's chain strip.
  const playingChainPos = ref(-1)
  // Drums follow the chain: during chain playback, one bar before a slot ends the Drum Machine is
  // told to switch to the sequence with the next slot's letter (A–H), so it changes at the boundary
  // (AI Song Composer: Chord Prog conducts the song form). Remembered.
  const LS_DRUM_FOLLOW = 'SYCORE_CHORD_PROG_DRUM_FOLLOW'
  const drumFollow = ref((() => { try { return localStorage.getItem(userKey(LS_DRUM_FOLLOW)) === '1' } catch { return false } })())
  watch(drumFollow, v => { try { localStorage.setItem(userKey(LS_DRUM_FOLLOW), v ? '1' : '0') } catch {} })
  // Preset changes per slot (AI Song Composer, presets "per section"): the preset categories of the
  // Chord Prog's and the Sequencer's devices, sent when the chain reaches that slot (Follow on).
  const LS_SLOT_PRESETS = 'SYCORE_CHORD_PROG_SLOT_PRESETS'
  const slotPresets = ref<Record<number, { chords?: string; seq?: string }>>((() => { try { return JSON.parse(localStorage.getItem(userKey(LS_SLOT_PRESETS)) || '{}') || {} } catch { return {} } })())
  watch(slotPresets, v => { try { localStorage.setItem(userKey(LS_SLOT_PRESETS), JSON.stringify(v)) } catch {} }, { deep: true })
  // A tempo per slot (optional): when the slot comes in (a switch, the chain, a start), SY.CORE's tempo
  // goes to it — or Live's, over SY.CORE Link. Null / missing: the tempo stays.
  const LS_SLOT_BPM = 'SYCORE_CHORD_PROG_SLOT_BPM'
  const slotBpm = ref<Record<number, number | null>>((() => { try { return JSON.parse(localStorage.getItem(userKey(LS_SLOT_BPM)) || '{}') || {} } catch { return {} } })())
  watch(slotBpm, v => { try { localStorage.setItem(userKey(LS_SLOT_BPM), JSON.stringify(v)) } catch {} }, { deep: true })

  const SLOT_STORAGE_KEY = 'SYCORE_CHORD_PROG_SLOTS'
  const CHAIN_STORAGE_KEY = 'SYCORE_CHORD_PROG_CHAIN'

  function loadSlotData() {
    try {
      const raw = localStorage.getItem(userKey(SLOT_STORAGE_KEY))
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length === SLOT_COUNT) {
          slots.value = parsed.map((s: any) => ({
            steps: s.steps?.map((st: any) => normalizeCustomStep({ ...DEFAULT_CHORD_STEP, ...st })) ?? makeEmptySlot().steps,
            numSteps: s.numSteps ?? 8,
            playMode: s.playMode ?? 'chord',
            arpRate: s.arpRate ?? '16n',
          }))
        }
      }
    } catch {}
  }

  function persistSlots() {
    try {
      localStorage.setItem(userKey(SLOT_STORAGE_KEY), JSON.stringify(slots.value))
    } catch {}
  }

  function loadChainData() {
    try {
      const raw = localStorage.getItem(userKey(CHAIN_STORAGE_KEY))
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length === CHAIN_MAX) {
          chain.value = parsed
        }
      }
    } catch {}
  }

  function persistChain() {
    try {
      localStorage.setItem(userKey(CHAIN_STORAGE_KEY), JSON.stringify(chain.value))
    } catch {}
  }

  loadSlotData()
  loadChainData()

  // Save current editing state to a slot
  function slotSave(index: number) {
    if (index < 0 || index >= SLOT_COUNT) return
    slots.value[index] = {
      steps: steps.value.map(s => ({ ...s })),
      numSteps: numSteps.value,
      playMode: playMode.value,
      arpRate: arpRate.value,
    }
    persistSlots()
  }

  // Load a slot into current editing state
  function slotLoad(index: number) {
    if (index < 0 || index >= SLOT_COUNT) return
    const slot = slots.value[index]
    steps.value = ensureSteps16(slot.steps.map(s => ({ ...s })))
    numSteps.value = slot.numSteps
    playMode.value = slot.playMode
    arpRate.value = slot.arpRate
    activeSlotIndex.value = index
  }

  // Copy one slot's data to another slot
  function copySlot(fromIndex: number, toIndex: number) {
    if (fromIndex < 0 || fromIndex >= SLOT_COUNT) return
    if (toIndex < 0 || toIndex >= SLOT_COUNT) return
    slotSave(activeSlotIndex.value)
    const src = slots.value[fromIndex]
    slots.value[toIndex] = {
      steps: src.steps.map(s => ({ ...s, notes: [...s.notes] })),
      numSteps: src.numSteps,
      playMode: src.playMode,
      arpRate: src.arpRate,
    }
    copySlotName('chord', fromIndex, toIndex)
    persistSlots()
  }

  // Set a chain position to a slot index (0-7) or -1 to clear
  function chainSet(pos: number, slotIdx: number) {
    if (pos < 0 || pos >= CHAIN_MAX) return
    chain.value[pos] = slotIdx
    persistChain()
  }

  // Insert a slot at a chain position, shifting later entries right
  function chainInsert(pos: number, slotIdx: number) {
    if (pos < 0 || pos > CHAIN_MAX) return
    chain.value.splice(pos, 0, slotIdx)
    if (chain.value.length > CHAIN_MAX) chain.value.length = CHAIN_MAX
    persistChain()
  }

  // Remove a chain entry at position
  function chainRemove(pos: number) {
    if (pos < 0 || pos >= CHAIN_MAX) return
    chain.value.splice(pos, 1)
    while (chain.value.length < CHAIN_MAX) chain.value.push(-1)
    persistChain()
  }

  // Clear the entire chain
  function chainClear() {
    chain.value = Array(CHAIN_MAX).fill(-1)
    persistChain()
  }

  // Get the combined steps+numSteps for chain playback. slotIndices/localIndices
  // are parallel arrays (same length as steps) mapping each flattened step
  // back to which slot it came from and its index within that slot's own
  // grid — needed so the UI can show which slot is currently playing and
  // highlight the right step within it, instead of a flattened global index
  // that only makes sense against the concatenated array itself.
  function getChainSteps(): { steps: ChordStep[]; numSteps: number; slotIndices: number[]; localIndices: number[]; positions: number[] } {
    const all: ChordStep[] = []
    const slotIndices: number[] = []
    const localIndices: number[] = []
    const positions: number[] = []   // each step's position in the chain (0–15)
    for (let pos = 0; pos < chain.value.length; pos++) {
      const slotIdx = chain.value[pos]
      if (slotIdx < 0 || slotIdx >= SLOT_COUNT) continue
      const slot = slots.value[slotIdx]
      const count = Math.min(slot.numSteps, slot.steps.length)
      // Each slot plays in its own CHORD / ARP mode: the player has a single playMode (the active
      // slot's), so a step without its own override gets its slot's here — otherwise one arp
      // section made the whole chain arpeggiated.
      const slotMode = slot.playMode === 'chord' || slot.playMode === 'arp' ? slot.playMode : undefined
      for (let i = 0; i < count; i++) {
        const st = slot.steps[i]
        if (st.stepMode || !slotMode) all.push(st)
        else all.push({ ...st, stepMode: slotMode, ...(slotMode === 'arp' && !st.arpRate ? { arpRate: slot.arpRate } : {}) })
        slotIndices.push(slotIdx)
        localIndices.push(i)
        positions.push(pos)
      }
    }
    return { steps: all, numSteps: all.length, slotIndices, localIndices, positions }
  }
  /** The key / scale the progression sits in (chord-key.ts progressionKey): the chain's chords when it
   *  is on, else the slot's — shown in the Chord Prog, used by the Sequencer (Key: CP, GEN, AUTO SEQ). */
  const detectedKey = computed(() => {
    const src = chainEnabled.value ? getChainSteps().steps : steps.value.slice(0, numSteps.value)
    return progressionKey(src.filter(st => st?.active && st.notes?.length), { selectedKey: selectedKey.value, keyMode: keyMode.value, modalRoot: modalRoot.value })
  })


  // ── Chord Capture ───────────────────────────────────────────────────────
  // A MIDI-learned button (cp_capture) snapshots the chord played on the MIDI
  // input into captureBuffer; the Capture tab imports the buffer into steps.
  // Held-note tracking is a plain Map (note → when pressed) — fed on every MIDI note, so not
  // reactive. A note held longer than CAPTURE_HELD_MAX_MS counts as stuck (its note-off was lost)
  // and is dropped: otherwise it stayed "held" forever and every capture returned it (a long-held
  // chord still captures, as the last chord struck).
  const CAPTURE_STORAGE_KEY = 'SYCORE_CHORD_PROG_CAPTURE'
  const CAPTURE_HELD_MAX_MS = 20000
  const captureBuffer = ref<CapturedChord[]>(loadCaptureBuffer())
  const _captureHeld = new Map<number, number>()
  // Last chord struck (all notes pressed since the keyboard was last empty),
  // so a capture still works after the chord has been released.
  let _captureLast: number[] = []

  function loadCaptureBuffer(): CapturedChord[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(userKey(CAPTURE_STORAGE_KEY)) || '[]')
      return Array.isArray(parsed) ? parsed.filter((c: any) => Array.isArray(c?.notes)) : []
    } catch {
      return []
    }
  }

  watch(captureBuffer, (buf) => {
    try { localStorage.setItem(userKey(CAPTURE_STORAGE_KEY), JSON.stringify(buf)) } catch {}
  }, { deep: true })

  function _dropStuckHeld(now: number) {
    for (const [note, at] of _captureHeld) if (now - at > CAPTURE_HELD_MAX_MS) _captureHeld.delete(note)
  }

  function trackCaptureNote(isOn: boolean, note: number, now = performance.now()) {
    if (isOn) {
      _dropStuckHeld(now)
      if (_captureHeld.size === 0) _captureLast = []
      _captureHeld.set(note, now)
      if (!_captureLast.includes(note)) _captureLast.push(note)
    } else {
      _captureHeld.delete(note)
    }
  }

  function captureChord(now = performance.now()): CapturedChord | null {
    _dropStuckHeld(now)
    const src = _captureHeld.size ? [..._captureHeld.keys()] : _captureLast
    if (!src.length) return null
    const notes = [...src].sort((a, b) => a - b)
    const chord = { chordName: nameCapturedChord(notes), notes }
    captureBuffer.value = [...captureBuffer.value, chord].slice(-CAPTURE_MAX)
    return chord
  }

  function removeCapturedChord(idx: number) {
    captureBuffer.value = captureBuffer.value.filter((_, i) => i !== idx)
  }

  function clearCaptureBuffer() {
    captureBuffer.value = []
  }

  // Writes the buffer into steps from startIdx (keeping each step's duration/
  // velocity/gate), then grows numSteps to cover it. From step 0 the pattern
  // length becomes exactly the captured count. Returns how many were written.
  function importCaptureBuffer(startIdx = 0): number {
    const count = Math.min(captureBuffer.value.length, 16 - startIdx)
    if (startIdx < 0 || count <= 0) return 0
    for (let i = 0; i < count; i++) {
      const c = captureBuffer.value[i]
      assignChordToStep(startIdx + i, c.chordName, c.notes)
    }
    numSteps.value = startIdx === 0 ? count : Math.max(numSteps.value, startIdx + count)
    return count
  }

  const libraryPatterns = ref<any[]>([])
  const loadingLibrary = ref(false)

  watch([steps, numSteps, selectedKey, keyMode, genStyle, modalRoot, progMode, playMode, arpRate, midiChannel], () => {
    try {
      localStorage.setItem(userKey(STORAGE_KEY), JSON.stringify({
        steps: steps.value,
        numSteps: numSteps.value,
        selectedKey: selectedKey.value,
        keyMode: keyMode.value,
        genStyle: genStyle.value,
        modalRoot: modalRoot.value,
        progMode: progMode.value,
        playMode: playMode.value,
        arpRate: arpRate.value,
        midiChannel: midiChannel.value,
      }))
    } catch {}
  }, { deep: true })

  function setStep(idx: number, data: Partial<ChordStep>) {
    if (idx < 0 || idx >= 16) return
    steps.value[idx] = { ...steps.value[idx], ...data }
  }

  // Full replace, not a merge — used for step copy/paste so the target ends
  // up with exactly the source step's parameters, including clearing any
  // optional field (stepMode/chordMode/arpMode/arpRate) the source doesn't
  // have set, which a Partial merge via setStep would instead leave alone.
  function replaceStep(idx: number, data: ChordStep) {
    if (idx < 0 || idx >= 16) return
    steps.value[idx] = { ...data, notes: [...data.notes] }
  }

  // Drag & drop / ◀ ▶ in the step grid: the step moves, the others shift;
  // the selection follows the moved step.
  function moveStep(from: number, to: number) {
    const moved = moveStepInList(steps.value, from, to, numSteps.value)
    if (!moved) return
    steps.value = moved
    selectedStepIdx.value = Math.max(0, Math.min(numSteps.value - 1, to))
  }

  function toggleStepActive(idx: number) {
    if (idx < 0 || idx >= 16) return
    steps.value[idx] = { ...steps.value[idx], active: !steps.value[idx].active }
  }

  function assignChordToStep(idx: number, chordName: string, notes: number[]) {
    if (idx < 0 || idx >= 16) return
    // custom notes ("Custom", or no name): named by their notes, e.g. G3G4 (chord-custom.ts)
    const name = !chordName || chordName === 'Custom' ? customChordName(notes) : chordName
    steps.value[idx] = { ...steps.value[idx], chordName: name, notes: [...notes], active: true }
  }

  function cycleDuration(idx: number, reverse = false) {
    const step = steps.value[idx]
    if (!step) return
    const cur = DURATION_OPTIONS.indexOf(step.duration)
    const next = reverse
      ? (cur <= 0 ? DURATION_OPTIONS.length - 1 : cur - 1)
      : (cur + 1) % DURATION_OPTIONS.length
    steps.value[idx] = { ...step, duration: DURATION_OPTIONS[next] }
  }

  function loadProgressionByName(progressionData: Record<string, any>, name: string) {
    const chords = progressionData[name]
    if (!chords?.length) return
    for (let i = 0; i < numSteps.value; i++) {
      const chord = chords[i % chords.length]
      steps.value[i] = {
        ...DEFAULT_CHORD_STEP,
        chordName: chord.chordName,
        notes: [...chord.notes],
        active: true,
      }
    }
  }

  /** A new progression from the library chosen, in the Generate style (chord-gen-style.ts): its
   *  chords' durations, gate, velocity, voicing (and Arp for Arpeggio / Berlin School). `name`: that
   *  progression (the Progressions browser), else one picked for the style. */
  function generateAlgorithmic(progressionData: Record<string, any>, name?: string): boolean {
    const gen = generateStyled({
      data: progressionData, selectedKey: selectedKey.value, keyMode: keyMode.value,
      root: modalRoot.value, style: genStyle.value, numSteps: numSteps.value, name,
      variation: genVariation.value,
    })
    if (!gen) return false
    autoName('chord', activeSlotIndex.value, String(genStyle.value ?? ''))
    gen.steps.forEach((g, i) => {
      steps.value[i] = {
        ...DEFAULT_CHORD_STEP,
        chordName: g.chordName,
        notes: g.notes,
        duration: g.duration as DurationOption,
        gate: g.gate,
        velocity: g.velocity,
        active: true,
        ...(g.stepMode ? { stepMode: g.stepMode, arpRate: g.arpRate as DurationOption } : {}),
      }
    })
    return true
  }

  /** A slot with no chord in its steps. */
  function slotIsEmpty(i: number): boolean {
    const sl = i === activeSlotIndex.value ? { steps: steps.value, numSteps: numSteps.value } : slots.value[i]
    return !sl || !sl.steps.slice(0, sl.numSteps).some(st => st.active && st.notes?.length)
  }
  /** Where Vary writes: the first empty slot after the active one (wrapping); -1 when none is empty
   *  or the active slot has no chords. */
  function varyTarget(): number {
    if (slotIsEmpty(activeSlotIndex.value)) return -1
    for (let k = 1; k < SLOT_COUNT; k++) {
      const i = (activeSlotIndex.value + k) % SLOT_COUNT
      if (slotIsEmpty(i)) return i
    }
    return -1
  }
  /**
   * Vary (chord-vary.ts): a variation of the active slot into slot `target` (varyTarget()): the same
   * steps (durations, gate, velocity, modes), 1–2 chords substituted in the key and a cadence on the
   * last (Strong: two and maybe a borrowed chord). Named after the slot (`Verse′`). The active slot
   * stays the one shown. false when there is nothing to vary.
   */
  function varyToSlot(target: number, rnd: () => number = Math.random): boolean {
    if (target < 0 || target >= SLOT_COUNT || target === activeSlotIndex.value) return false
    const src = steps.value.slice(0, numSteps.value)
    const idx = src.map((st, i) => (st.active && st.notes?.length ? i : -1)).filter(i => i >= 0)
    if (!idx.length) return false
    const strong = genVariation.value === 'strong'
    const varied = varyChords(idx.map(i => ({ chordName: src[i].chordName ?? '', notes: [...src[i].notes] })), {
      subs: strong ? 2 : 1, cadence: idx.length > 1 ? cadenceFor(strong ? 'strong' : 'light', rnd) : null, rnd,
    })
    slotSave(activeSlotIndex.value)
    const out = ensureSteps16(steps.value.map(st => ({ ...st, notes: [...(st.notes ?? [])] })))
    idx.forEach((i, k) => { out[i] = { ...out[i], chordName: varied[k].chordName, notes: varied[k].notes } })
    slots.value[target] = { steps: out, numSteps: numSteps.value, playMode: playMode.value, arpRate: arpRate.value }
    const from = slotName('chord', activeSlotIndex.value) || String.fromCharCode(65 + activeSlotIndex.value)
    autoName('chord', target, `${from}′`, true)
    persistSlots()
    return true
  }

  /**
   * Generate a chord progression from a natural-language prompt via the AI
   * Agent. Asks the model for a JSON array of { chordName, notes } objects,
   * then fills the active steps.
   * @param {string} prompt — e.g. "ambient romantic 8 chords"
   */
  async function generateFromAiPrompt(prompt: string): Promise<boolean> {
    const aiStore = useAiAgentStore()
    if (!aiStore.isConfigured) return false

    // The exact key (root + mode), or the relative pair; none for the modal / genre libraries.
    const modal = selectedKey.value === MODAL_KEY_INDEX && modalRoot.value !== null
    const phrase = keyPhrase(selectedKey.value, keyMode.value) ?? (modal ? `${KEY_NOTE_NAMES[modalRoot.value!]} (any mode)` : null)
    const root = keyRoot(selectedKey.value, keyMode.value) ?? (modal ? modalRoot.value : null)
    const rootMidi = 48 + (root ?? 0)

    const systemPrompt = [
      'You are a music theory assistant for a 16-step chord sequencer.',
      `Write a chord progression${phrase ? ` in ${phrase}` : ''}, ${numSteps.value} chords long, that matches the requested mood.`,
      `Output ONLY a valid JSON array (no markdown fences, no commentary) of objects with "chordName" (e.g. "Cmaj7", "Am7", "F") and "notes" — a flat array of MIDI note numbers. ` +
      `The notes should sit near MIDI ${rootMidi}${root !== null ? ` (that octave is the root of the key)` : ''}.`,
      `Style: ${genStyle.value} (its harmony and voicings).`,
      'Keep each chord to 3-5 notes, and use a cohesive key.'
    ].join('\n')

    try {
      const result = await sendAiPrompt(
        aiStore.selectedProvider,
        aiStore.endpoint,
        aiStore.model,
        aiStore.apiKey,
        systemPrompt,
        prompt,
      )
      if (!result.success || !result.data) throw new Error(result.error || 'AI generation failed')

      const raw = result.data.replace(/```json|```/g, '').trim()
      const start = raw.indexOf('[')
      const end = raw.lastIndexOf(']')
      if (start === -1 || end === -1) throw new Error('AI did not return valid JSON')
      const parsed = JSON.parse(raw.slice(start, end + 1))

      const fresh = Array(16).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP }))
      for (let i = 0; i < numSteps.value; i++) {
        const c = parsed[i % parsed.length]
        if (!c) continue
        fresh[i] = {
          ...DEFAULT_CHORD_STEP,
          chordName: c.chordName || `Chord ${i + 1}`,
          notes: Array.isArray(c.notes) ? c.notes.map(Number).filter(n => Number.isFinite(n)) : [],
          active: Array.isArray(c.notes) && c.notes.length > 0,
        }
      }
      steps.value = fresh
      return true
    } catch (err) {
      console.error('[ChordProgStore] AI generation failed', err)
      return false
    }
  }

  function clearSteps() {
    steps.value = Array(16).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP }))
  }

  async function saveToLibrary(name: string): Promise<boolean> {
    if (!authStore.user) return false
    const uid = authStore.user.uid
    const id = `chordprog_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    const docRef = doc(db, 'users', uid, 'chord_progressions', id)
    await setDoc(docRef, {
      id,
      name,
      type: 'single',
      slotIndex: activeSlotIndex.value,
      steps: JSON.parse(JSON.stringify(steps.value)),
      numSteps: numSteps.value,
      selectedKey: selectedKey.value,
      playMode: playMode.value,
      arpRate: arpRate.value,
      midiChannel: midiChannel.value,
      createdAt: new Date().toISOString(),
    } as any)
    await loadLibrary()
    return true
  }

  async function saveAllSlotsToLibrary(name: string): Promise<boolean> {
    if (!authStore.user) return false
    const uid = authStore.user.uid
    const id = `chordprog_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    const docRef = doc(db, 'users', uid, 'chord_progressions', id)

    // Snapshot active slot first, then persist all slots
    slotSave(activeSlotIndex.value)
    await setDoc(docRef, {
      id,
      name,
      type: 'all',
      slots: slots.value.map(s => ({
        steps: s.steps.map(st => ({ ...st })),
        numSteps: s.numSteps,
        playMode: s.playMode,
        arpRate: s.arpRate,
      })),
      activeSlotIndex: activeSlotIndex.value,
      chain: [...chain.value],
      chainEnabled: chainEnabled.value,
      selectedKey: selectedKey.value,
      midiChannel: midiChannel.value,
      createdAt: new Date().toISOString(),
    } as any)
    await loadLibrary()
    return true
  }

  async function loadLibrary() {
    if (!authStore.user) return
    loadingLibrary.value = true
    try {
      const uid = authStore.user.uid
      const colRef = collection(db, 'users', uid, 'chord_progressions')
      const snap = await getDocs(colRef)
      libraryPatterns.value = snap.docs
        .map(d => d.data())
        .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    } catch (e) {
      console.error('[ChordProgStore] loadLibrary error', e)
    } finally {
      loadingLibrary.value = false
    }
  }

  async function updateLibraryPattern(pattern: any) {
    if (!authStore.user) return
    const uid = authStore.user.uid
    const docRef = doc(db, 'users', uid, 'chord_progressions', pattern.id)
    const data = { ...pattern }
    if (data.type === 'all') {
      slotSave(activeSlotIndex.value)
      data.slots = slots.value.map(s => ({
        steps: s.steps.map(st => ({ ...st })),
        numSteps: s.numSteps,
        playMode: s.playMode,
        arpRate: s.arpRate,
      }))
      data.activeSlotIndex = activeSlotIndex.value
      data.chain = [...chain.value]
      data.chainEnabled = chainEnabled.value
      data.selectedKey = selectedKey.value
      data.midiChannel = midiChannel.value
    } else {
      data.steps = JSON.parse(JSON.stringify(steps.value))
      data.numSteps = numSteps.value
      data.selectedKey = selectedKey.value
      data.playMode = playMode.value
      data.arpRate = arpRate.value
      data.midiChannel = midiChannel.value
    }
    await setDoc(docRef, data)
    await loadLibrary()
  }

  async function deleteFromLibrary(id: string) {
    if (!authStore.user) return
    const uid = authStore.user.uid
    const docRef = doc(db, 'users', uid, 'chord_progressions', id)
    await deleteDoc(docRef)
    await loadLibrary()
  }

  function loadFromDocument(pattern: Partial<ChordProgSnapshot>) {
    if (pattern.steps) steps.value = ensureSteps16(pattern.steps.map(s => normalizeCustomStep({ ...DEFAULT_CHORD_STEP, ...s })))
    if (pattern.numSteps) numSteps.value = pattern.numSteps
    if (pattern.selectedKey !== undefined) selectedKey.value = pattern.selectedKey
    if (pattern.playMode) playMode.value = pattern.playMode
    if (pattern.arpRate) arpRate.value = pattern.arpRate
    if (pattern.midiChannel) midiChannel.value = pattern.midiChannel
  }

  function loadAllSlotsFromDocument(pattern: ChordProgAllSlotsSnapshot) {
    if (pattern.slots) {
      slots.value = pattern.slots.map((s: any) => ({
        steps: s.steps?.map((st: any) => normalizeCustomStep({ ...DEFAULT_CHORD_STEP, ...st })) ?? makeEmptySlot().steps,
        numSteps: s.numSteps ?? 8,
        playMode: s.playMode ?? 'chord',
        arpRate: s.arpRate ?? '16n',
      }))
    }
    if (pattern.selectedKey !== undefined) selectedKey.value = pattern.selectedKey
    if (pattern.midiChannel !== undefined) midiChannel.value = pattern.midiChannel
    if (pattern.chain) chain.value = pattern.chain
    if (pattern.chainEnabled !== undefined) chainEnabled.value = pattern.chainEnabled
    if (pattern.activeSlotIndex !== undefined) {
      activeSlotIndex.value = pattern.activeSlotIndex
      slotLoad(pattern.activeSlotIndex)
    }
    persistSlots()
    persistChain()
  }

  function loadFromMidiImport(track: { name: string; notes: Array<{ noteNumber: number; velocity: number; startTick: number }> }, ticksPerBeat: number) {
    const NOTES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]
    function guessChordName(notes: number[]): string {
      if (notes.length === 0) return '—'
      if (notes.length === 1) return NOTES[notes[0] % 12] + Math.floor(notes[0] / 12)
      const sorted = [...new Set(notes.map(n => n % 12))].sort((a, b) => a - b)
      return sorted.map(s => NOTES[s]).join('') || `Chord`
    }

    const tickGroups = new Map<number, number[]>()
    for (const n of track.notes) {
      if (!tickGroups.has(n.startTick)) tickGroups.set(n.startTick, [])
      tickGroups.get(n.startTick)!.push(n.noteNumber)
    }

    const sortedTicks = [...tickGroups.keys()].sort((a, b) => a - b)
    const fresh = Array(16).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP }))

    for (let i = 0; i < Math.min(16, sortedTicks.length); i++) {
      const tick = sortedTicks[i]
      const noteNumbers = tickGroups.get(tick)!
      const nextTick = sortedTicks[i + 1] ?? tick + ticksPerBeat
      const tickDuration = nextTick - tick
      const dur = midiTickToDuration(tickDuration, ticksPerBeat)
      fresh[i] = {
        ...DEFAULT_CHORD_STEP,
        chordName: guessChordName(noteNumbers),
        notes: [...noteNumbers],
        active: true,
        velocity: 100,
        duration: dur,
      }
    }

    steps.value = fresh
    numSteps.value = Math.min(16, sortedTicks.length)
  }

  function midiTickToDuration(ticks: number, tpb: number): DurationOption {
    const beats = ticks / tpb
    const closest = DURATION_OPTIONS.slice().sort((a, b) => {
      const aBeats = durationToBeats(a)
      const bBeats = durationToBeats(b)
      return Math.abs(aBeats - beats) - Math.abs(bBeats - beats)
    })
    return closest[0] ?? '4n'
  }

  function durationToBeats(d: DurationOption): number {
    const map: Record<string, number> = {
      '128n': 0.03125, '64n': 0.0625, '32n': 0.125,
      '16t': 0.1667, '16n': 0.25, '16n.': 0.375,
      '8t': 0.3333, '8n': 0.5, '8n.': 0.75,
      '4t': 0.6667, '4n': 1, '4n.': 1.5,
      '2n': 2, '2n.': 3,
      '1m': 4, '2m': 8, '4m': 16, '8m': 32,
    }
    return map[d] ?? 1
  }

  watch(uid, (newUid) => {
    const s: ChordProgSnapshot | null = newUid ? loadSaved() : null
    steps.value = ensureSteps16(s?.steps ?? Array(16).fill(null).map(() => ({ ...DEFAULT_CHORD_STEP })))
    numSteps.value = s?.numSteps ?? 8
    selectedKey.value = startKey(s)
    keyMode.value = s?.keyMode ?? null
    genStyle.value = isChordGenStyle(s?.genStyle) ? s!.genStyle! : DEFAULT_CHORD_GEN_STYLE
    modalRoot.value = validRoot(s?.modalRoot)
    progMode.value = PROG_MODES.includes(s?.progMode as ProgMode) ? s!.progMode! : 'auto'
    playMode.value = s?.playMode ?? 'chord'
    arpRate.value = s?.arpRate ?? '16n'
    midiChannel.value = s?.midiChannel ?? 1
  })

  return {
    steps, numSteps, isPlaying, currentStep, playingChordName, playingChordDuration, playingChordMs, playingChordBars, playingChordSeq, nextChord, latchStep, stepLimit, stepLimitNext, songLatch, selectedStepIdx,
    selectedKey, keyMode, genStyle, genVariation, modalRoot, progMode, detectedKey, playMode, arpRate, midiChannel,
    libraryPatterns, loadingLibrary,
    setStep, replaceStep, moveStep, toggleStepActive, assignChordToStep, cycleDuration,
    loadProgressionByName, generateAlgorithmic, varyTarget, varyToSlot, generateFromAiPrompt, clearSteps,
    saveToLibrary, saveAllSlotsToLibrary, updateLibraryPattern, loadLibrary, deleteFromLibrary, loadFromDocument, loadAllSlotsFromDocument,
    loadFromMidiImport,
    // Chord Capture
    captureBuffer, trackCaptureNote, captureChord, removeCapturedChord, clearCaptureBuffer, importCaptureBuffer,
    // Slots & Chain
    SLOT_COUNT, CHAIN_MAX,
    slots, activeSlotIndex, playingSlotIndex, chain, chainEnabled, playingChainPos, drumFollow, slotPresets, slotBpm, persistSlots, persistChain,
    slotSave, slotLoad, copySlot, chainSet, chainInsert, chainRemove, chainClear, getChainSteps,
  }
})