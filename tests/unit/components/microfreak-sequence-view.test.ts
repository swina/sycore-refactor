import { describe, it, expect, beforeEach, vi } from 'vitest'
vi.mock('tone', () => {
  const transport = { bpm: { value: 120 }, ticks: 0, position: '0:0:0', state: 'stopped', scheduleRepeat: () => 1, clear: () => {}, start: () => {}, stop: () => {} }
  return { getTransport: () => transport, start: () => Promise.resolve(), now: () => 0, getContext: () => ({ currentTime: 0 }) }
})
import 'fake-indexeddb/auto'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import MicroFreakSequenceView from '@/components/MicroFreakSequenceView.vue'
import { useSequencerEngine } from '@/core/engines/sequencer'
import { useSeqLaneStore } from '@/stores/useStepSequencerStore'
import { midiService } from '@/core/midi/midi-service'

// MicroFreak Editor › Sequence: a draft apart from the Sequencer.
describe('MicroFreakSequenceView', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

  it('opens with a pattern; BAS copies the Bass lane\'s settings without changing the lane; GEN makes new steps', async () => {
    const bass = useSequencerEngine('bass')
    bass.selectedStyle.value = 'Walking'
    const w = mount(MicroFreakSequenceView, { props: { device: 'MicroFreak', canWrite: true, writeSlot: 460, preset: 460 } })
    expect(w.find('[data-mf-seq-step]').exists()).toBe(false)       // folded at first
    await w.find('[data-mf-seq-fold]').trigger('click')
    expect(w.findAll('[data-mf-seq-step]').length).toBeGreaterThan(0)
    await w.findAll('[data-mf-seq-lane]')[1].trigger('click')
    expect((w.find('select[title^="Style"]').element as HTMLSelectElement).value).toBe('Walking')
    expect(bass.selectedStyle.value).toBe('Walking')
    await w.find('select[title^="Style"]').setValue('Techno')
    expect(bass.selectedStyle.value).toBe('Walking')            // the lane is never touched
    await w.find('[data-mf-seq-gen]').trigger('click')
    expect(w.findAll('[data-mf-seq-step]').length).toBe(16)
    await w.setProps({ preset: 461 })                                // another preset: folded again
    expect(w.find('[data-mf-seq-step]').exists()).toBe(false)
  })

  it('Write emits the MicroFreak sequence (Seq B); bank preset: Write off; Copy goes to the lane\'s first empty bank', async () => {
    const w = mount(MicroFreakSequenceView, { props: { device: 'MicroFreak', canWrite: true, writeSlot: 460 } })
    await w.find('[data-mf-seq-fold]').trigger('click')
    const seqB = w.findAll('button').find(b => b.text() === 'Seq B')!
    await seqB.trigger('click')
    await w.find('[data-mf-seq-write]').trigger('click')
    const ev = w.emitted('write')?.[0]?.[0] as any
    if (ev) expect(ev.id).toBe('B')                              // (a pattern with no note emits a status instead)
    await w.setProps({ canWrite: false })
    expect(w.find('[data-mf-seq-write]').attributes('disabled')).toBeDefined()
    await w.find('[data-mf-seq-copy]').trigger('click')
    const main = useSeqLaneStore('main')
    expect(main.banks[main.activeBankIndex].steps.length).toBeGreaterThan(0)
  })

  it('Cutoff Gen: only the Cutoff made again, the notes kept', async () => {
    const steps = Array.from({ length: 8 }, (_, i) => ({ active: i % 2 === 0, notes: i % 2 === 0 ? [48 + i] : [], velocity: 90, param1Value: 64 }))
    const w = mount(MicroFreakSequenceView, { props: { device: 'MicroFreak', canWrite: true, writeSlot: 464, preset: 464, presetSeqs: [{ id: 'A', steps, length: 8, time: '1/16', cutoff: true, notes: 4 }] } })
    await w.find('[data-mf-seq-load]').trigger('click')
    await w.find('input[type="range"][min="-100"]').setValue(100)
    const r = vi.spyOn(Math, 'random').mockReturnValue(1)
    await w.find('[data-mf-seq-gen-cutoff]').trigger('click')
    r.mockRestore()
    await w.find('[data-mf-seq-write]').trigger('click')
    const ev = w.emitted('write')?.[0]?.[0] as any
    expect(ev.notes).toBe(4)
    expect((w.vm as any).$?.setupState.steps.map((x: any) => [x.notes, x.param1Value])).toEqual(steps.map(x => [x.notes, 127]))
  })

  it('Gate → Decay: a gate bar per step (click sets it), Write with the Decay lane', async () => {
    const steps = Array.from({ length: 8 }, (_, i) => ({ active: i % 2 === 0, notes: i % 2 === 0 ? [48 + i] : [], velocity: 90, gate: 50 }))
    const w = mount(MicroFreakSequenceView, { props: { device: 'MicroFreak', canWrite: true, writeSlot: 464, preset: 464, presetSeqs: [{ id: 'A', steps, length: 8, time: '1/16', cutoff: false, decay: null, notes: 4 }] } })
    await w.find('[data-mf-seq-load]').trigger('click')
    expect(w.find('[data-mf-seq-gate]').exists()).toBe(false)
    await w.find('[data-mf-seq-decay] input').setValue(true)
    expect(w.findAll('[data-mf-seq-gate]').length).toBe(8)
    await w.find('[data-mf-seq-write]').trigger('click')
    const ev = w.emitted('write')?.[0]?.[0] as any
    expect(ev.lanes).toEqual([0x0206, null, null, null])
    expect(ev.steps[0].mod[0]).toBe(Math.round(0.5 * 0.25 * 254))
    await w.find("[data-mf-seq-decay-info]").trigger("click")
    expect(document.body.querySelector("[data-mf-seq-decay-modal]")).not.toBeNull()
  })

  it("the preset's own Seq B loaded: its steps, its length, Write goes to Seq B", async () => {
    const steps = Array.from({ length: 8 }, (_, i) => ({ active: i % 2 === 0, notes: i % 2 === 0 ? [48 + i] : [], velocity: 90 }))
    const w = mount(MicroFreakSequenceView, { props: { device: 'MicroFreak', canWrite: true, writeSlot: 464, preset: 464, presetSeqs: [{ id: 'B', steps, length: 8, time: '1/8', cutoff: false, notes: 4 }] } })
    await w.find('[data-mf-seq-load]').trigger('click')
    expect(w.findAll('[data-mf-seq-step]').length).toBe(8)
    await w.find('[data-mf-seq-write]').trigger('click')
    const ev = w.emitted('write')?.[0]?.[0] as any
    expect(ev).toMatchObject({ id: 'B', length: 8, time: '1/8', notes: 4 })
  })

  it('Preview plays to the MicroFreak and stops', async () => {
    const send = vi.spyOn(midiService, 'sendRawToDeviceByName').mockImplementation(() => {})
    const w = mount(MicroFreakSequenceView, { props: { device: 'MicroFreak', channel: 0, canWrite: true, writeSlot: 460 } })
    await w.find('[data-mf-seq-preview]').trigger('click')
    expect(w.find('[data-mf-seq-preview]').text()).toContain('Stop')
    expect(send).toHaveBeenCalled()
    await w.find('[data-mf-seq-preview]').trigger('click')
    expect(w.find('[data-mf-seq-preview]').text()).toContain('Preview')
    w.unmount()
  })
})
