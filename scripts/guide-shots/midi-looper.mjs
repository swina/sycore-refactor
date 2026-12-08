// MIDI Looper guide (docs/guides/SYCORE_MIDI_LOOPER.md): the MIDI Looper app and the Rig's Launchpad Looper page on
// the demo state (data/demo-state.json) with its MIDI ports virtual (virtual-midi.js). The tracks are set up here
// (names, sources / targets, parts with loops and presets, a track linked to the Drum Machine), then played.
import base from './midi-flow.mjs'

const PANEL = '[data-midi-looper]'
const KB = 'Launchkey MK4 49 MIDI', X3 = 'E-MU X3 MULTI'

/** A loop of `bars` bars: notes [sixteenth, length, pitch]. */
const loop = (bars, notes) => ({ steps: bars * 16, sustain: [], notes: notes.map(([s, len, pitch]) => ({ s, len, pitch, velocity: 96 })) })
const preset = (program, soundName) => ({ program, bank: null, soundName, category: null, msb: 0, lsb: 0 })
const chords = (root) => [0, 16, 32, 48].flatMap((s, k) => [0, 3, 7].map(i => [s + 0.2, 14, root + [0, 5, 3, 7][k] + i]))

/** The demo looper: put straight into the engine (window.__syLooper), as if played. */
function setupLooper({ KB, X3, tracks }) {
  const L = window.__syLooper
  L.stopAll()
  for (const t of tracks) {
    L.setConfig(t.i, { name: t.name, link: t.link ?? '', source: { device: t.link ? '' : KB, channel: -1 }, target: { device: t.link ? '' : X3, channel: t.ch ?? t.i } })
    for (const [p, part] of Object.entries(t.parts ?? {})) {
      L.setPart(t.i, +p, { mode: part.mode ?? 'beats', bars: part.bars, channel: part.channel ?? null })
      const tp = L.state.tracks[t.i].parts[+p]
      tp.loop = part.loop; tp.preset = part.preset ?? null
    }
    L.selectPart(t.i, t.sel ?? 0)
  }
  L.setThru(0)
}

export default {
  ...base,
  guide: 'docs/guides/SYCORE_MIDI_LOOPER.md',
  dir: 'public/help/guides/midi-looper',
  prefix: 'midi-looper-',
  async setup(h) {
    await base.setup(h)
    await h.page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel('midi-looper'))
    await h.waitFor(PANEL); await h.wait(500)
    await h.page.evaluate(setupLooper, { KB, X3, tracks: [
      { i: 0, name: 'Chords', ch: 2, sel: 1, parts: {
        0: { bars: 4, loop: loop(4, chords(60)), preset: preset(12, 'Warm Piano') },
        1: { bars: 4, channel: 3, loop: loop(4, chords(60).map(([s, l, p]) => [s, l, p + 12])), preset: preset(48, 'Strings') },
      } },
      { i: 1, name: 'Bass line', ch: 1, parts: { 0: { bars: 2, loop: loop(2, [[0, 3, 36], [4, 2, 36], [8, 3, 43], [12, 2, 41], [16, 3, 39], [24, 4, 43]]), preset: preset(33, 'Finger Bass') } } },
      { i: 2, name: 'Perc', ch: 9, parts: {
        0: { bars: 1, loop: loop(1, [[2, 1, 70], [6, 1, 70], [10, 1, 70], [14, 1, 75]]) },
        1: { bars: 1, loop: loop(1, [[0, 1, 76], [3, 1, 77], [8, 1, 76], [11, 1, 77]]) },
        2: { mode: 'free', bars: 4 },
      } },
      { i: 3, name: 'Lead', ch: 4, parts: { 0: { bars: 8 } } },
      { i: 7, name: '', link: 'drum' },
    ] })
    // played: Chords A and Perc A, Bass on the next bar
    await h.page.evaluate(() => { const L = window.__syLooper; L.toggle(0, 0); L.toggle(1, 0); L.toggle(2, 0) })
    await h.wait(3500)
  },
  scenes: [
    { file: 'midi-looper-panel', note: 'The app: 8 tracks, their parts, one linked to the Drum Machine', shot: PANEL, pad: 0 },
    { file: 'midi-looper-track', note: 'A track: parts A–H, the part B selected (its own channel, its preset)', shot: '[data-looper-track="1"]', pad: 6 },
    { file: 'midi-looper-recording', note: 'Recording: Lead A, 8 bars, the meter', shot: '[data-looper-track="4"]', pad: 6,
      run: async (h) => {
        await h.page.evaluate(({ KB }) => { window.__syLooper.arm(3, 0); window.__midiIn(KB, [0x90, 72, 100]); setTimeout(() => window.__midiIn(KB, [0x80, 72, 0]), 400) }, { KB })
        await h.wait(6200)
      } },
    { file: 'midi-looper-launchpad', note: 'The Rig\'s Launchpad, Looper page', shot: '[data-rig-launchpad]', pad: 8,
      run: async (h) => {
        await h.page.evaluate(() => { const ui = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui'); ui.isMidiLooperOpen = false; ui.openPanel('rig-controller') })
        await h.waitFor('[data-lp-top="5"]'); await h.wait(400)
        // the Page button: top 6 (Default layout) or side 6 (Live layout: the round buttons swapped)
        const live = !/page/i.test(await h.page.locator('[data-lp-top="5"]').getAttribute('title'))
        const page = h.page.locator(`[data-lp-${live ? 'side' : 'top'}="5"]`)
        for (let k = 0; k < 4 && (await page.getAttribute('data-lp-color')) !== 'greenFlash'; k++) {
          await page.dispatchEvent('pointerdown', { button: 0 }); await page.dispatchEvent('pointerup', { button: 0 }); await h.wait(200)
        }
        await h.wait(1500)
      } },
  ],
}
