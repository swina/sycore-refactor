import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { captureEngines, applyEngines, emptyEngines } from '@/lib/engine-snapshot'
import { captureInto, switchMaterial, dropMaterial, needsSwitch, songMaterial } from '@/lib/song-material'
import { newSong, parseLibrary, type SongLibrary } from '@/lib/songs'
import { useChordProgStore } from '@/stores/useChordProgStore'
import { useDrumMachineStore } from '@/stores/useDrumMachineStore'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'

const chordNumSteps = () => useChordProgStore().slots[2].numSteps
const setChord = (n: number) => { const cp = useChordProgStore(); cp.slots[2] = { ...cp.slots[2], numSteps: n } }
const bassSteps = () => useSeqLaneStore('bass').banks[1].numSteps
const setBass = (n: number) => { const st = useSeqLaneStore('bass'); st.banks[1] = { ...st.banks[1], numSteps: n } }

describe('engine snapshot', () => {
  beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })

  it('takes the three engines and puts them back', () => {
    setChord(4); setBass(32)
    const dm = useDrumMachineStore()
    dm.swing = 30
    const snap = captureEngines()
    setChord(12); setBass(16); dm.swing = 0
    applyEngines(snap)
    expect(chordNumSteps()).toBe(4)
    expect(bassSteps()).toBe(32)
    expect(dm.swing).toBe(30)
  })

  it('empty (a new session): no chords, no Drum steps (the sounds kept), new Sequencer banks; tempo, key, swing kept', () => {
    const cp = useChordProgStore()
    const dm = useDrumMachineStore()
    setChord(4); setBass(32)
    cp.slots[2].steps[0] = { ...cp.slots[2].steps[0], notes: [60, 64, 67], active: true } as any
    cp.chain[0] = 2
    const seq = Object.keys(dm.sequences)[0]
    const track = (dm.sequences as any)[seq][0]
    track.soundLabel = 'Kick 909'
    track.steps[0] = { ...track.steps[0], active: true }
    dm.swing = 30
    cp.selectedKey = 5
    applyEngines(emptyEngines(captureEngines()))
    expect(chordNumSteps()).toBe(8)
    expect(cp.slots[2].steps[0].notes ?? []).toEqual([])
    expect(cp.chain.every(c => c === -1)).toBe(true)
    expect(bassSteps()).not.toBe(32)
    const t = (dm.sequences as any)[seq][0]
    expect(t.soundLabel).toBe('Kick 909')
    expect(t.steps.some((st: any) => st.active)).toBe(false)
    expect(dm.swing).toBe(30)
    expect(cp.selectedKey).toBe(5)
  })
})

describe('song material (SG4)', () => {
  let lib: SongLibrary
  beforeEach(() => {
    setActivePinia(createPinia()); localStorage.clear()
    songMaterial.byKey = {}
    lib = parseLibrary(null)
  })

  it('a song with its own material swaps with the session, each keeps its changes', async () => {
    const a = lib.songs[0]
    const b = newSong('B'); lib.songs.push(b)
    setChord(4)
    await captureInto(lib, b) // B starts from the apps: 4
    expect(lib.loadedId).toBe(b.id)
    setChord(6)               // edited while B is in the apps
    expect(needsSwitch(lib, a)).toBe(true)
    await switchMaterial(lib, a) // A uses the session's slots: 4 (as captured)
    expect(chordNumSteps()).toBe(4)
    expect(lib.loadedId).toBeNull()
    await switchMaterial(lib, b) // B with its change
    expect(chordNumSteps()).toBe(6)
  })

  it('dropping the material of the song loaded brings the session back', async () => {
    const b = newSong('B'); lib.songs.push(b)
    setChord(4)
    await captureInto(lib, b)
    setChord(9)
    await dropMaterial(lib, b)
    expect(b.own).toBe(false)
    expect(lib.loadedId).toBeNull()
    expect(chordNumSteps()).toBe(4)
    expect(songMaterial.byKey[b.id]).toBeUndefined()
  })
})
