// Toolbar guide (docs/guides/SYCORE_TOOLBAR.md): the footer, whole and by group, and the Clock & sync window, on
// the demo state (data/demo-state.json) with its MIDI ports virtual (virtual-midi.js), in the Performance workspace.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const unit = JSON.parse(readFileSync(join(here, 'data/microfreak-unit.json'), 'utf8'))
const virtual = readFileSync(join(here, 'virtual-midi.js'), 'utf8')

export default {
  guide: 'docs/guides/SYCORE_TOOLBAR.md',
  dir: 'public/help/guides/toolbar',
  prefix: 'toolbar-',
  url: '/',
  demo: 'scripts/guide-shots/data/demo-state.json',
  viewport: { width: 1920, height: 1080 }, scale: 1.5,
  storage: { SYCORE_MF_WELCOME_DONE: '1' },
  initScripts: (state) => [`${virtual}\ninstallVirtualMidi({ unit: ${JSON.stringify(unit)}, ports: ${JSON.stringify(state?.midiPorts ?? { inputs: [], outputs: [] })} });`],
  async setup(h) {
    await h.wait(6000)
    const later = h.page.getByRole('button', { name: 'Later', exact: true })
    if (await later.isVisible().catch(() => false)) { await later.click(); await h.wait(1500) }
    await h.press('Escape'); await h.wait(800)
    await h.page.keyboard.press('Alt+4'); await h.wait(2500)
  },
  scenes: [
    { file: 'toolbar-full', note: 'the whole footer', shot: 'footer', pad: 0 },
    { file: 'toolbar-left', note: 'Home, Menu, Open apps, the track player', shot: ['[data-footer-home]', '[data-footer-tracks]'], pad: 4 },
    { file: 'toolbar-context', note: 'Project, Session, workspaces, transport, what plays', shot: '[data-footer-context]', pad: 4 },
    { file: 'toolbar-tools', note: 'MIX, Panic, History, Backup, Guides, Profile', shot: ['[data-footer-tools]', '[data-footer-profile]'], pad: 4 },
    { file: 'toolbar-clock-sync', note: 'Clock & sync', shot: '[data-modal-panel]', pad: 0,
      run: async (h) => { await h.click('[data-clock-settings]'); await h.wait(800) },
      after: async (h) => { await h.press('Escape'); await h.wait(300) } },
  ],
}
