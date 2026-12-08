import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

// One source for the guides (docs/plans/guides-revision.md G1/G2): docs/guides + its index guides.json; the
// website's copy written by `npm run guides:sync`, never by hand
const root = join(__dirname, '..', '..')
const index = JSON.parse(readFileSync(join(root, 'docs/guides/guides.json'), 'utf8'))
const items = index.groups.flatMap((g: any) => g.items)

describe('guides index', () => {
  it('each guide listed once, and there', () => {
    const ids = items.map((i: any) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const i of items) expect(existsSync(join(root, 'docs/guides', `${i.file}.md`)), i.file).toBe(true)
  })
  it("the website's copy is the same (else: npm run guides:sync)", () => {
    for (const f of ['guides.json', 'INDEX.md', ...items.map((i: any) => `${i.file}.md`)])
      expect(readFileSync(join(root, 'website/docs/guides', f), 'utf8'), f).toBe(readFileSync(join(root, 'docs/guides', f), 'utf8'))
  })
})
