#!/usr/bin/env node
// Guide screenshots, made by the app itself: `npm run guide:shots [-- microfreak]` builds, serves the build
// (vite preview), opens it in Chromium (Playwright) with a fixed window, plays each guide's scenes and writes
// each picture as .webp where the guide shows it. Then it checks the guide: pictures it shows that no scene
// makes, pictures made that it doesn't show. `npm run guide:shots:only` skips the build.
//
// A guide's scenes: scripts/guide-shots/<name>.mjs (export default { guide, dir, url, storage, setup, scenes }).
// A scene: { file, note, run: async (h) => {…}, shot: selector | [selectors] (their union), pad }. The helpers
// `h`: page, click, wait, waitFor, waitText, press, type, hover, box. Hardware is played by stand-ins
// (virtual-microfreak.js): the pictures show real data, the same every time.
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const PORT = 4199
const BASE = `http://localhost:${PORT}`
const args = process.argv.slice(2)
const noBuild = args.includes('--no-build')
const only = args.filter(a => !a.startsWith('--'))
const GUIDES = (only.length ? only : readdirSync(here).filter(f => f.endsWith('.mjs') && f !== 'run.mjs' && !f.startsWith('_')).map(f => f.replace(/\.mjs$/, '')))

const sh = (cmd, a, opts = {}) => new Promise((res, rej) => {
  const p = spawn(cmd, a, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', ...opts })
  p.on('exit', c => (c === 0 ? res() : rej(new Error(`${cmd} ${a.join(' ')}: exit ${c}`))))
})

async function serve() {
  // its own process group: killed whole at the end (npx → vite)
  const p = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32', detached: process.platform !== 'win32' })
  p.stop = () => { try { process.platform === 'win32' ? p.kill() : process.kill(-p.pid) } catch { /* gone */ } }
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(BASE)).ok) return p } catch { /* not yet */ }
    await new Promise(r => setTimeout(r, 200))
  }
  p.stop()
  throw new Error(`vite preview did not answer on ${BASE}`)
}

function helpers(page) {
  const h = {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    waitFor: (sel, ms = 15000) => page.waitForSelector(sel, { state: 'visible', timeout: ms }),
    // innerText is as shown (uppercase CSS too): matched without case
    waitText: (text, ms = 90000) => page.waitForFunction(t => document.body.innerText.toLowerCase().includes(t.toLowerCase()), text, { timeout: ms }),
    click: async (sel) => { await h.waitFor(sel); await page.click(sel) },
    hover: async (sel) => { await h.waitFor(sel); await page.hover(sel) },
    press: (key) => page.keyboard.press(key),
    type: async (sel, text) => { await h.waitFor(sel); await page.fill(sel, String(text)) },
    /** the union of the selectors' boxes (the last match of each: the one on top) */
    box: (sels) => page.evaluate((list) => {
      const rs = list.map(s => { const all = [...document.querySelectorAll(s)].filter(e => e.getBoundingClientRect().width); return all[all.length - 1]?.getBoundingClientRect() }).filter(Boolean)
      if (!rs.length) return null
      const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top))
      return { x, y, width: Math.max(...rs.map(r => r.right)) - x, height: Math.max(...rs.map(r => r.bottom)) - y }
    }, sels),
  }
  return h
}

async function shoot(h, dir, scene) {
  const sels = Array.isArray(scene.shot) ? scene.shot : [scene.shot]
  const b = await h.box(sels)
  if (!b) throw new Error(`${scene.file}: nothing to shoot (${sels.join(', ')})`)
  const vp = h.page.viewportSize()
  const pad = scene.pad ?? 8
  const x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad)
  const clip = { x, y, width: Math.min(vp.width - x, b.width + 2 * pad), height: Math.min(vp.height - y, b.height + 2 * pad) }
  const png = await h.page.screenshot({ clip, animations: 'disabled', caret: 'hide' })
  const out = join(root, dir, `${scene.file}.webp`)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, await sharp(png).webp({ quality: 86 }).toBuffer())
  console.log(`  ✓ ${scene.file}.webp  ${Math.round(clip.width)}×${Math.round(clip.height)}${scene.note ? `  — ${scene.note}` : ''}`)
}

/** The guide's pictures in `dir` vs the scenes: missing, not shown. */
function check(cfg) {
  if (!cfg.guide) return
  const md = readFileSync(join(root, cfg.guide), 'utf8')
  const shown = new Set([...md.matchAll(/([\w.-]+)\.webp/g)].map(m => m[1]))
  const made = new Set(cfg.scenes.map(s => s.file))
  const missing = [...shown].filter(f => !made.has(f))
  const unused = [...made].filter(f => !shown.has(f))
  const stale = readdirSync(join(root, cfg.dir)).filter(f => f.endsWith('.webp') && f.startsWith(cfg.prefix ?? '') && !shown.has(f.replace(/\.webp$/, '')))
  if (missing.length) console.log(`  ! shown in the guide, no scene makes it: ${missing.join(', ')}`)
  if (unused.length) console.log(`  ! made, not shown in the guide: ${unused.join(', ')}`)
  if (stale.length) console.log(`  ! in ${cfg.dir}, not shown in the guide (delete?): ${stale.join(', ')}`)
  if (!missing.length && !unused.length && !stale.length) console.log('  guide and pictures agree')
}

async function main() {
  if (!noBuild) await sh('npm', ['run', 'build'])
  const server = await serve()
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {})
  let failed = 0
  try {
    for (const name of GUIDES) {
      const cfg = (await import(join(here, `${name}.mjs`))).default
      console.log(`\n${name} → ${cfg.dir}`)
      const ctx = await browser.newContext({ viewport: cfg.viewport ?? { width: 1500, height: 1000 }, deviceScaleFactor: cfg.scale ?? 1.5, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      page.on('pageerror', e => console.log(`  (page error) ${e.message.slice(0, 160)}`))
      // the demo state (SY_DEMO_EXPORT, src/lib/demo-state.ts) first, on a page of the origin that is not the app
      let state = null
      const demoPath = cfg.demo ? join(root, cfg.demo) : null
      if (demoPath && existsSync(demoPath)) {
        state = JSON.parse(readFileSync(demoPath, 'utf8'))
        await page.goto(BASE + '/favicon.svg')
        // an SVG page has no <head> for a script tag: the restore defined by a global eval
        const r = await page.evaluate(([src, s]) => { (0, eval)(src); return window.restoreSycoreState(s) }, [readFileSync(join(here, 'restore-state.js'), 'utf8'), state])
        console.log(`  demo state ${cfg.demo}: ${r.keys} keys, ${r.records} records, ${state.midiPorts?.outputs?.length ?? 0} MIDI outputs`)
      } else if (cfg.demo) console.log(`  ! no demo state at ${cfg.demo}: a fresh app (in your SY.CORE: SY_DEMO_EXPORT() in the console, the file there)`)
      const storage = cfg.storage ?? {}
      await ctx.addInitScript((s) => { if (!sessionStorage.getItem('__shots')) { sessionStorage.setItem('__shots', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) } }, storage)
      const scripts = typeof cfg.initScripts === 'function' ? cfg.initScripts(state) : (cfg.initScripts ?? [])
      for (const script of scripts) await ctx.addInitScript({ content: script })
      const h = helpers(page)
      // 'load', not 'networkidle': a real setup keeps connections open (Link, polling)
      await page.goto(BASE + cfg.url, { waitUntil: 'load' })
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
      if (cfg.setup) await cfg.setup(h)
      for (const scene of cfg.scenes) {
        try { if (scene.run) await scene.run(h); await h.wait(scene.settle ?? 400); await shoot(h, cfg.dir, scene) }
        catch (e) { failed++; console.log(`  ✗ ${scene.file}: ${e.message.split('\n')[0]}`); await page.screenshot({ path: join(root, 'scripts/guide-shots', `_failed-${scene.file}.png`) }).catch(() => {}) }
        if (scene.after) await scene.after(h).catch(() => {})
      }
      await ctx.close()
      check(cfg)
    }
  } finally {
    await browser.close()
    server.stop()
  }
  // the website's copy of the guides and their pictures (scripts/sync-guides.mjs)
  await sh('node', ['scripts/sync-guides.mjs'])
  if (failed) { console.log(`\n${failed} scene(s) failed — see scripts/guide-shots/_failed-*.png`); process.exit(1) }
}

main().catch(e => { console.error(e); process.exit(1) })
