/**
 * clock-follows-play.ts — SY.CORE's MIDI Start + Clock follow its own playing.
 *
 * Before, the MIDI clock ran only between a MIDI Start and Stop, and a Start was sent only by a few
 * paths (an app's Sync Transport on, the transport bar's Play): a Drum Machine played from Studio, PLAY
 * ALL or a Rig pad sent none, so the devices synced to SY.CORE (MicroFreak, FM-1, an external drum
 * machine) ran on their own tempo. Now: when the internal transport starts (any app playing —
 * useTransportManager's isRunning) a MIDI Start goes out and the clock runs; when the last app stops, a
 * MIDI Stop. Not while following an external clock (Live / Link: the master's clock is forwarded), and
 * not twice: a Start already sent by an app's Sync Transport is left as it is (and so is its Stop).
 */
import { watch, type Ref } from 'vue'

export interface ClockFollowsPlayDeps {
  /** the internal transport runs (an app is playing) */
  isRunning: Readonly<Ref<boolean>>
  /** a MIDI Start is in force (midiStore.isTransportPlaying) */
  isStarted: () => boolean
  /** following an external clock: no Start / Clock of SY.CORE's own */
  following: () => boolean
  sendStart: () => void
  sendStop: () => void
}

let stopWatch: (() => void) | null = null

/** Installs it once (the footer's transport mounts it); returns the uninstall. */
export function installClockFollowsPlay(deps: ClockFollowsPlayDeps): () => void {
  stopWatch?.()
  // the Start this sent (its Stop is this one's to send); a Start of someone else is theirs
  let ours = false
  const off = watch(deps.isRunning, (running) => {
    if (running) {
      if (deps.isStarted() || deps.following()) return
      ours = true
      deps.sendStart()
    } else if (ours) {
      ours = false
      if (deps.isStarted() && !deps.following()) deps.sendStop()
    }
  }, { immediate: true })
  stopWatch = () => { off(); stopWatch = null }
  return stopWatch
}
