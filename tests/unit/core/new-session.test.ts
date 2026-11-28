import { describe, it, expect, vi } from 'vitest'
import 'fake-indexeddb/auto'
vi.mock('tone', () => {
  const transport = { bpm: { value: 120 }, ticks: 0, PPQ: 192, nextSubdivision: () => 0, start: () => {}, stop: () => {}, state: 'stopped', scheduleOnce: () => 0 }
  return { getTransport: () => transport, getContext: () => ({ currentTime: 0 }) }
})
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { currentProjectId, projectsLoaded } from '@/core/projects'
import { installSessions, sessionsLoaded, newSession, loadSession, sessions, currentSession } from '@/core/sessions'
import { useRigCaptures } from '@/core/engines/rig-captures'
import { useChordProgStore } from '@/stores/useChordProgStore'
import { songLibrary, newSong } from '@/lib/songs'

const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 10)) }

describe('New session: empty; the capture pads in the session', () => {
  it('saves the one before, empties the apps and the pads; loading it back brings its pads', async () => {
    setActivePinia(createPinia())
    localStorage.clear()
    const auth = useAuthStore() as any
    auth.user = { uid: 'u1' }
    currentProjectId.value = 'p1'
    projectsLoaded.value = true
    installSessions()
    await until(() => sessionsLoaded.value && sessions.value.length === 1)
    await nextTick()

    const caps = useRigCaptures()
    const clip = { steps: 16, notes: [{ step: 0, pitch: 60, velocity: 100, len: 1, channel: 1 }] }
    caps.setClip(2, clip as any)
    const cp = useChordProgStore()
    cp.slots[1] = { ...cp.slots[1], numSteps: 3 }
    const lib = songLibrary()
    lib.songs.push(newSong('Tune') as any)
    const first = currentSession.value!.id

    const s = await newSession('Empty')
    expect(s && s !== 'playing' && s.name).toBe('Empty')
    expect(currentSession.value!.name).toBe('Empty')
    expect(caps.state.clips.every(c => c === null)).toBe(true)
    expect(cp.slots[1].numSteps).toBe(8)
    expect(songLibrary().songs.map(x => [x.name, x.sections.length])).toEqual([['Song 1', 1]])
    expect(Object.values(songLibrary().songs[0].sections[0].lanes).every(v => v == null)).toBe(true) // no clips: the apps are empty

    expect(await loadSession(first)).toBe('now')
    expect(caps.state.clips[2]?.notes[0].pitch).toBe(60)
    expect(cp.slots[1].numSteps).toBe(3)
    expect(songLibrary().songs.map(x => x.name)).toContain('Tune') // its songs back (the example one too)
  })
})
