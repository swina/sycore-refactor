import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import {
  type KeyboardSplit, type KeyboardSplitState, MAX_SPLITS,
  sanitizeKeyboardSplitState, makeSplit, sanitizeChannels,
} from '@/lib/keyboard-split'

/**
 * Keyboard Split (lib/keyboard-split.ts): its instances, each with its splits and wheels, saved per user.
 * The base instance `KEYBOARD_SPLIT` keeps its old storage key (unchanged format); the other instances
 * (`KEYBOARD_SPLIT:1`, ... — MIDI Flow nodes, lib/midi-apps.js) are saved together under INSTANCES_KEY.
 */
export const BASE_SPLIT_KEY = 'KEYBOARD_SPLIT'
const STORE_KEY = 'SYCORE_KEYBOARD_SPLIT'
const INSTANCES_KEY = 'SYCORE_KEYBOARD_SPLIT_INSTANCES'

function loadBase(): KeyboardSplitState {
  try { return sanitizeKeyboardSplitState(JSON.parse(localStorage.getItem(userKey(STORE_KEY)) ?? 'null')) } catch { return sanitizeKeyboardSplitState(null) }
}
function loadExtras(): Record<string, KeyboardSplitState> {
  try {
    const raw = JSON.parse(localStorage.getItem(userKey(INSTANCES_KEY)) ?? 'null')
    if (!raw || typeof raw !== 'object') return {}
    const out: Record<string, KeyboardSplitState> = {}
    for (const [k, v] of Object.entries(raw)) if (k.startsWith(BASE_SPLIT_KEY + ':')) out[k] = sanitizeKeyboardSplitState(v)
    return out
  } catch { return {} }
}
function loadAll(): Record<string, KeyboardSplitState> {
  return { [BASE_SPLIT_KEY]: loadBase(), ...loadExtras() }
}

export const useKeyboardSplitStore = defineStore('keyboardSplit', () => {
  const instances = ref<Record<string, KeyboardSplitState>>(loadAll())
  /** the split learning its range from the next two keys played, or null */
  const learning = ref<{ key: string; id: string } | null>(null)

  /** Latch: the keys held per split (`${key}|${id}` → count), for the panel; not saved */
  const latchHeld = ref<Record<string, number>>({})

  const keys = computed(() => Object.keys(instances.value))

  watch(instances, (all) => {
    const { [BASE_SPLIT_KEY]: base, ...extras } = all
    try {
      if (base) localStorage.setItem(userKey(STORE_KEY), JSON.stringify(base))
      localStorage.setItem(userKey(INSTANCES_KEY), JSON.stringify(extras))
    } catch {}
  }, { deep: true })

  /** An instance's state (created with the default splits when missing). */
  function ensureInstance(key: string = BASE_SPLIT_KEY): KeyboardSplitState {
    if (!instances.value[key]) instances.value = { ...instances.value, [key]: sanitizeKeyboardSplitState(null) }
    return instances.value[key]
  }
  function get(key: string = BASE_SPLIT_KEY): KeyboardSplitState | null {
    return instances.value[key] ?? null
  }
  /** Forgets an instance (its MIDI Flow node removed). The base one is kept. */
  function removeInstance(key: string): boolean {
    if (key === BASE_SPLIT_KEY || !instances.value[key]) return false
    const next = { ...instances.value }
    delete next[key]
    instances.value = next
    if (learning.value?.key === key) learning.value = null
    return true
  }
  const state = (key: string = BASE_SPLIT_KEY): KeyboardSplitState => ensureInstance(key)

  function addSplit(key: string = BASE_SPLIT_KEY) {
    const st = ensureInstance(key)
    if (st.splits.length >= MAX_SPLITS) return
    st.splits = [...st.splits, makeSplit(st.splits)]
  }
  function removeSplit(id: string, key: string = BASE_SPLIT_KEY) {
    const st = ensureInstance(key)
    if (st.splits.length <= 1) return
    st.splits = st.splits.filter(s => s.id !== id)
    if (st.pitchSplit === id) st.pitchSplit = null
    if (st.modSplit === id) st.modSplit = null
    if (learning.value?.key === key && learning.value.id === id) learning.value = null
  }
  function update(id: string, patch: Partial<KeyboardSplit>, key: string = BASE_SPLIT_KEY) {
    const st = ensureInstance(key)
    st.splits = st.splits.map(s => {
      if (s.id !== id) return s
      const n = { ...s, ...patch }
      if (n.low > n.high) [n.low, n.high] = [n.high, n.low]
      n.channels = sanitizeChannels(n.channels)
      return n
    })
  }
  /** A channel on / off in a split's OUT channels (the last one stays). */
  function toggleChannel(id: string, ch: number, key: string = BASE_SPLIT_KEY) {
    const s = ensureInstance(key).splits.find(x => x.id === id)
    if (!s) return
    const has = s.channels.includes(ch)
    if (has && s.channels.length === 1) return
    update(id, { channels: has ? s.channels.filter(c => c !== ch) : [...s.channels, ch] }, key)
  }
  function setWheel(which: 'pitch' | 'mod', id: string | null, key: string = BASE_SPLIT_KEY) {
    const st = ensureInstance(key)
    if (which === 'pitch') st.pitchSplit = id; else st.modSplit = id
  }
  /** Reloads the user's saved splits (after a sign-in). */
  function reload() {
    instances.value = loadAll()
    learning.value = null
  }

  return {
    instances, keys, learning, latchHeld,
    ensureInstance, get, removeInstance, state,
    addSplit, removeSplit, update, toggleChannel, setWheel, reload,
  }
})
