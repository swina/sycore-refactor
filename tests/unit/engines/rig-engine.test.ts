import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// Tone.js without an AudioContext (the Drum Machine / Chord Prog engines the Rig drives import it).
vi.mock('tone', () => {
  const transport = {
    bpm: { value: 120 }, swing: 0, ticks: 0, position: '0:0:0', state: 'stopped',
    scheduleRepeat: () => 1, clear: () => {}, toTicks: () => 48, nextSubdivision: () => 0, start: () => {}, stop: () => {},
  }
  return { getTransport: () => transport, start: () => Promise.resolve(), now: () => 0, getContext: () => ({ currentTime: 0 }) }
})
vi.mock('@/lib/drum-engine', () => {
  const noop = () => {}
  return new Proxy({}, { get: (_t, k) => (k === 'loadSample' ? async () => {} : k === 'then' ? undefined : noop) })
})
vi.mock('@/composables/useFreesoundCache', () => ({
  useFreesoundCache: () => ({ resolveUrl: async () => null, cacheFileBlob: async () => '' }),
}))

import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useSequencerEngine } from '@/core/engines/sequencer'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'
import { midiService } from '@/core/midi/midi-service'
import { MidiSource } from '@/types/midi'
import { seqActiveLane } from '@/lib/seq-lanes'
import { srecToggle } from '@/core/engines/seq-step-rec'
import { useRigEngine, _resetRigEngine } from '@/core/engines/rig'
import { _resetDrumMachineEngine } from '@/core/engines/drum-machine'
import { songCommand, songRun, songPaused, songPreview, rigLaneMutes, exampleSong } from '@/lib/songs'

const flush = async () => { for (let i = 0; i < 5; i++) { await nextTick(); await Promise.resolve() } }

// The Rig's logic without its panel (Four contexts C2): the Session Browser's commands reach it.
describe('Rig engine — no panel mounted', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); songRun.value = null; songCommand.value = null; songPaused.value = null; songPreview.value = null })
  afterEach(() => { _resetRigEngine(); _resetDrumMachineEngine(); vi.restoreAllMocks() })

  it('is one instance for the app', () => {
    expect(useRigEngine()).toBe(useRigEngine())
  })

  it("takes the Session Browser's Mute / Solo and reports them back (kept: no panel to close)", async () => {
    const rig = useRigEngine()
    songCommand.value = { cmd: 'mute', lane: 'drum' }
    await flush()
    expect(songCommand.value).toBeNull()
    expect(rig.s.apps.find((a: any) => a.id === 'drum').muted).toBe(true)
    expect(rigLaneMutes.value.drum).toEqual({ muted: true, solo: false })
    songCommand.value = { cmd: 'solo', lane: 'chord' }
    await flush()
    expect(rigLaneMutes.value.chord).toEqual({ muted: false, solo: true })
  })

  it('a command sent before the engine exists is taken when it starts', async () => {
    songCommand.value = { cmd: 'mute', lane: 'seq' }
    const rig = useRigEngine()
    await flush()
    expect(rig.s.apps.find((a: any) => a.id === 'seq').muted).toBe(true)
  })

  it('SIM mode: a song does not play (LIVE only), the display says so', async () => {
    localStorage.setItem('SYCORE_RIG_MODE', 'sim')
    const rig = useRigEngine()
    songCommand.value = { cmd: 'play', index: 0 }
    await flush()
    expect(songRun.value).toBeNull()
    expect(rig.s.display).toMatch(/LIVE mode/)
  })

  it('LIVE: Play from the Session Browser starts the song with no panel; Stop before its bar 1 calls it off', async () => {
    const rig = useRigEngine()
    const song = exampleSong()
    rig.songLib.songs.push(song)
    rig.songLib.currentId = song.id
    songCommand.value = { cmd: 'play', index: 0 }
    await flush()
    expect(songRun.value?.songId).toBe(song.id)
    songCommand.value = { cmd: 'stop' }
    await flush()
    expect(songRun.value).toBeNull()
  })

  it('Panic: the song ends and every lane is stopped at once (Chord, Drum, Seq)', async () => {
    const rig = useRigEngine()
    const song = exampleSong()
    rig.songLib.songs.push(song)
    rig.songLib.currentId = song.id
    songCommand.value = { cmd: 'play', index: 0 }
    await flush()
    expect(songRun.value).not.toBeNull()
    const seen: string[] = []
    const orig = window.dispatchEvent.bind(window)
    vi.spyOn(window, 'dispatchEvent').mockImplementation((e: Event) => { seen.push(e.type); return orig(e) })
    rig.doPanic()
    expect(songRun.value).toBeNull()
    expect(seen).toEqual(expect.arrayContaining(['cp-stop', 'dm-play-stop']))
    expect(rig.s.display).toMatch(/PANIC/)
  })

  it('Play with the song open in Session and nothing armed: the song starts, armed for that Play', async () => {
    const rig = useRigEngine()
    const song = exampleSong()
    rig.songLib.songs.push(song)
    rig.songLib.currentId = song.id
    rig.togglePlay()
    await flush()
    expect(songRun.value?.songId).toBe(song.id)
    expect(songRun.value?.index).toBe(0)
    expect(songRun.value?.waitPlay).toBe(true) // its bars count from the Play, not before
  })

  it('Play after a Pause goes on from its section; with nothing paused (a Stop) it starts from the first', async () => {
    const rig = useRigEngine()
    const song = exampleSong()
    rig.songLib.songs.push(song)
    rig.songLib.currentId = song.id
    songPaused.value = { songId: song.id, index: 2 }
    rig.togglePlay()
    await flush()
    expect(songRun.value?.index).toBe(2)
    expect(songPaused.value).toBeNull()
    rig.doPanic()
    rig.togglePlay()
    await flush()
    expect(songRun.value?.index).toBe(0)
  })

  it('Preview: a clip on its own, the song not running; with the song playing it is refused', async () => {
    const rig = useRigEngine()
    const song = exampleSong()
    rig.songLib.songs.push(song)
    rig.songLib.currentId = song.id
    songCommand.value = { cmd: 'preview', index: 2, lane: 'drum', start: 1 }
    await flush()
    expect(songPreview.value).toMatchObject({ songId: song.id, index: 2, lane: 'drum', start: 1 })
    expect(songRun.value).toBeNull()
    expect(rig.s.display).toMatch(/Preview: Drum C/)
    songCommand.value = { cmd: 'previewStop' } // Preview turned off: the clip stops
    await flush()
    expect(songPreview.value).toBeNull()
    expect(rig.s.display).toMatch(/Preview: stopped/)
    songCommand.value = { cmd: 'play', index: 0 }
    await flush()
    songCommand.value = { cmd: 'preview', index: 2, lane: 'drum', start: 1 }
    await flush()
    expect(songPreview.value).toBeNull()
    expect(rig.s.display).toMatch(/song is playing/)
  })

  it('Pause with no song playing says so', () => {
    const rig = useRigEngine()
    rig.pauseSong()
    expect(rig.s.display).toMatch(/no song playing/)
  })

  it('Play with a slot armed by hand: no song, the usual Play', async () => {
    const rig = useRigEngine()
    const song = exampleSong()
    rig.songLib.songs.push(song)
    rig.songLib.currentId = song.id
    const { rigArmed } = await import('@/lib/rig-live')
    rigArmed.drum = 2
    rig.togglePlay()
    await flush()
    expect(songRun.value).toBeNull()
    rigArmed.drum = null
  })

  it("Launchpad top row: pad 5 is Song, pad 7 is Play / Stop", () => {
    const rig = useRigEngine()
    expect(rig.lpTop.value[4].label).toBe('Song')
    expect(rig.lpTop.value[6].label).toBe('Play')
    expect(rig.lpTop.value[7].label).toBe('Panic')
  })

  it("Launchpad Song page: the bottom row shows the song's sections, Shift the songs; a song pressed stopped opens it", async () => {
    const rig = useRigEngine()
    const a = exampleSong(), b = { ...exampleSong(), id: 'song-b', name: 'Second' }
    rig.songLib.songs.push(a, b)
    rig.songLib.currentId = a.id
    expect(rig.lpPad(7, 0).short).toMatch(/^L1/) // Latch 1–8 by default
    rig.lpTopDown(4)
    expect(rig.songPage.value).toBe(true)
    expect(rig.lpPad(7, 0).label).toMatch(/Intro/)
    expect(rig.lpPad(7, 7).color).toBe('off') // six sections
    rig.toggleShift()
    const n = rig.songLib.songs.length
    expect(rig.lpPad(7, n - 1).label).toMatch(/Second/)
    rig.lpPadDown(7, n - 1)
    expect(rig.songLib.currentId).toBe('song-b')
    expect(songRun.value).toBeNull()
    rig.toggleShift()
    rig.lpTopDown(4)
    expect(rig.songPage.value).toBe(false)
  })

  it('Launchpad Studio page: Style, Oct, Scale, Time, Direction on the Seq row; no slot started', async () => {
    const rig = useRigEngine()
    const row = (id: string) => rig.s.apps.findIndex((a: any) => a.id === id)
    const seq = row('seq'), chord = row('chord')
    expect(rig.lpTop.value[5].label).toBe('Page')
    rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('studio')
    expect(rig.lpTop.value[5].color).toBe('green')
    const before = rig.lpPad(seq, 0).label
    rig.lpPadDown(seq, 1); rig.lpPadUp(seq, 1) // Style ▶
    expect(rig.lpPad(seq, 0).label).not.toBe(before)
    const o = rig.lpPad(seq, 2).short
    rig.lpPadDown(seq, 3) // Oct +
    expect(rig.lpPad(seq, 2).short).not.toBe(o)
    rig.lpPadDown(seq, 4) // Scale: Seq
    expect(rig.lpPad(seq, 4).short).toBe('SEQ')
    rig.lpPadDown(seq, 4) // back to Own
    expect(rig.lpPad(seq, 4).short).toBe('OWN')
    const t = rig.lpPad(seq, 5).short
    rig.lpPadDown(seq, 6) // Time +
    expect(rig.lpPad(seq, 5).short).not.toBe(t)
    const d = rig.lpPad(seq, 7).short
    rig.lpPadDown(seq, 7) // Direction
    expect(rig.lpPad(seq, 7).short).not.toBe(d)
    rig.lpPadDown(chord, 7) // Chord Transpose +12
    expect(rig.transposeOf('chord')).toBe(12)
    expect(rig.s.apps[seq].playing ?? null).toBeNull()
    rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('step')
    rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('looper')
    rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('rig')
  })

  it('Step REC Hear: a lane channel left at CC 7 = 0 (a Fade Out / Reset all volumes) is back to its level on REC', async () => {
    const sent: number[][] = []
    vi.spyOn(midiService, 'getCableTargets').mockImplementation(((src: string) => (src === MidiSource.SEQUENCER2 ? ['Synth'] : [])) as any)
    vi.spyOn(midiService, 'appChannelsOn').mockReturnValue([0] as any)
    vi.spyOn(midiService, 'sendRawToDeviceByName').mockImplementation(((dev: string, d: number[]) => { if (dev === 'Synth') sent.push(d) }) as any)
    const rig = useRigEngine()
    useSequencerEngine('main')
    rig.resetAllVolumes()
    expect(sent.at(-1)).toEqual([0xB0, 7, 0])
    seqActiveLane.value = 'main'
    await flush()
    srecToggle(true)
    await flush()
    expect(sent.at(-1)).toEqual([0xB0, 7, 127])
    srecToggle(false)
  })

  it('Step REC procedure: a Bass slot picked on the Rig page → the Step page shows BAS F red, REC records Bass on F', async () => {
    const rig = useRigEngine()
    useSequencerEngine('bass') // (its engine listens for the slot)
    const bassRow = rig.s.apps.findIndex((a: any) => a.id === 'bass')
    expect(bassRow).toBeGreaterThanOrEqual(0) // Bass on its Seq lane (the default)
    rig.lpPadDown(bassRow, 5); rig.lpPadUp(bassRow, 5) // Bass slot F
    await flush()
    expect(useSeqLaneStore('bass').activeBankIndex).toBe(5)
    rig.lpTopDown(5); rig.lpTopDown(5) // the Step page
    expect(rig.lpPad(2, 1)).toMatchObject({ short: 'BAS F', color: 'red' })
    expect(rig.lpPad(2, 0).color).toBe('amber')
    rig.lpPadDown(2, 7) // REC
    expect(useSequencerEngine('bass').isRecording.value).toBe(true)
    expect(useSequencerEngine('bass').isPlaying.value).toBe(false)
    rig.lpPadDown(2, 7)
    rig.lpTopDown(5)
  })

  it('Launchpad Step page: REC, a step recorded, Rest, the cursor moved by a step pad, Lane', async () => {
    const rig = useRigEngine()
    rig.lpTopDown(5); rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('step')
    expect(rig.lpTop.value[5].color).toBe('red')
    const e = useSequencerEngine('main')
    const seqRow = rig.s.apps.findIndex((a: any) => a.id === 'seq')
    rig.lpTopDown(5); rig.lpTopDown(5) // the Looper page, then back to the Rig page: Main's slot A picked, the target
    rig.lpPadDown(seqRow, 0); rig.lpPadUp(seqRow, 0)
    await flush()
    rig.lpTopDown(5); rig.lpTopDown(5)
    expect(rig.lpPad(2, 0).color).toBe('red')
    rig.lpPadDown(2, 7); rig.lpPadUp(2, 7) // REC
    expect(e.isRecording.value).toBe(true)
    expect(rig.lpPad(0, 0).color).toBe('redFlash') // the cursor on step 1
    rig.lpPadDown(3, 0) // Rest
    expect(e.selectedStepIdx.value).toBe(1)
    rig.lpPadDown(0, 5) // the cursor on step 6
    expect(e.selectedStepIdx.value).toBe(5)
    expect(rig.lpPad(0, 5).color).toBe('redFlash')
    rig.lpPadDown(3, 5) // Gate +
    rig.lpPadDown(2, 1) // BAS: play / stop only — Main keeps recording
    expect(e.isRecording.value).toBe(true)
    expect(useSequencerEngine('bass').isRecording.value).toBe(false)
    expect(useSequencerEngine('bass').isPlaying.value).toBe(true)
    await flush()
    expect(rig.lpPad(2, 1).color).toBe('green')
    rig.lpPadDown(2, 1) // BAS stop
    expect(useSequencerEngine('bass').isPlaying.value).toBe(false)
    rig.lpPadDown(2, 7) // REC off
    expect(e.isRecording.value).toBe(false)
    rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('looper')
    rig.lpTopDown(5)
    expect(rig.lpPage.value).toBe('rig')
  })

  it('Stop song with nothing playing does nothing', async () => {
    useRigEngine()
    songCommand.value = { cmd: 'stop' }
    await flush()
    expect(songRun.value).toBeNull()
  })

  it('dropping the engine clears the mutes it reported', async () => {
    useRigEngine()
    songCommand.value = { cmd: 'mute', lane: 'drum' }
    await flush()
    _resetRigEngine()
    expect(rigLaneMutes.value).toEqual({})
  })
})
