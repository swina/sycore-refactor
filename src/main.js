// first: the work data's localStorage moved to the computer's (open access, lib/data-v2.ts) before any store reads it
import './lib/data-v2-boot'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import { useConfigStore } from './stores/useConfigStore'
import { useAuthStore } from './stores/useAuthStore'
import { useUiStore } from './stores/useUiStore'
import { runStartupMigrations } from './lib/idb'
import { migrateIdbData } from './lib/data-v2'
import { dispatch } from '@/types/events'
import { readStoredTheme, applyTheme } from '@/lib/theme'
import { IS_DEMO, seedDemoRouting } from '@/lib/demo'
import { useMidiStore } from './stores/useMidiStore'
import { MidiSource } from '@/types/midi'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { userKey } from '@/lib/userKey'
import { startupLoading } from '@/lib/startup'
import { startAppOf, START_PATHS, START_WORKSPACE, startedApp } from '@/lib/start-app'
import { startMicroFreakSetup } from '@/lib/microfreak/first-setup'
import { watch } from 'vue'
import './assets/main.css'

// Applied synchronously, before any Vue/Pinia work, so the correct theme is
// set before first paint — avoids a flash of the wrong theme on load.
applyTheme(readStoredTheme())
import App from './App.vue'
import SynthApp from './views/SynthApp.vue'
import { reportQuota } from '@/lib/big-storage'
// SY_DEMO_EXPORT() in the console: this browser's state for the guide screenshots (scripts/guide-shots)
import '@/lib/demo-state'

// A localStorage save that doesn't fit (the ~5 MB per site full): said on screen once
// (StorageQuotaBanner.vue) instead of each app's save failing silently; the error goes on as before.
{
  const setItem = Storage.prototype.setItem
  Storage.prototype.setItem = function (key, value) {
    try { return setItem.call(this, key, value) } catch (e) { reportQuota(e, key); throw e }
  }
}

// Bridge for internal service logs to reach the UI Logger Panel
window.SY_LOG = (msg) => {
  window.dispatchEvent(new CustomEvent('app-system-log', { detail: msg }));
};

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/workspace' },
    { path: '/workspace', component: SynthApp },
    // an app's own link (lib/start-app.ts): /microfreak
    ...Object.values(START_PATHS).map(path => ({ path, component: SynthApp })),
  ]
})

let initialNavDone = false
router.beforeEach((to, _from, next) => {
  if (!initialNavDone) {
    initialNavDone = true
    if (to.path !== '/' && to.path !== '/workspace' && !startAppOf(to.path, '')) return next('/')
  }
  next()
})

// SY.CORE opened by an app's link (/microfreak): that app, in its workspace, nothing else at start
const startApp = startAppOf(window.location.pathname, window.location.search)
startedApp.value = startApp

const pinia = createPinia()
const app = createApp(App)
app.use(pinia)

const configStore = useConfigStore(pinia)
const authStore = useAuthStore(pinia)
const uiStore = useUiStore(pinia)

// Run one-time DB migrations before store initialization
runStartupMigrations().catch(err => console.error('[Main] Migration failed', err))

// Panels open at startup: MIDI Flow (applies the routing), the Deck and the
// Chord Progression sequencer.
function openStartupPanels() {
  uiStore.isMidiFlowOpen = true
  if (startApp) return            // an app's link: only that app (enterLastWorkspace opens it)
  uiStore.isInstrumentCockpitOpen = true
  uiStore.isChordProgOpen = true
  // demo build: Chord Progression → FM-1 Emulator (routing seeded on the first visit)
  if (IS_DEMO) {
    seedDemoRouting(useMidiStore(pinia), MidiSource.CHORD_PROG)
    uiStore.isFm1EmulatorOpen = true
  }
}

// Start: Home in the background while the setup loads (MIDI Flow opens to apply the routing, the Deck,
// the Chord Prog); once MIDI Flow has loaded it, the last workspace comes in under Home (its panels, the
// others closed). Home stays: its Continue (or Start, at the first start) closes it.
uiStore.isHomeOpen = true
let workspaceEntered = false
function enterLastWorkspace() {
  if (workspaceEntered) return
  workspaceEntered = true
  window.removeEventListener('midi-flow-ready', enterLastWorkspace)
  // once signed in (the workspace is the user's): the last workspace comes in under Home, Continue / Start shown
  const whenSignedIn = () => {
    const ws = useWorkspaceStore(pinia)
    if (startApp) {
      ws.switchTo(START_WORKSPACE[startApp].workspace)
      ws.showInSlot(START_WORKSPACE[startApp].panel)
      if (startApp === 'microfreak') startMicroFreakSetup()   // its project + MIDI Flow by themselves
    } else ws.enter()
    startupLoading.value = false
  }
  if (authStore.user) whenSignedIn()
  else { const stop = watch(() => authStore.user, u => { if (u) { stop(); whenSignedIn() } }) }
}
window.addEventListener('midi-flow-ready', enterLastWorkspace)

// Initialize critical stores asynchronously
console.log('[Main] Starting store initialization...')
configStore.init().then(async () => {
  console.log('[Main] ConfigStore ready.')
  // the work data's IndexedDB records moved (once) before the stores load them — they wait for the user
  await migrateIdbData().catch(err => console.error('[data-v2] IndexedDB migration failed', err))
  authStore.init()
  uiStore.isAppInitializing = false
  openStartupPanels()
  setTimeout(enterLastWorkspace, 4000) // MIDI Flow never ready (module off, an error): the workspace anyway
}).catch(err => {
  console.error('[Main] Initialization failed', err)
  uiStore.isAppInitializing = false
  openStartupPanels()
  setTimeout(enterLastWorkspace, 4000)
})

console.log('[Main] Mounting app...')
app.use(router)
app.mount('#app')
console.log('[Main] App mounted.')