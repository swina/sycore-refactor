// Workspaces guide (docs/guides/SYCORE_WORKSPACES.md): Home and each workspace, the whole window, on the demo
// state (data/demo-state.json: SY_DEMO_EXPORT() of a real setup) with its MIDI ports virtual and the MicroFreak
// answering (virtual-midi.js). Without the demo state: a fresh app.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const unit = JSON.parse(readFileSync(join(here, 'data/microfreak-unit.json'), 'utf8'))
const virtual = readFileSync(join(here, 'virtual-midi.js'), 'utf8')

// Alt+1…6: MIDI Flow, Studio, Arranger, Performance, Sound Design, Desktop
const go = (n, settle = 2500) => async (h) => { await h.page.keyboard.press(`Alt+${n}`); await h.wait(settle) }
const WINDOW = 'body'

export default {
  guide: 'docs/guides/SYCORE_WORKSPACES.md',
  dir: 'public/help/guides/workspaces',
  prefix: 'workspaces-',
  url: '/',
  demo: 'scripts/guide-shots/data/demo-state.json',
  // the demo's layouts are a 1920×1080 screen's (panels placed in pixels): the same window
  viewport: { width: 1920, height: 1080 }, scale: 1,
  // the MicroFreak known (no welcome); its bank read once already in a demo state, else read here
  storage: { SYCORE_MF_WELCOME_DONE: '1' },
  initScripts: (state) => [`${virtual}\ninstallVirtualMidi({ unit: ${JSON.stringify(unit)}, ports: ${JSON.stringify(state?.midiPorts ?? { inputs: [], outputs: [] })} });`],
  async setup(h) {
    await h.wait(6000)
    // a fresh app (no demo state): its first project asked — Later makes "My project"
    const later = h.page.getByRole('button', { name: 'Later', exact: true })
    if (await later.isVisible().catch(() => false)) { await later.click(); await h.wait(1500) }
  },
  scenes: [
    { file: 'workspaces-home', note: 'Home: the workspaces on the studio picture', shot: WINDOW, pad: 0,
      after: async (h) => { await h.press('Escape'); await h.wait(800) } },
    { file: 'workspaces-midi-flow', note: 'MIDI Flow', run: go(1), shot: WINDOW, pad: 0 },
    { file: 'workspaces-studio', note: 'Studio', run: go(2), shot: WINDOW, pad: 0 },
    { file: 'workspaces-arranger', note: 'Arranger', run: go(3), shot: WINDOW, pad: 0 },
    { file: 'workspaces-performance', note: 'Performance', run: go(4), shot: WINDOW, pad: 0 },
    { file: 'workspaces-sound-design', note: 'Sound Design', run: go(5), shot: WINDOW, pad: 0 },
    // Desktop: the user's "My desktop" loaded from the footer's menu
    { file: 'workspaces-desktop', note: 'Desktop: My desktop', shot: WINDOW, pad: 0,
      run: async (h) => { await go(6)(h); await h.click('[data-desktop-menu-button]'); await h.click('[data-desktop="My desktop"]'); await h.wait(2500) } },
    // the Apps modal (footer › MENU): Pinned first, then an app type
    { file: 'workspaces-apps-pinned', note: 'Apps: Pinned', shot: '[data-modal-panel]:has([data-apps])', pad: 0,
      run: async (h) => { await h.click('[data-footer-menu]'); await h.waitFor('[data-apps]'); await h.click('[data-apps-pane="pinned"]'); await h.wait(500) } },
    { file: 'workspaces-apps-type', note: 'Apps: Performance Tools', shot: '[data-modal-panel]:has([data-apps])', pad: 0,
      run: async (h) => { await h.click('[data-apps-pane="performance"]'); await h.wait(400) },
      after: async (h) => { await h.press('Escape'); await h.wait(300) } },
  ],
}
