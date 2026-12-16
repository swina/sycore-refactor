// A check, not a guide: Controller Designer MIDI Learn from a port named like a Windows MIDI Services USB device
// ("USBMidi2-ACX", a nanoKONTROL sending on CH 3) — npm run guide:shots -- _check-designer
import base from './midi-flow.mjs'
const PORT = 'USBMidi2-ACX'
export default { ...base, dir: 'scripts/guide-shots/_probe', prefix: 'probe-',
  initScripts: (state) => {
    const ports = state?.midiPorts ?? { inputs: [], outputs: [] }
    return base.initScripts({ ...state, midiPorts: { inputs: [...ports.inputs, PORT], outputs: [...ports.outputs, PORT] } })
  },
  async setup(h) {
    await base.setup(h)
    await h.page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel('controller-designer'))
    await h.waitFor('[data-designer-canvas]'); await h.wait(800)
  },
  scenes: [{ file: 'probe-designer', note: 'p', shot: '[data-designer-canvas]', pad: 0, run: async (h) => {
    const p = h.page
    p.on('console', m => { if (/error/i.test(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 300)) })
    p.on('dialog', d => d.accept('nanoKONTROL'))
    await p.locator('button[title="New preset"]').first().click().catch(() => console.log('no new btn'))
    await h.wait(600)
    const devSel = p.locator('select[title="Assign to MIDI device"]')
    await devSel.selectOption(PORT); await h.wait(400)
    await p.locator('button', { hasText: /^\s*Slider\s*$/i }).first().click()
    const box = await p.locator('[data-designer-canvas]').boundingBox()
    await p.mouse.click(box.x + 300, box.y + 150); await h.wait(400)
    const id = await p.locator('[data-designer-ctrl]').last().getAttribute('data-designer-ctrl')
    console.log('CTRL', id, 'count', await p.locator('[data-designer-ctrl]').count())
    await p.locator(`[data-designer-ctrl="${id}"]`).click({ button: 'right' }); await h.wait(300)
    await p.locator('button', { hasText: /^\s*MIDI Learn\s*$/ }).last().click(); await h.wait(200)
    await p.evaluate((P) => window.__midiIn(P, [0xb2, 2, 40]), PORT)
    await h.wait(1500)
    const cb = await p.locator(`[data-designer-ctrl="${id}"]`).boundingBox()
    await p.mouse.click(cb.x + 4, cb.y + cb.height - 4); await h.wait(400)
    console.log('LABEL', JSON.stringify(await p.evaluate(() => document.body.innerText.match(/(CC|Note) \d+ · Right-click|Set CC or Note#/g))))
    const enabledBefore = await p.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').enabledControllerDesignerPresetIds)
    console.log('ENABLED', JSON.stringify(enabledBefore))
    // move it: the control follows?
    await p.evaluate((P) => { window.__midiIn(P, [0xb2, 2, 100]) }, PORT); await h.wait(300)
    console.log('VALUE', await p.locator(`[data-designer-ctrl="${id}"]`).innerText())
    await h.wait(2500) // debounced save (1.5 s)
    await p.reload(); await h.wait(6000)
    await p.keyboard.press('Escape'); await h.wait(500)
    await p.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel('controller-designer'))
    await h.wait(1500)
    const presetSel = p.locator('select').filter({ has: p.locator('option', { hasText: 'nanoKONTROL' }) }).first()
    await presetSel.selectOption({ label: 'nanoKONTROL' }).catch(e => console.log('no preset after reload', e.message.slice(0, 80)))
    await h.wait(800)
    const still = await p.locator(`[data-designer-ctrl="${id}"]`).count()
    console.log('AFTER_RELOAD ctrl present:', still)
    if (still) {
      const cb2 = await p.locator(`[data-designer-ctrl="${id}"]`).boundingBox()
      await p.mouse.click(cb2.x + 4, cb2.y + cb2.height - 4); await h.wait(400)
      console.log('LABEL_RELOAD', JSON.stringify(await p.evaluate(() => document.body.innerText.match(/(CC|Note) \d+ · Right-click|Set CC or Note#/g))))
    }
  } }],
}
