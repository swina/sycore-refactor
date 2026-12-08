// MIDI Devices guide (docs/guides/SYCORE_MIDI_DEVICES.md): the panel opened from the MIDI Flow workspace, on the
// demo state (data/demo-state.json) with its MIDI ports virtual (virtual-midi.js). Cards by the demo's names.
import base from './midi-flow.mjs'

const PANEL = '[data-midi-devices]'

export default {
  ...base,
  guide: 'docs/guides/SYCORE_MIDI_DEVICES.md',
  dir: 'public/help/guides/midi-devices',
  prefix: 'midi-devices-',
  async setup(h) {
    await base.setup(h)
    await h.click('[data-midi-flow] button[title="Open MIDI Devices panel"]')
    await h.waitFor(PANEL); await h.wait(1200)
  },
  scenes: [
    { file: 'midi-devices-panel', note: 'The panel', shot: PANEL, pad: 0 },
    { file: 'midi-devices-device', note: 'A registered device (S-1)', shot: '[data-device-card="S-1"]', pad: 6,
      run: async (h) => { await h.page.locator('[data-device-card="S-1"]').scrollIntoViewIfNeeded(); await h.wait(300) } },
    { file: 'midi-devices-virtual', note: 'A virtual instrument (E-MU X3 MULTI)', shot: '[data-virtual-card="E-MU X3 MULTI"]', pad: 6,
      run: async (h) => { await h.page.locator('[data-virtual-card="E-MU X3 MULTI"]').scrollIntoViewIfNeeded(); await h.wait(300) } },
  ],
}
