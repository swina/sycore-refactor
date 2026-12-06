import { describe, it, expect } from 'vitest'
import { startAppOf, START_WORKSPACE } from '@/lib/start-app'

describe('an app\'s own link (MicroFreak onboarding M1)', () => {
  it('/microfreak and ?app=microfreak open the MicroFreak Editor', () => {
    expect(startAppOf('/microfreak', '')).toBe('microfreak')
    expect(startAppOf('/MicroFreak/', '')).toBe('microfreak')
    expect(startAppOf('/', '?app=microfreak')).toBe('microfreak')
    expect(START_WORKSPACE.microfreak).toEqual({ workspace: 'sound-design', panel: 'microfreak-editor' })
  })
  it('anything else: the normal start', () => {
    expect(startAppOf('/', '')).toBeNull()
    expect(startAppOf('/workspace', '')).toBeNull()
    expect(startAppOf('/', '?app=other')).toBeNull()
  })
})
