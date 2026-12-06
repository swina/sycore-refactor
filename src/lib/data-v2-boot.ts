// The first module main.js loads: the work data's localStorage part moved (lib/data-v2.ts) before
// any store reads localStorage. Once; a failure leaves the data where it was (logged).
import { migrateLocalData } from './data-v2'

try {
  const r = migrateLocalData()
  if (r?.adopted) console.log(`[data-v2] profile ${r.adopted}: ${r.moved} settings are now the computer's`)
} catch (e) { console.error('[data-v2] migration failed', e) }
