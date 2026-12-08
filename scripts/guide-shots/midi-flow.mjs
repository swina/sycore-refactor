// MIDI Flow guide (docs/guides/SYCORE_MIDI_FLOW.md): the MIDI Flow workspace on the demo state (data/demo-state.json:
// SY_DEMO_EXPORT() of a real setup) with its MIDI ports virtual (virtual-midi.js). The scenes use the demo's setup
// (its nodes and cables by name): without the demo state they fail.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const unit = JSON.parse(readFileSync(join(here, 'data/microfreak-unit.json'), 'utf8'))
const virtual = readFileSync(join(here, 'virtual-midi.js'), 'utf8')

const PANEL = '[data-midi-flow]'
// a cable's filter button, by its ends' names
const cable = (from, to) => `[data-cable-filter="${from} → ${to}"]`

export default {
  guide: 'docs/guides/SYCORE_MIDI_FLOW.md',
  dir: 'public/help/guides/midi-flow',
  prefix: 'midi-flow-',
  url: '/',
  demo: 'scripts/guide-shots/data/demo-state.json',
  viewport: { width: 1920, height: 1080 }, scale: 1,
  storage: { SYCORE_MF_WELCOME_DONE: '1' },
  initScripts: (state) => [`${virtual}\ninstallVirtualMidi({ unit: ${JSON.stringify(unit)}, ports: ${JSON.stringify(state?.midiPorts ?? { inputs: [], outputs: [] })} });`],
  async setup(h) {
    await h.wait(6000)
    await h.press('Escape'); await h.wait(800)            // Home closed
    await h.page.keyboard.press('Alt+1'); await h.wait(2500) // the MIDI Flow workspace
    await h.waitFor(PANEL)
  },
  scenes: [
    { file: 'midi-flow-routing', note: 'Routing: devices, canvas, apps', shot: PANEL, pad: 0 },
    { file: 'midi-flow-device', note: 'A device card (S-1)', shot: '[data-flow-node="S-1"]', pad: 12 },
    { file: 'midi-flow-virtual', note: 'A virtual instrument card (E-MU X3 MULTI), opened',
      run: async (h) => { await h.click('[data-flow-node="E-MU X3 MULTI"] button[title="Show full device card"]'); await h.wait(500)
        // over the nodes below it (the card opened covers them)
        await h.page.evaluate(() => { document.querySelector('[data-flow-node="E-MU X3 MULTI"]').style.zIndex = '10' }) },
      shot: '[data-flow-node="E-MU X3 MULTI"]', pad: 12,
      after: async (h) => { await h.click('[data-flow-node="E-MU X3 MULTI"] button[title="Show header only"]'); await h.wait(300) } },
    { file: 'midi-flow-cable', note: 'A cable\'s filter: Chord Sequencer → E-MU X3 MULTI on CH 5–7',
      run: async (h) => { await h.click(cable('Chord Sequencer', 'E-MU X3 MULTI')); await h.waitFor('[data-cable-popover]') },
      shot: '[data-cable-popover]', pad: 10,
      after: async (h) => { await h.click('[data-cable-popover] button'); await h.wait(300) } },
    { file: 'midi-flow-setups', note: 'Saved setups (folder menu)',
      run: async (h) => { await h.click('[data-flow-configs]'); await h.waitFor('[data-flow-configs-menu]') },
      shot: ['[data-flow-configs]', '[data-flow-configs-menu]'], pad: 8,
      after: async (h) => { await h.page.mouse.click(700, 700); await h.wait(300) } },
    { file: 'midi-flow-control', note: 'Control: control sets and controllers',
      run: async (h) => {
        await h.click('[data-flow-tab="control"]'); await h.page.mouse.move(900, 1000); await h.wait(1000)
        await h.click('[data-midi-flow] button:has-text("Launchpad Mini")'); await h.page.mouse.move(900, 1000); await h.wait(800)
      },
      shot: PANEL, pad: 0 },
  ],
}
