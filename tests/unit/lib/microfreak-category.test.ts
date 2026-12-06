import { describe, it, expect } from 'vitest'
import { bankCategories, firstOfCategory, categoryFromValue } from '@/lib/microfreak/editor'
import { applyParamValue } from '@/composables/useMidiCCListener'

const bank = [
  { program: 5, category: 'Pad' }, { program: 2, category: 'Bass' }, { program: 9, category: 'Bass' },
  { program: 1, category: 'Pad' }, { program: 7, category: '—' }, { program: 3, category: 'Lead' },
]

describe('MicroFreak Editor — category browsing', () => {
  it('lists the bank\'s categories alphabetically, without the empty one', () => {
    expect(bankCategories(bank)).toEqual(['Bass', 'Lead', 'Pad'])
  })
  it('goes to the lowest slot of a category', () => {
    expect(firstOfCategory(bank, 'Pad')).toBe(1)
    expect(firstOfCategory(bank, 'Bass')).toBe(2)
    expect(firstOfCategory(bank, 'Keys')).toBeNull()
  })
  it('spreads a knob over the categories, 0 and 127 at the ends', () => {
    expect(categoryFromValue(0, 3)).toBe(0)
    expect(categoryFromValue(64, 3)).toBe(1)
    expect(categoryFromValue(127, 3)).toBe(2)
  })
})

describe('MIDI Learn → mf_category', () => {
  const stubs = { lfoStore: {}, mappingStore: {}, uiStore: {}, presetStore: { lastPreset: {}, updateFieldValue: () => {} },
    midiStore: {}, arpStore: {}, noteLatchStore: {}, drumStore: {}, cpStore: {}, mixerStore: {}, configStore: { midiConfig: [] } }
  function capture(run: () => void) {
    const got: any[] = []
    const on = (e: any) => got.push(e.detail)
    window.addEventListener('mf-category', on)
    run()
    window.removeEventListener('mf-category', on)
    return got
  }
  it('a momentary button steps on its press only', () => {
    expect(capture(() => { for (const v of [127, 0, 127, 0]) applyParamValue('mf_category', v, false, stubs as any) }))
      .toEqual([{ step: 1 }, { step: 1 }])
  })
  it('a note steps on Note On', () => {
    expect(capture(() => applyParamValue('mf_category', 90, true, stubs as any))).toEqual([{ step: 1 }])
  })
})

import { categoryForCharacter, CHARACTERS as GEN_CHARACTERS } from '@/lib/microfreak/editor'
import { CATEGORIES as MF_CATEGORIES } from '@/lib/microfreak/sysex'

describe('Generate → the category written with the preset', () => {
  it('each character has its MicroFreak category, Free keeps the preset\'s', () => {
    const name = (ch: string) => { const i = categoryForCharacter(ch); return i == null ? null : MF_CATEGORIES[i] }
    expect(name('Bass')).toBe('Bass')
    expect(name('Pad')).toBe('Pad')
    expect(name('Pluck')).toBe('Keys')
    expect(name('Perc')).toBe('Percussion')
    expect(name('Texture')).toBe('SFX')
    expect(categoryForCharacter('Free')).toBeNull()
    for (const ch of GEN_CHARACTERS) if (ch !== 'Free') expect(categoryForCharacter(ch)).not.toBeNull()
  })
})
