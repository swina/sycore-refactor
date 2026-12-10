#!/usr/bin/env node
// The MicroFreak teaser (docs/plans/marketing/video-01-microfreak/index.html) as an MP4 for the website:
// each frame drawn at its time through the teaser's position slider (no screen recording), 30 fps,
// encoded with ffmpeg. Writes website/public/help/home/microfreak-teaser.mp4 and its poster (.webp).
// `node scripts/website-reel.mjs` — needs ffmpeg. No audio: on the site it plays muted.
import { chromium } from 'playwright-core'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const TEASER = join(root, 'docs/plans/marketing/video-01-microfreak/index.html')
const OUT = join(root, 'website/public/help/home/microfreak-teaser')
const FPS = 30, DUR = 45, POSTER_AT = 1.5
const frames = mkdtempSync(join(tmpdir(), 'reel-'))

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(pathToFileURL(TEASER).href, { waitUntil: 'networkidle' })
  // record mode without playing: the bar hidden, the stage fills the window
  await page.evaluate(async () => { await document.fonts.ready; document.body.classList.add('rec'); layout() })
  await page.waitForTimeout(500)
  for (let i = 0; i < DUR * FPS; i++) {
    await page.evaluate((ms) => { const s = document.getElementById('scrub'); s.value = ms; s.dispatchEvent(new Event('input')) }, Math.round(i * 1000 / FPS))
    await page.screenshot({ path: join(frames, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 })
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(frames, 'f%05d.jpg'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', `${OUT}.mp4`])
  await sharp(join(frames, `f${String(POSTER_AT * FPS).padStart(5, '0')}.jpg`)).webp({ quality: 82 }).toFile(`${OUT}-poster.webp`)
  console.log(`✓ ${OUT}.mp4 + poster`)
} finally {
  await browser.close()
  rmSync(frames, { recursive: true, force: true })
}
