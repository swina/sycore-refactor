import { defineStore } from 'pinia'
import { ref } from 'vue'
import { clipToEditNotes, clipKeyOf, clipFollows, type Clip, type ClipKey } from '@/lib/rig-captures'
import { harmonyOf, type HarmonyLane } from '@/lib/capture-harmony'
import { loopToEditNotes, type Loop, type LoopSustain } from '@/lib/midi-looper'

export type CapturePhase = 'idle' | 'review'

export interface CaptureNote {
  [key: string]: any
}

/** A Rig capture clip open in the Piano Roll: its pad, its first bar line (ms), the sixteenth it was
 *  opened with, its length; the MIDI Capture's own notes before it (back on Save / Cancel). */
export interface ClipEdit {
  slot: number
  originMs: number
  sixteenthMs: number
  steps: number
  /** Its Follow and key (what Follow moves it from), saved with it. */
  follow: boolean
  key: ClipKey | null
  /** Harmony: the Sequencer lanes it drives while it plays (lib/capture-harmony.ts). */
  harmony: HarmonyLane[]
  /** A MIDI Looper part open instead of a Rig capture (Looper: right-click a part): Save writes the loop back
   *  there; its pedal (sustain) kept as it was. */
  looper?: { track: number; part: number; label: string; sustain: LoopSustain[] }
  stash: { frozenNotes: CaptureNote[]; phase: CapturePhase; rangeStartMs: number; rangeEndMs: number }
}

export const useCaptureStore = defineStore('capture', () => {
  const frozenNotes  = ref<CaptureNote[]>([])
  const phase        = ref<CapturePhase>('idle')
  const rangeStartMs = ref(0)
  const rangeEndMs   = ref(0)
  const clipEdit     = ref<ClipEdit | null>(null)

  function clear() {
    frozenNotes.value  = []
    phase.value        = 'idle'
    rangeStartMs.value = 0
    rangeEndMs.value   = 0
  }

  /** Open a Rig capture clip in the Piano Roll (the notes captured here are put aside meanwhile). */
  function openClip(slot: number, clip: Clip, sixteenthMs: number) {
    const stash = clipEdit.value?.stash
      ?? { frozenNotes: frozenNotes.value, phase: phase.value, rangeStartMs: rangeStartMs.value, rangeEndMs: rangeEndMs.value }
    clipEdit.value = { slot, originMs: 0, sixteenthMs, steps: clip.steps, follow: clipFollows({ ...clip, harmony: undefined }), key: clipKeyOf(clip), harmony: harmonyOf(clip), stash }
    frozenNotes.value = clipToEditNotes(clip, sixteenthMs, 0)
    phase.value = 'review'
    rangeStartMs.value = 0
    rangeEndMs.value = clip.steps * sixteenthMs
  }

  /** Open a MIDI Looper part's loop in the Piano Roll (track `track`, part `part`; `label` e.g. "T1·A"),
   *  its notes on `channel` (1–16). */
  function openLoop(track: number, part: number, label: string, loop: Loop, sixteenthMs: number, channel = 1) {
    const stash = clipEdit.value?.stash
      ?? { frozenNotes: frozenNotes.value, phase: phase.value, rangeStartMs: rangeStartMs.value, rangeEndMs: rangeEndMs.value }
    clipEdit.value = { slot: -1, originMs: 0, sixteenthMs, steps: loop.steps, follow: false, key: null, harmony: [], looper: { track, part, label, sustain: loop.sustain ?? [] }, stash }
    frozenNotes.value = loopToEditNotes(loop, sixteenthMs, channel)
    phase.value = 'review'
    rangeStartMs.value = 0
    rangeEndMs.value = loop.steps * sixteenthMs
  }

  /** Leave the clip (saved or not): the MIDI Capture's own notes back. */
  function closeClip() {
    const e = clipEdit.value
    if (!e) return
    clipEdit.value = null
    frozenNotes.value = e.stash.frozenNotes
    phase.value = e.stash.phase
    rangeStartMs.value = e.stash.rangeStartMs
    rangeEndMs.value = e.stash.rangeEndMs
  }

  return { frozenNotes, phase, rangeStartMs, rangeEndMs, clipEdit, clear, openClip, openLoop, closeClip }
})
