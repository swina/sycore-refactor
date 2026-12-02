// Desktops (Workspace › Desktop): the user's own arrangements of apps — which panels are open, where and how
// big — saved under a name and loaded back (the panels not in it closed). The last one used comes back at
// start and when switching to Desktop. Places are kept as fractions of the free area (the window minus the
// footer), so a desktop fits a window of another size. stores/useWorkspaceStore.ts keeps the list.

export interface Rect { x: number; y: number; w: number; h: number }
export interface DesktopPanel {
  id: string
  /** fractions of the free area (0–1) */
  rect: Rect
  /** its useDraggableResizable storage key: the place written there before it mounts */
  storageKey?: string
}
export interface Desktop {
  id: string
  name: string
  panels: DesktopPanel[]
  /** the panels in their play view (the Rig Controller's Launchpad filling it) */
  play?: Record<string, boolean>
  savedAt: number
}

export const DESKTOP_NAME_MAX = 32
export const MAX_DESKTOPS = 24

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const round4 = (v: number) => Math.round(v * 10000) / 10000

/** A place in px → fractions of the area. */
export function toFraction(r: Rect, area: { w: number; h: number }): Rect {
  const w = Math.max(1, area.w), h = Math.max(1, area.h)
  return { x: round4(clamp01(r.x / w)), y: round4(clamp01(r.y / h)), w: round4(clamp01(r.w / w)), h: round4(clamp01(r.h / h)) }
}

/** Fractions → px, kept inside the area (at least 120 × 36). */
export function toPx(f: Rect, area: { w: number; h: number }): Rect {
  const w = Math.max(120, Math.min(area.w, Math.round(f.w * area.w)))
  const h = Math.max(36, Math.min(area.h, Math.round(f.h * area.h)))
  const x = Math.max(0, Math.min(area.w - w, Math.round(f.x * area.w)))
  const y = Math.max(0, Math.min(area.h - h, Math.round(f.y * area.h)))
  return { x, y, w, h }
}

export const cleanName = (s: unknown, fallback = 'Desktop') => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, DESKTOP_NAME_MAX) || fallback

/** A name not used yet: "Name", "Name 2"… */
export function uniqueName(name: string, taken: string[]): string {
  const base = cleanName(name)
  const set = new Set(taken.map(t => t.toLowerCase()))
  if (!set.has(base.toLowerCase())) return base
  for (let i = 2; ; i++) {
    const n = `${base.slice(0, DESKTOP_NAME_MAX - String(i).length - 1)} ${i}`
    if (!set.has(n.toLowerCase())) return n
  }
}

/** The desktop now: each open panel with its place (null: unknown — left out). */
export function captureDesktop(
  openIds: string[], geometryOf: (id: string) => Rect | null, area: { w: number; h: number },
  storageKeyOf: (id: string) => string | undefined = () => undefined,
): DesktopPanel[] {
  const out: DesktopPanel[] = []
  for (const id of openIds) {
    const g = geometryOf(id)
    if (!g || ![g.x, g.y, g.w, g.h].every(Number.isFinite)) continue
    const key = storageKeyOf(id)
    out.push({ id, rect: toFraction(g, area), ...(key ? { storageKey: key } : {}) })
  }
  return out
}

/** Saved data → a valid list (bad entries left out). */
export function parseDesktops(v: unknown): Desktop[] {
  if (!Array.isArray(v)) return []
  const ok = (r: any) => r && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(r[k]))
  return v.filter(d => d && typeof d.id === 'string' && Array.isArray(d.panels)).slice(0, MAX_DESKTOPS).map(d => ({
    id: d.id,
    name: cleanName(d.name),
    panels: d.panels.filter((p: any) => p && typeof p.id === 'string' && ok(p.rect))
      .map((p: any) => ({ id: p.id, rect: { x: p.rect.x, y: p.rect.y, w: p.rect.w, h: p.rect.h }, ...(typeof p.storageKey === 'string' ? { storageKey: p.storageKey } : {}) })),
    ...(d.play && typeof d.play === 'object' ? { play: Object.fromEntries(Object.entries(d.play).filter(([, v]) => v === true)) as Record<string, boolean> } : {}),
    savedAt: Number(d.savedAt) || 0,
  }))
}
