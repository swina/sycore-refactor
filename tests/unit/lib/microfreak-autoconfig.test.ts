import { describe, it, expect } from 'vitest'
import { autoRegisterMicroFreak, isMicroFreakPort } from '@/lib/microfreak/autoconfig'

function fakeStore(outs: string[], ins: string[], regs: Record<string, any> = {}) {
  const calls: string[] = []
  return {
    calls,
    outputs: outs.map(name => ({ name })), inputs: ins.map(name => ({ name })),
    routingConfig: { registrations: regs },
    addRegistration(n: string) { regs[n] = { name: n }; calls.push(`add ${n}`) },
    updateRegistration(n: string, f: string, v: unknown) { regs[n][f] = v; calls.push(`${f} ${n}`) },
    saveRoutingConfig() { calls.push('save') },
  }
}

describe('MicroFreak plugged in: registered by itself (onboarding M2)', () => {
  it('its port, out and in, once', () => {
    const s = fakeStore(['Arturia MicroFreak', 'Other'], ['Arturia MicroFreak'])
    expect(autoRegisterMicroFreak(s)).toEqual(['Arturia MicroFreak'])
    expect(s.routingConfig.registrations['Arturia MicroFreak']).toMatchObject({ outEnabled: true, pcTemplate: 'mfprojz', pcEnabled: true })
    expect(s.calls).toContain('save')
    expect(autoRegisterMicroFreak(s)).toEqual([])
  })
  it('never over a registration already there', () => {
    const s = fakeStore(['MicroFreak'], [], { MicroFreak: { name: 'MicroFreak', outEnabled: false, pcTemplate: 'json' } })
    expect(autoRegisterMicroFreak(s)).toEqual([])
    expect(s.routingConfig.registrations.MicroFreak).toMatchObject({ outEnabled: false, pcTemplate: 'json' })
    expect(s.calls).not.toContain('save')
  })
  it('a registration with no template yet: the MicroFreak\'s filled in', () => {
    const s = fakeStore(['MicroFreak'], [], { MicroFreak: { name: 'MicroFreak', outEnabled: true } })
    autoRegisterMicroFreak(s)
    expect(s.routingConfig.registrations.MicroFreak).toMatchObject({ pcTemplate: 'mfprojz', pcEnabled: true })
  })
  it('the port name', () => {
    expect(isMicroFreakPort('Arturia MicroFreak')).toBe(true)
    expect(isMicroFreakPort('S-1')).toBe(false)
  })
})
