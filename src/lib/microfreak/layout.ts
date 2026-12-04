/**
 * The MicroFreak's slot layout from the last bank Sync (Multi Sound › Scan synth): how many presets
 * the bank holds and which slots are Init. The editor writes only there (Sound Design's first Init
 * slot, Write to slot). Kept per user in localStorage; null until a complete Sync.
 */
import { ref, watch } from 'vue'
import { userKey } from '@/lib/userKey'
import type { SlotLayout } from './sysex'

const LS = 'SYCORE_MF_SLOT_LAYOUT'

function read(): SlotLayout | null {
  try {
    const l = JSON.parse(localStorage.getItem(userKey(LS)) ?? 'null')
    return l && Number.isInteger(l.firstFree) && Array.isArray(l.inits) ? l : null
  } catch { return null }
}

export const mfSlotLayout = ref<SlotLayout | null>(read())
watch(mfSlotLayout, l => {
  try { if (l) localStorage.setItem(userKey(LS), JSON.stringify(l)); else localStorage.removeItem(userKey(LS)) } catch {}
})

/** The editor opened Multi Sound to ask for a Sync already (once per session). */
export const syncPrompt = { shown: false }

/** Read it again (e.g. another user signed in: their own key). */
export function reloadSlotLayout(): void { mfSlotLayout.value = read() }
