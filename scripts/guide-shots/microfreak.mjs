// MicroFreak Editor guide (docs/guides/SYCORE_MICROFREAK_EDITOR.md): its pictures, on the virtual MicroFreak
// (virtual-midi.js + data/microfreak-unit.json: a real unit's bank names and a few of its presets).
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const unit = JSON.parse(readFileSync(join(here, 'data/microfreak-unit.json'), 'utf8'))
const virtual = readFileSync(join(here, 'virtual-midi.js'), 'utf8')
// My presets: the user's slots 449..468 (as SY.CORE remembers them)
const mine = Object.fromEntries(unit.slots.map((s, i) => [i + 1, s.name]).filter(([n]) => n >= 449 && n <= 468))

const closeModal = (h) => h.page.click('[data-modal-panel]:last-of-type [data-modal-close]')
const loadSlot = async (h, n) => {
  await h.type('[data-mf-toolbar] input[type="number"]', n)
  await h.press('Enter')
  await h.waitText(`Loaded ${n} `)
}

export default {
  guide: 'docs/guides/SYCORE_MICROFREAK_EDITOR.md',
  dir: 'public/help/guides/sound-design',
  prefix: 'microfreak-',
  url: '/microfreak',
  storage: { anon_SYCORE_MF_MY_SLOTS: JSON.stringify(mine) },
  initScripts: [`${virtual}\ninstallVirtualMidi({ unit: ${JSON.stringify(unit)} });`],
  async setup(h) {
    await h.wait(1500)
    await h.press('Escape')                       // the Home overview, over the app at first
  },
  scenes: [
    {
      file: 'microfreak-welcome', note: 'the welcome card, the bank read',
      run: async (h) => {
        await h.page.waitForFunction(() => localStorage.getItem('anon_SYCORE_MF_SLOT_LAYOUT'), null, { timeout: 120000 })
        await h.waitText('Welcome · MicroFreak Editor')
        await h.wait(800)
      },
      shot: '[data-modal-panel]',
      after: async (h) => { await closeModal(h); await h.wait(300) },
    },
    {
      file: 'microfreak-editor', note: 'preset 464 loaded (its Seq A on the display)',
      run: async (h) => { await loadSlot(h, 464); await h.wait(3500) },
      shot: '[data-mf-editor]', pad: 0,
    },
    {
      file: 'microfreak-matrix', note: 'the Mod Matrix and the display',
      run: async (h) => { await h.hover('.mf-matrix') },
      shot: ['.mf-matrix', '.mf-display'],
    },
    {
      file: 'microfreak-new-preset', note: 'New preset ▾ open',
      run: async (h) => { await h.click('[data-mf-new-button]'); await h.waitFor('[data-mf-new-menu]') },
      shot: ['[data-mf-toolbar]', '[data-mf-new-menu]'],
      // the menu's backdrop (all the window) closes it on a press
      after: async (h) => { await h.page.mouse.click(700, 700); await h.wait(300) },
    },
    {
      file: 'microfreak-write', note: 'Write to slot open',
      run: async (h) => { await h.click('[data-mf-menu="write"]'); await h.waitFor('[data-mf-menu-panel="write"]') },
      shot: ['[data-mf-menu="write"]', '[data-mf-menu-panel="write"]'],
      after: async (h) => { await h.click('[data-mf-menu="write"]') },
    },
    {
      file: 'microfreak-auto', note: 'Auto on, its (i)',
      run: async (h) => { await h.click('[data-mf-auto]'); await h.click('[data-mf-auto-info]'); await h.waitFor('[data-mf-auto-modal]') },
      shot: '[data-modal-panel]',
      after: async (h) => { await closeModal(h); await h.click('[data-mf-auto]') },
    },
    {
      file: 'microfreak-seq', note: 'SEQ on the display',
      run: async (h) => { await h.hover('.mf-display') },
      shot: ['.mf-display'], pad: 14,
    },
    {
      file: 'microfreak-sequence-generator', note: "the preset's Seq A in the Sequence Generator",
      run: async (h) => { await h.click('[data-mf-seq-load]'); await h.waitFor('[data-mf-seq-step]') },
      shot: '[data-mf-panel-seq]',
    },
    {
      file: 'microfreak-my-presets', note: 'My presets › Find',
      run: async (h) => { await h.click('[data-mf-my-presets]'); await h.click('[data-mf-find]'); await h.waitFor('[data-mf-preset-delete]', 60000) },
      shot: '[data-modal-panel]',
      after: closeModal,
    },
  ],
}
