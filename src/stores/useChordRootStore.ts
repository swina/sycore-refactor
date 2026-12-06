import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import { type ChordRootSettings, sanitizeSettings } from '@/lib/chord-root'

/** Chord Root (lib/chord-root.ts): its settings (saved per user) and what it plays now. */
const STORE_KEY = 'SYCORE_CHORD_ROOT'

function load(): ChordRootSettings {
  try { return sanitizeSettings(JSON.parse(localStorage.getItem(userKey(STORE_KEY)) ?? 'null')) } catch { return sanitizeSettings(null) }
}

export const useChordRootStore = defineStore('chordRoot', () => {
  const settings = ref<ChordRootSettings>(load())
  watch(settings, v => { try { localStorage.setItem(userKey(STORE_KEY), JSON.stringify(v)) } catch {} }, { deep: true })

  /** the chord on the IN now (null: not a known chord), its root's pitch class, the bass note sounding */
  const chord = ref<string | null>(null)
  const rootPc = ref<number | null>(null)
  const bass = ref<number | null>(null)

  function update(patch: Partial<ChordRootSettings>) {
    settings.value = sanitizeSettings({ ...settings.value, ...patch })
  }

  return { settings, chord, rootPc, bass, update }
})
