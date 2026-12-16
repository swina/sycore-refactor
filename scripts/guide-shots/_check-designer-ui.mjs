// A check, not a guide: Controller Designer — Shift+click multi-select, caption under the control, text box
// npm run guide:shots -- _check-designer-ui
import base from './midi-flow.mjs'
export default { ...base, dir: 'scripts/guide-shots/_probe', prefix: 'probe-',
  async setup(h) {
    await base.setup(h)
    await h.page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel('controller-designer'))
    await h.waitFor('[data-designer-canvas]'); await h.wait(800)
  },
  scenes: [{ file: 'probe-designer-ui', note: 'p', shot: '[data-designer-canvas]', pad: 0, run: async (h) => {
    const p = h.page
    p.on('console', m => { if (/error/i.test(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 300)) })
    p.on('dialog', d => d.accept('UI check'))
    await p.locator('button[title="New preset"]').first().click(); await h.wait(500)
    const box = await p.locator('[data-designer-canvas]').boundingBox()
    await p.locator('button', { hasText: /^\s*Encoder\s*$/i }).first().click()
    await p.mouse.click(box.x + 100, box.y + 100); await h.wait(200)
    await p.mouse.click(box.x + 200, box.y + 100); await h.wait(200)
    await p.locator('button', { hasText: /^\s*Text\s*$/i }).first().click()
    await p.mouse.click(box.x + 320, box.y + 100); await h.wait(300)
    const ids = await p.locator('[data-designer-ctrl]').evaluateAll(els => els.map(e => e.getAttribute('data-designer-ctrl')))
    console.log('COUNT', ids.length)
    // write in the text box
    await p.locator('[data-designer-text]').dblclick(); await h.wait(200)
    await p.keyboard.type('Bank A: pads 1-4 drums\nK1 = cutoff'); await h.wait(200)
    await p.keyboard.press('Escape'); await h.wait(300)
    // the text box: font +, colours
    await p.locator('[data-designer-text]').click(); await h.wait(150)
    for (let k = 0; k < 3; k++) await p.locator('[data-font-plus]').click()
    await p.locator('[data-text-bg]').evaluate(el => { el.value = '#1e3a8a'; el.dispatchEvent(new Event('input', { bubbles: true })) })
    await p.locator('[data-text-color]').evaluate(el => { el.value = '#fde047'; el.dispatchEvent(new Event('input', { bubbles: true })) })
    await h.wait(200)
    console.log('TEXTSTYLE', await p.locator('[data-designer-text]').evaluate(el => el.getAttribute('style')))
    // Edit off (Esc: selection, then Edit): a click on the canvas places nothing
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await h.wait(200)
    console.log('EDIT', await p.locator('[data-designer-edit]').getAttribute('title'))
    await p.mouse.click(box.x + 600, box.y + 300); await h.wait(300)
    console.log('COUNT AFTER CLICK, EDIT OFF', await p.locator('[data-designer-ctrl]').count())
    console.log('TEXT', JSON.stringify(await p.locator('[data-designer-text]').innerText()))
    // shift+click the two encoders
    await p.locator(`[data-designer-ctrl="${ids[0]}"]`).click({ position: { x: 30, y: 40 } }); await h.wait(150)
    await p.locator(`[data-designer-ctrl="${ids[1]}"]`).click({ position: { x: 30, y: 40 }, modifiers: ['Shift'] }); await h.wait(300)
    console.log('BAR', JSON.stringify(await p.evaluate(() => (document.body.innerText.match(/\d+ selected[^\n]*/i) || [''])[0])))
    console.log('CAPTIONS', JSON.stringify(await p.locator('[data-designer-caption]').allInnerTexts()))
    await h.wait(300)
  } }],
}
