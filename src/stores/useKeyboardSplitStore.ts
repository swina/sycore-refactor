import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import {
  type KeyboardSplit, type KeyboardSplitState, MAX_SPLITS,
  sanitizeKeyboardSplitState, makeSplit, sanitizeChannels,
} from '@/lib/keyboard-split'

/** Keyboard Split (lib/keyboard-split.ts): its splits and wheels, saved per user. */
const STORE_KEY = 'SYCORE_KEYBOARD_SPLIT'

function load(): KeyboardSplitState {
  try { return sanitizeKeyboardSplitState(JSON.parse(localStorage.getItem(userKey(STORE_KEY)) ?? 'null')) } catch { return sanitizeKeyboardSplitState(null) }
}

export const useKeyboardSplitStore = defineStore('keyboardSplit', () => {
  const init = load()
  const splits = ref<KeyboardSplit[]>(init.splits)
  const pitchSplit = ref<string | null>(init.pitchSplit)
  const modSplit = ref<string | null>(init.modSplit)
  /** the split learning its range from the next two keys played (id), or null */
  const learning = ref<string | null>(null)

  const state = (): KeyboardSplitState => ({ splits: splits.value, pitchSplit: pitchSplit.value, modSplit: modSplit.value })
  watch([splits, pitchSplit, modSplit], () => {
    try { localStorage.setItem(userKey(STORE_KEY), JSON.stringify(state())) } catch {}
  }, { deep: true })

  function addSplit() {
    if (splits.value.length >= MAX_SPLITS) return
    splits.value = [...splits.value, makeSplit(splits.value)]
  }
  function removeSplit(id: string) {
    if (splits.value.length <= 1) return
    splits.value = splits.value.filter(s => s.id !== id)
    if (pitchSplit.value === id) pitchSplit.value = null
    if (modSplit.value === id) modSplit.value = null
    if (learning.value === id) learning.value = null
  }
  function update(id: string, patch: Partial<KeyboardSplit>) {
    splits.value = splits.value.map(s => {
      if (s.id !== id) return s
      const n = { ...s, ...patch }
      if (n.low > n.high) [n.low, n.high] = [n.high, n.low]
      n.channels = sanitizeChannels(n.channels)
      return n
    })
  }
  /** A channel on / off in a split's OUT channels (the last one stays). */
  function toggleChannel(id: string, ch: number) {
    const s = splits.value.find(x => x.id === id)
    if (!s) return
    const has = s.channels.includes(ch)
    if (has && s.channels.length === 1) return
    update(id, { channels: has ? s.channels.filter(c => c !== ch) : [...s.channels, ch] })
  }
  /** Reloads the user's saved splits (after a sign-in). */
  function reload() {
    const s = load()
    splits.value = s.splits; pitchSplit.value = s.pitchSplit; modSplit.value = s.modSplit
  }

  return { splits, pitchSplit, modSplit, learning, state, addSplit, removeSplit, update, toggleChannel, reload }
})
