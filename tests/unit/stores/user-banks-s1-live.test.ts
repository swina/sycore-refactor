import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useUserBanksStore, migrateLive } from '@/stores/useUserBanksStore'
import { usePresetStore } from '@/stores/usePresetStore'
import { S1_BANK_SOURCE, S1_DEFAULT_BANK } from '@/lib/s1-bank'

const preset = (name: string, category = 'bass') => ({
  id: name.toLowerCase(), name, category, device: 'S-1', patchNotes: '',
  aVariant: { data: { cutoff: 64 } }, bVariant: { data: { cutoff: 64 } },
}) as any

describe('S-1 Sound Library bank (live)', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('is the Sound Library itself: a sound saved later shows at once, nothing stored in the entry', () => {
    const banks = useUserBanksStore()
    const presets = usePresetStore()
    banks.addSoundLibraryBank('S-1')
    expect(banks.isLiveBank('S-1', S1_DEFAULT_BANK)).toBe(true)
    expect(banks.getPresets('S-1', S1_DEFAULT_BANK)).toEqual([])

    presets.history = [preset('Wobble'), preset('Pad One', 'pad')]
    expect(banks.getPresets('S-1', S1_DEFAULT_BANK).map((s: any) => [s.name, s.program])).toEqual([['Wobble', 1], ['Pad One', 2]])
    expect(banks.getBanksForDevice('S-1')[0].presets).toEqual([])

    presets.history = [preset('Pad One', 'pad')]
    expect(banks.getPresets('S-1', S1_DEFAULT_BANK).map((s: any) => s.name)).toEqual(['Pad One'])
  })

  it('adding it twice keeps one bank; other banks stay copies', () => {
    const banks = useUserBanksStore()
    banks.addBank('S-1', 'Imported', [{ name: 'X', program: 1 }], S1_BANK_SOURCE)
    banks.addSoundLibraryBank('S-1')
    banks.addSoundLibraryBank('S-1')
    expect(banks.getBanksForDevice('S-1').map(b => b.name)).toEqual(['Imported', S1_DEFAULT_BANK])
    expect(banks.isLiveBank('S-1', 'Imported')).toBe(false)
    expect(banks.getPresets('S-1', 'Imported')).toHaveLength(1)
  })

  it('migrates the old stored copy named Sound Library to the live bank', () => {
    const stored = {
      'S-1': [
        { name: S1_DEFAULT_BANK, createdAt: '', presets: [{ name: 'old' }], source: S1_BANK_SOURCE },
        { name: 'Sound Library 2026-12-01', createdAt: '', presets: [{ name: 'snap' }], source: S1_BANK_SOURCE },
      ],
      'X3': [{ name: S1_DEFAULT_BANK, createdAt: '', presets: [{ name: 'x3' }], source: 'emulatorx3' as const }],
    }
    const out = migrateLive(stored)
    expect(out['S-1'][0]).toMatchObject({ live: 'sound-library', presets: [] })
    expect(out['S-1'][1].live).toBeUndefined()
    expect(out['X3'][0].live).toBeUndefined()
  })
})
