import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import { sendAiPrompt } from '@/lib/ai-service'
import { useAiAgentStore } from './useAiAgentStore'
import type { LaneSound } from '@/lib/lane-sound'
import { SEQ_LANE_CFG, clampLaneChannel, type SeqLane } from '@/lib/seq-lanes'

export const BANK_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
export const BANK_COUNT = 8
export const CHAIN_COUNT = 16

/** A chain at CHAIN_COUNT slots: a saved one of 8 (before 16) keeps its slots, the rest empty. */
export function normalizeChain(c: unknown): (number | null)[] {
  const src = Array.isArray(c) ? c : []
  return Array.from({ length: CHAIN_COUNT }, (_, i) => {
    const v = src[i]
    return typeof v === 'number' && v >= 0 && v < BANK_COUNT ? v : null
  })
}

export const DEFAULT_STEP = {
  active: false,
  notes: [60],
  velocity: 100,
  gate: 75,
  tieSteps: 0,
  param1Value: 64,
  param2Value: 64,
  // P3–P8 (lib/seq-param-targets.ts)
  param3Value: 64,
  param4Value: 64,
  param5Value: 64,
  param6Value: 64,
  param7Value: 64,
  param8Value: 64,
  edited: false,
}

export interface SeqBank {
  numSteps: number
  basePatternLength: number
  steps: typeof DEFAULT_STEP[]
  param1CC: number
  param2CC: number
  param1Variation: number
  param2Variation: number
  /** P3–P8's RND% (index 0 = P3); missing in older banks = 25 each */
  extraParamVariations?: number[]
  /** P1–P8's RND / LIN (index 0 = P1, seq-gen/params.ts); missing = RND each */
  paramShapes?: { mode: 'rnd' | 'lin'; shape: 'up' | 'down' | 'updown'; bars: number }[]
  selectedOctave: number
  octaveRange: number
  selectedKey: string
  selectedScale: string
  selectedStyle: string
  genDensity: number
  /** Generate's rhythm (seq-gen/rhythm.ts): weighted (default), euclid, random (as before) */
  rhythmMode: 'weighted' | 'euclid' | 'random'
  /** Weighted: 0–100, the weak steps' share (most groove around the middle) */
  syncopation: number
  /** Euclid: the pattern turned by this many steps */
  euclidRotation: number
  /** Generate's pitches (seq-gen/melody.ts): line (default: motif + melodic walk) or classic (as before) */
  melodyMode: 'line' | 'classic'
  /** Generate's Lock / Vary: the share of the pattern a Generate replaces, 0–100 (seq-gen/mutate.ts) */
  varyAmount: number
  /** the Arpeggio style's notes (seq-gen/melody.ts arpDegrees): chord (default), chord7, scale (as before) */
  arpNotes: 'chord' | 'chord7' | 'scale'
  /** the Arpeggio style's order (arp-patterns.ts ARP_MODES) */
  arpMode: string
  chordsEnabled: boolean
  maxPolyphony: number
  /** Generate's Chords Alt: chords and single notes in turn (seq-gen/chords.ts) */
  chordAlt?: boolean
  chordDensity: number
  /** the sound (presets on the lane's channel) sent when this bank starts (lib/lane-sound.ts); null: none */
  sound?: LaneSound | null
}

function makeBank(lane: SeqLane = 'main'): SeqBank {
  const d = SEQ_LANE_CFG[lane].defaults
  return {
    numSteps: 16,
    basePatternLength: 16,
    steps: Array(16).fill(null).map(() => ({ ...DEFAULT_STEP })),
    param1CC: 74,
    param2CC: 71,
    param1Variation: 25,
    param2Variation: 25,
    extraParamVariations: [25, 25, 25, 25, 25, 25],
    selectedOctave: d.selectedOctave,
    octaveRange: d.octaveRange,
    selectedKey: 'C',
    selectedScale: 'Major',
    selectedStyle: d.selectedStyle,
    genDensity: 75,
    rhythmMode: 'weighted',
    syncopation: 30,
    euclidRotation: 0,
    melodyMode: 'line',
    varyAmount: 100,
    arpNotes: 'chord',
    arpMode: 'up',
    chordsEnabled: false,
    maxPolyphony: 4,
    chordAlt: false,
    chordDensity: 4,
    sound: null,
  }
}

// Main: the keys it always had; Bass / Arp: suffixed (lib/seq-lanes.ts)
const BANKS_KEY = 'SYCORE_STEP_SEQ_BANKS'
const CHAIN_KEY = 'SYCORE_STEP_SEQ_CHAIN'
/** the lane's MIDI channel (0 = global, 1–16): per lane, not per bank — a lane is an instrument */
const CHANNEL_KEY = 'SYCORE_STEP_SEQ_CHANNEL'
/** SYNC: a start waits for the next bar (on) or plays now (off) — per lane */
const SYNC_KEY = 'SYCORE_STEP_SEQ_SYNC'
const SOUND_ON_KEY = 'SYCORE_STEP_SEQ_SOUND_ON'

function loadString(key: string): string | null {
  try {
    return localStorage.getItem(userKey(key))
  } catch { return null }
}

function saveString(key: string, val: any) {
  try {
    localStorage.setItem(userKey(key), JSON.stringify(val))
  } catch {}
}

function loadBanks(lane: SeqLane): SeqBank[] | null {
  const raw = loadString(BANKS_KEY + SEQ_LANE_CFG[lane].keySuffix)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      const banks = parsed.slice(0, BANK_COUNT).map((b: any) => ({
        ...makeBank(lane),
        ...b,
        steps: Array.isArray(b.steps) ? b.steps.map((s: any) => ({ ...DEFAULT_STEP, ...s })) : makeBank(lane).steps,
      }))
      // Pad with empty banks if saved data has fewer than BANK_COUNT
      while (banks.length < BANK_COUNT) banks.push(makeBank(lane))
      return banks
    }
  } catch {}
  return null
}

function loadChain(lane: SeqLane): { chain: (number | null)[]; chainEnabled: boolean } | null {
  const raw = loadString(CHAIN_KEY + SEQ_LANE_CFG[lane].keySuffix)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch { return null }
}

function migrateFromOldState(): SeqBank[] | null {
  const keys = ['S1_SEQUENCER_BETA_STATE', 'S1_SEQUENCER2_STATE']
  for (const storageKey of keys) {
    try {
      const raw = localStorage.getItem(storageKey)
      if (!raw) continue
      const old = JSON.parse(raw)
      if (!old.steps || !Array.isArray(old.steps)) continue
      const banks = Array.from({ length: BANK_COUNT }, () => makeBank())
      banks[0] = {
        numSteps: old.numSteps ?? 16,
        basePatternLength: old.numSteps ?? 16,
        steps: old.steps.map((s: any) => {
          const step = { ...DEFAULT_STEP, ...s }
          step.edited = s.edited !== undefined ? s.edited : (s.active || (s.notes && s.notes.length > 0))
          return step
        }),
        param1CC: old.param1CC ?? 74,
        param2CC: old.param2CC ?? 71,
        param1Variation: old.param1Variation ?? 25,
        param2Variation: old.param2Variation ?? 25,
        selectedOctave: old.selectedOctave ?? 4,
        octaveRange: old.octaveRange ?? 0,
        selectedKey: old.selectedKey ?? 'C',
        selectedScale: old.selectedScale ?? 'Major',
        selectedStyle: old.selectedStyle ?? 'House',
        genDensity: old.genDensity ?? 75,
        rhythmMode: old.rhythmMode ?? 'weighted',
        syncopation: old.syncopation ?? 30,
        euclidRotation: old.euclidRotation ?? 0,
        melodyMode: old.melodyMode ?? 'line',
        varyAmount: old.varyAmount ?? 100,
        arpNotes: old.arpNotes ?? 'chord',
        arpMode: old.arpMode ?? 'up',
        chordsEnabled: old.chordsEnabled ?? false,
        maxPolyphony: old.maxPolyphony ?? 4,
        chordAlt: old.chordAlt ?? false,
        chordDensity: old.chordDensity ?? 4,
      }
      return banks
    } catch { continue }
  }
  return null
}

function loadChannel(lane: SeqLane): number {
  const raw = loadString(CHANNEL_KEY + SEQ_LANE_CFG[lane].keySuffix)
  try { return clampLaneChannel(raw === null ? 0 : JSON.parse(raw)) } catch { return 0 }
}

/** A lane's banks store (Main: the Sequencer's, as always; Bass / Arp: their own keys). */
const laneSetup = (lane: SeqLane) => () => {
  const sfx = SEQ_LANE_CFG[lane].keySuffix
  const savedBanks = loadBanks(lane) ?? (lane === 'main' ? migrateFromOldState() : null) ?? null
  const savedChain = loadChain(lane)

  const banks = ref<SeqBank[]>(
    savedBanks ?? Array.from({ length: BANK_COUNT }, () => makeBank(lane))
  )
  /** the lane's MIDI channel: 0 = the global one (MIDI Flow's remaps apply), 1–16 = that channel as is */
  const midiChannel = ref(loadChannel(lane))
  /** SYNC (on by default): a start (Play, ▶, Play All…) waits for the next bar line — Live's (CLK SYS following
   *  it) or the transport's when it runs; off: it starts now. A Rig pad keeps its own Trigger sync. */
  const syncStart = ref((() => { const r = loadString(SYNC_KEY + sfx); return r === null ? true : r !== 'false' })())
  watch(syncStart, v => saveString(SYNC_KEY + sfx, !!v))
  /** the banks' sounds (lib/lane-sound.ts) sent on a bank's start (on by default); off: no Program Change */
  const soundEnabled = ref((() => { const r = loadString(SOUND_ON_KEY + sfx); return r === null ? true : r !== 'false' })())
  watch(soundEnabled, v => saveString(SOUND_ON_KEY + sfx, !!v))
  /** the lane muted (M): it plays on (its playhead, follow, bank switches), its notes don't go out — not saved */
  const muted = ref(false)
  watch(midiChannel, v => {
    const c = clampLaneChannel(v)
    if (c !== v) { midiChannel.value = c; return }
    saveString(CHANNEL_KEY + sfx, c)
  })
  const activeBankIndex = ref(0)

  const chain = ref<(number | null)[]>(
    normalizeChain(savedChain?.chain)
  )
  const chainEnabled = ref(savedChain?.chainEnabled ?? false)
  const playingChainIndex = ref<number | null>(null)
  const playingBankIndex = ref<number | null>(null)

  const activeBank = computed(() => banks.value[activeBankIndex.value])

  const playbackSteps = computed(() => {
    if (!chainEnabled.value) {
      const bank = activeBank.value
      const count = Math.min(bank.numSteps, bank.steps.length)
      return {
        steps: bank.steps.slice(0, count),
        numSteps: count,
        chainSlotIndices: Array(count).fill(null) as (number | null)[],
        bankIndices: Array(count).fill(activeBankIndex.value),
        localIndices: Array.from({ length: count }, (_, i) => i),
      }
    }
    const allSteps: any[] = []
    const chainSlotIndices: (number | null)[] = []
    const bankIndices: number[] = []
    const localIndices: number[] = []
    for (let slotIdx = 0; slotIdx < CHAIN_COUNT; slotIdx++) {
      const bankIdx = chain.value[slotIdx]
      if (bankIdx === null || bankIdx < 0 || bankIdx >= BANK_COUNT) continue
      const bank = banks.value[bankIdx]
      const count = Math.min(bank.numSteps, bank.steps.length)
      for (let i = 0; i < count; i++) {
        allSteps.push(bank.steps[i])
        chainSlotIndices.push(slotIdx)
        bankIndices.push(bankIdx)
        localIndices.push(i)
      }
    }
    return {
      steps: allSteps,
      numSteps: allSteps.length,
      chainSlotIndices,
      bankIndices,
      localIndices,
    }
  })

  function persistBanks() {
    saveString(BANKS_KEY + sfx, banks.value.map(b => ({
      ...b,
      steps: b.steps.map(s => ({ ...s })),
    })))
  }

  function persistChain() {
    saveString(CHAIN_KEY + sfx, { chain: chain.value, chainEnabled: chainEnabled.value })
  }

  watch(banks, persistBanks, { deep: true })
  watch([chain, chainEnabled], persistChain, { deep: true })

  function setActiveBank(index: number) {
    if (index >= 0 && index < BANK_COUNT) {
      activeBankIndex.value = index
    }
  }

  function cycleChainSlot(pos: number) {
    if (pos < 0 || pos >= CHAIN_COUNT) return
    const current = chain.value[pos]
    if (current === null) {
      chain.value[pos] = 0
    } else if (current >= BANK_COUNT - 1) {
      chain.value[pos] = null
    } else {
      chain.value[pos] = current + 1
    }
    chain.value = [...chain.value]
  }

  function clearChainSlot(pos: number) {
    if (pos < 0 || pos >= CHAIN_COUNT) return
    chain.value[pos] = null
    chain.value = [...chain.value]
  }

  function clearChain() {
    chain.value = Array(CHAIN_COUNT).fill(null)
    playingChainIndex.value = null
    playingBankIndex.value = null
  }

  function setChainEnabled(v: boolean) {
    chainEnabled.value = v
    if (!v) {
      playingChainIndex.value = null
      playingBankIndex.value = null
    }
  }

  function captureChainForPreset() {
    return { chain: [...chain.value], chainEnabled: chainEnabled.value }
  }

  function restoreChainFromPreset(cfg: { chain: (number | null)[]; chainEnabled: boolean } | null) {
    if (!cfg) return
    chain.value = normalizeChain(cfg.chain)
    chainEnabled.value = cfg.chainEnabled ?? false
  }

  /** Save → All Slots: the 8 banks, the chain and the active bank (the library's `type: 'all'` document). */
  function captureAllBanks() {
    return {
      banks: JSON.parse(JSON.stringify(banks.value)),
      chain: [...chain.value],
      chainEnabled: chainEnabled.value,
      activeBankIndex: activeBankIndex.value,
    }
  }

  /** Load an All Slots document: every bank (missing fields from an empty bank), the chain, the bank active then. */
  function restoreAllBanks(snap: { banks?: any[]; chain?: unknown; chainEnabled?: boolean; activeBankIndex?: number } | null) {
    if (!snap || !Array.isArray(snap.banks)) return
    const next = snap.banks.slice(0, BANK_COUNT).map((b: any) => ({
      ...makeBank(lane),
      ...b,
      steps: Array.isArray(b?.steps) ? b.steps.map((st: any) => ({ ...DEFAULT_STEP, ...st })) : makeBank(lane).steps,
    }))
    while (next.length < BANK_COUNT) next.push(makeBank(lane))
    banks.value = next
    if (snap.chain !== undefined) chain.value = normalizeChain(snap.chain)
    if (snap.chainEnabled !== undefined) chainEnabled.value = !!snap.chainEnabled
    const idx = Number(snap.activeBankIndex)
    activeBankIndex.value = Number.isInteger(idx) && idx >= 0 && idx < BANK_COUNT ? idx : 0
  }

  function captureActiveBankForLink() {
    const bank = activeBank.value
    return {
      numSteps: bank.numSteps,
      steps: JSON.parse(JSON.stringify(bank.steps)),
      param1CC: bank.param1CC,
      param2CC: bank.param2CC,
      param1Variation: bank.param1Variation,
      param2Variation: bank.param2Variation,
      extraParamVariations: [...(bank.extraParamVariations ?? [])],
      paramShapes: (bank.paramShapes ?? []).map(x => ({ ...x })),
      selectedOctave: bank.selectedOctave,
      octaveRange: bank.octaveRange,
      transpose: 0,
      selectedKey: bank.selectedKey,
      selectedScale: bank.selectedScale,
      selectedStyle: bank.selectedStyle,
    }
  }

  function restoreLinkedBank(cfg: any) {
    if (!cfg) return
    const bank = banks.value[0]
    if (cfg.numSteps !== undefined) bank.numSteps = cfg.numSteps
    if (cfg.steps !== undefined) {
      bank.steps = cfg.steps.map((s: any) => {
        const step = { ...DEFAULT_STEP, ...s }
        step.edited = s.edited !== undefined ? s.edited : (s.active || (s.notes && s.notes.length > 0))
        return step
      })
    }
    if (cfg.param1CC !== undefined) bank.param1CC = cfg.param1CC
    if (cfg.param2CC !== undefined) bank.param2CC = cfg.param2CC
    if (cfg.param1Variation !== undefined) bank.param1Variation = cfg.param1Variation
    if (cfg.param2Variation !== undefined) bank.param2Variation = cfg.param2Variation
    if (Array.isArray(cfg.extraParamVariations)) bank.extraParamVariations = [...cfg.extraParamVariations]
    if (Array.isArray(cfg.paramShapes)) bank.paramShapes = cfg.paramShapes.map((x: any) => ({ ...x }))
    if (cfg.selectedOctave !== undefined) bank.selectedOctave = cfg.selectedOctave
    if (cfg.octaveRange !== undefined) bank.octaveRange = cfg.octaveRange
    if (cfg.selectedKey !== undefined) bank.selectedKey = cfg.selectedKey
    if (cfg.selectedScale !== undefined) bank.selectedScale = cfg.selectedScale
    if (cfg.selectedStyle !== undefined) bank.selectedStyle = cfg.selectedStyle
    if (cfg.genDensity !== undefined) bank.genDensity = cfg.genDensity
    if (cfg.rhythmMode !== undefined) bank.rhythmMode = cfg.rhythmMode
    if (cfg.syncopation !== undefined) bank.syncopation = cfg.syncopation
    if (cfg.euclidRotation !== undefined) bank.euclidRotation = cfg.euclidRotation
    if (cfg.melodyMode !== undefined) bank.melodyMode = cfg.melodyMode
    if (cfg.varyAmount !== undefined) bank.varyAmount = cfg.varyAmount
    if (cfg.arpNotes !== undefined) bank.arpNotes = cfg.arpNotes
    if (cfg.arpMode !== undefined) bank.arpMode = cfg.arpMode
    if (cfg.chordsEnabled !== undefined) bank.chordsEnabled = cfg.chordsEnabled
    if (cfg.maxPolyphony !== undefined) bank.maxPolyphony = cfg.maxPolyphony
    if (cfg.chordAlt !== undefined) bank.chordAlt = cfg.chordAlt
    if (cfg.chordDensity !== undefined) bank.chordDensity = cfg.chordDensity
    banks.value = [...banks.value]
  }

  /**
   * Generate a step sequence from a natural-language prompt via the AI
   * Agent. Asks the model for a JSON array of per-step objects with a
   * "notes" array of MIDI note numbers, then applies it to the active bank.
   * @param {string} prompt — e.g. "minimal techno sequence in C minor"
   */
  async function generateFromAiPrompt(prompt: string): Promise<boolean> {
    const aiStore = useAiAgentStore()
    if (!aiStore.isConfigured) return false

    const bank = activeBank.value
    const keyLabel = `${bank.selectedKey} ${bank.selectedScale}`

    const systemPrompt = [
      'You are a step-sequencer music designer.',
      `The sequencer is set to ${keyLabel}, ${bank.numSteps} steps per bar, ${bank.maxPolyphony}-note polyphony.`,
      `Output ONLY a valid JSON array (no markdown fences, no commentary) of ${bank.numSteps} objects (or the number of steps the request asks for, 2-64), one per step, each with:`,
      '"active": boolean, "notes": array of 1-2 MIDI note numbers (40-96), "velocity": 1-127, "gate": 25-100.',
      'Stay in the requested key and style. Use rests for musical phrasing.'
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
      if (!Array.isArray(parsed) || parsed.length < 2) throw new Error('AI returned too few steps')

      bank.steps = parsed.slice(0, 64).map((s: any) => {
        const notes = Array.isArray(s.notes) && s.notes.length ? s.notes.map(Number) : [60]
        const lowest = Math.min(...notes)
        const octave = Math.max(0, Math.min(8, Math.floor(lowest / 12) - 1))
        return {
          active: !!s.active,
          notes,
          velocity: Number.isFinite(Number(s.velocity)) ? Math.max(1, Math.min(127, Math.round(Number(s.velocity)))) : 100,
          gate: Number.isFinite(Number(s.gate)) ? Math.max(25, Math.min(100, Math.round(Number(s.gate)))) : 75,
          octave,
          tieSteps: 0,
          param1Value: 64,
          param2Value: 64,
          edited: true,
        }
      })
      // LENGTH follows what was generated (an 8-step answer is an 8-step sequence)
      bank.numSteps = bank.steps.length
      bank.basePatternLength = bank.steps.length
      banks.value = [...banks.value]
      return true
    } catch (err) {
      console.error('[StepSequencerStore] AI generation failed', err)
      return false
    }
  }

  return {
    lane,
    midiChannel,
    syncStart,
    soundEnabled,
    muted,
    banks,
    activeBankIndex,
    activeBank,
    chain,
    chainEnabled,
    playingChainIndex,
    playingBankIndex,
    playbackSteps,
    setActiveBank,
    cycleChainSlot,
    clearChainSlot,
    clearChain,
    setChainEnabled,
    captureChainForPreset,
    restoreChainFromPreset,
    captureAllBanks,
    restoreAllBanks,
    captureActiveBankForLink,
    restoreLinkedBank,
    generateFromAiPrompt,
  }
}

export const useStepSequencerStore = defineStore(SEQ_LANE_CFG.main.storeId, laneSetup('main'))
const useBassLaneStore = defineStore(SEQ_LANE_CFG.bass.storeId, laneSetup('bass'))
const useArpLaneStore = defineStore(SEQ_LANE_CFG.arp.storeId, laneSetup('arp'))

/** A lane's banks store: Main (the Sequencer's, `useStepSequencerStore`), Bass or Arp. */
export function useSeqLaneStore(lane: SeqLane = 'main') {
  return lane === 'bass' ? useBassLaneStore() : lane === 'arp' ? useArpLaneStore() : useStepSequencerStore()
}