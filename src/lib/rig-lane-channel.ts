/**
 * rig-lane-channel.ts — the Rig lanes on a device's MIDI channel, from MIDI Flow's cables: a cable
 * `<app source>→<device>` with its own OUT channels (outputRouteFilters) puts that app on them. The
 * Virtual Device's CH − / + then picks the lane the Rig's knobs act on.
 */
import { cableOutChannels, type InputRouteFilter } from '@/types/midi'

/** The rows (in order) whose app sends to `device` on channel `ch` (0–15). */
export function lanesOnChannel(
  rows: readonly { id: string; source: string }[],
  device: string,
  ch: number,
  filters: Record<string, InputRouteFilter>,
): string[] {
  const want = device.toLowerCase().trim()
  const out: string[] = []
  for (const r of rows) {
    for (const [key, f] of Object.entries(filters)) {
      const [src, dst] = key.split('→')
      if (src !== r.source || (dst ?? '').toLowerCase().trim() !== want) continue
      if (cableOutChannels(f).includes(ch)) { out.push(r.id); break }
    }
  }
  return out
}
