import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useSessionTakesStore } from '@/stores/useSessionTakesStore'
import { takeStyleOf, snapshot, applyTake, targetLabel, TAKE_APP_LABELS } from '@/lib/session-takes'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'

describe('session takes: the style', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

  it('a gen take keeps its style; the next before inherits it', () => {
    const t = useSessionTakesStore()
    t.before('drum', 'A', [[]])
    t.after('drum', 'A', [[{ active: true }]], 'builtin', 'Techno Complex', 'Techno Complex')
    const b = t.before('drum', 'A', [[{ active: true }, { active: true }]])
    expect(t.takes.map(x => [x.kind, x.style])).toEqual([['start', undefined], ['gen', 'Techno Complex'], ['before', 'Techno Complex']])
    expect(b?.style).toBe('Techno Complex')
  })

  it('the Sequencer lanes are takes of their own: Arp / Bass lane, not the Main', () => {
    const main = useSeqLaneStore('main'), arp = useSeqLaneStore('arp')
    const before = JSON.stringify(main.banks[2].steps)
    const data = { ...JSON.parse(JSON.stringify(arp.banks[2])), selectedStyle: 'Arpeggio' }
    data.steps[0] = { ...data.steps[0], active: true, notes: [72] }
    expect(applyTake({ app: 'arp', data }, 2)).toBe(true)
    expect(arp.banks[2].steps[0]).toMatchObject({ active: true, notes: [72] })
    expect(JSON.stringify(main.banks[2].steps)).toBe(before)
    expect((snapshot('arp', 2) as any).selectedStyle).toBe('Arpeggio')
    expect(useSessionTakesStore().takes.at(-1)?.app).toBe('arp') // the bank before, kept as an Arp take
    expect([targetLabel('arp', 2), targetLabel('seqbass', 0), TAKE_APP_LABELS.bass]).toEqual(['Arp 3', 'Bass 1', 'DM Bass'])
  })

  it('takeStyleOf: AI, the Sequencer bank\'s style · key', () => {
    expect(takeStyleOf('seq', { selectedStyle: 'Berlin School', selectedKey: 'A', selectedScale: 'Minor' })).toBe('Berlin School · A Minor')
    expect(takeStyleOf('chord', {}, 'ai')).toBe('AI')
    expect(takeStyleOf('arp', { selectedStyle: 'Arpeggio' })).toBe('Arpeggio')
    expect(takeStyleOf('capt', {})).toBeUndefined()
  })
})
