// A check, not a guide: the MIDI Looper on the virtual ports (npm run guide:shots -- _check-looper) — Beats 1 bar
// recorded and looped on time, Stop on the next bar with no note left on, Free, Stop all, Thru, the meter, parts
// (B recorded, A started on the bar), the Rig's Launchpad Looper page (pads, the bar meter on the side buttons).
import base from './midi-flow.mjs'
const SRC = 'MIDIWIN (A)', DST = 'MIDI WIN 2 (B)'
export default { ...base, dir: 'scripts/guide-shots/_probe', prefix: 'probe-',
  async setup(h) {
    await base.setup(h)
    await h.page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel('midi-looper'))
    await h.waitFor('[data-midi-looper]'); await h.wait(500)
  },
  scenes: [{ file: 'probe-looper', note: 'p', shot: '[data-midi-looper]', pad: 0, run: async (h) => {
    h.page.on('console', m => { if (/error|looper/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)) })
    const row = '[data-looper-track="1"]'
    const sel = h.page.locator(`${row} select:not([data-looper-link]):not([data-looper-part-ch])`)
    await sel.nth(0).selectOption('beats'); await sel.nth(1).selectOption('1')
    await sel.nth(2).selectOption(SRC); await sel.nth(4).selectOption(DST); await sel.nth(5).selectOption('2')
    const bpm = await h.page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi').currentBpm)
    console.log('BPM', bpm)
    await h.click(`${row} [data-looper-rec]`)
    await h.page.evaluate(() => { window.__midiLog = [] })
    // 4 quarter notes (one bar), played now
    const res = await h.page.evaluate(async ({ SRC, bpm }) => {
      const q = 60000 / bpm
      const t0 = performance.now()
      const pitches = [60, 62, 64, 65]
      for (let k = 0; k < 4; k++) {
        const t = t0 + k * q
        while (performance.now() < t) await new Promise(r => setTimeout(r, 2))
        window.__midiIn(SRC, [0x90, pitches[k], 100])
        await new Promise(r => setTimeout(r, q * 0.5))
        window.__midiIn(SRC, [0x80, pitches[k], 0])
      }
      return { t0, q }
    }, { SRC, bpm })
    console.log('DBG1', JSON.stringify(await h.page.evaluate(() => window.__syLooper._debug())))
    await h.wait(res.q * 4 * 2.6)
    console.log('DBG2', JSON.stringify(await h.page.evaluate(() => window.__syLooper._debug())))
    const out = await h.page.evaluate(({ DST }) => window.__midiLog.filter(m => m.name === DST), { DST })
    const ons = out.filter(m => (m.data[0] & 0xf0) === 0x90 && m.data[2] > 0).map(m => ({ p: m.data[1], ch: (m.data[0] & 15) + 1, dt: Math.round(m.at - res.t0) }))
    console.log('ONS', JSON.stringify(ons))
    // stop track 1: on the next bar
    const tStop = await h.page.evaluate(() => performance.now())
    await h.click(`${row} [data-looper-play]`)
    await h.wait(res.q * 4 * 1.5)
    const after = await h.page.evaluate(({ DST, tStop }) => window.__midiLog.filter(m => m.name === DST && (m.data[0] & 0xf0) === 0x90 && m.data[2] > 0 && m.at > tStop).map(m => Math.round(m.at - tStop)), { DST, tStop })
    const offsAfter = await h.page.evaluate(({ DST }) => { const ons = {}; for (const m of window.__midiLog.filter(x => x.name === DST)) { const on = (m.data[0] & 0xf0) === 0x90 && m.data[2] > 0; ons[m.data[1]] = (ons[m.data[1]] ?? 0) + (on ? 1 : -1) } return ons }, { DST })
    console.log('AFTER_STOP_ONS(ms after click)', JSON.stringify(after), 'BALANCE', JSON.stringify(offsAfter), 'STATE', await h.page.evaluate(() => window.__syLooper.state.tracks[0].play))
    // Free on track 2: 3 notes over ~1.3 bars, arm again → 1 bar
    const row2 = '[data-looper-track="2"]'
    const sel2 = h.page.locator(`${row2} select:not([data-looper-link]):not([data-looper-part-ch])`)
    await sel2.nth(0).selectOption('free'); await sel2.nth(1).selectOption(SRC); await sel2.nth(3).selectOption(DST)
    await h.click(`${row2} [data-looper-rec]`)
    await h.page.evaluate(async ({ SRC, q }) => {
      for (const [k, p] of [[0, 48], [2, 50], [5, 52]]) {
        await new Promise(r => setTimeout(r, k === 0 ? 0 : q * (k === 2 ? 2 : 3)))
        window.__midiIn(SRC, [0x90, p, 90]); await new Promise(r => setTimeout(r, 100)); window.__midiIn(SRC, [0x80, p, 0])
      }
      await new Promise(r => setTimeout(r, q * 0.2))
    }, { SRC, q: res.q })
    await h.click(`${row2} [data-looper-rec]`)
    await h.wait(300)
    console.log('FREE', JSON.stringify(await h.page.evaluate(() => { const t = window.__syLooper.state.tracks[1]; return { play: t.play, steps: t.loop?.steps, notes: t.loop?.notes.map(n => [n.pitch, +n.s.toFixed(2)]) } })), await h.page.evaluate(() => window.__syLooper.state.message))
    await h.click('[data-looper-stop-all]'); await h.wait(300)
    console.log('STOPALL', await h.page.evaluate(() => JSON.stringify(window.__syLooper._debug())))
    // Thru on track 3, not armed: a note from its source reaches its target
    const row3 = '[data-looper-track="3"]'
    const sel3 = h.page.locator(`${row3} select:not([data-looper-link]):not([data-looper-part-ch])`)
    await sel3.nth(2).selectOption(SRC); await sel3.nth(4).selectOption('MIDI WIN 3 (A)')
    await h.click(`${row3} [data-looper-thru]`)
    await h.page.evaluate(() => { window.__midiLog = [] })
    await h.page.evaluate(({ SRC }) => { window.__midiIn(SRC, [0x90, 70, 99]); window.__midiIn(SRC, [0x80, 70, 0]) }, { SRC })
    await h.wait(100)
    console.log('THRU', JSON.stringify(await h.page.evaluate(() => window.__midiLog.map(m => [m.name, m.data]))), 'thru track', await h.page.evaluate(() => window.__syLooper.state.thru))
    // names; then track 4 recording 4 bars, caught half way (the picture)
    await h.page.locator('[data-looper-track="1"] [data-looper-name]').fill('Chords'); await h.page.keyboard.press('Enter')
    await h.page.locator('[data-looper-track="2"] [data-looper-name]').fill('Bass line'); await h.page.keyboard.press('Enter')
    await h.click(`${row} [data-looper-play]`)
    const row4 = '[data-looper-track="4"]'
    const sel4 = h.page.locator(`${row4} select:not([data-looper-link]):not([data-looper-part-ch])`)
    await sel4.nth(1).selectOption('4'); await sel4.nth(2).selectOption(SRC); await sel4.nth(4).selectOption(DST)
    await h.click(`${row4} [data-looper-rec]`)
    await h.page.evaluate(({ SRC }) => { window.__midiIn(SRC, [0x90, 55, 90]); setTimeout(() => window.__midiIn(SRC, [0x80, 55, 0]), 300) }, { SRC })
    await h.wait(res.q * 4 * 1.55)
    console.log('PARTS', JSON.stringify(await h.page.evaluate(({ DST }) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi').partChannels(DST), { DST })))
    console.log('METER4', (await h.page.locator('[data-looper-meter="4"]').innerText()).replace(/\s+/g, ' '), '| METER1', (await h.page.locator('[data-looper-meter="1"]').innerText()).replace(/\s+/g, ' '))
    // ── parts: track 1 part B recorded (1 bar), then A started while B plays → A takes over on the bar
    await h.click('[data-looper-stop-all]'); await h.wait(300)
    await h.page.locator(`${row} [data-looper-part="B"]`).click()
    await sel.nth(0).selectOption('beats'); await sel.nth(1).selectOption('1')
    await h.click(`${row} [data-looper-rec]`)
    await h.page.evaluate(async ({ SRC, q }) => {
      for (const p of [72, 74]) { window.__midiIn(SRC, [0x90, p, 100]); await new Promise(r => setTimeout(r, q * 0.5)); window.__midiIn(SRC, [0x80, p, 0]); await new Promise(r => setTimeout(r, q * 1.5)) }
    }, { SRC, q: res.q })
    await h.wait(res.q * 4 * 0.5)
    const pB = await h.page.evaluate(() => { const t = window.__syLooper.state.tracks[0]; return { cur: t.cur, sel: t.sel, A: t.parts[0].loop?.notes.length, B: t.parts[1].loop?.notes.map(n => n.pitch) } })
    console.log('PART_B', JSON.stringify(pB))
    await h.page.evaluate(() => { window.__midiLog = [] })
    const tSw = await h.page.evaluate(() => performance.now())
    await h.page.locator(`${row} [data-looper-part="A"]`).dblclick()
    console.log('QUEUED', await h.page.evaluate(() => { const t = window.__syLooper.state.tracks[0]; return JSON.stringify({ play: t.play, cur: t.cur, next: t.next }) }))
    await h.wait(res.q * 4 * 2.2)
    const sw = await h.page.evaluate(({ DST, tSw }) => window.__midiLog.filter(m => m.name === DST && (m.data[0] & 0xf0) === 0x90 && m.data[2] > 0).map(m => [m.data[1], Math.round(m.at - tSw)]), { DST, tSw })
    console.log('SWITCH', JSON.stringify(sw), 'cur', await h.page.evaluate(() => window.__syLooper.state.tracks[0].cur))
    // ── the Rig's Launchpad, Looper page: pads, the bar meter
    await h.page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').openPanel('rig-controller'))
    await h.waitFor('[data-lp-top="5"]'); await h.wait(300)
    // the layout: Default (top = top) or Live (the round buttons swapped: the Page button and the meter change places)
    const live = !/page/i.test(await h.page.locator('[data-lp-top="5"]').getAttribute('title'))
    const TOP = live ? 'side' : 'top', SIDE = live ? 'top' : 'side'
    console.log('LAYOUT', live ? 'live' : 'default')
    for (let k = 0; k < 4; k++) {
      if (await h.page.locator(`[data-lp-${TOP}="5"]`).getAttribute('data-lp-color') === 'greenFlash') break
      const b = h.page.locator(`[data-lp-${TOP}="5"]`); await b.dispatchEvent('pointerdown', { button: 0 }); await b.dispatchEvent('pointerup', { button: 0 }); await h.wait(150)
    }
    const col = async (sel) => h.page.locator(sel).getAttribute('data-lp-color')
    const meterNow = async () => (await Promise.all([0,1,2,3,4,5,6,7].map(r => col(`[data-lp-${SIDE}="${r}"]`)))).join(' ')
    console.log('LP_PAGE', await col(`[data-lp-${TOP}="5"]`), '| T1 A,B', await col('[data-lp-pad="0-0"]'), await col('[data-lp-pad="1-0"]'), '| T2 A', await col('[data-lp-pad="0-1"]'), '| METER', await meterNow())
    // T5 part C on the Launchpad: record 2 bars (Beats 2 set on the panel? the part's default is 4)
    await h.page.evaluate(() => window.__syLooper.setPart(4, 2, { mode: 'beats', bars: 4 }))
    await h.page.evaluate(({ SRC }) => window.__syLooper.setConfig(4, { source: { device: SRC } }), { SRC })
    const pad = h.page.locator('[data-lp-pad="2-4"]'); await pad.dispatchEvent('pointerdown', { button: 0 }); await pad.dispatchEvent('pointerup', { button: 0 })
    await h.wait(100)
    console.log('LP_ARMED', await col('[data-lp-pad="2-4"]'), await h.page.evaluate(() => window.__syLooper.state.message))
    await h.page.evaluate(({ SRC }) => { window.__midiIn(SRC, [0x90, 40, 100]); setTimeout(() => window.__midiIn(SRC, [0x80, 40, 0]), 200) }, { SRC })
    await h.wait(120)
    console.log('LP_RECORDING pad', await col('[data-lp-pad="2-4"]'), '(redFlash expected)')
    const meters = []
    for (let k = 0; k < 5; k++) { await h.wait(res.q * 4); meters.push(await meterNow()) }
    console.log('LP_REC_METERS', JSON.stringify(meters), '| pad', await col('[data-lp-pad="2-4"]'))
    // ── track 8 linked to the Drum Machine: its column = the Drum's slots A–H
    await h.page.evaluate(() => window.__syLooper.setConfig(7, { link: 'drum' })); await h.wait(150)
    const drumCol = (await Promise.all([0,1,2,3,4,5,6,7].map(r => col(`[data-lp-pad="${r}-7"]`)))).join(' ')
    console.log('LINK_COLUMN', drumCol, '| title', await h.page.locator('[data-lp-pad="1-7"]').getAttribute('title'))
    const p8 = h.page.locator('[data-lp-pad="1-7"]'); await p8.dispatchEvent('pointerdown', { button: 0 }); await h.wait(80); await p8.dispatchEvent('pointerup', { button: 0 })
    await h.wait(res.q * 4 * 1.3)
    console.log('LINK_PRESSED', await col('[data-lp-pad="1-7"]'), '| drum', await h.page.evaluate(() => { const d = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('drumMachine'); return d ? JSON.stringify({ playing: d.isPlaying, pattern: d.currentPattern ?? d.activePattern ?? d.patternIndex }) : 'no store' }))
    // the Thru's column: empty pads dim red; the display names it · CFG (top 4) opens / closes the app
    const thruCol = await h.page.evaluate(() => window.__syLooper.state.thru)
    console.log('THRU_COLUMN', thruCol, await col(`[data-lp-pad="7-${thruCol}"]`), '| other', await col(`[data-lp-pad="7-${(thruCol + 1) % 7}"]`), '|', await h.page.evaluate(() => [...document.querySelectorAll('.text-emerald-300')].map(e => e.textContent).find(t => /Thru/.test(t)) ?? 'no display'))
    const cfg = h.page.locator(`[data-lp-${TOP}="3"]`)
    console.log('CFG', await cfg.getAttribute('title'))
    await h.page.evaluate(() => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui').isMidiLooperOpen = false }); await h.wait(100)
    await cfg.dispatchEvent('pointerdown', { button: 0 }); await cfg.dispatchEvent('pointerup', { button: 0 }); await h.wait(300)
    console.log('CFG_OPEN', await h.page.locator('[data-midi-looper]').count(), await col(`[data-lp-${TOP}="3"]`))
    // side 5–8: Fill, Auto, Repeat, DJ (as on the Rig page)
    const sideTxt = await Promise.all([4,5,6,7].map(async r => `${(await h.page.locator(`[data-lp-${SIDE}="${r}"]`).getAttribute('title')).split(' · ').pop()}=${await col(`[data-lp-${SIDE}="${r}"]`)}`))
    const auto = h.page.locator(`[data-lp-${SIDE}="5"]`); await auto.dispatchEvent('pointerdown', { button: 0 }); await auto.dispatchEvent('pointerup', { button: 0 }); await h.wait(150)
    console.log('SIDE_5_8', sideTxt.join(' | '), '| Auto after press', await col(`[data-lp-${SIDE}="5"]`))
    // only the Drum Machine playing (no loop): the meter follows its bars, in phrases of 4
    await h.page.evaluate(() => window.__syLooper.stopAll()); await h.wait(200)
    const clk = []
    for (let k = 0; k < 5; k++) { clk.push((await Promise.all([0,1,2,3].map(r => col(`[data-lp-${SIDE}="${r}"]`)))).join(' ')); await h.wait(res.q * 4) }
    console.log('CLOCK_METER', JSON.stringify(clk), '| clockBar', await h.page.evaluate(() => window.__syLooper.state.clockBar))
    // ── presets per part: track 6 → DST; part A on CH7 with program 10, part B on CH8 with program 20; B → A: PC on the bar
    const setPc = (ch, program, name) => h.page.evaluate(({ DST, ch, program, name }) => {
      const m = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi')
      if (!m.routingConfig.registrations[DST]) m.addRegistration(DST)
      const r = m.routingConfig.registrations[DST]
      m.updateRegistration(DST, 'pcChannels', { ...(r.pcChannels ?? {}), [ch]: { program, bank: null, soundName: name, category: null, msb: 0, lsb: 0 } })
    }, { DST, ch, program, name })
    await h.page.evaluate(({ SRC, DST }) => { const L = window.__syLooper; L.stopAll(); L.setConfig(5, { source: { device: SRC }, target: { device: DST, channel: 5 } }); L.setPart(5, 0, { mode: 'beats', bars: 1, channel: 6 }); L.setPart(5, 1, { mode: 'beats', bars: 1, channel: 7 }) }, { SRC, DST })
    const rec1 = async (p, pitch) => {
      await h.page.evaluate(({ p }) => window.__syLooper.arm(5, p), { p })
      await h.page.evaluate(({ SRC, pitch }) => { window.__midiIn(SRC, [0x90, pitch, 100]); setTimeout(() => window.__midiIn(SRC, [0x80, pitch, 0]), 300) }, { SRC, pitch })
      await h.wait(res.q * 4 * 1.4)
    }
    await setPc(6, 10, 'Piano'); await rec1(0, 50)
    await setPc(7, 20, 'Strings'); await rec1(1, 52)
    console.log('PRESETS', JSON.stringify(await h.page.evaluate(() => window.__syLooper.state.tracks[5].parts.slice(0, 2).map(p => [p.channel, p.preset?.program, p.preset?.soundName, p.pc]))))
    await setPc(6, 99, 'Changed')   // the channel's preset changed meanwhile: A recalls its own
    await h.page.evaluate(() => { window.__midiLog = [] })
    await h.page.evaluate(() => window.__syLooper.toggle(5, 0))
    await h.wait(res.q * 4 * 1.6)
    const log = await h.page.evaluate(({ DST }) => { const l = window.__midiLog.filter(m => m.name === DST); const t0 = l[0]?.at ?? 0; return l.map(m => [m.data.map(b => b.toString(16)).join(' '), Math.round(m.at - t0)]).slice(0, 8) }, { DST })
    console.log('SWITCH_PC', JSON.stringify(log), '| ch7 now', await h.page.evaluate(({ DST }) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi').routingConfig.registrations[DST].pcChannels[6].program, { DST }))
    // ── selecting a part: the Virtual Device on its device / channel, its preset sent (none playing there)
    await h.page.evaluate(() => window.__syLooper.stopAll()); await h.wait(200)
    await setPc(7, 99, 'Other')
    await h.page.evaluate(() => { window.__midiLog = [] })
    await h.page.evaluate(() => window.__syLooper.selectPart(5, 1)); await h.wait(150)
    const vd = await h.page.evaluate(({ DST }) => { const p = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s; return { dev: p.get('virtualDevice').selectedDevice, ch: p.get('midi').routingConfig.registrations[DST].pcChannel, sent: window.__midiLog.filter(m => m.name === DST).map(m => m.data.map(b => b.toString(16)).join(' ')) } }, { DST })
    console.log('SELECT_VD', JSON.stringify(vd), '(expected DST, ch 7, "c7 14")')
    // ── Sync start: Beat → the part starts within a beat, on a beat; 4 bars → on a multiple of 64
    for (const sync of ['beat', 'phrase']) {
      await h.page.evaluate(() => window.__syLooper.stopAll()); await h.wait(200)
      await h.page.evaluate(({ sync }) => window.__syLooper.setSettings({ sync }), { sync })
      const t0 = await h.page.evaluate(() => { window.__syLooper.toggle(5, 0); return performance.now() })
      let waited = null
      for (let k = 0; k < 500; k++) { await h.wait(25); if (await h.page.evaluate(() => window.__syLooper.state.tracks[5].cur === 0)) { waited = Math.round(await h.page.evaluate(() => performance.now()) - t0); break } }
      console.log('SYNC', sync, '| origin', await h.page.evaluate(() => window.__syLooper.state.tracks[5].origin), '| started after ms', waited, '| beat ms', Math.round(res.q))
    }
    await h.page.evaluate(() => { window.__syLooper.stopAll(); window.__syLooper.setSettings({ sync: 'bar' }) })
    // ── the Song button on the Looper page: 4 green → 8 amber → 16 red → 4
    const song = h.page.locator(`[data-lp-${TOP}="4"]`)
    const songs = [await col(`[data-lp-${TOP}="4"]`)]
    for (let k = 0; k < 3; k++) { await song.dispatchEvent('pointerdown', { button: 0 }); await song.dispatchEvent('pointerup', { button: 0 }); await h.wait(100); songs.push(`${await h.page.evaluate(() => window.__syLooper.state.settings.lpBars)}:${await col(`[data-lp-${TOP}="4"]`)}`) }
    console.log('LP_SONG_BARS', JSON.stringify(songs))
    // ── the selected track: its first pad ringed red on screen
    await h.page.evaluate(() => window.__syLooper.selectPart(5, 0)); await h.wait(100)
    console.log('LP_SEL', JSON.stringify(await h.page.evaluate(() => [...document.querySelectorAll('[data-lp-sel]')].map(e => e.getAttribute('data-lp-pad')))), '(expected ["0-5"])')
    // ── Sound (EXT/INT on the Looper page): the channel's preset now saved into the armed part
    await h.page.evaluate(() => window.__syLooper.arm(5, 2)); await setPc(5, 33, 'Organ'); await h.wait(100)
    const snd = h.page.locator(`[data-lp-${TOP}="1"]`)
    const sndBefore = await col(`[data-lp-${TOP}="1"]`)
    await snd.dispatchEvent('pointerdown', { button: 0 }); await snd.dispatchEvent('pointerup', { button: 0 }); await h.wait(100)
    console.log('LP_SOUND', sndBefore, '→', await col(`[data-lp-${TOP}="1"]`), JSON.stringify(await h.page.evaluate(() => window.__syLooper.state.tracks[5].parts[2].preset?.program)), '(expected amber → green, 33)')
    await h.page.evaluate(() => window.__syLooper.arm(5, 2))   // disarm
    // ── a part started alone: the transport plays, and stops with it
    await h.page.evaluate(() => window.__syLooper.stopAll()); await h.wait(200)
    const tm = () => h.page.evaluate(() => window.__syTransportRunning?.())
    await h.page.evaluate(() => window.__syLooper.toggle(5, 0)); await h.wait(res.q * 4 * 1.3)
    const on = await h.page.evaluate(() => window.__syLooper._debug().transport)
    await h.page.evaluate(() => window.__syLooper.stopAll()); await h.wait(200)
    console.log('TRANSPORT playing', on, '| after Stop all: looper holds it', await h.page.evaluate(() => window.__syLooper._debug().holds), '(expected true | false)')
    // ── Track (Beat on the Looper page): the selection to the next track, linked ones skipped (8 → drum)
    const trk = h.page.locator(`[data-lp-${TOP}="0"]`)
    const seen = []
    for (let k = 0; k < 3; k++) { await trk.dispatchEvent('pointerdown', { button: 0 }); await trk.dispatchEvent('pointerup', { button: 0 }); await h.wait(80); seen.push(await h.page.evaluate(() => window.__syLooper.state.focus)) }
    console.log('LP_TRACK_THRU', await h.page.evaluate(() => window.__syLooper.state.thru), '(expected 1)')
    console.log('LP_TRACK', JSON.stringify(seen), '(from 5: expected [6, 0, 1] — track 8 linked)', '| ring', JSON.stringify(await h.page.evaluate(() => [...document.querySelectorAll('[data-lp-sel]')].map(e => e.getAttribute('data-lp-pad')))))
    // ── a MIDI Flow cable SRC → DST (CH as played: 1) and the Thru on a track → DST CH5: only CH5 sounds
    const viaCable = async () => {
      await h.page.evaluate(() => { window.__midiLog = [] })
      await h.page.evaluate(({ SRC }) => { window.__midiIn(SRC, [0x90, 71, 90]); setTimeout(() => window.__midiIn(SRC, [0x80, 71, 0]), 50) }, { SRC })
      await h.wait(200)
      return h.page.evaluate(({ DST }) => window.__midiLog.filter(m => m.name === DST && (m.data[0] & 0xf0) === 0x90 && m.data[2] > 0).map(m => `ch${(m.data[0] & 15) + 1}`), { DST })
    }
    await h.page.evaluate(({ SRC, DST }) => {
      const m = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi')
      for (const [n, k, v] of [[SRC, 'inEnabled', true], [DST, 'outEnabled', true], [DST, 'midiThru', true], [DST, 'notes', true]]) { if (!m.routingConfig.registrations[n]) m.addRegistration(n); m.updateRegistration(n, k, v) }
      m.setRouting(SRC, [DST])
      const L = window.__syLooper
      L.setConfig(2, { source: { device: SRC, channel: -1 }, target: { device: DST, channel: 4 } })
      L.setThru(null)
    }, { SRC, DST })
    const cableOnly = await viaCable()
    await h.page.evaluate(() => window.__syLooper.selectPart(2, 0))
    const withThru = await viaCable()
    console.log('CABLE_CLAIM no Thru', JSON.stringify(cableOnly), '| Thru on CH5', JSON.stringify(withThru), '(expected ["ch1"] | ["ch5"])')
    await h.page.evaluate(({ SRC }) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi').setRouting(SRC, []), { SRC })
    // ── the user's setup: keyboard → Keyboard Split (a split on CH1) → DST; the Thru on CH5 takes the keys over
    await h.page.evaluate(({ SRC, DST }) => {
      const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
      const m = pinia.get('midi')
      m.setInputRouting(SRC, [{ app: 'KEYBOARD_SPLIT' }])
      m.setRouting('KEYBOARD_SPLIT', [DST])
      window.__syLooper.setThru(null)
    }, { SRC, DST })
    const ksSplits = await h.page.evaluate(() => JSON.stringify(document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('keyboardSplit')?.splits?.map(x => [x.low, x.high, x.channels ?? x.channel])))
    const ksOnly = await viaCable()
    await h.page.evaluate(() => window.__syLooper.selectPart(2, 0))
    const ksThru = await viaCable()
    console.log('SPLIT_CLAIM splits', ksSplits, '| no Thru', JSON.stringify(ksOnly), '| Thru on CH5', JSON.stringify(ksThru), '(expected the split\'s ch | ["ch5"])')
    await h.page.evaluate(({ SRC }) => { const m = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('midi'); m.setInputRouting(SRC, []); m.setRouting('KEYBOARD_SPLIT', []) }, { SRC })
  } }] }
