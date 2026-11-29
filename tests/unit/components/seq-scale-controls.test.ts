import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import SeqScaleControls from '@/components/play/SeqScaleControls.vue'
import { useUiStore } from '@/stores/useUiStore'

describe('SeqScaleControls (the Sequencer play view header)', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  it('sets the Sequencer Scale and the Chord Prog ON / OFF', async () => {
    const w = mount(SeqScaleControls)
    const ui = useUiStore()
    await w.find('[data-seq-scale-key]').setValue('E')
    await w.find('[data-seq-scale-scale]').setValue('Minor')
    expect({ ...ui.seqScale }).toEqual({ key: 'E', scale: 'Minor' })
    expect(w.find('[data-seq-cp-on]').text()).toBe('ON')
    await w.find('[data-seq-cp-on]').trigger('click')
    expect(ui.seqDecoupled).toBe(true)
    expect(w.find('[data-seq-cp-on]').text()).toBe('OFF')
  })
})
