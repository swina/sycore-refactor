// AI Agent guide (docs/guides/SYCORE_MODULE_MANAGER.md): the AI Agent panel (APPS › System), on the demo state.
import base from './midi-flow.mjs'

const PANEL = '[data-ai-settings]'
const open = (h, id) => h.page.evaluate((id) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel(id), id)

export default {
  ...base,
  guide: 'docs/guides/SYCORE_MODULE_MANAGER.md',
  dir: 'public/help/guides/ai-agent',
  prefix: 'ai-agent-',
  async setup(h) {
    await base.setup(h)
    await open(h, 'ai-agent'); await h.waitFor(PANEL); await h.wait(800)
  },
  scenes: [
    { file: 'ai-agent-settings', note: 'The AI Agent panel', shot: PANEL, pad: 0 },
  ],
}
