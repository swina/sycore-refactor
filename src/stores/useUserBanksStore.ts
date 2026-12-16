import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useAuthStore } from './useAuthStore'
import { userKey } from '@/lib/userKey'
import { bigLoad, bigSave } from '@/lib/big-storage'
import { S1_BANK_SOURCE, S1_DEFAULT_BANK, presetsToS1Sounds } from '@/lib/s1-bank'
import { usePresetStore } from './usePresetStore'

const STORAGE_KEY = 'SYCORE_USER_PRESET_BANKS'

export interface PresetBankEntry {
  name: string
  createdAt: string
  presets: any[]
  // undefined = legacy (.mfprojz or Standard JSON, saved before these were
  // distinguishable) — treated permissively as belonging to either template.
  source?: 'emulatorx3' | 'mfprojz' | 'json' | 'kawai-k1' | 'arturia' | 'access-virus' | 'roland-s1' | 'catalog'
  // source 'catalog' (Multi Sounds › Load Bank): the built-in catalog bank whose format (program
  // field, base, msb / lsb) the presets are in; same name as that bank = replaces it on the device
  catalogBank?: string
  // 'sound-library': the Roland S-1's Sound Library itself (the sound engine's saved sounds), not a
  // copy: its presets are read live from the preset store, nothing is stored in the entry.
  live?: 'sound-library'
}

export interface PresetBanks {
  [deviceName: string]: PresetBankEntry[]
}

export const useUserBanksStore = defineStore('userBanks', () => {
  const authStore = useAuthStore()
  const uid = computed(() => authStore.user?.uid)

  // In IndexedDB (lib/big-storage.ts: 2 MB of banks filled localStorage). Loaded async: nothing is
  // saved before the load is in, so an empty start never overwrites what's stored.
  const banks = ref<PresetBanks>({})
  let loadedKey: string | null = null
  async function load() {
    const key = userKey(STORAGE_KEY)
    loadedKey = null
    const v = await bigLoad<PresetBanks>(key, {})
    if (key !== userKey(STORAGE_KEY)) return // the user changed meanwhile
    banks.value = migrateLive(v && typeof v === 'object' ? v : {})
    loadedKey = key
  }
  const ready = load()

  // The S-1 Sound Library bank's sounds: the preset store's history, as it is now
  const liveSoundLibrary = computed(() => presetsToS1Sounds(usePresetStore().history))

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  watch(banks, () => {
    if (!loadedKey) return
    const key = loadedKey
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { saveTimer = null; bigSave(key, banks.value) }, 300)
  }, { deep: true })

  watch(uid, (newUid) => {
    loadedKey = null
    banks.value = {}
    if (newUid) load()
  })

  function getBanksForDevice(deviceName: string): PresetBankEntry[] {
    return banks.value[deviceName] ?? []
  }

  function addBank(deviceName: string, bankName: string, presets: any[], source?: PresetBankEntry['source'], catalogBank?: string) {
    if (!banks.value[deviceName]) banks.value[deviceName] = []
    const idx = banks.value[deviceName].findIndex(b => b.name === bankName)
    const entry: PresetBankEntry = { name: bankName, createdAt: new Date().toISOString(), presets, source, ...(catalogBank ? { catalogBank } : {}) }
    if (idx >= 0) banks.value[deviceName].splice(idx, 1, entry)
    else banks.value[deviceName].push(entry)
  }

  function removeBank(deviceName: string, bankName: string) {
    if (!banks.value[deviceName]) return
    banks.value[deviceName] = banks.value[deviceName].filter(b => b.name !== bankName)
    if (banks.value[deviceName].length === 0) delete banks.value[deviceName]
  }

  function getPresets(deviceName: string, bankName: string): any[] {
    const entry = banks.value[deviceName]?.find(b => b.name === bankName)
    if (entry?.live === 'sound-library') return liveSoundLibrary.value
    return entry?.presets ?? []
  }

  /** The S-1 Sound Library bank (live) on this device, replacing a stored bank of that name. */
  function addSoundLibraryBank(deviceName: string) {
    if (isLiveBank(deviceName, S1_DEFAULT_BANK)) return
    addBank(deviceName, S1_DEFAULT_BANK, [], S1_BANK_SOURCE)
    const entry = banks.value[deviceName].find(b => b.name === S1_DEFAULT_BANK)
    if (entry) entry.live = 'sound-library'
  }

  function isLiveBank(deviceName: string, bankName: string): boolean {
    return banks.value[deviceName]?.find(b => b.name === bankName)?.live === 'sound-library'
  }

  function hasBank(deviceName: string, bankName: string): boolean {
    return !!banks.value[deviceName]?.some(b => b.name === bankName)
  }

  return { banks, ready, getBanksForDevice, addBank, removeBank, getPresets, hasBank, addSoundLibraryBank, isLiveBank }
})

/**
 * Before 2026-12-09 the S-1's "Sound Library" bank was a copy of the Sound Library made once;
 * it is now the Sound Library itself (live). Stored copies under that name become live banks.
 */
export function migrateLive(banks: PresetBanks): PresetBanks {
  for (const list of Object.values(banks)) {
    for (const b of list ?? []) {
      if (b && b.source === S1_BANK_SOURCE && b.name === S1_DEFAULT_BANK && !b.live) {
        b.live = 'sound-library'
        b.presets = []
      }
    }
  }
  return banks
}