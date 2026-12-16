<script setup>
import { STEP_SEQUENCER_ENABLED } from '@/constants/features'
import { ref, watch, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { X, Minus, Download, RotateCcw, Play, Square, Scissors, SendHorizonal, Trash2, Magnet, Music, Repeat } from 'lucide-vue-next'
import { buildMidiFile, parseMidiFile, downloadBlob } from '@/lib/midi-file'
import { storeToRefs } from 'pinia'
import { useMidiStore } from '@/stores/useMidiStore'
import { useCaptureStore } from '@/stores/useCaptureStore'
import { midiService, MidiSource } from '@/core/midi/midi-service'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import MacOsButtons from '@/components/ui/MacOsButtons.vue'
import { useGlobalTransportControls } from '@/composables/useGlobalTransportControls'
import { splitTheme, extractChords, extractMelody, themeBars } from '@/lib/theme-extract'
import { applyThemeChords, applyThemeMelody } from '@/lib/theme-apply'
import { SEQ_LANES, SEQ_LANE_CFG } from '@/lib/seq-lanes'
import { noteLabel } from '@/lib/chord-detector'
import { editNotesToClip, quantizeEditNotes, clipsToMidi } from '@/lib/rig-captures'
import { notesInBox, snapDelta, clampMove, moveNotes, removeNotes } from '@/lib/piano-roll-select'
import { MODE_SCALES } from '@/lib/chord-key'
import { useRigCaptures } from '@/core/engines/rig-captures'
import { useMidiLooper } from '@/core/engines/midi-looper'
import { editNotesToLoop } from '@/lib/midi-looper'
import { HARMONY_LANES, HARMONY_LANE_LABEL, toggleHarmonyLane } from '@/lib/capture-harmony'

const { panelStyle, onDragStart, onResizeStart, isMinimized, toggleMinimize, bringToFront, maximize } = useDraggableResizable({
  storageKey: 'SYCORE_POS_MIDI_CAPTURE',
  minimizeLabel: 'MIDI Capture',
  initialWidth: 920,
  initialHeight: 720,
  minHeight: 500,
  zIndex: 100,
  panelId: 'capture',
})

const props = defineProps({
  isOpen: Boolean,
  notesRef: Object,
  noteCount: Number,
  captureEnabled: Boolean,
  bpm: { type: Number, default: 120 },
})
const emit = defineEmits(['close', 'reset', 'update:captureEnabled', 'sendToSequencer'])

const midiStore = useMidiStore()
const captureStore = useCaptureStore()
const { transportManager, playAll, stopAll } = useGlobalTransportControls()

// ── Theme (Tema): armed, the first note played starts the transport (Play All, no count-in) and is
// the bar's "1"; Stop (here or the transport's) ends it. Then chords → Chord Prog, melody → Sequencer
// (lib/theme-extract.ts, lib/theme-apply.ts). ─────────────────────────────────────────────────
const themeArmed = ref(false)   // waiting for the first note
const themeRec = ref(false)     // recording, the transport started by the first note
/** Split note between chords (below) and melody (from it up); null = automatic. */
const themeSplit = ref(null)
const themeMsg = ref('')
const themeMelodyLane = ref('main')        // the Sequencer lane it goes to: Main / Bass / Arp
const themeMelodyTarget = ref('active')   // 'active': from the active bank on · 'new': the empty banks (NEW SLOT)
const SPLIT_CHOICES = [null, 48, 52, 55, 57, 60, 62, 64, 65, 67, 72]

// ── Persistent state (survives panel close — cleared only by user reset) ──────
const { frozenNotes, phase, rangeStartMs, rangeEndMs, clipEdit } = storeToRefs(captureStore)

// ── A Rig capture clip open here (Rig › Captures: right-click a pad): its notes on its own bar grid,
// from its first bar line; Save writes them back to the pad (a Session take: the clip before can be
// restored), Cancel leaves it. The notes captured here before come back after either. ──────────────
const captures = useRigCaptures()
const clipMsg = ref('')
function saveClip() {
  const e = clipEdit.value
  if (!e) return
  if (e.looper) { saveLoop(e); return }
  const notes = editNotesToClip(frozenNotes.value, e.sixteenthMs, e.originMs, e.steps)
  const clip = notes && { ...notes, follow: e.follow, ...(e.key ? { key: e.key } : {}), ...(e.harmony?.length ? { harmony: [...e.harmony] } : {}) }
  captures.setClip(e.slot, clip)
  stopPlayback()
  deselectNote()
  captureStore.closeClip()
  clipMsg.value = clip ? `Saved to C${e.slot + 1}: ${clip.steps / 16} bar${clip.steps > 16 ? 's' : ''} · ${clip.notes.length} notes` : `C${e.slot + 1} cleared (no notes left)`
  nextTick(() => drawReviewPianoRoll())
}
/** A Looper part open: its notes back into the part (as played: the part's Q quantizes on playback). */
function saveLoop(e) {
  const lp = e.looper
  const looper = useMidiLooper()
  const loop = editNotesToLoop(frozenNotes.value, e.sixteenthMs, e.steps, lp.sustain)
  if (loop) looper.setLoop(lp.track, lp.part, loop)
  else looper.clear(lp.track, lp.part)
  stopPlayback()
  deselectNote()
  captureStore.closeClip()
  clipMsg.value = loop ? `Saved to Looper ${lp.label}: ${loop.steps / 16} bar${loop.steps > 16 ? 's' : ''} · ${loop.notes.length} notes` : `Looper ${lp.label} cleared (no notes left)`
  nextTick(() => drawReviewPianoRoll())
}
/** The clip open: its name (Capture C3, Looper T1·A) and Save's target. */
const clipName = computed(() => (clipEdit.value?.looper ? `Looper ${clipEdit.value.looper.label}` : `Capture C${(clipEdit.value?.slot ?? 0) + 1}`))
const clipTarget = computed(() => (clipEdit.value?.looper ? clipEdit.value.looper.label : `C${(clipEdit.value?.slot ?? 0) + 1}`))
function cancelClip() {
  stopPlayback()
  deselectNote()
  captureStore.closeClip()
  clipMsg.value = ''
  nextTick(() => drawReviewPianoRoll())
}
// Follow (the chords: the Chord Prog's, or played into Live Perf) and the clip's key, moved from
const CLIP_KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const CLIP_SCALES = Object.keys(MODE_SCALES)
function setClipKey(patch) {
  const e = clipEdit.value
  if (e) captureStore.clipEdit = { ...e, key: { ...(e.key ?? { root: 0, scale: 'Major' }), ...patch } }
}
watch(clipEdit, v => { if (v) { clipMsg.value = ''; selectedNoteIdx.value = null; setSelection([]); inlineEdit.value = null; nextTick(() => drawReviewPianoRoll()) } })
// Quantize grid (sixteenths): 1/16, 1/8, 1/4; on a clip the note ends too
const quantizeGrid = ref(1)
const QUANTIZE_GRIDS = [[1, '1/16'], [2, '1/8'], [4, '1/4']]

const canvasRef = ref(null)
const midiImportInputRef = ref(null)
const rulerCanvasRef = ref(null)
const noteLabelsRef = ref(null)
const scrollWrapRef = ref(null)
let animFrameId = null

const PX_PER_SIXTEENTH = 20 // pixels per 1/16 note at zoomX=1
const NOTE_H = 18           // fixed pixels per pitch lane (3× base scale)
const VISIBLE_PITCHES = 24  // minimum pitch lanes shown (2 octaves)
const RULER_H = 16          // pixels reserved at top of canvas for the measure/beat ruler

const zoomX = ref(1)        // horizontal (time) zoom multiplier

// Interaction state
const ctxMenu = ref(null)        // { x, y, noteIdx }
const selectedNoteIdx = ref(null) // the note in the editor below (the last one clicked); shown red with the others selected
// Several notes selected (Shift+click, a box dragged on empty space, Ctrl+A): moved, edited, deleted together.
// Indices into frozenNotes: cleared whenever the notes are replaced or reordered.
const selected = ref(new Set())
const setSelection = (idx) => { selected.value = new Set(idx) }
// notes replaced from elsewhere (an import, a clip opened, the capture stopped): a selection past their end is dropped
watch(() => frozenNotes.value.length, (len) => {
  if ([...selected.value].some(i => i >= len) || (selectedNoteIdx.value ?? -1) >= len) { selectedNoteIdx.value = null; setSelection([]); inlineEdit.value = null }
})
const inlineEdit = ref(null)     // { pitch, velocity, duration } — live copy for the edit panel
const isLooping = ref(false)
const drag = ref(null) // { type, noteIdx?, startX, startY, origStartTime?, origPitch?, origMs? }

// ── Timeline ──────────────────────────────────────────────────────
const timelineMeasures = ref(4)
const timelineProgress = ref(0)
const timelineActive = ref(false)
let timelineRaf = null
let timelineStartTime = 0

function getBarProgress(idx) {
  const pctPerBar = 100 / timelineMeasures.value
  const barStart = idx * pctPerBar
  const progress = timelineProgress.value
  if (progress <= barStart) return 0
  if (progress >= barStart + pctPerBar) return 100
  return ((progress - barStart) / pctPerBar) * 100
}

function isBarActive(idx) {
  if (!timelineActive.value) return false
  const pctPerBar = 100 / timelineMeasures.value
  const barStart = idx * pctPerBar
  if (idx === 0 && timelineProgress.value === 0) return true
  return timelineProgress.value >= barStart && timelineProgress.value < barStart + pctPerBar
}

function startTimelineLoop() {
  if (timelineRaf) cancelAnimationFrame(timelineRaf)
  timelineStartTime = performance.now()
  const tick = () => {
    if (!timelineActive.value) { timelineProgress.value = 0; return }
    const totalSecs = timelineMeasures.value * 4 * (60 / (props.bpm || 120))
    if (totalSecs > 0) {
      const elapsed = (performance.now() - timelineStartTime) / 1000
      timelineProgress.value = ((elapsed % totalSecs) / totalSecs) * 100
    }
    timelineRaf = requestAnimationFrame(tick)
  }
  timelineRaf = requestAnimationFrame(tick)
}

function stopTimelineLoop() {
  if (timelineRaf) { cancelAnimationFrame(timelineRaf); timelineRaf = null }
  timelineProgress.value = 0
}

watch(timelineActive, active => active ? startTimelineLoop() : stopTimelineLoop())

// ── Independent note capture ──────────────────────────────────────
// MidiCapture registers its own listener (separate from the background
// composable) so it can filter by input device and avoid echoes.
const selectedInputId = ref('all')
const midiInputs = computed(() => midiStore.inputs || [])

// Live-apply inlineEdit changes to frozenNotes (no dialog confirm needed)
let inlineEditPaused = false
watch(inlineEdit, (val) => {
  if (inlineEditPaused || val === null || selectedNoteIdx.value === null) return
  const idx = selectedNoteIdx.value
  const notes = [...frozenNotes.value]
  const cur = notes[idx]
  if (!cur) return
  // several selected: what changed goes to all — Pitch moves them by the same step, Vel / Dur set on each
  const others = [...selected.value].filter(i => i !== idx && notes[i])
  if (others.length) {
    const { dPitch } = clampMove(notes, [idx, ...others], 0, val.pitch - cur.pitch, -Infinity)
    for (const i of others) {
      notes[i] = {
        ...notes[i],
        pitch: notes[i].pitch + dPitch,
        ...(val.velocity !== cur.velocity ? { velocity: val.velocity } : {}),
        ...(val.duration !== cur.duration ? { duration: val.duration } : {}),
      }
    }
    notes[idx] = { ...cur, pitch: cur.pitch + dPitch, velocity: val.velocity, duration: val.duration }
    if (cur.pitch + dPitch !== val.pitch) { inlineEditPaused = true; val.pitch = cur.pitch + dPitch; nextTick(() => { inlineEditPaused = false }) }
  } else {
    notes[idx] = { ...cur, pitch: val.pitch, velocity: val.velocity, duration: val.duration }
  }
  frozenNotes.value = notes
  nextTick(() => drawReviewPianoRoll())
}, { deep: true })

let previewTimeout = null  // note-off timer for note-select preview
let captureListener = null
let localNotes = []
const localActiveMap = new Map()
let recordingStartTs = 0
// Live pitch range — only expands, never shrinks, so canvas height is stable during recording
let livePMin = 48  // C3
let livePMax = 71  // B4 — 24 notes default range
// Dedup: tracks note-on timestamps keyed by inputId+chan+note to detect hardware octave-duplicates.
// Window is 2ms — tight enough to catch hardware echoes (typically < 1ms apart) but loose enough
// to allow legitimate chord notes on the same keyboard (arrive 2ms+ apart due to key scanning).
const recentNoteTs = new Map()

function startCaptureListener() {
  stopCaptureListener()
  localNotes = []
  localActiveMap.clear()
  recentNoteTs.clear()
  recordingStartTs = 0  // set on first note-on so recording is time-synced to first input
  livePMin = 48
  livePMax = 71
  captureListener = midiService.addNoteListener((type, note, velocity, chan, inputId) => {
    if (selectedInputId.value !== 'all' && inputId !== selectedInputId.value) return
    const now = Date.now()
    const key = `${chan}-${note}`
    if (type === 'on' && velocity > 0) {
      // Filter hardware octave-duplicate: if note-12 from the SAME input arrived within 2ms,
      // this note is almost certainly a hardware echo at +1 octave (e.g. Roland S-1 quirk).
      const lowerKey = `${inputId}:${chan}:${note - 12}`
      const lowerTs = recentNoteTs.get(lowerKey)
      if (lowerTs !== undefined && now - lowerTs < 2) return
      recentNoteTs.set(`${inputId}:${chan}:${note}`, now)

      // Sync start time to first note so there is no leading silence
      if (!recordingStartTs) {
        recordingStartTs = now
        // Theme: the first note starts the transport, on its "1"
        if (themeArmed.value) { themeArmed.value = false; themeRec.value = true; playAll({ countIn: false }) }
      }

      // Expand live pitch range if needed (only grows, never shrinks — keeps canvas height stable)
      if (note < livePMin) livePMin = Math.max(0,   note - 3)
      if (note > livePMax) livePMax = Math.min(127, note + 3)
      // Always keep at least VISIBLE_PITCHES lanes
      if (livePMax - livePMin + 1 < VISIBLE_PITCHES) livePMax = Math.min(127, livePMin + VISIBLE_PITCHES - 1)

      localActiveMap.set(key, now)
      localNotes.push({ pitch: note, velocity, channel: chan, startTime: now, duration: 0 })
    } else {
      const st = localActiveMap.get(key)
      if (st !== undefined) {
        const idx = localNotes.findLastIndex(n => n.pitch === note && n.channel === chan && n.startTime === st)
        if (idx >= 0) localNotes[idx] = { ...localNotes[idx], duration: now - st }
        localActiveMap.delete(key)
      }
    }
  })
}

function stopCaptureListener() {
  if (captureListener) { captureListener(); captureListener = null }
}

// ── Playback ──────────────────────────────────────────────────────
const isPlayingBack = ref(false)
const playbackChannel = ref(1)
let playbackTimeouts = []

// Routed as a MIDI FLOW app source (MidiSource.CAPTURE, see lib/midi-apps.js)
// instead of sending straight to a device picked in this panel — which
// device(s) actually receive it is now whatever's cabled to "Piano Roll" on
// the MIDI FLOW canvas (or every enabled output, in broadcast mode).
function sendNoteOn(pitch, velocity, ch) {
  midiStore.sendNoteOn(pitch, velocity, ch, MidiSource.CAPTURE)
}

function sendNoteOff(pitch, ch) {
  midiStore.sendNoteOff(pitch, 0, ch, MidiSource.CAPTURE)
}

let playbackRaf = null
let playbackStartWall = 0
const playbackPos = ref(0) // ms elapsed since playback start

function stopPlayback() {
  isPlayingBack.value = false
  if (playbackRaf) { cancelAnimationFrame(playbackRaf); playbackRaf = null }
  playbackPos.value = 0
  playbackTimeouts.forEach(t => clearTimeout(t))
  playbackTimeouts = []
  const usedPitches = new Set(croppedNotes.value.map(n => n.pitch))
  usedPitches.forEach(p => sendNoteOff(p, playbackChannel.value))
  nextTick(() => drawReviewPianoRoll())
}

function startPlayback() {
  if (!croppedNotes.value.length) return
  stopPlayback()
  isPlayingBack.value = true
  playbackStartWall = performance.now()
  playbackPos.value = 0

  const ch = playbackChannel.value
  const notes = [...croppedNotes.value].sort((a, b) => a.startTime - b.startTime)
  // Anchor to the IN marker (not the first note's own timestamp) and loop for
  // the full IN→OUT span (not just up to the last note's end) — matches the
  // playhead's own math (see playheadMs below) and lets trailing silence
  // before OUT be part of the loop instead of the next pass starting early.
  const rangeStartAbs = t0.value + rangeStartMs.value
  const loopDurationMs = rangeEndMs.value - rangeStartMs.value

  notes.forEach(note => {
    const delay = note.startTime - rangeStartAbs
    const dur = Math.max(50, note.duration || 100)
    const tOn = setTimeout(() => {
      if (!isPlayingBack.value) return
      sendNoteOn(note.pitch, note.velocity, ch)
    }, delay)
    const tOff = setTimeout(() => sendNoteOff(note.pitch, ch), delay + dur)
    playbackTimeouts.push(tOn, tOff)
  })

  const tDone = setTimeout(() => {
    playbackTimeouts = []
    if (isLooping.value) {
      startPlayback()
    } else {
      isPlayingBack.value = false
    }
  }, loopDurationMs)
  playbackTimeouts.push(tDone)

  // RAF loop to animate playhead on the piano roll
  const loop = () => {
    if (!isPlayingBack.value) { drawReviewPianoRoll(); return }
    playbackPos.value = performance.now() - playbackStartWall
    drawReviewPianoRoll()
    playbackRaf = requestAnimationFrame(loop)
  }
  playbackRaf = requestAnimationFrame(loop)
}

function togglePlayback() {
  if (isPlayingBack.value) stopPlayback()
  else startPlayback()
}

// Timeline: active while capturing OR playing back
watch([() => phase.value, isPlayingBack], ([p, playing]) => {
  timelineActive.value = p === 'capturing' || playing
})

// ── Derived ──────────────────────────────────────────────────────

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
function noteName(pitch) {
  return NOTE_NAMES[pitch % 12] + (Math.floor(pitch / 12) - 1)
}

// a clip open: its first bar line, its end at least (its bars on the grid)
const t0 = computed(() =>
  clipEdit.value ? clipEdit.value.originMs
    : frozenNotes.value.length ? Math.min(...frozenNotes.value.map(n => n.startTime)) : 0
)
const tEnd = computed(() => {
  const last = frozenNotes.value.length
    ? Math.max(...frozenNotes.value.map(n => n.startTime + Math.max(n.duration, 50)))
    : 0
  return clipEdit.value ? Math.max(last, clipEdit.value.originMs + clipEdit.value.steps * clipEdit.value.sixteenthMs) : last
})

// a clip open: the sixteenth it was opened with (the tempo may move meanwhile)
const sixteenthMs = computed(() => clipEdit.value?.sixteenthMs ?? (60000 / props.bpm) / 4)

const reviewPxPerMs = computed(() => (PX_PER_SIXTEENTH * zoomX.value) / sixteenthMs.value)
// 4 empty bars appended after the last event (for visual breathing room)
const tailMs        = computed(() => 16 * sixteenthMs.value)  // 1 bar tail after last event

const durationDivisions = computed(() => {
  const beat = 60000 / props.bpm
  const base = [
    { label: '1/64', ms: beat / 16 },
    { label: '1/32', ms: beat / 8 },
    { label: '1/16', ms: beat / 4 },
    { label: '1/8',  ms: beat / 2 },
    { label: '1/4',  ms: beat },
    { label: '1/2',  ms: beat * 2 },
    { label: '1/1',  ms: beat * 4 },
    { label: '2/1',  ms: beat * 8 },
    { label: '4/1',  ms: beat * 16 },
    { label: '8/1',  ms: beat * 32 },
  ]
  // Each row: [normal, dotted (×1.5), triplet (×2/3)]
  return base.map(d => [
    { label: d.label,       ms: Math.round(d.ms) },
    { label: d.label + '·', ms: Math.round(d.ms * 1.5) },
    { label: d.label + 'T', ms: Math.round(d.ms * 2 / 3) },
  ])
})

const velocitySliderStyle = computed(() => {
  const v = inlineEdit.value?.velocity ?? 64
  const pct = ((v - 1) / 126) * 100
  const color = `hsl(${v * 2}, 80%, 55%)`
  return {
    background: `linear-gradient(to right, ${color} ${pct}%, #2a2a2a ${pct}%)`,
  }
})

function isDivisionSelected(ms) {
  if (!inlineEdit.value) return false
  return Math.abs(inlineEdit.value.duration - ms) <= 5
}

const pitchMin = computed(() => {
  if (!frozenNotes.value.length) return 36
  return Math.max(0, Math.min(...frozenNotes.value.map(n => n.pitch)) - 3)
})
const pitchMax = computed(() => {
  if (!frozenNotes.value.length) return 36 + VISIBLE_PITCHES - 1
  const pMin = pitchMin.value
  const raw = Math.min(127, Math.max(...frozenNotes.value.map(n => n.pitch)) + 3)
  return Math.max(raw, pMin + VISIBLE_PITCHES - 1)
})

const croppedNotes = computed(() => {
  if (!frozenNotes.value.length) return []
  const rs = t0.value + rangeStartMs.value
  const re = t0.value + rangeEndMs.value
  return frozenNotes.value.filter(n => n.startTime >= rs && n.startTime < re)
})

const reviewCanvasWidth = computed(() => {
  if (!frozenNotes.value.length) return 800
  const contentMs = Math.max(tEnd.value - t0.value, sixteenthMs.value * 16) + tailMs.value
  const containerW = scrollWrapRef.value?.clientWidth || 800
  return Math.max(containerW, contentMs * reviewPxPerMs.value)
})

// Upper bound for both range cursors — mirrors onCanvasMouseMove's drag clamp
// so dragging and typing a bar.beat.sixteenth value agree on the same limit.
// (a clip open: up to 64 bars, so OUT can lengthen it past its last note)
const maxRangeMs = computed(() => clipEdit.value
  ? 64 * 16 * sixteenthMs.value
  : (Math.max(tEnd.value, t0.value + 1000) + tailMs.value) - t0.value)

// ── Bar.Beat.Sixteenth range display/input (assumes 4/4, matching the rest
// of the app — see StepSequencer/ChordProgSequencer's own bar-length math) ──
const BEATS_PER_BAR = 4
const SIXTEENTHS_PER_BEAT = 4
const SIXTEENTHS_PER_BAR = BEATS_PER_BAR * SIXTEENTHS_PER_BEAT

function msToBarBeatSixteenth(ms) {
  const totalSix = Math.round(ms / sixteenthMs.value)
  const bar = Math.floor(totalSix / SIXTEENTHS_PER_BAR) + 1
  const beat = Math.floor((totalSix % SIXTEENTHS_PER_BAR) / SIXTEENTHS_PER_BEAT) + 1
  const sixteenth = totalSix % SIXTEENTHS_PER_BEAT
  return `${bar}.${beat}.${sixteenth}`
}

// Returns ms, or null when the string has no usable bar number (so the
// caller can leave the current range value untouched instead of zeroing it).
function parseBarBeatSixteenth(str) {
  const parts = String(str).trim().split('.').map(n => parseInt(n, 10))
  if (!Number.isFinite(parts[0])) return null
  const bar       = Math.max(1, parts[0])
  const beat      = Number.isFinite(parts[1]) ? Math.max(1, Math.min(BEATS_PER_BAR, parts[1])) : 1
  const sixteenth = Number.isFinite(parts[2]) ? Math.max(0, Math.min(SIXTEENTHS_PER_BEAT - 1, parts[2])) : 0
  const totalSix = (bar - 1) * SIXTEENTHS_PER_BAR + (beat - 1) * SIXTEENTHS_PER_BEAT + sixteenth
  return totalSix * sixteenthMs.value
}

const rangeStartLabel = computed(() => msToBarBeatSixteenth(rangeStartMs.value))
const rangeEndLabel   = computed(() => msToBarBeatSixteenth(rangeEndMs.value))

// Editable copies — only overwritten from the canonical label on mount/drag/
// commit, never mid-keystroke, since typing doesn't touch rangeStart/EndMs
// until commitRangeStart/End runs.
const rangeStartInput = ref('')
const rangeEndInput   = ref('')
watch(rangeStartLabel, v => { rangeStartInput.value = v }, { immediate: true })
watch(rangeEndLabel,   v => { rangeEndInput.value   = v }, { immediate: true })

function commitRangeStart() {
  const ms = parseBarBeatSixteenth(rangeStartInput.value)
  if (ms !== null) {
    rangeStartMs.value = Math.max(0, Math.min(rangeEndMs.value - sixteenthMs.value, ms))
  }
  rangeStartInput.value = rangeStartLabel.value
}
function commitRangeEnd() {
  const ms = parseBarBeatSixteenth(rangeEndInput.value)
  if (ms !== null) {
    rangeEndMs.value = Math.max(rangeStartMs.value + sixteenthMs.value, Math.min(maxRangeMs.value, ms))
  }
  rangeEndInput.value = rangeEndLabel.value
}

// ── Drawing ──────────────────────────────────────────────────────

// Draws the measure/beat ruler at the top of the canvas.
// xOfBeat(beatIdx) must map beat index (0-based from recording start) → canvas x pixel.
function drawRuler(ctx, W, xOfBeat, pxPerBeat) {
  // Background
  ctx.fillStyle = '#0d0d0d'
  ctx.fillRect(0, 0, W, RULER_H)
  ctx.strokeStyle = '#2a2a2a'
  ctx.lineWidth = 0.5
  ctx.beginPath(); ctx.moveTo(0, RULER_H); ctx.lineTo(W, RULER_H); ctx.stroke()

  const showBeats = pxPerBeat >= 28   // show sub-beat labels only when there's room

  // Estimate how many beats fit
  const totalBeats = Math.ceil(W / pxPerBeat) + 1

  ctx.textBaseline = 'middle'
  ctx.font = 'bold 8px monospace'

  for (let b = 0; b <= totalBeats; b++) {
    const x = xOfBeat(b)
    if (x < 0 || x > W) continue

    const measure = Math.floor(b / 4) + 1  // 1-based measure
    const beat    = (b % 4) + 1            // 1-based beat within measure

    const isMeasureStart = beat === 1

    // Tick
    ctx.strokeStyle = isMeasureStart ? '#666' : '#3e3e3e'
    ctx.lineWidth = isMeasureStart ? 1 : 0.5
    const tickTop = RULER_H - (isMeasureStart ? 10 : 6)
    ctx.beginPath(); ctx.moveTo(x, tickTop); ctx.lineTo(x, RULER_H); ctx.stroke()

    // Label
    if (isMeasureStart || showBeats) {
      const label = `${measure}.${beat}`
      ctx.fillStyle = isMeasureStart ? '#888' : '#444'
      ctx.fillText(label, x + 2, RULER_H / 2)
    }
  }
}

function drawFixedRuler(pxPerBeat) {
  const ruler = rulerCanvasRef.value
  if (!ruler) return
  const scrollLeft = scrollWrapRef.value?.scrollLeft ?? 0
  const cw = Math.round(ruler.getBoundingClientRect().width) || scrollWrapRef.value?.clientWidth || 800
  ruler.width = cw
  ruler.height = RULER_H
  const ctx = ruler.getContext('2d')

  ctx.fillStyle = '#0d0d0d'
  ctx.fillRect(0, 0, cw, RULER_H)
  ctx.strokeStyle = '#2a2a2a'
  ctx.lineWidth = 0.5
  ctx.beginPath(); ctx.moveTo(0, RULER_H); ctx.lineTo(cw, RULER_H); ctx.stroke()

  const showBeats = pxPerBeat >= 28
  const firstBeat = Math.floor(scrollLeft / pxPerBeat)
  const lastBeat  = Math.ceil((scrollLeft + cw) / pxPerBeat) + 1

  ctx.textBaseline = 'middle'
  ctx.font = 'bold 8px monospace'

  for (let b = firstBeat; b <= lastBeat; b++) {
    const sx = b * pxPerBeat - scrollLeft
    if (sx < -20 || sx > cw + 20) continue

    const measure = Math.floor(b / 4) + 1
    const beat    = (b % 4) + 1
    const isMeasureStart = beat === 1

    ctx.strokeStyle = isMeasureStart ? '#666' : '#3e3e3e'
    ctx.lineWidth = isMeasureStart ? 1 : 0.5
    const tickTop = RULER_H - (isMeasureStart ? 10 : 6)
    ctx.beginPath(); ctx.moveTo(sx, tickTop); ctx.lineTo(sx, RULER_H); ctx.stroke()

    if (isMeasureStart || showBeats) {
      ctx.fillStyle = isMeasureStart ? '#888' : '#444'
      ctx.fillText(`${measure}.${beat}`, sx + 2, RULER_H / 2)
    }
  }
}

function drawNoteLabels(pMin, pMax) {
  const labels = noteLabelsRef.value
  if (!labels || phase.value === 'idle') return
  const scrollTop = scrollWrapRef.value?.scrollTop ?? 0
  const clientH   = scrollWrapRef.value?.clientHeight ?? 390
  const visH      = Math.max(1, clientH - RULER_H)

  labels.width  = 36
  labels.height = visH
  labels.style.height = visH + 'px'

  const ctx = labels.getContext('2d')
  const noteH = NOTE_H

  ctx.fillStyle = '#0a0a0a'
  ctx.fillRect(0, 0, 36, visH)
  ctx.strokeStyle = '#252525'
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(35.5, 0); ctx.lineTo(35.5, visH); ctx.stroke()

  ctx.font = 'bold 9px monospace'
  ctx.textBaseline = 'middle'

  for (let p = pMax; p >= pMin; p--) {
    const canvasY = (pMax - p) * noteH + RULER_H
    const screenY = canvasY - scrollTop - RULER_H
    if (screenY + noteH <= 0 || screenY >= visH) continue

    const isBlack = [1, 3, 6, 8, 10].includes(p % 12)
    const isC     = p % 12 === 0

    ctx.fillStyle = isBlack ? '#0c0c0c' : '#111'
    ctx.fillRect(0, screenY, 35, noteH)

    if (isC || noteH >= 14) {
      ctx.fillStyle = isC ? '#999' : '#3a3a3a'
      ctx.fillText(noteName(p), 2, screenY + noteH / 2)
    }

    if (isC) {
      ctx.strokeStyle = '#2a2a2a'
      ctx.lineWidth = 0.5
      ctx.beginPath(); ctx.moveTo(0, screenY); ctx.lineTo(35, screenY); ctx.stroke()
    }
  }
}

function drawLivePianoRoll() {
  const canvas = canvasRef.value
  if (!canvas || phase.value !== 'capturing') return
  const ctx = canvas.getContext('2d')
  const now = Date.now()
  const notes = localNotes
  const sixteenth = sixteenthMs.value
  const pxPerMs = (PX_PER_SIXTEENTH * zoomX.value) / sixteenth

  // Use stable live pitch range (only expands when new notes arrive, never shrinks mid-frame)
  const pMin = livePMin
  const pMax = livePMax
  const numPitches = pMax - pMin + 1
  const noteH = NOTE_H

  // Grow canvas dimensions as recording progresses
  const elapsedMs = recordingStartTs ? now - recordingStartTs : 0
  const neededWidth  = Math.max(800, Math.ceil((elapsedMs + sixteenth * 8) * pxPerMs))
  const neededHeight = noteH * numPitches + RULER_H
  if (canvas.width !== neededWidth)   canvas.width  = neededWidth
  if (canvas.height !== neededHeight) canvas.height = neededHeight

  const W = canvas.width
  const H = canvas.height

  function msToX(absMs) { return (absMs - recordingStartTs) * pxPerMs }
  function pitchToY(p) { return (pMax - p) * noteH + RULER_H }

  // Background (pitch area only — ruler is drawn separately)
  ctx.fillStyle = '#080808'
  ctx.fillRect(0, RULER_H, W, H - RULER_H)

  // Pitch lanes (black/white key rows)
  for (let p = pMin; p <= pMax; p++) {
    const isBlack = [1,3,6,8,10].includes(p % 12)
    ctx.fillStyle = isBlack ? '#0c0c0c' : '#101010'
    ctx.fillRect(0, pitchToY(p), W, noteH)
    if (p % 12 === 0) {
      ctx.strokeStyle = '#3a3a3a'
      ctx.lineWidth = 0.5
      ctx.beginPath(); ctx.moveTo(0, pitchToY(p)); ctx.lineTo(W, pitchToY(p)); ctx.stroke()
    }
  }

  // 1/16 vertical grid
  let gridT = 0; let stepIdx = 0
  while (gridT * pxPerMs <= W) {
    const x = gridT * pxPerMs
    const isBeat = stepIdx % 4 === 0
    const isBar = stepIdx % 16 === 0
    ctx.strokeStyle = isBar ? '#4a4a4a' : isBeat ? '#303030' : '#222222'
    ctx.lineWidth = isBar ? 1 : 0.5
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke()
    gridT += sixteenth; stepIdx++
  }

  // Notes
  notes.forEach(note => {
    const x = msToX(note.startTime)
    const noteDur = note.duration > 0 ? note.duration : Math.max(50, now - note.startTime)
    const w = Math.max(2, noteDur * pxPerMs)
    const y = pitchToY(note.pitch)
    ctx.fillStyle = `hsla(${note.velocity * 2}, 80%, 55%, 0.9)`
    ctx.fillRect(x, y, w, noteH - 0.5)
    if (w >= 14 && noteH >= 7) {
      const fs = Math.min(9, noteH - 2)
      ctx.save()
      ctx.fillStyle = 'rgba(0,0,0,0.8)'
      ctx.font = `bold ${fs}px monospace`
      ctx.textBaseline = 'middle'
      ctx.fillText(noteName(note.pitch), x + 2, y + noteH / 2)
      ctx.restore()
    }
  })

  // Playhead at current time
  const playheadX = elapsedMs * pxPerMs
  ctx.strokeStyle = '#ff3333'
  ctx.lineWidth = 2
  ctx.shadowColor = '#ff333388'
  ctx.shadowBlur = 6
  ctx.beginPath(); ctx.moveTo(playheadX, RULER_H); ctx.lineTo(playheadX, H); ctx.stroke()
  ctx.shadowBlur = 0

  const pxPerBeat = pxPerMs * sixteenth * 4
  drawFixedRuler(pxPerBeat)
  drawNoteLabels(livePMin, livePMax)

  // Auto-scroll to follow playhead (keep it at ~80% from left)
  if (scrollWrapRef.value) {
    const cw = scrollWrapRef.value.clientWidth
    const targetLeft = playheadX - cw * 0.8
    if (targetLeft > scrollWrapRef.value.scrollLeft) {
      scrollWrapRef.value.scrollLeft = targetLeft
    }
  }

  if (phase.value === 'capturing' && props.isOpen) {
    animFrameId = requestAnimationFrame(drawLivePianoRoll)
  }
}

function drawReviewPianoRoll() {
  const canvas = canvasRef.value
  if (!canvas || phase.value !== 'review') return
  const ctx = canvas.getContext('2d')

  const abs0 = t0.value
  const absEnd = Math.max(tEnd.value, abs0 + 1000) + tailMs.value
  const totalMs = absEnd - abs0
  if (totalMs <= 0) return

  const pMin = pitchMin.value
  const pMax = pitchMax.value
  const numPitches = pMax - pMin + 1
  const noteH = NOTE_H
  const pxPerMs = reviewPxPerMs.value

  // Set canvas dimensions (resizing clears the canvas — we redraw below)
  const targetW = reviewCanvasWidth.value
  const targetH = noteH * numPitches + RULER_H
  if (canvas.width  !== targetW) canvas.width  = targetW
  if (canvas.height !== targetH) canvas.height = targetH

  const W = canvas.width
  const H = canvas.height

  function msToX(absMs) { return (absMs - abs0) * pxPerMs }
  function pitchToY(pitch) { return (pMax - pitch) * noteH + RULER_H }

  // Background (pitch area only)
  ctx.fillStyle = '#080808'
  ctx.fillRect(0, RULER_H, W, H - RULER_H)

  // Pitch lanes
  for (let p = pMin; p <= pMax; p++) {
    const y = pitchToY(p)
    const isBlack = [1,3,6,8,10].includes(p % 12)
    ctx.fillStyle = isBlack ? '#0c0c0c' : '#101010'
    ctx.fillRect(0, y, W, noteH)
    if (p % 12 === 0) {
      ctx.strokeStyle = '#3a3a3a'
      ctx.lineWidth = 0.5
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke()
    }
  }

  // 1/16 vertical grid
  const sixteenth = sixteenthMs.value
  let gridT = abs0   // grid starts exactly at recording start so ruler & grid share the same origin
  let stepIdx = 0
  while (gridT <= absEnd) {
    const x = msToX(gridT)
    const isBeat = stepIdx % 4 === 0
    const isBar = stepIdx % 16 === 0
    ctx.strokeStyle = isBar ? '#4a4a4a' : isBeat ? '#303030' : '#222222'
    ctx.lineWidth = isBar ? 1 : 0.5
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke()
    gridT += sixteenth
    stepIdx++
  }

  // Out-of-range shading
  const rxStart = msToX(abs0 + rangeStartMs.value)
  const rxEnd = msToX(abs0 + rangeEndMs.value)
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  if (rxStart > 0) ctx.fillRect(0, 0, rxStart, H)
  if (rxEnd < W) ctx.fillRect(rxEnd, 0, W - rxEnd, H)

  // Notes
  frozenNotes.value.forEach((note, i) => {
    const x = msToX(note.startTime)
    const w = Math.max(2, Math.max(note.duration, 50) * pxPerMs)
    const y = pitchToY(note.pitch)
    const inRange = note.startTime >= abs0 + rangeStartMs.value && note.startTime < abs0 + rangeEndMs.value
    const isSelected = i === selectedNoteIdx.value || selected.value.has(i)

    ctx.fillStyle = isSelected
      ? 'hsla(0, 85%, 62%, 0.95)'
      : inRange
        ? `hsla(${note.velocity * 2}, 80%, 55%, 0.9)`
        : `hsla(${note.velocity * 2}, 25%, 35%, 0.5)`
    ctx.fillRect(x, y, w, noteH - 0.5)

    if (isSelected) {
      ctx.strokeStyle = '#ff6666'
      ctx.lineWidth = 1.5
      ctx.shadowColor = '#ff444466'
      ctx.shadowBlur = 4
      ctx.strokeRect(x, y, w, noteH - 0.5)
      ctx.shadowBlur = 0
    } else if (inRange) {
      ctx.strokeStyle = '#00ffcc55'
      ctx.lineWidth = 0.5
      ctx.strokeRect(x, y, w, noteH - 0.5)
    }

    if (w >= 14 && noteH >= 7) {
      const fs = Math.min(9, noteH - 2)
      ctx.save()
      ctx.fillStyle = isSelected ? 'rgba(255,255,255,0.95)' : inRange ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.25)'
      ctx.font = `bold ${fs}px monospace`
      ctx.textBaseline = 'middle'
      ctx.fillText(noteName(note.pitch), x + 2, y + noteH / 2)
      ctx.restore()
    }
  })

  // The selection box being dragged
  if (drag.value?.type === 'box') {
    const b = drag.value
    const bx = Math.min(b.startX, b.x), by = Math.min(b.startY, b.y)
    ctx.fillStyle = 'rgba(0,255,204,0.08)'
    ctx.fillRect(bx, by, Math.abs(b.x - b.startX), Math.abs(b.y - b.startY))
    ctx.strokeStyle = '#00ffcc'
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    ctx.strokeRect(bx, by, Math.abs(b.x - b.startX), Math.abs(b.y - b.startY))
    ctx.setLineDash([])
  }

  // Range start handle
  ctx.strokeStyle = '#ffaa00'
  ctx.lineWidth = 2
  ctx.setLineDash([4, 3])
  ctx.beginPath(); ctx.moveTo(rxStart, RULER_H); ctx.lineTo(rxStart, H); ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#ffaa00'
  ctx.beginPath()
  ctx.moveTo(rxStart - 7, RULER_H); ctx.lineTo(rxStart + 7, RULER_H); ctx.lineTo(rxStart, RULER_H + 14)
  ctx.fill()

  // Range end handle
  ctx.strokeStyle = '#ff5500'
  ctx.lineWidth = 2
  ctx.setLineDash([4, 3])
  ctx.beginPath(); ctx.moveTo(rxEnd, RULER_H); ctx.lineTo(rxEnd, H); ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#ff5500'
  ctx.beginPath()
  ctx.moveTo(rxEnd - 7, RULER_H); ctx.lineTo(rxEnd + 7, RULER_H); ctx.lineTo(rxEnd, RULER_H + 14)
  ctx.fill()

  // Playback playhead + auto-scroll
  if (isPlayingBack.value) {
    const playheadMs = abs0 + rangeStartMs.value + playbackPos.value
    const px = msToX(playheadMs)
    if (px >= 0 && px <= W) {
      ctx.strokeStyle = '#ff007f'
      ctx.lineWidth = 2
      ctx.shadowColor = '#ff007f'
      ctx.shadowBlur = 8
      ctx.beginPath(); ctx.moveTo(px, RULER_H); ctx.lineTo(px, H); ctx.stroke()
      ctx.shadowBlur = 0
    }
    if (scrollWrapRef.value) {
      const cw = scrollWrapRef.value.clientWidth
      const targetLeft = px - cw * 0.35
      if (Math.abs(scrollWrapRef.value.scrollLeft - targetLeft) > 4) {
        scrollWrapRef.value.scrollLeft = Math.max(0, targetLeft)
      }
    }
  }

  const pxPerBeat = pxPerMs * sixteenthMs.value * 4
  drawFixedRuler(pxPerBeat)
  drawNoteLabels(pitchMin.value, pitchMax.value)
}

// ── Mouse helpers ─────────────────────────────────────────────────

function getMousePos(canvas, event) {
  const rect = canvas.getBoundingClientRect()
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  }
}

function getNoteAtPos(x, y) {
  if (!canvasRef.value) return -1
  const abs0 = t0.value
  const pxPerMs = reviewPxPerMs.value
  const pMax = pitchMax.value
  const noteH = NOTE_H

  for (let i = frozenNotes.value.length - 1; i >= 0; i--) {
    const note = frozenNotes.value[i]
    const nx = (note.startTime - abs0) * pxPerMs
    const nw = Math.max(2, Math.max(note.duration, 50) * pxPerMs)
    const ny = (pMax - note.pitch) * noteH + RULER_H
    if (x >= nx && x <= nx + nw && y >= ny && y <= ny + noteH) return i
  }
  return -1
}

function addNoteAtPos(x, y) {
  const pxPerMs  = reviewPxPerMs.value
  const sixteenth = sixteenthMs.value
  // Snap x to nearest 1/16 grid
  const rawMs    = x / pxPerMs
  const snappedMs = Math.round(rawMs / sixteenth) * sixteenth
  const startTime = t0.value + Math.max(0, snappedMs)
  const pitch     = Math.max(0, Math.min(127, pitchMax.value - Math.floor((y - RULER_H) / NOTE_H)))
  const duration  = inlineEdit.value?.duration ?? sixteenth * 4
  const velocity  = inlineEdit.value?.velocity ?? 100

  const notes = [...frozenNotes.value, { pitch, velocity, duration, startTime, channel: 1 }]
  notes.sort((a, b) => a.startTime - b.startTime)
  frozenNotes.value = notes

  const newIdx = notes.findIndex(n => n.startTime === startTime && n.pitch === pitch && n.velocity === velocity)
  nextTick(() => {
    drawReviewPianoRoll()
    if (newIdx >= 0) selectNote(newIdx)
  })
}

function onCanvasMouseDown(event) {
  if (phase.value !== 'review') return
  scrollWrapRef.value?.focus({ preventScroll: true })   // the keys (onRollKeydown) go to the piano roll
  ctxMenu.value = null
  const canvas = canvasRef.value
  const { x, y } = getMousePos(canvas, event)
  const pxPerMs = reviewPxPerMs.value

  if (event.ctrlKey && event.button === 0) {
    addNoteAtPos(x, y)
    return
  }

  const rxStart = rangeStartMs.value * pxPerMs
  const rxEnd   = rangeEndMs.value   * pxPerMs

  if (Math.abs(x - rxStart) <= 10) {
    drag.value = { type: 'rangeStart', startX: x, origMs: rangeStartMs.value }
    return
  }
  if (Math.abs(x - rxEnd) <= 10) {
    drag.value = { type: 'rangeEnd', startX: x, origMs: rangeEndMs.value }
    return
  }

  const noteIdx = getNoteAtPos(x, y)
  if (noteIdx < 0) {
    if (event.button === 2) {
      addNoteAtPos(x, y)
      event.preventDefault()
      return
    }
    // Empty space: a box selects the notes it touches (Shift: added to the selection); a plain click deselects
    if (event.button === 0) drag.value = { type: 'box', startX: x, startY: y, x, y, add: event.shiftKey, base: event.shiftKey ? [...selected.value] : [] }
    return
  }

  if (event.button === 2) {
    // right-click on a selected note keeps the selection (Delete: all of them)
    if (!selected.value.has(noteIdx)) selectNote(noteIdx)
    ctxMenu.value = { x: event.clientX, y: event.clientY, noteIdx }
    event.preventDefault()
    return
  }

  if (event.shiftKey) {
    // Shift+click: in / out of the selection
    if (selected.value.has(noteIdx)) {
      const rest = [...selected.value].filter(i => i !== noteIdx)
      setSelection(rest)
      if (selectedNoteIdx.value === noteIdx) focusNote(rest.length ? rest[rest.length - 1] : null)
      nextTick(() => drawReviewPianoRoll())
      return
    }
    selectNote(noteIdx, { add: true })
  } else if (selected.value.has(noteIdx) && selected.value.size > 1) {
    focusNote(noteIdx)                 // a note of the selection: the selection is dragged
  } else {
    selectNote(noteIdx)
  }

  // the selection moves together, from the notes as they are now
  drag.value = { type: 'notes', startX: x, startY: y, orig: frozenNotes.value, idx: [...selected.value] }
}

function onCanvasMouseMove(event) {
  if (!drag.value || phase.value !== 'review') return
  const canvas = canvasRef.value
  const { x, y } = getMousePos(canvas, event)
  const pxPerMs = reviewPxPerMs.value
  const noteH = NOTE_H

  if (drag.value.type === 'rangeStart') {
    const dxMs = (x - drag.value.startX) / pxPerMs
    rangeStartMs.value = Math.max(0, Math.min(rangeEndMs.value - sixteenthMs.value, drag.value.origMs + dxMs))
  } else if (drag.value.type === 'rangeEnd') {
    const dxMs = (x - drag.value.startX) / pxPerMs
    rangeEndMs.value = Math.max(
      rangeStartMs.value + sixteenthMs.value,
      Math.min(maxRangeMs.value, drag.value.origMs + dxMs)
    )
  } else if (drag.value.type === 'notes') {
    // the time step on the 1/16 grid (Alt: free), the group kept together at the edges
    const rawMs = (x - drag.value.startX) / pxPerMs
    const dMs = event.altKey ? rawMs : snapDelta(rawMs, sixteenthMs.value)
    const dPitch = -Math.round((y - drag.value.startY) / noteH)
    const m = clampMove(drag.value.orig, drag.value.idx, dMs, dPitch, t0.value)
    drag.value.moved = drag.value.moved || m.dMs !== 0 || m.dPitch !== 0
    frozenNotes.value = moveNotes(drag.value.orig, drag.value.idx, m.dMs, m.dPitch)
  } else if (drag.value.type === 'box') {
    drag.value.x = x; drag.value.y = y
    const tAt = (px) => t0.value + px / pxPerMs
    const pAt = (py) => pitchMax.value - Math.floor((py - RULER_H) / noteH)
    const hit = notesInBox(frozenNotes.value, { t0: tAt(drag.value.startX), t1: tAt(x), p0: pAt(drag.value.startY), p1: pAt(y) })
    setSelection([...drag.value.base, ...hit])
  }

  drawReviewPianoRoll()
}

function onCanvasMouseUp() {
  const d = drag.value
  drag.value = null
  if (d?.type === 'notes' && selectedNoteIdx.value !== null) {
    const note = frozenNotes.value[selectedNoteIdx.value]
    if (note && inlineEdit.value && note.pitch !== inlineEdit.value.pitch) {
      inlineEditPaused = true
      inlineEdit.value = { ...inlineEdit.value, pitch: note.pitch }
      nextTick(() => { inlineEditPaused = false })
    }
  } else if (d?.type === 'box') {
    const small = Math.abs(d.x - d.startX) < 4 && Math.abs(d.y - d.startY) < 4
    if (small && !d.add) { deselectNote(); return }      // a click on empty space: nothing selected
    const sel = [...selected.value]
    focusNote(sel.includes(selectedNoteIdx.value) ? selectedNoteIdx.value : (sel.length ? sel[sel.length - 1] : null))
    nextTick(() => drawReviewPianoRoll())
  }
}

// ── Keys (the piano roll focused: a click on it) ─────────────────
// Delete / Backspace: the selection · ↑↓ a semitone (Shift: an octave) · ←→ a 1/16 · Ctrl+A all · Esc none
function onRollKeydown(event) {
  if (phase.value !== 'review') return
  const sel = [...selected.value]
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault()
    setSelection(frozenNotes.value.map((_, i) => i))
    if (selectedNoteIdx.value === null && frozenNotes.value.length) focusNote(0)
    nextTick(() => drawReviewPianoRoll())
    return
  }
  if (!sel.length) return
  if (event.key === 'Escape') { event.preventDefault(); deselectNote(); return }
  if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); deleteSelected(); return }
  const step = { ArrowUp: [0, event.shiftKey ? 12 : 1], ArrowDown: [0, event.shiftKey ? -12 : -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key]
  if (!step) return
  event.preventDefault()
  const m = clampMove(frozenNotes.value, sel, step[0] * sixteenthMs.value, step[1], t0.value)
  frozenNotes.value = moveNotes(frozenNotes.value, sel, m.dMs, m.dPitch)
  const cur = selectedNoteIdx.value !== null ? frozenNotes.value[selectedNoteIdx.value] : null
  if (cur && inlineEdit.value) { inlineEditPaused = true; inlineEdit.value = { ...inlineEdit.value, pitch: cur.pitch }; nextTick(() => { inlineEditPaused = false }) }
  nextTick(() => drawReviewPianoRoll())
}

function onCanvasContextMenu(event) {
  event.preventDefault()
}

// ── Actions ───────────────────────────────────────────────────────

function toggleCapture() {
  if (phase.value === 'capturing') {
    // STOP → freeze the independently captured notes
    const wasTheme = themeRec.value
    themeArmed.value = false
    themeRec.value = false
    if (wasTheme && transportManager.isRunning.value) stopAll()
    stopCaptureListener()
    emit('update:captureEnabled', false)
    frozenNotes.value = localNotes
      .map(n => ({ ...n, duration: n.duration || 100 }))
      .sort((a, b) => a.startTime - b.startTime)
    if (frozenNotes.value.length > 0) {
      const abs0 = Math.min(...frozenNotes.value.map(n => n.startTime))
      const absEnd = Math.max(...frozenNotes.value.map(n => n.startTime + Math.max(n.duration, 50)))
      rangeStartMs.value = 0
      rangeEndMs.value = absEnd - abs0 + tailMs.value
    }
    cancelAnimationFrame(animFrameId)
    phase.value = 'review'
    nextTick(() => drawReviewPianoRoll())
  } else {
    // START
    frozenNotes.value = []
    ctxMenu.value = null
    selectedNoteIdx.value = null
    setSelection([])
    inlineEdit.value = null
    drag.value = null
    startCaptureListener()
    emit('update:captureEnabled', true)
    phase.value = 'capturing'
    animFrameId = requestAnimationFrame(drawLivePianoRoll)
  }
}

/** Arm a theme: capture starts, the transport waits for the first note. */
function armTheme() {
  if (phase.value === 'capturing') return
  themeMsg.value = ''
  themeArmed.value = true
  toggleCapture()
}
// The transport's Stop (toolbar, Rig, MIDI) ends the theme too
watch(() => transportManager.isRunning.value, running => {
  if (!running && themeRec.value && phase.value === 'capturing') toggleCapture()
})

function themeSource() {
  const notes = croppedNotes.value
  const t = t0.value + rangeStartMs.value
  return { notes, t, bars: themeBars(notes, t, props.bpm) }
}
const themeParts = computed(() => {
  const { notes } = themeSource()
  const { chord, melody } = splitTheme(notes, { split: themeSplit.value })
  return { chord, melody }
})
function themeToChordProg() {
  const { t, bars } = themeSource()
  const chords = extractChords(themeParts.value.chord, { t0: t, bpm: props.bpm, bars })
  if (!chords.some(c => c.name)) { themeMsg.value = 'No chords found (3+ notes together, or below the split)'; return }
  const r = applyThemeChords(chords)
  themeMsg.value = `Chord Prog: ${r.steps} steps — ${chords.slice(0, 16).map(c => c.name || '–').join(' ')}`
    + (r.dropped ? ` (${r.dropped} more dropped: 16 max)` : '')
}
function themeToSequencer() {
  const { t, bars } = themeSource()
  if (!themeParts.value.melody.length) { themeMsg.value = 'No melody found (single notes, or from the split up)'; return }
  const isNew = themeMelodyTarget.value === 'new'
  const lane = themeMelodyLane.value
  // up to 4 bars (64 steps, the Sequencer's most) in one bank; longer: more banks, chained
  const mel = extractMelody(themeParts.value.melody, { t0: t, bpm: props.bpm, bars, barsPerBank: 4 })
  const r = applyThemeMelody(mel, themeMelodyTarget.value, lane)
  const droppedBars = mel.slice(r.banks.length).reduce((a, b) => a + b.length / 16, 0)
  const laneName = `Seq ${SEQ_LANE_CFG[lane].label}`
  const names = 'ABCDEFGH'
  if (!r.banks.length) { themeMsg.value = isNew ? `${laneName}: no empty bank (A–H) — nothing written. Clear one, or write over the active bank.` : `${laneName}: nothing written`; return }
  themeMsg.value = `${laneName}: ${isNew ? 'new ' : ''}bank${r.banks.length > 1 ? 's' : ''} ${r.banks.map((i, k) => `${names[i]} (${mel[k].length} steps)`).join(' ')}`
    + (isNew ? ' (now active)' : '') + (r.banks.length > 1 ? ' (chain set)' : '')
    + (droppedBars ? ` — ${droppedBars} bar${droppedBars > 1 ? 's' : ''} dropped (${isNew ? 'no more empty banks' : 'up to bank H'})` : '')
}

/** A clip open: its length from IN to OUT (whole bars, at least 1) — the notes from IN to OUT kept,
 *  IN becomes its 1; the rest dropped. E.g. IN 1.1.0, OUT 3.1.0: 2 bars. */
function applyClipLength() {
  const e = clipEdit.value
  if (!e) return
  commitRangeStart(); commitRangeEnd()
  const six = e.sixteenthMs
  const inMs = Math.round(rangeStartMs.value / six) * six
  const bars = Math.max(1, Math.round((rangeEndMs.value - inMs) / six / 16))
  const lenMs = bars * 16 * six
  const rs = e.originMs + inMs
  frozenNotes.value = frozenNotes.value
    .filter(n => n.startTime >= rs - six / 2 && n.startTime < rs + lenMs - six / 2)
    .map(n => ({ ...n, startTime: Math.max(e.originMs, n.startTime - inMs), duration: Math.min(n.duration, lenMs - Math.max(0, n.startTime - rs)) }))
  captureStore.clipEdit = { ...e, steps: bars * 16 }
  rangeStartMs.value = 0
  rangeEndMs.value = lenMs
  deselectNote()
  clipMsg.value = ''
  nextTick(() => drawReviewPianoRoll())
}

function cropToRange() {
  const abs0 = t0.value
  const rs = abs0 + rangeStartMs.value
  const re = abs0 + rangeEndMs.value
  frozenNotes.value = frozenNotes.value.filter(n => n.startTime >= rs && n.startTime < re)
  selectedNoteIdx.value = null; setSelection([]); inlineEdit.value = null   // the indices changed
  if (frozenNotes.value.length > 0) {
    rangeStartMs.value = 0
    const newAbs0 = Math.min(...frozenNotes.value.map(n => n.startTime))
    const newAbsEnd = Math.max(...frozenNotes.value.map(n => n.startTime + Math.max(n.duration, 50)))
    rangeEndMs.value = newAbsEnd - newAbs0
  }
  nextTick(() => drawReviewPianoRoll())
}

function quantizeNotes() {
  if (!frozenNotes.value.length) return
  frozenNotes.value = quantizeEditNotes(frozenNotes.value, sixteenthMs.value * quantizeGrid.value, t0.value, !!clipEdit.value)
  const sel = selectedNoteIdx.value !== null ? frozenNotes.value[selectedNoteIdx.value] : null
  if (sel) { inlineEditPaused = true; inlineEdit.value = { pitch: sel.pitch, velocity: sel.velocity, duration: sel.duration || 100 }; nextTick(() => { inlineEditPaused = false }) }
  nextTick(() => drawReviewPianoRoll())
}

/** The note in the editor below, without changing the selection (null: none). */
function focusNote(idx) {
  selectedNoteIdx.value = idx
  const note = idx === null ? null : frozenNotes.value[idx]
  inlineEditPaused = true
  inlineEdit.value = note ? { pitch: note.pitch, velocity: note.velocity, duration: note.duration || 100 } : null
  nextTick(() => { inlineEditPaused = false })
}

function selectNote(idx, { add = false } = {}) {
  setSelection(add ? [...selected.value, idx] : [idx])
  selectedNoteIdx.value = idx
  const note = frozenNotes.value[idx]
  if (note) {
    inlineEditPaused = true
    inlineEdit.value = { pitch: note.pitch, velocity: note.velocity, duration: note.duration || 100 }
    nextTick(() => { inlineEditPaused = false })

    // Preview: send note-on immediately, note-off after capped duration
    if (previewTimeout) { clearTimeout(previewTimeout); previewTimeout = null }
    const ch = playbackChannel.value
    sendNoteOn(note.pitch, note.velocity, ch)
    previewTimeout = setTimeout(() => {
      sendNoteOff(note.pitch, ch)
      previewTimeout = null
    }, Math.min(note.duration || 200, 500))
  }
  ctxMenu.value = null
  nextTick(() => drawReviewPianoRoll())
}

function deselectNote() {
  if (previewTimeout) { clearTimeout(previewTimeout); previewTimeout = null }
  selectedNoteIdx.value = null
  setSelection([])
  inlineEdit.value = null
  nextTick(() => drawReviewPianoRoll())
}

/** The selected notes deleted. */
function deleteSelected() {
  frozenNotes.value = removeNotes(frozenNotes.value, selected.value)
  ctxMenu.value = null
  selectedNoteIdx.value = null
  setSelection([])
  inlineEdit.value = null
  nextTick(() => drawReviewPianoRoll())
}

function deleteNote(idx) {
  if (selected.value.has(idx) && selected.value.size > 1) { deleteSelected(); return }
  setSelection([])
  const notes = [...frozenNotes.value]
  notes.splice(idx, 1)
  frozenNotes.value = notes
  ctxMenu.value = null
  if (selectedNoteIdx.value === idx) {
    selectedNoteIdx.value = null
    inlineEdit.value = null
  } else if (selectedNoteIdx.value !== null && selectedNoteIdx.value > idx) {
    selectedNoteIdx.value = selectedNoteIdx.value - 1
  }
  if (selectedNoteIdx.value !== null) setSelection([selectedNoteIdx.value])
  nextTick(() => drawReviewPianoRoll())
}

function sendToSequencer() {
  const notes = croppedNotes.value
  if (!notes.length) return

  const abs0 = t0.value
  const rs = abs0 + rangeStartMs.value
  const re = abs0 + rangeEndMs.value
  const duration = re - rs
  const sixteenth = sixteenthMs.value

  const rawSteps = duration / sixteenth
  const numSteps = Math.min(64, Math.max(16, Math.ceil(rawSteps / 16) * 16))
  const stepMs = duration / numSteps

  const steps = Array.from({ length: numSteps }, (_, i) => {
    const stepStart = rs + i * stepMs
    const stepEnd = stepStart + stepMs
    const stepNotes = notes.filter(n => n.startTime >= stepStart && n.startTime < stepEnd)

    if (!stepNotes.length) {
      return { active: false, notes: [60], velocity: 100, gate: 50, tieSteps: 0, param1Value: 64, param2Value: 64, edited: false }
    }

    const pitches = [...new Set(stepNotes.map(n => n.pitch))]
    const avgVel = Math.round(stepNotes.reduce((s, n) => s + n.velocity, 0) / stepNotes.length)
    const avgDur = stepNotes.reduce((s, n) => s + (n.duration || 100), 0) / stepNotes.length
    const gate = Math.min(100, Math.max(5, Math.round((avgDur / stepMs) * 100)))

    return {
      active: true,
      notes: pitches,
      velocity: avgVel,
      gate,
      tieSteps: 0,
      param1Value: 64,
      param2Value: 64,
      edited: true,
      explicitNotes: true,
    }
  })

  emit('sendToSequencer', {
    numSteps,
    steps,
    param1CC: 74,
    param2CC: 71,
    param1Variation: 0,
    param2Variation: 0,
    transpose: 0,
    selectedOctave: 4,
    octaveRange: 0,
  })
}

function exportMidi() {
  // a capture clip open: that clip as it would be saved (from its 1, as long as its loop, on its 1/16)
  const e = clipEdit.value
  if (e && !e.looper) {
    const clip = editNotesToClip(frozenNotes.value, e.sixteenthMs, e.originMs, e.steps)
    const bytes = clip && clipsToMidi([clip], 15000 / e.sixteenthMs, e.slot)
    if (bytes) downloadBlob(bytes, `SYCORE_Capture_C${e.slot + 1}.mid`)
    return
  }
  const notes = croppedNotes.value
  if (!notes.length) return
  const minTime = Math.min(...notes.map(n => n.startTime))
  const normalized = notes.map(n => ({ ...n, startTime: n.startTime - minTime }))
  const midiData = buildMidiFile(normalized, props.bpm)
  const blob = new Blob([midiData], { type: 'audio/midi' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `S1CORE_Capture_${new Date().toISOString().slice(0, 10)}.mid`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function handleMidiImport(e) {
  const file = e.target?.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    const buf = new Uint8Array(reader.result)
    const result = parseMidiFile(buf)
    _lastMidiImport = { result, bpm: result.bpm, msPerTick: (60000 / result.bpm) / result.ticksPerBeat }
    midiImportTracks.value = result.tracks
    e.target.value = ''
  }
  reader.readAsArrayBuffer(file)
}

let _lastMidiImport = null
const midiImportTracks = ref(null)
const selectedMidiTrack = ref(0)

function applyMidiImportTrack() {
  if (!_lastMidiImport) return
  const { result, msPerTick } = _lastMidiImport
  const track = result.tracks[selectedMidiTrack.value]
  if (!track || !track.notes.length) { midiImportTracks.value = null; _lastMidiImport = null; return }
  const importedNotes = track.notes.map(n => ({
    pitch: n.noteNumber,
    velocity: n.velocity,
    duration: n.duration * msPerTick,
    startTime: n.startTick * msPerTick,
    channel: 0,
  }))
  importedNotes.sort((a, b) => a.startTime - b.startTime)
  const abs0 = importedNotes[0].startTime
  const absEnd = importedNotes[importedNotes.length - 1].startTime + importedNotes[importedNotes.length - 1].duration
  captureStore.frozenNotes = importedNotes
  captureStore.rangeStartMs = abs0
  captureStore.rangeEndMs = absEnd
  captureStore.phase = 'review'
  midiImportTracks.value = null
  _lastMidiImport = null
  nextTick(() => drawReviewPianoRoll())
}

function doReset() {
  stopPlayback()
  stopTimelineLoop()
  stopCaptureListener()
  if (props.captureEnabled) emit('update:captureEnabled', false)
  cancelAnimationFrame(animFrameId)
  captureStore.clear()
  ctxMenu.value = null
  selectedNoteIdx.value = null
  setSelection([])
  inlineEdit.value = null
  drag.value = null
  zoomX.value = 1
  emit('reset')
}

function onScrollWrap() {
  if (phase.value === 'review') {
    const pxPerBeat = reviewPxPerMs.value * sixteenthMs.value * 4
    drawFixedRuler(pxPerBeat)
    drawNoteLabels(pitchMin.value, pitchMax.value)
  }
}

// ── Lifecycle ─────────────────────────────────────────────────────

watch(reviewCanvasWidth, () => {
  if (phase.value === 'review') nextTick(() => drawReviewPianoRoll())
})

watch(zoomX, () => {
  if (phase.value === 'review') nextTick(() => drawReviewPianoRoll())
})

watch(() => props.isOpen, (open) => {
  if (!open) {
    cancelAnimationFrame(animFrameId)
    ctxMenu.value = null
  } else {
    bringToFront()
    if (phase.value === 'capturing') {
      cancelAnimationFrame(animFrameId)
      animFrameId = requestAnimationFrame(drawLivePianoRoll)
    } else if (phase.value === 'review') {
      nextTick(() => drawReviewPianoRoll())
    }
  }
})

onMounted(() => {
  // Restore the last capture when the panel is reopened (canvas is a fresh DOM element)
  if (phase.value === 'review' && frozenNotes.value.length) {
    nextTick(() => drawReviewPianoRoll())
  }
})

onUnmounted(() => {
  cancelAnimationFrame(animFrameId)
  if (playbackRaf) cancelAnimationFrame(playbackRaf)
  if (previewTimeout) clearTimeout(previewTimeout)
  stopPlayback()
  stopTimelineLoop()
  stopCaptureListener()
  themeArmed.value = false
  themeRec.value = false
})
</script>

<template>
  <div v-if="isOpen" @click.self="ctxMenu = null">
      <div class="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden flex flex-col shadow-[0_0_10px_rgba(0,255,204,0.15)]" :style="panelStyle" v-show="!isMinimized" @mousedown.capture="bringToFront">

        <!-- Header -->
        <div class="px-5 py-3 border-b border-neutral-900 flex justify-between items-center bg-gradient-to-r from-cyan-950/40 to-transparent flex-shrink-0 cursor-grab active:cursor-grabbing select-none" @mousedown="onDragStart">
          <div class="flex items-center gap-3">
            <Music class="w-5 h-5 text-neutral-500" />
            <h2 class="text-sm font-black uppercase tracking-widest text-white">MIDI Capture</h2>
            <span
              class="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-widest"
              :class="phase === 'capturing' ? 'bg-red-500/20 text-red-400 animate-pulse' : phase === 'review' ? 'bg-neutral-700 text-neutral-300' : 'bg-neutral-800 text-neutral-500'"
            >
              {{ phase === 'capturing' ? 'REC' : phase === 'review' ? `${frozenNotes.length} notes` : 'IDLE' }}
            </span>
          </div>
          <div class="flex items-center gap-1">
            <MacOsButtons @close="emit('close')" @minimize="toggleMinimize" @maximize="maximize" />
          </div>
        </div>

        <!-- A Rig capture clip open (Rig › Captures: right-click a pad) -->
        <div v-if="clipEdit" class="px-5 py-2 border-b border-amber-500/30 bg-amber-950/30 flex items-center gap-3 flex-shrink-0">
          <span class="text-[10px] font-black uppercase tracking-widest text-amber-300">{{ clipName }}</span>
          <span class="text-[10px] font-mono text-amber-100/70 truncate min-w-0">{{ clipEdit.steps / 16 }} bar{{ clipEdit.steps > 16 ? 's' : '' }} from its 1 · notes as played: quantize (starts and ends), drag (Shift+click / a box: several), Ctrl+click adds, right-click: menu</span>
          <div class="flex-1" />
          <!-- Harmony: the Sequencer lanes this clip drives while it plays (in place of the Chord Prog) -->
          <div v-if="!clipEdit.looper" class="flex items-center gap-1 shrink-0" title="Harmony: while it plays, the lanes picked follow this clip's notes (the lowest the root, three or more the chord) instead of the Chord Prog; the clip plays as recorded">
            <span class="text-[10px] font-mono text-amber-100/70">Harmony</span>
            <button v-for="l in HARMONY_LANES" :key="l" @click="captureStore.clipEdit = { ...clipEdit, harmony: toggleHarmonyLane(clipEdit.harmony ?? [], l) }"
              class="px-1.5 py-1 rounded text-[10px] font-bold uppercase border"
              :class="clipEdit.harmony?.includes(l) ? 'bg-amber-500 text-black border-amber-300' : 'bg-neutral-900 text-neutral-500 border-neutral-700'">{{ HARMONY_LANE_LABEL[l] }}</button>
          </div>
          <button v-if="!clipEdit.looper && !clipEdit.harmony?.length" @click="captureStore.clipEdit = { ...clipEdit, follow: !clipEdit.follow }"
            class="px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border shrink-0"
            :class="clipEdit.follow ? 'bg-amber-500/20 text-amber-200 border-amber-500/60' : 'bg-neutral-900 text-neutral-500 border-neutral-700'"
            title="Follow: while it plays the clip moves onto the chord — the Chord Prog's, or one played into Live Perf's IN (not while recording) — by scale degree in its key, fitted to the chord. Off: always as recorded (e.g. drums)">Follow {{ clipEdit.follow ? 'on' : 'off' }}</button>
          <label v-if="!clipEdit.looper && clipEdit.follow && !clipEdit.harmony?.length" class="flex items-center gap-1 text-[10px] font-mono text-amber-100/70 shrink-0" title="The key it was played in: Follow moves it from here">
            Key
            <select :value="clipEdit.key?.root ?? 0" @change="setClipKey({ root: Number($event.target.value) })" class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 text-amber-100">
              <option v-for="(n, i) in CLIP_KEY_NAMES" :key="n" :value="i">{{ n }}</option>
            </select>
            <select :value="clipEdit.key?.scale ?? 'Major'" @change="setClipKey({ scale: $event.target.value })" class="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 text-amber-100">
              <option v-for="sc in CLIP_SCALES" :key="sc" :value="sc">{{ sc }}</option>
            </select>
          </label>
          <button @click="saveClip"
            class="px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest bg-amber-500 text-black hover:bg-amber-400 shrink-0"
            :title="clipEdit.looper ? `Write these notes to the Looper's part ${clipTarget} (as placed here; its Q quantizes on playback)` : `Write these notes to the pad ${clipTarget} (on the 1/16 it plays on; the clip before goes to Session takes › Capt)`">Save to {{ clipTarget }}</button>
          <button @click="cancelClip"
            class="px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 shrink-0"
            title="Leave the clip as it is">Cancel</button>
        </div>
        <div v-else-if="clipMsg" class="px-5 py-1.5 border-b border-neutral-900 bg-amber-950/10 text-[10px] font-mono text-amber-200/80 flex-shrink-0">{{ clipMsg }}</div>

        <!-- Capture controls bar -->
        <div class="px-5 py-2.5 border-b border-neutral-900 flex items-center gap-3 flex-shrink-0 bg-neutral-900/40">
          <!-- Input device selector -->
          <select
            v-model="selectedInputId"
            :disabled="phase === 'capturing'"
            class="bg-black border border-neutral-800 text-neutral-400 text-[10px] font-mono rounded px-2 py-1 outline-none focus:border-synth-neon/50 shrink-0 max-w-[160px] disabled:opacity-50"
            title="MIDI input to capture from"
          >
            <option value="all">All inputs</option>
            <option v-for="i in midiInputs" :key="i.id" :value="i.id">{{ i.name }}</option>
          </select>

          <!-- START / STOP capture -->
          <button
            @click="toggleCapture"
            :disabled="!!clipEdit"
            :title="clipEdit ? 'A capture clip is open: Save or Cancel it first' : ''"
            class="flex items-center gap-2 px-4 py-1.5 rounded-lg font-bold text-xs uppercase tracking-widest transition-all shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            :class="phase === 'capturing'
              ? 'bg-red-500 text-white hover:bg-red-400 shadow-lg shadow-red-500/30'
              : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700 hover:text-white'"
          >
            <Square v-if="phase === 'capturing'" class="w-3 h-3" />
            <Play v-else class="w-3 h-3" />
            {{ phase === 'capturing' ? 'Stop' : 'Capture' }}
          </button>
          <!-- Theme: the first note starts the transport -->
          <button
            v-if="phase !== 'capturing' && !clipEdit"
            @click="armTheme"
            class="flex items-center gap-2 px-3 py-1.5 rounded-lg font-bold text-xs uppercase tracking-widest transition-all shrink-0 bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25"
            title="Theme: armed, the first note you play starts the transport (Play All: groove / Drum Machine) on its bar's 1 and the recording; Stop (here or the transport's) ends it. Then extract the chords and the melody."
          >Tema</button>
          <span v-else-if="themeArmed || themeRec" class="shrink-0 text-[10px] font-black uppercase tracking-widest"
            :class="themeArmed ? 'text-amber-300 animate-pulse' : 'text-amber-400'">
            {{ themeArmed ? 'Tema: play to start' : 'Tema: rec' }}
          </span>

          <!-- 4-bar timeline -->
          <div class="flex-1 flex flex-col justify-center min-w-0">
            <div class="flex justify-between px-0.5 mb-0.5">
              <span v-for="m in timelineMeasures" :key="m" class="text-[7px] font-black text-neutral-600 uppercase">{{ m }}</span>
            </div>
            <div class="flex gap-1 w-full">
              <div
                v-for="idx in timelineMeasures" :key="idx"
                class="h-2.5 flex-1 bg-black/60 rounded border border-neutral-900/80 p-px relative overflow-hidden flex items-center"
              >
                <div
                  class="h-full bg-gradient-to-r from-violet-600 via-cyan-500 to-emerald-400 rounded-sm transition-all duration-75 ease-linear"
                  :style="{ width: getBarProgress(idx - 1) + '%' }"
                />
                <div
                  v-if="isBarActive(idx - 1)"
                  class="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_5px_white] z-10"
                  :style="{ left: `calc(${getBarProgress(idx - 1)}% - 0.25px)` }"
                />
              </div>
            </div>
          </div>

          <!-- Bars selector -->
          <div class="flex items-center gap-1 shrink-0">
            <span class="text-[8px] font-black uppercase text-neutral-600 tracking-wider">Bars</span>
            <div class="flex p-0.5 bg-neutral-900 border border-neutral-800 rounded-lg h-6">
              <button
                v-for="m in [1, 2, 4, 8]" :key="m"
                @click="timelineMeasures = m"
                :class="['px-1.5 text-[8px] font-mono font-bold rounded transition-all', timelineMeasures === m ? 'bg-synth-neon/20 text-synth-neon' : 'text-neutral-500 hover:text-white']"
              >{{ m }}</button>
            </div>
          </div>

          <button v-if="!clipEdit" @click="doReset" class="p-1.5 text-neutral-600 hover:text-neutral-300 transition-colors shrink-0" title="Reset">
            <RotateCcw class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Channel / info row (review only) — output routing is handled by
             MIDI FLOW: cable "Piano Roll" to a device there, or leave it
             unwired to broadcast to every enabled output. -->
        <!-- Theme: chords → Chord Prog, melody → Sequencer (from the range IN, its bar 1) -->
        <div v-if="phase === 'review' && croppedNotes.length" class="px-5 py-2 border-b border-neutral-900 bg-amber-950/10 flex items-center gap-3 flex-shrink-0 flex-wrap">
          <span class="text-[9px] font-black uppercase tracking-widest text-amber-400">Tema →</span>
          <label class="flex items-center gap-1.5 text-[9px] font-black uppercase text-neutral-500 tracking-wider"
            title="Auto: notes struck together (3 or more) are chords, the rest melody. A split note: below it chords, from it up melody (two hands).">
            Split
            <select v-model="themeSplit" class="bg-black border border-neutral-800 text-neutral-300 text-[10px] font-mono rounded px-1.5 py-0.5 outline-none">
              <option v-for="n in SPLIT_CHOICES" :key="String(n)" :value="n">{{ n === null ? 'Auto' : noteLabel(n) }}</option>
            </select>
          </label>
          <span class="text-[10px] font-mono text-neutral-500">{{ themeParts.chord.length }} chord notes · {{ themeParts.melody.length }} melody</span>
          <button @click="themeToChordProg" :disabled="!themeParts.chord.length"
            class="px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
            title="The chords into the Chord Prog's active slot: one per bar, two when it changes at half bar (a Session take: the slot can be restored)">Chords → Chord Prog</button>
          <select v-model="themeMelodyLane" class="bg-black border border-neutral-800 text-purple-300 text-[10px] font-mono rounded px-1.5 py-0.5 outline-none"
            title="The Sequencer lane the melody goes to: Main, Bass or Arp (each has its own banks A–H)">
            <option v-for="l in SEQ_LANES" :key="l" :value="l">Seq {{ SEQ_LANE_CFG[l].label }}</option>
          </select>
          <select v-model="themeMelodyTarget" class="bg-black border border-neutral-800 text-purple-300 text-[10px] font-mono rounded px-1.5 py-0.5 outline-none"
            title="Where the melody goes — Active bank: from the active bank on (it is replaced; a Session take restores it) · NEW SLOT: the empty banks (no active step), the first made active; nothing replaced">
            <option value="active">Active bank</option>
            <option value="new">NEW SLOT</option>
          </select>
          <button @click="themeToSequencer" :disabled="!themeParts.melody.length"
            class="px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
            title="The melody into the chosen Sequencer lane at 1/16: up to 4 bars (64 steps) in one bank, longer over more banks chained (Session takes: the banks can be restored)">Melody → Seq {{ SEQ_LANE_CFG[themeMelodyLane].label }}</button>
          <span v-if="themeMsg" class="text-[10px] font-mono text-amber-200/80 truncate min-w-0">{{ themeMsg }}</span>
        </div>

        <div v-if="phase === 'review'" class="px-5 py-2 border-b border-neutral-900 bg-neutral-900/20 flex items-center gap-3 flex-shrink-0">
          <Music class="w-3 h-3 text-neutral-500 shrink-0" />
          <!-- Channel -->
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="text-[9px] font-black uppercase text-neutral-500 tracking-wider">CH</span>
            <select
              v-model.number="playbackChannel"
              class="bg-black border border-neutral-800 text-neutral-300 text-[10px] font-mono rounded px-2 py-1 outline-none focus:border-synth-neon/50 w-14"
            >
              <option v-for="ch in 16" :key="ch" :value="ch">{{ ch }}</option>
            </select>
          </div>
          <!-- Info -->
          <span class="text-[9px] font-mono text-neutral-500 shrink-0">
            BPM {{ bpm }} · 1/16 = {{ Math.round(sixteenthMs) }}ms · {{ croppedNotes.length }} notes
          </span>
        </div>

        <!-- Piano Roll canvas -->
        <div
          class="flex-1 bg-black relative select-none flex flex-col overflow-hidden"
          :class="phase === 'review' ? 'cursor-crosshair' : ''"
          style="min-height:390px"
        >
          <!-- Idle placeholder -->
          <div v-if="phase === 'idle'" class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-neutral-700">
            <Play class="w-10 h-10 opacity-30" />
            <p class="text-xs font-mono uppercase tracking-widest">Press Capture to start recording MIDI notes</p>
          </div>

          <!-- Zoom controls -->
          <div v-if="phase !== 'idle'" class="absolute top-4 right-2 z-10 flex items-center gap-1 bg-black/70 border border-neutral-800 rounded px-1.5 py-0.5 pointer-events-auto">
            <span class="text-[7px] font-black uppercase text-neutral-600 tracking-wider">Zoom</span>
            <button @click="zoomX = Math.max(0.25, parseFloat((zoomX - 0.25).toFixed(2)))"
              class="w-4 h-4 flex items-center justify-center text-neutral-500 hover:text-white text-[10px] font-bold rounded hover:bg-neutral-800 transition-colors">−</button>
            <span class="text-[9px] font-mono text-neutral-400 w-7 text-center">{{ zoomX }}x</span>
            <button @click="zoomX = Math.min(8, parseFloat((zoomX + 0.25).toFixed(2)))"
              class="w-4 h-4 flex items-center justify-center text-neutral-500 hover:text-white text-[10px] font-bold rounded hover:bg-neutral-800 transition-colors">+</button>
          </div>

          <!-- Fixed ruler overlay (never scrolls) — starts after the 36px note-label column -->
          <canvas
            v-show="phase !== 'idle'"
            ref="rulerCanvasRef"
            height="16"
            class="absolute top-0 pointer-events-none z-10 block"
            style="left:36px; height:16px; width:calc(100% - 36px)"
          />

          <!-- Fixed note-name labels (scrolls vertically in sync, never horizontally) -->
          <canvas
            v-show="phase !== 'idle'"
            ref="noteLabelsRef"
            width="36"
            height="374"
            class="absolute left-0 pointer-events-none z-10 block"
            style="top:16px"
          />

          <!-- Scrollable piano roll — offset by 36px so the note-label column is a distinct layer -->
          <div
            ref="scrollWrapRef"
            class="flex-1 overflow-x-auto overflow-y-auto custom-scrollbar"
            style="margin-left:36px"
            tabindex="0"
            @scroll="onScrollWrap"
            @keydown="onRollKeydown"
          >
            <canvas
              v-show="phase !== 'idle'"
              ref="canvasRef"
              width="800"
              height="390"
              class="block"
              @mousedown="onCanvasMouseDown"
              @mousemove="onCanvasMouseMove"
              @mouseup="onCanvasMouseUp"
              @mouseleave="onCanvasMouseUp"
              @contextmenu="onCanvasContextMenu"
            />
          </div>

          <!-- Review mode hint overlay -->
          <div v-if="phase === 'review'" class="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
            <span class="text-[9px] font-mono text-neutral-600 uppercase tracking-widest">
              Ctrl+Click or Right-click to add · Click to select · Shift+click or drag a box: several · Drag to move (Alt: free) · Arrows move · Del deletes · Drag handles to set range
            </span>
          </div>
        </div>

        <!-- Inline Note Editor — shown when a note is selected in review mode -->
        <div
          v-if="phase === 'review' && selectedNoteIdx !== null && inlineEdit"
          class="px-5 py-2.5 border-t border-red-900/40 bg-red-950/10 flex-shrink-0"
        >
          <div class="flex gap-4 items-stretch">

            <!-- Left column: Pitch + Velocity sliders -->
            <div class="flex flex-col gap-2 flex-1 min-w-0">
              <div class="flex items-center gap-1.5 mb-0.5">
                <div class="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_6px_#ef4444] shrink-0" />
                <span class="text-[8px] font-black uppercase tracking-widest text-neutral-600">Note</span>
                <span v-if="selected.size > 1" class="text-[8px] font-mono text-red-300/80" title="Pitch moves all of them by the same step; Vel and Dur are set on each">· {{ selected.size }} selected — changes go to all</span>
              </div>

              <!-- Pitch -->
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-[9px] font-black uppercase tracking-widest text-red-400/70 shrink-0 w-7">Pitch</span>
                <span class="text-[10px] font-mono font-bold text-red-300 w-8 shrink-0">{{ noteName(inlineEdit.pitch) }}</span>
                <input type="range" min="0" max="127" v-model.number="inlineEdit.pitch"
                  class="flex-1 accent-red-500 min-w-0 h-1" />
              </div>

              <!-- Velocity -->
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-[9px] font-black uppercase tracking-widest text-neutral-500 shrink-0 w-7">Vel</span>
                <span class="text-[10px] font-mono font-bold w-8 shrink-0"
                  :style="{ color: `hsl(${inlineEdit.velocity * 2}, 80%, 65%)` }">{{ inlineEdit.velocity }}</span>
                <input type="range" min="1" max="127" v-model.number="inlineEdit.velocity"
                  class="vel-slider flex-1 min-w-0"
                  :style="velocitySliderStyle" />
              </div>
            </div>

            <!-- Divider -->
            <div class="w-px bg-neutral-800 self-stretch shrink-0" />

            <!-- Right column: Duration divisions -->
            <div class="flex flex-col gap-1.5 min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-[8px] font-black uppercase tracking-widest text-neutral-600 shrink-0">Dur</span>
                <div class="flex items-center gap-1 ml-auto">
                  <input type="number" min="10" max="60000" step="1"
                    v-model.number="inlineEdit.duration"
                    class="w-16 bg-neutral-900 border border-neutral-700 text-white text-[10px] font-mono px-2 py-0.5 rounded text-right focus:outline-none focus:border-synth-neon" />
                  <span class="text-[9px] text-neutral-600 font-mono">ms</span>
                </div>
              </div>

              <!-- Division grid -->
              <div class="overflow-x-auto custom-scrollbar pb-0.5">
                <div class="flex gap-1" style="min-width: max-content">
                  <div v-for="(row, ri) in durationDivisions" :key="ri" class="flex flex-col gap-0.5">
                    <button
                      v-for="(div, ci) in row" :key="div.label"
                      @click="inlineEdit.duration = div.ms"
                      :class="[
                        'w-10 py-0.5 rounded text-[8px] font-mono font-bold border transition-all',
                        isDivisionSelected(div.ms)
                          ? ci === 0 ? 'bg-synth-neon/20 border-synth-neon/60 text-synth-neon'
                            : ci === 1 ? 'bg-yellow-500/20 border-yellow-500/60 text-yellow-400'
                            : 'bg-purple-500/20 border-purple-500/60 text-purple-400'
                          : 'border-neutral-800 text-neutral-600 hover:border-neutral-600 hover:text-neutral-300 bg-transparent'
                      ]"
                    >{{ div.label }}</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Actions -->
            <div class="flex flex-col justify-start gap-1 shrink-0">
              <button @click="deleteNote(selectedNoteIdx)"
                class="p-1.5 text-red-600 hover:text-red-400 hover:bg-red-500/10 rounded transition-all" :title="selected.size > 1 ? `Delete the ${selected.size} notes selected` : 'Delete note'">
                <Trash2 class="w-3.5 h-3.5" />
              </button>
              <button @click="deselectNote"
                class="p-1.5 text-neutral-600 hover:text-neutral-400 rounded transition-all" title="Deselect">
                <X class="w-3 h-3" />
              </button>
            </div>

          </div>
        </div>

        <!-- Bottom action bar -->
        <div class="px-5 py-2.5 border-t border-neutral-900 bg-neutral-900/50 flex justify-between items-center gap-2 flex-shrink-0">
          <div class="flex items-center gap-3">
            <div class="text-[10px] font-mono text-neutral-500">
              <template v-if="phase === 'review'">{{ frozenNotes.length }} total / {{ croppedNotes.length }} in range</template>
              <template v-else-if="phase === 'capturing'">{{ noteCount }} captured</template>
            </div>
            <!-- Range + Crop (review only) -->
            <template v-if="phase === 'review'">
              <div class="w-px h-4 bg-neutral-700 shrink-0" />
              <div class="flex items-center gap-1">
                <span class="text-[9px] font-mono font-bold text-yellow-500/80">IN</span>
                <input type="text" v-model="rangeStartInput"
                  @change="commitRangeStart" @keydown.enter.prevent="$event.target.blur()"
                  placeholder="1.1.0" title="Bar.Beat.Sixteenth (e.g. 1.1.0)"
                  class="w-14 bg-neutral-900 border border-neutral-700 text-yellow-400 text-[10px] font-mono px-1.5 py-0.5 rounded text-center focus:outline-none focus:border-yellow-500/60" />
              </div>
              <div class="flex items-center gap-1">
                <span class="text-[9px] font-mono font-bold text-orange-500/80">OUT</span>
                <input type="text" v-model="rangeEndInput"
                  @change="commitRangeEnd" @keydown.enter.prevent="$event.target.blur()"
                  placeholder="5.1.0" title="Bar.Beat.Sixteenth (e.g. 5.1.0)"
                  class="w-14 bg-neutral-900 border border-neutral-700 text-orange-400 text-[10px] font-mono px-1.5 py-0.5 rounded text-center focus:outline-none focus:border-orange-500/60" />
              </div>
              <button v-if="clipEdit"
                @click="applyClipLength"
                class="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-amber-500/30 transition-all"
                :title="`The clip from IN to OUT (whole bars): IN becomes its 1, the notes outside dropped — e.g. IN 1.1.0, OUT 3.1.0 = 2 bars. Then Save to ${clipTarget}`"
              >Apply length</button>
              <button v-else
                @click="cropToRange"
                :disabled="croppedNotes.length === 0"
                class="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 text-neutral-400 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-neutral-700 hover:text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Scissors class="w-3 h-3" /> Crop
              </button>
            </template>
          </div>

          <div class="flex gap-2 text-[9px] flex-wrap justify-end relative">
            <!-- Loop toggle -->
            <button
              v-if="phase === 'review'"
              @click="isLooping = !isLooping"
              :disabled="croppedNotes.length === 0"
              :class="['p-2 text-sm rounded-lg border transition-all disabled:opacity-40 disabled:cursor-not-allowed',
                isLooping
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.3)]'
                  : 'bg-neutral-800 border-neutral-700 text-neutral-500 hover:text-neutral-300']"
              title="Loop playback"
            >
              <Repeat class="w-3.5 h-3.5" />
            </button>

            <!-- Play / Stop playback -->
            <button
              v-if="phase === 'review'"
              @click="togglePlayback"
              :disabled="croppedNotes.length === 0"
              class="px-3 py-1.5 rounded-lg font-bold text-[9px] uppercase tracking-widest flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              :class="isPlayingBack
                ? 'bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30'
                : 'bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white'"
            >
              <Square v-if="isPlayingBack" class="w-3 h-3 fill-current" />
              <Play v-else class="w-3 h-3" />
              {{ isPlayingBack ? 'Stop' : 'Play' }}
            </button>

            <!-- Quantize -->
            <button
              v-if="phase === 'review'"
              @click="quantizeNotes"
              :disabled="frozenNotes.length === 0"
              class="px-3 py-1.5 bg-neutral-800 text-[9px] text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 hover:text-white transition-all font-bold text-xs uppercase tracking-widest flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
              :title="`Snap the note-ons${clipEdit ? ' and ends' : ''} to the nearest ${QUANTIZE_GRIDS.find(g => g[0] === quantizeGrid)[1]}`"
            >
              <Magnet class="w-3 h-3" /> Q
            </button>
            <select v-if="phase === 'review'" v-model.number="quantizeGrid" title="Quantize grid"
              class="bg-black border border-neutral-800 text-neutral-300 text-[10px] font-mono rounded px-1.5 py-1 outline-none">
              <option v-for="g in QUANTIZE_GRIDS" :key="g[0]" :value="g[0]">{{ g[1] }}</option>
            </select>

            <!-- Send to Sequencer (the parked Step Sequencer only: off with it) -->
            <button
              v-if="STEP_SEQUENCER_ENABLED && phase === 'review'"
              @click="sendToSequencer"
              :disabled="croppedNotes.length === 0"
              class="px-3 py-1.5 bg-purple-600 text-[9px]text-white rounded-lg hover:bg-purple-500 transition-all font-bold text-xs uppercase tracking-widest flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <SendHorizonal class="w-3 h-3" /> Sequencer
            </button>

            <!-- Export MIDI -->
            <button
              v-if="phase === 'review'"
              @click="exportMidi"
              :disabled="croppedNotes.length === 0"
              class="px-3 py-1.5 bg-synth-neon text-[9px] text-black rounded-lg hover:bg-white transition-all font-bold text-xs uppercase tracking-widest flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download class="w-3 h-3" /> MIDI
            </button>

            <!-- Import MIDI -->
            <input
              ref="midiImportInputRef"
              type="file"
              accept=".mid,.midi"
              class="hidden"
              @change="handleMidiImport"
            />
            <button
              @click="midiImportInputRef?.click()"
              class="px-3 py-1.5 bg-emerald-700 text-[9px] text-white rounded-lg hover:bg-emerald-600 transition-all font-bold text-xs uppercase tracking-widest flex items-center gap-1.5"
              title="Import .mid file into piano roll"
            >
              <Music class="w-3 h-3" /> Import
            </button>

            <!-- Track selector -->
            <Transition name="sy-modal">
              <div
                v-if="midiImportTracks"
                class="absolute bottom-full right-0 mb-2 p-3 rounded-lg border border-emerald-600/40 bg-neutral-950 shadow-2xl z-[962] min-w-[260px]"
              >
                <div class="text-[10px] text-neutral-400 mb-2">Select track to import:</div>
                <div class="flex flex-wrap gap-1.5 mb-3">
                  <button
                    v-for="(track, idx) in midiImportTracks"
                    :key="idx"
                    @click="selectedMidiTrack = idx"
                    :class="[
                      'px-2 py-1 rounded text-[10px] font-mono transition-colors border',
                      selectedMidiTrack === idx
                        ? 'bg-emerald-700 border-emerald-500 text-white'
                        : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:border-emerald-600 hover:text-emerald-300'
                    ]"
                  >
                    {{ track.name || `Track ${idx + 1}` }}
                    <span class="text-neutral-500 ml-1">({{ track.notes.length }})</span>
                  </button>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    @click="applyMidiImportTrack"
                    class="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-widest transition-colors"
                  >
                    Load
                  </button>
                  <button
                    @click="midiImportTracks = null; _lastMidiImport = null"
                    class="px-3 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 text-[10px] font-mono transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </Transition>
          </div>
        </div>

      <!-- resize handles -->
      <div @mousedown.stop="e => onResizeStart(e, 'n')"  class="absolute top-0    left-3 right-3 h-1   cursor-n-resize  z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 's')"  class="absolute bottom-0 left-3 right-3 h-1   cursor-s-resize  z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 'e')"  class="absolute top-3 bottom-3 right-0  w-1   cursor-e-resize  z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 'w')"  class="absolute top-3 bottom-3 left-0   w-1   cursor-w-resize  z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 'ne')" class="absolute top-0    right-0  w-3 h-3 cursor-ne-resize z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 'nw')" class="absolute top-0    left-0   w-3 h-3 cursor-nw-resize z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 'sw')" class="absolute bottom-0 left-0   w-3 h-3 cursor-sw-resize z-50" />
      <div @mousedown.stop="e => onResizeStart(e, 'se')" class="absolute bottom-1 right-1  w-3 h-3 cursor-se-resize z-50 opacity-40 hover:opacity-80" style="background:radial-gradient(circle,#aaa 1px,transparent 1px) 0 0/3px 3px" />
      </div>
  </div>

  <!-- Context Menu (right-click → delete) -->
  <Teleport to="body">
    <div
      v-if="ctxMenu"
      class="fixed z-[200] bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl py-1 min-w-[120px]"
      :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }"
      @click.stop
    >
      <button
        @click="deleteNote(ctxMenu.noteIdx)"
        class="w-full text-left px-4 py-2 text-xs font-bold uppercase tracking-widest text-red-400 hover:text-red-300 hover:bg-neutral-800 transition-colors flex items-center gap-2"
      >
        <Trash2 class="w-3 h-3" /> Delete{{ selected.has(ctxMenu.noteIdx) && selected.size > 1 ? ` ${selected.size}` : '' }}
      </button>
    </div>
  </Teleport>

  <!-- Dismiss context menu on outside click -->
  <Teleport to="body">
    <div
      v-if="ctxMenu"
      class="fixed inset-0 z-[199]"
      @click="ctxMenu = null"
      @contextmenu.prevent="ctxMenu = null"
    />
  </Teleport>

</template>

<style scoped>
.vel-slider {
  -webkit-appearance: none;
  appearance: none;
  height: 4px;
  border-radius: 2px;
  outline: none;
  cursor: pointer;
}
.vel-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  cursor: pointer;
  box-shadow: 0 0 4px rgba(0,0,0,0.6);
}
.vel-slider::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  border: none;
  cursor: pointer;
  box-shadow: 0 0 4px rgba(0,0,0,0.6);
}
</style>
