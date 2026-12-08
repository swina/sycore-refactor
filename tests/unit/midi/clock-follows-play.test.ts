import { describe, it, expect, afterEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { installClockFollowsPlay } from '@/core/midi/clock-follows-play'

function rig(opts: { following?: boolean } = {}) {
  const isRunning = ref(false)
  const log: string[] = []
  let started = false
  const following = ref(!!opts.following)
  const off = installClockFollowsPlay({
    isRunning,
    isStarted: () => started,
    following: () => following.value,
    sendStart: () => { started = true; log.push('start') },
    sendStop: () => { started = false; log.push('stop') },
  })
  return { isRunning, log, off, following, setStarted: (v: boolean) => { started = v } }
}

describe('clock-follows-play', () => {
  let off: (() => void) | null = null
  afterEach(() => off?.())

  it('a Start when an app starts playing, a Stop when the last stops', async () => {
    const r = rig(); off = r.off
    r.isRunning.value = true; await nextTick()
    r.isRunning.value = false; await nextTick()
    expect(r.log).toEqual(['start', 'stop'])
  })

  it('a Start already in force (an app\'s Sync Transport) is not sent again, nor its Stop', async () => {
    const r = rig(); off = r.off
    r.setStarted(true)
    r.isRunning.value = true; await nextTick()
    r.isRunning.value = false; await nextTick()
    expect(r.log).toEqual([])
  })

  it('nothing while following an external clock', async () => {
    const r = rig({ following: true }); off = r.off
    r.isRunning.value = true; await nextTick()
    r.isRunning.value = false; await nextTick()
    expect(r.log).toEqual([])
  })

  it('its Stop not sent when someone else already stopped', async () => {
    const r = rig(); off = r.off
    r.isRunning.value = true; await nextTick()
    r.setStarted(false)
    r.isRunning.value = false; await nextTick()
    expect(r.log).toEqual(['start'])
  })
})
