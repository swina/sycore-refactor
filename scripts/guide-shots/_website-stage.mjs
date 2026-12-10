// Website (SYS.03 Creative continuity): Studio on the demo state, the Rig Controller on each Launchpad page
// (Rig → Studio → Step → Looper, its header's Page chip). The site cross-fades them.
// Not a guide's: `npm run guide:shots -- _website-stage` (a leading _ keeps it out of the default run).
import ws from './workspaces.mjs'

const studio = async (h) => { await h.page.keyboard.press('Alt+2'); await h.wait(2500) }
const page = (label) => async (h) => {
  for (let i = 0; i < 4; i++) {
    const t = (await h.page.textContent('[data-rig-lp-page]'))?.trim() ?? ''
    if (t.toLowerCase().endsWith(label.toLowerCase())) break
    await h.click('[data-rig-lp-page]'); await h.page.mouse.move(960, 1000); await h.wait(700)
  }
  await h.page.mouse.move(960, 1000); await h.wait(1200)
}

export default {
  ...ws,
  guide: null,
  dir: 'website/public/help/home',
  prefix: 'stage-',
  scenes: [
    { file: 'stage-rig', note: 'Studio · Launchpad page Rig', run: async (h) => { await h.press('Escape'); await studio(h); await page('Rig')(h) }, shot: 'body', pad: 0 },
    { file: 'stage-studio', note: 'Launchpad page Studio', run: page('Studio'), shot: 'body', pad: 0 },
    { file: 'stage-step', note: 'Launchpad page Step', run: page('Step'), shot: 'body', pad: 0 },
    { file: 'stage-looper', note: 'Launchpad page Looper', run: page('Looper'), shot: 'body', pad: 0,
      after: page('Rig') },
  ],
}
