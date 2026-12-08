import { describe, it, expect } from 'vitest'
import { catalogKeyOf, catalogTemplateId, CATALOG_TEMPLATES } from '@/constants/pc-templates'
import catalogIndex from '@/data/program_change/program_change.json'

describe('PC Templates from the built-in catalog', () => {
  it('every catalog device not shown by a template is a PC Template', () => {
    const ids = CATALOG_TEMPLATES.map(t => t.id)
    expect(ids).toContain(catalogTemplateId('NUX Mighty'))
    expect(ids).not.toContain(catalogTemplateId('Arturia MicroFreak')) // the mfprojz template shows it
    for (const t of CATALOG_TEMPLATES) expect(catalogKeyOf(t.id)).toBe(t.label)
  })
  it('a template finds its catalog key; unknown ones none', () => {
    expect(catalogKeyOf('mfprojz')).toBe('Arturia MicroFreak')
    expect(catalogKeyOf('json')).toBeNull()
    expect(catalogKeyOf('catalog:Nope')).toBeNull()
    expect(catalogKeyOf(undefined)).toBeNull()
  })
  it("every catalog bank's file is served (public/data/program_change)", async () => {
    const { existsSync } = await import('node:fs')
    for (const banks of Object.values(catalogIndex as Record<string, Record<string, { data: string }>>))
      for (const b of Object.values(banks)) expect(existsSync(`public/data/program_change/${b.data.replace(/^\.\//, '')}`), b.data).toBe(true)
  })
})
