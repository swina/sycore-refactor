/**
 * init-template.ts — the MicroFreak's Init sound shipped with SY.CORE (docs/plans/microfreak-onboarding.md, M3).
 *
 * The unit stores no data in an Init slot (it makes the Init sound itself), so a new preset needs real data
 * to start from. Before, the user saved an Init slot on the unit once and the editor captured it. Now the
 * 146 rows captured from a MicroFreak ship in `init-template.json` (its default parameters, no factory preset
 * content); a template captured from the user's own unit still wins (another firmware). Every write is read
 * back and compared, so a template the unit does not accept is refused, never half-written.
 * The JSON is optional (import.meta.glob): without it, the capture as before.
 */
import { CHUNKS_FULL } from './sysex'

const files = import.meta.glob('./init-template.json', { eager: true, import: 'default' }) as Record<string, unknown>

export function validTemplate(rows: unknown): rows is number[][] {
  return Array.isArray(rows) && rows.length === CHUNKS_FULL && rows.every(r => Array.isArray(r) && r.every(b => Number.isInteger(b) && b >= 0 && b <= 255))
}

export const BUNDLED_INIT_TEMPLATE: number[][] | null = (() => {
  const rows = files['./init-template.json']
  return validTemplate(rows) ? rows : null
})()
