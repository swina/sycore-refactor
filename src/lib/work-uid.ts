/**
 * work-uid.ts — the one owner of SY.CORE's work data (docs/plans/open-access.md, D1).
 *
 * Patterns, banks, MIDI Flow, devices, mappings, sounds… belong to the computer, not to a profile:
 * every localStorage key of the work data is `anon_<key>` (lib/userKey.ts deviceKey) and every
 * IndexedDB record of a `users/<uid>/<collection>` path is `anon__<id>` (lib/db/firestore-api.ts),
 * whoever is logged in. 'anon' is the prefix userKey() always gave with nobody logged in, and the
 * guest's uid (lib/auth.ts GUEST_UID). Personal things (AI keys, prompts) keep the profile's uid.
 * No imports: used by the DB layer and by the first module main.js loads (lib/data-v2.ts).
 */
export const WORK_UID = 'anon'

/** localStorage keys that stay personal (the profile's uid prefix): the AI provider's config, key, prompts. */
export const isPersonalKey = (key: string) => key.startsWith('SYCORE_AI_')
