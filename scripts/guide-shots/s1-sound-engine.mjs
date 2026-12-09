// Roland S-1 Sound Engine guide (docs/guides/SYCORE_SOUND_ENGINE_S1.md): the Sound Design workspace on the demo state
// (data/demo-state.json, its MIDI ports virtual) with the S-1 picked in Sound Devices → the Sound Engine in the middle.
import base from './midi-flow.mjs'

const ENGINE = '[data-s1-engine]'
const tab = (name) => `${ENGINE} [data-s1-tabs] button:has-text("${name}")`

export default {
  ...base,
  guide: 'docs/guides/SYCORE_SOUND_ENGINE_S1.md',
  dir: 'public/help/guides/sound-design',
  prefix: 's1-',
  async setup(h) {
    await h.wait(6000)
    await h.press('Escape'); await h.wait(800)              // Home closed
    await h.page.keyboard.press('Alt+5'); await h.wait(2500) // the Sound Design workspace
    await h.click('button[title^="S-1 — opens the Sound Engine"]'); await h.wait(1500)
    await h.waitFor(ENGINE)
    await h.page.mouse.move(960, 1000); await h.wait(300)  // no tooltip
  },
  scenes: [
    { file: 's1-generate', note: 'Controls hidden: Generate and the current type', shot: ENGINE, pad: 0,
      run: async (h) => {
        if (!(await h.page.locator(`${ENGINE} p:has-text("Current Type")`).count())) { await h.click(`${ENGINE} button:has-text("Hide Controls")`); await h.wait(800) }
      } },
    { file: 's1-types', note: 'Sound Types: the type Generate uses',
      run: async (h) => { await h.click(`${ENGINE} p:has-text("Current Type")`); await h.waitFor('[data-sound-types]'); await h.wait(800) },
      shot: '[data-sound-types]', pad: 0,
      after: async (h) => { await h.click('[data-sound-types] button >> nth=0'); await h.wait(500) } },
    { file: 's1-workspace', note: 'Sound Design with the S-1 picked',
      run: async (h) => { await h.click(tab('Grid')); await h.page.mouse.move(960, 1000); await h.wait(800) }, shot: 'body', pad: 0 },
    { file: 's1-header', note: 'Sound identity, actions, modulation', shot: `${ENGINE} [data-s1-header]`, pad: 0 },
    { file: 's1-grid', note: 'Grid: every section at once',
      run: async (h) => { await h.click(tab('Grid')); await h.wait(800) }, shot: ENGINE, pad: 0 },
    { file: 's1-filter', note: 'A section (FILTER): its visualizer and controls',
      run: async (h) => { await h.click(tab('Filter')); await h.wait(1000) }, shot: ENGINE, pad: 0 },
    { file: 's1-flow', note: 'FLOW: the signal path and the patch notes',
      run: async (h) => { await h.click(tab('Flow')); await h.wait(1000) }, shot: ENGINE, pad: 0 },
    { file: 's1-sound-library', note: 'Multi Sound: the S-1 Sound Library bank (the sound engine\'s sounds)',
      run: async (h) => {
        const lib = '[data-multi-sound] button:has-text("Sound Library")'
        await h.waitFor(lib); await h.click(lib); await h.page.mouse.move(960, 1000); await h.wait(800)
      },
      shot: '[data-multi-sound]', pad: 0 },
  ],
}
