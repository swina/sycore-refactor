import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useAuthStore } from './useAuthStore'
import { getProvider, AI_PROVIDERS } from '@/constants/ai-providers'
import { testConnection } from '@/lib/ai-service'
import { db, getDoc, setDoc, doc } from '@/lib/idb'
import { personalKey } from '@/lib/userKey'

// personal (open-access): the profile's, read at use time
const lsConfigKey = () => personalKey('SYCORE_AI_CONFIG')

function loadFromLS(): { selectedProvider: string; model: string; endpoint: string; apiKey: string } | null {
  try {
    const raw = localStorage.getItem(lsConfigKey())
    if (raw) return JSON.parse(raw)
  } catch {}
  return null
}

function saveToLS(data: { selectedProvider: string; model: string; endpoint: string; apiKey: string }) {
  try {
    localStorage.setItem(lsConfigKey(), JSON.stringify(data))
  } catch {}
}

export const useAiAgentStore = defineStore('aiAgent', () => {
  const saved = loadFromLS()

  const selectedProvider = ref(saved?.selectedProvider || 'openrouter')
  const model = ref(saved?.model || '')
  const endpoint = ref(saved?.endpoint || '')
  // The provider key: the profile's, sealed with its password (useAuthStore / lib/secrets.ts), never in
  // localStorage any more. A key left there in clear (before) is sealed into the profile once it is unlocked.
  const authStore = useAuthStore()
  let legacyKey: string | null = saved?.apiKey || null
  // (until sealed, a clear key from before still works: nothing stops working on the update)
  const apiKey = ref(authStore.profile?.aiApiKey || legacyKey || '')
  /** Why the key typed was not stored: 'guest' (no profile) · 'locked' (password not given in this tab) · '' */
  const keyNotStored = ref<'' | 'guest' | 'locked'>('')
  const isTesting = ref(false)
  const connectionStatus = ref<'idle' | 'success' | 'error'>('idle')
  const connectionError = ref('')
  const initialized = ref(false)

  const isOnline = computed(() => navigator.onLine)

  const provider = computed(() => getProvider(selectedProvider.value))

  const availableModels = computed(() => {
    const p = provider.value
    if (p?.models?.length) return p.models
    return []
  })

  const isConfigured = computed(() => {
    const p = provider.value
    if (!p) return false
    if (p.requiresKey && !apiKey.value) return false
    return !!model.value
  })

  function persistLocal() {
    saveToLS({
      selectedProvider: selectedProvider.value,
      model: model.value,
      endpoint: endpoint.value,
      // only a clear key from before, until it is sealed into the profile
      ...(legacyKey ? { apiKey: legacyKey } : {}),
    } as any)
  }

  /** The clear key from before: sealed into the unlocked profile (if it has none), then dropped from localStorage. */
  async function adoptLegacyKey() {
    if (!legacyKey || authStore.isGuest || authStore.keysLocked || !authStore.profile) return
    if (!authStore.profile.aiApiKey && !(await authStore.saveAiApiKey(legacyKey))) return
    legacyKey = null
    persistLocal()
  }
  watch(() => [authStore.profile?.aiApiKey, authStore.keysLocked, authStore.user?.uid], () => {
    apiKey.value = authStore.profile?.aiApiKey || legacyKey || ''
    adoptLegacyKey()
  }, { immediate: true })

  async function init(): Promise<void> {
    if (initialized.value) return
    initialized.value = true
    try {
      const snap = await getDoc(doc(db, 'system', 'ai_config'))
      if (snap.exists()) {
        const data = snap.data() as any
        selectedProvider.value = data.selectedProvider || selectedProvider.value
        model.value = data.model || model.value
        endpoint.value = data.endpoint || endpoint.value
        persistLocal()
      }
    } catch (e) {
      console.error('[AiAgentStore] Failed to load IndexedDB config', e)
    }
    if (authStore.profile?.aiApiKey) apiKey.value = authStore.profile.aiApiKey
    await adoptLegacyKey()
  }

  function setProvider(id: string) {
    selectedProvider.value = id
    const p = getProvider(id)
    if (p) {
      endpoint.value = p.baseUrl || ''
      model.value = p.defaultModel || ''
    }
    connectionStatus.value = 'idle'
    connectionError.value = ''
    persistLocal()
    saveToDb()
  }

  function setModel(m: string) {
    model.value = m
    connectionStatus.value = 'idle'
    persistLocal()
    saveToDb()
  }

  function setEndpoint(url: string) {
    endpoint.value = url
    connectionStatus.value = 'idle'
    persistLocal()
    saveToDb()
  }

  async function setApiKey(key: string) {
    apiKey.value = key                     // usable now; stored only sealed in a profile
    const ok = await authStore.saveAiApiKey(key)
    keyNotStored.value = ok ? '' : (authStore.isGuest ? 'guest' : 'locked')
    connectionStatus.value = 'idle'
  }

  async function test(): Promise<void> {
    isTesting.value = true
    connectionStatus.value = 'idle'
    connectionError.value = ''
    try {
      const result = await testConnection(
        selectedProvider.value,
        endpoint.value,
        model.value,
        apiKey.value,
      )
      if (result.success) {
        connectionStatus.value = 'success'
      } else {
        connectionStatus.value = 'error'
        connectionError.value = result.error || 'Connection failed'
      }
    } catch (err: any) {
      connectionStatus.value = 'error'
      connectionError.value = err.message || 'Connection failed'
    } finally {
      isTesting.value = false
    }
  }

  async function saveToDb(): Promise<void> {
    try {
      await setDoc(doc(db, 'system', 'ai_config'), {
        selectedProvider: selectedProvider.value,
        model: model.value,
        endpoint: endpoint.value,
        updatedAt: new Date().toISOString(),
      })
    } catch (e) {
      console.error('[AiAgentStore] Failed to save to IndexedDB', e)
    }
  }

  return {
    selectedProvider, model, endpoint, apiKey, keyNotStored,
    isTesting, connectionStatus, connectionError,
    isOnline, provider, availableModels, isConfigured,
    init, setProvider, setModel, setEndpoint, setApiKey, test, saveToDb,
  }
})