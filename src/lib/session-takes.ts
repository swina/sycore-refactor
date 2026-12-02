// Session takes (stores/useSessionTakesStore.ts): each app's slot as a snapshot, its restore, a
// one-line summary, and journaled() — the wrapper every Generate goes through (panel, Rig, MIDI).
//   drum  — target 'A'–'H': the 8 tracks' steps of that Drum sequence (sounds and mutes stay)
//   bass  — target 'A'–'H': the Drum Machine's bassline voices' steps of that sequence (DM Bass)
//   chord — target 0–7: the Chord Prog slot (steps, length, play mode, arp rate)
//   seq   — target 0–7: the Sequencer bank (steps, length, key, scale, style, generator settings)
//   seqbass / arp — target 0–7: the same, of the Sequencer's Bass / Arp lane (each journaled on its own)
//   capt  — target 0–7: the Rig's capture pad S1–S8 (a clip recorded with Capt; journaled by the engine)
import { useDrumMachineStore } from '@/stores/useDrumMachineStore'
import { useChordProgStore, DEFAULT_CHORD_STEP } from '@/stores/useChordProgStore'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'
import { laneEvent, type SeqLane } from '@/lib/seq-lanes'
import { useRigCaptures } from '@/core/engines/rig-captures'
import { clipSummary, CLIP_SLOTS } from '@/lib/rig-captures'
import { shallowRef } from 'vue'
import { useSessionTakesStore, type SessionTake, type TakeApp, type TakeTarget } from '@/stores/useSessionTakesStore'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

export const TAKE_APP_LABELS: Record<TakeApp, string> = { drum: 'Drum', bass: 'DM Bass', chord: 'Chord', seq: 'Seq', seqbass: 'Bass', arp: 'Arp', capt: 'Capt' }
/** The Sequencer lane of a take's app (null: not a Sequencer one). */
export const takeLane = (app: TakeApp): SeqLane | null => (app === 'seq' ? 'main' : app === 'seqbass' ? 'bass' : app === 'arp' ? 'arp' : null)
/** The take app of a Sequencer lane. */
export const laneTakeApp = (lane: SeqLane): TakeApp => (lane === 'bass' ? 'seqbass' : lane === 'arp' ? 'arp' : 'seq')
/** A Sequencer lane's banks label: Bank (Main), Bass, Arp. */
const bankWord = (app: TakeApp) => (app === 'seqbass' ? 'Bass' : app === 'arp' ? 'Arp' : 'Bank')
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

/** The slots a take of the app can be loaded into. */
export function takeTargets(app: TakeApp): { value: TakeTarget; label: string }[] {
  if (app === 'drum' || app === 'bass') return LETTERS.map(l => ({ value: l, label: `${TAKE_APP_LABELS[app]} ${l}` }))
  if (app === 'capt') return Array.from({ length: CLIP_SLOTS }, (_, i) => ({ value: i, label: `Pad S${i + 1}` }))
  const n = app === 'chord' ? useChordProgStore().slots.length : useSeqLaneStore(takeLane(app) ?? 'main').banks.length
  return Array.from({ length: n }, (_, i) => ({ value: i, label: `${app === 'chord' ? 'Slot' : bankWord(app)} ${i + 1}` }))
}

export function targetLabel(app: TakeApp, target: TakeTarget): string {
  if (app === 'drum' || app === 'bass') return `${TAKE_APP_LABELS[app]} ${target}`
  if (app === 'capt') return `Pad S${Number(target) + 1}`
  return `${app === 'chord' ? 'Slot' : bankWord(app)} ${Number(target) + 1}`
}

/** The slot's content now. */
export function snapshot(app: TakeApp, target: TakeTarget): unknown {
  if (app === 'capt') return clone(useRigCaptures().state.clips[Number(target)] ?? null)
  if (app === 'drum') return clone((useDrumMachineStore().sequences[target as string] ?? []).map((t: any) => t.steps))
  if (app === 'bass') return clone((useDrumMachineStore().basslineSequences[target as string] ?? []).map((t: any) => t.steps))
  if (app === 'chord') {
    const cp = useChordProgStore()
    const i = Number(target)
    // the active slot is the working copy (the slot saved in cp.slots may be behind it)
    const src = i === cp.activeSlotIndex
      ? { steps: cp.steps, numSteps: cp.numSteps, playMode: cp.playMode, arpRate: cp.arpRate }
      : cp.slots[i]
    return clone(src ?? null)
  }
  const bank = useSeqLaneStore(takeLane(app) ?? 'main').banks[Number(target)]
  return bank ? clone(bank) : null
}

/** Load a snapshot into a slot (its own or another of the same app). The slot's content before is
 *  kept as a take first, so a restore can be undone too (journal false: not — Preview / Revert).
 *  Heard at once while playing. */
export function applyTake(take: Pick<SessionTake, 'app' | 'data'>, target: TakeTarget, { journal = true } = {}): boolean {
  const { app } = take
  const data = clone(take.data) as any
  if (app === 'capt') {
    // the engine keeps the pad's clip before as a take itself; an empty pad (null) only on a Revert
    if (data === null || data === undefined) {
      if (journal || !(Number(target) >= 0 && Number(target) < CLIP_SLOTS)) return false
      useRigCaptures().setClip(Number(target), null, { journal: false })
      return true
    }
    if (!Array.isArray(data.notes) || !(Number(target) >= 0 && Number(target) < CLIP_SLOTS)) return false
    useRigCaptures().setClip(Number(target), data, { journal })
    return true
  }
  if (data === null || data === undefined) return false
  if (journal) useSessionTakesStore().before(app, target, snapshot(app, target))
  if (app === 'drum' || app === 'bass') {
    const dm = useDrumMachineStore()
    const tracks = (app === 'drum' ? dm.sequences : dm.basslineSequences)[target as string]
    if (!tracks || !Array.isArray(data)) return false
    tracks.forEach((t: any, i: number) => { if (Array.isArray(data[i])) t.steps = data[i] })
    return true
  }
  if (app === 'chord') {
    const cp = useChordProgStore()
    const i = Number(target)
    if (!cp.slots[i] || !Array.isArray(data.steps)) return false
    const steps = data.steps.slice(0, 16)
    while (steps.length < 16) steps.push({ ...DEFAULT_CHORD_STEP })
    const slot = { steps, numSteps: data.numSteps ?? 8, playMode: data.playMode ?? 'chord', arpRate: data.arpRate ?? '16n' }
    if (i === cp.activeSlotIndex) {
      cp.steps = slot.steps
      cp.numSteps = slot.numSteps
      cp.playMode = slot.playMode
      cp.arpRate = slot.arpRate
      cp.slotSave(i)
    } else {
      cp.slots[i] = slot
      cp.persistSlots()
    }
    return true
  }
  const lane = takeLane(app) ?? 'main'
  const seq = useSeqLaneStore(lane)
  const i = Number(target)
  if (!seq.banks[i]) return false
  seq.banks[i] = { ...seq.banks[i], ...data }
  seq.banks = [...seq.banks]
  // the Sequencer plays its working copy of the active bank: reload it
  if (i === seq.activeBankIndex) window.dispatchEvent(new CustomEvent(laneEvent(lane, 'banks-reloaded')))
  return true
}

// ── Preview (A/B in the slot): a take heard in its slot, then Revert (the slot as it was) or Keep ──
export interface TakePreview { takeId: string; app: TakeApp; target: TakeTarget; prev: unknown }
/** The take in preview (one at a time), with the slot's content before it. */
export const takePreview = shallowRef<TakePreview | null>(null)

/** The take into `target` without journaling it, the slot's content kept to go back to; a preview
 *  already on is reverted first. */
export function previewTake(take: Pick<SessionTake, 'id' | 'app' | 'data'>, target: TakeTarget): boolean {
  if (takePreview.value) revertPreview()
  const prev = snapshot(take.app, target)
  if (!applyTake(take, target, { journal: false })) return false
  takePreview.value = { takeId: take.id, app: take.app, target, prev }
  return true
}

/** The slot back as before the preview. */
export function revertPreview(): boolean {
  const p = takePreview.value
  if (!p) return false
  takePreview.value = null
  return applyTake({ app: p.app, data: p.prev }, p.target, { journal: false })
}

/** The take in preview stays in the slot; what was there is kept as a take (as a Load). */
export function keepPreview(): boolean {
  const p = takePreview.value
  if (!p) return false
  takePreview.value = null
  if (p.prev !== null && p.prev !== undefined) useSessionTakesStore().before(p.app, p.target, clone(p.prev))
  return true
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** One line about a take's content: Drum hits, the chords, the Sequencer's key / style. */
export function takeSummary(take: Pick<SessionTake, 'app' | 'data' | 'note'>): string {
  const d = take.data as any
  if (!d) return '—'
  if (take.app === 'capt') return clipSummary(d)
  if (take.app === 'drum' || take.app === 'bass') {
    const hits = (d as any[]).reduce((n, steps) => n + (Array.isArray(steps) ? steps.filter((s: any) => s?.active).length : 0), 0)
    if (take.app === 'bass') {
      const notes = new Set<number>()
      ;(d as any[]).forEach(steps => (steps ?? []).forEach((s: any) => { if (s?.active && Number.isFinite(s.note)) notes.add(((s.note % 12) + 12) % 12) }))
      return `${hits} notes${notes.size ? ` · ${[...notes].sort((a, b) => a - b).map(n => NOTE_NAMES[n]).join(' ')}` : ''}`
    }
    return `${take.note ? `${take.note} · ` : ''}${hits} hits`
  }
  if (take.app === 'chord') {
    const steps = (d.steps ?? []).slice(0, d.numSteps ?? 8)
    const names = steps.filter((s: any) => s?.active).map((s: any) => s.chordName)
    return names.length ? names.join(' ') : 'empty'
  }
  const active = (d.steps ?? []).filter((s: any) => s?.active).length
  return `${d.selectedKey ?? ''} ${d.selectedScale ?? ''} · ${d.selectedStyle ?? ''} · ${active}/${d.numSteps ?? d.steps?.length ?? 0} steps`
}

/** The style a take was made with, when its caller doesn't say: AI; the Sequencer bank's (style · key
 *  scale, in the bank itself); the Chord Prog's Generate style. Drum / Bass: set by their callers. */
export function takeStyleOf(app: TakeApp, data: unknown, source?: 'builtin' | 'ai'): string | undefined {
  if (source === 'ai') return 'AI'
  const d = data as any
  if (takeLane(app)) {
    const key = [d?.selectedKey, d?.selectedScale].filter(Boolean).join(' ')
    return [d?.selectedStyle, key].filter(Boolean).join(' · ') || undefined
  }
  if (app === 'chord') return useChordProgStore().genStyle || undefined
  return undefined
}

/**
 * Run a Generate journaled: the slot's content before it, then what it made. `fn` may be async (AI);
 * it returning false (failed) records nothing after. `snap` reads the slot when the app's own
 * snapshot would be behind (the Sequencer's working copy).
 */
export function journaled<R>(
  app: TakeApp, target: TakeTarget, fn: () => R,
  opts: { source?: 'builtin' | 'ai'; note?: string; snap?: () => unknown; style?: string | (() => string | undefined) } = {},
): R {
  const read = opts.snap ?? (() => snapshot(app, target))
  const takes = useSessionTakesStore()
  try { takes.before(app, target, read()) } catch {}
  const done = (ok: unknown) => {
    if (ok === false) return
    try {
      const data = read()
      const style = typeof opts.style === 'function' ? opts.style() : opts.style ?? takeStyleOf(app, data, opts.source)
      takes.after(app, target, data, opts.source ?? 'builtin', opts.note, style || undefined)
    } catch {}
  }
  const r = fn()
  if (r && typeof (r as any).then === 'function') (r as any).then(done, () => {})
  else done(r)
  return r
}
