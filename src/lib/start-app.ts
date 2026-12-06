/**
 * start-app.ts — SY.CORE opened on one app by its link (docs/plans/microfreak-onboarding.md, M1).
 *   /microfreak  or  /?app=microfreak  → the Sound Design workspace, the MicroFreak Editor in its slot,
 *   no other app opened at start. The URL stays (a bookmark opens it again).
 */
import { ref } from 'vue'

export type StartApp = 'microfreak'

/** The app SY.CORE was opened on (set by main.js), null for the normal start. */
export const startedApp = ref<StartApp | null>(null)

export const START_PATHS: Record<StartApp, string> = { microfreak: '/microfreak' }

export function startAppOf(pathname: string, search: string): StartApp | null {
  const p = pathname.replace(/\/+$/, '').toLowerCase()
  for (const [app, path] of Object.entries(START_PATHS) as [StartApp, string][]) if (p === path) return app
  const q = new URLSearchParams(search).get('app')?.toLowerCase()
  return q && q in START_PATHS ? (q as StartApp) : null
}

/** The workspace and the panel (in its slot) an app link opens. */
export const START_WORKSPACE: Record<StartApp, { workspace: string; panel: string }> = {
  microfreak: { workspace: 'sound-design', panel: 'microfreak-editor' },
}
