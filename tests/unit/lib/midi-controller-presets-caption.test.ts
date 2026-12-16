import { describe, it, expect } from 'vitest'
import { controlCaption, createControl } from '@/lib/midi-controller-presets'

describe('Controller Designer — the name under a control', () => {
  it('the target when assigned, else the label; a text box starts empty', () => {
    expect(controlCaption({ label: 'Enc', assignment: { type: 'midi-action', label: 'Action: Cutoff CH1' } })).toBe('Cutoff CH1')
    expect(controlCaption({ label: 'Pad', assignment: { type: 'app-param', label: '→ Note Latch: On/Off' } })).toBe('Note Latch: On/Off')
    expect(controlCaption({ label: 'Enc' })).toBe('Enc')
    expect(controlCaption({ label: 'Enc', assignment: { type: 'midi-action', label: 'Action: RS-802: Cutoff (Ch 1)' } }, ['RS-802'])).toBe('Cutoff CH1')
    expect(controlCaption({ label: 'Enc', assignment: { type: 'app-param', label: '→ Resonance (CC 71)' } }, ['RS-802'])).toBe('Resonance')
    expect(createControl('text', 0, 0)).toMatchObject({ type: 'text', text: '', w: 160, fontSize: 12 })
  })
})
