#!/usr/bin/env node
// The guides have one source: docs/guides (G1, docs/plans/guides-revision.md). `npm run guides:sync`:
//  1. writes the index (docs/guides/guides.json, by workspace) into INDEX.md, between its guides markers;
//  2. copies the guides, guides.json and the pictures they show into the website project (website/docs/guides,
//     website/public/help/guides): the website is deployed from website/ alone, so it carries a copy — never edit it.
// The website's build runs it first (when the app's folders are there); guide:shots runs it after new pictures.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync, rmSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(root, 'docs/guides'), DST = join(root, 'website/docs/guides')
const PICS = join(root, 'public/help/guides'), PICS_DST = join(root, 'website/public/help/guides')
const START = '<!-- guides:start (written by npm run guides:sync from guides.json: edit there) -->', END = '<!-- guides:end -->'

const index = JSON.parse(readFileSync(join(SRC, 'guides.json'), 'utf8'))

// 1. INDEX.md
const list = index.groups.map(g => [`## ${g.label}`, '', '| Guide | Description |', '|-------|-------------|',
  ...g.items.map(i => `| [${i.label}](./${i.file}.md)${i.badge ? ` *${i.badge}*` : ''} | ${i.desc ?? ''} |`), ''].join('\n')).join('\n')
const idxPath = join(SRC, 'INDEX.md')
const idx = readFileSync(idxPath, 'utf8')
const a = idx.indexOf(START), b = idx.indexOf(END)
if (a < 0 || b < a) throw new Error(`INDEX.md: the markers are missing (${START} … ${END})`)
const nextIdx = idx.slice(0, a + START.length) + '\n\n' + list + '\n' + idx.slice(b)
if (nextIdx !== idx) writeFileSync(idxPath, nextIdx)

// 2. the website's copy: the guides (.md) and guides.json, mirrored (a guide removed here goes there too)
mkdirSync(DST, { recursive: true })
const guides = readdirSync(SRC).filter(f => f.endsWith('.md') || f === 'guides.json')
let copied = 0
const same = (x, y) => existsSync(y) && readFileSync(x).equals(readFileSync(y))
for (const f of guides) if (!same(join(SRC, f), join(DST, f))) { copyFileSync(join(SRC, f), join(DST, f)); copied++ }
const removed = readdirSync(DST).filter(f => (f.endsWith('.md') || f === 'guides.json') && !guides.includes(f))
for (const f of removed) rmSync(join(DST, f))

// the pictures the guides show (../../public/help/guides/<path>), the website's own pictures kept
const pics = new Set()
for (const f of guides.filter(f => f.endsWith('.md')))
  for (const m of readFileSync(join(SRC, f), 'utf8').matchAll(/(?:public\/)?help\/guides\/([\w./ -]+?\.(?:png|webp|jpe?g|gif|svg))/gi)) pics.add(m[1])
let picsCopied = 0
const missing = []
for (const p of pics) {
  const from = join(PICS, p), to = join(PICS_DST, p)
  if (!existsSync(from)) { missing.push(p); continue }
  if (existsSync(to) && statSync(to).size === statSync(from).size && same(from, to)) continue
  mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); picsCopied++
}
console.log(`guides:sync — ${index.groups.reduce((n, g) => n + g.items.length, 0)} guides in ${index.groups.length} groups; website: ${copied} guide(s) copied, ${removed.length} removed, ${picsCopied} picture(s) copied`)
if (missing.length) console.log(`  ! pictures shown, not in public/help/guides: ${missing.join(', ')}`)
