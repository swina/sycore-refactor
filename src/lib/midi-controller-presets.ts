import { getDoc, setDoc, doc, db } from '@/lib/idb'
import { auth } from '@/lib/auth'

/** 'text': a text box on the canvas (notes), no MIDI */
export type ControlType = 'pad-switch' | 'pad-momentary' | 'slider' | 'encoder' | 'text'

export interface ControlAssignment {
  type: 'midi-action' | 'app-param'
  action?: string
  paramName?: string
  label: string
}

export interface ControlItem {
  id: string
  type: ControlType
  x: number
  y: number
  w: number
  h: number
  label: string
  color: string
  /** a text box's text ('text') */
  text?: string
  /** a text box's text colour, background colour, font size (px) */
  textColor?: string
  bgColor?: string
  fontSize?: number
  midiMapping?: string
  ccNumber?: number
  noteNumber?: number
  channel?: number
  value?: number
  assignment?: ControlAssignment
  /** An action's app mapping (id designer_ctrl_<id>), loaded while the preset is on (lib/designer-preset-mappings.ts). */
  appMapping?: Record<string, any>
}

export interface BackgroundImage {
  url: string
  x: number
  y: number
  w: number
  h: number
}

export interface ControllerPreset {
  id: string
  name: string
  createdAt: number
  updatedAt?: number
  assignedDevice: string
  controls: ControlItem[]
  backgroundImage?: BackgroundImage
  sysexInit?: string
}

const IDB_DOC = 'midiControllerPresets'
export const AUTOSAVE_CONTROLLER_ID = '__autosave__'

function userDoc() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Not authenticated')
  return doc(db, 'users', uid, 'system', IDB_DOC)
}

export async function loadControllerPresets(): Promise<ControllerPreset[]> {
  try {
    const snap = await getDoc(userDoc())
    if (!snap.exists()) return []
    const data = snap.data()
    return Array.isArray(data?.presets) ? data.presets : []
  } catch {
    return []
  }
}

export async function persistControllerPresets(presets: ControllerPreset[]): Promise<void> {
  await setDoc(userDoc(), { presets })
}

export function createControllerPreset(
  name: string,
  partial: Partial<ControllerPreset> = {}
): ControllerPreset {
  return {
    id: Math.random().toString(36).slice(2, 11),
    name,
    createdAt: Date.now(),
    assignedDevice: '',
    controls: [],
    ...partial,
  }
}

/** A text box's font size: default, range (px) */
export const TEXT_FONT_DEFAULT = 12
export const TEXT_FONT_MIN = 8
export const TEXT_FONT_MAX = 48

export function createControl(
  type: ControlType,
  x: number,
  y: number,
  partial: Partial<ControlItem> = {}
): ControlItem {
  const defaults: Record<ControlType, Partial<ControlItem>> = {
    'pad-switch':    { w: 64, h: 64, label: 'Pad', color: '#7c3aed' },
    'pad-momentary': { w: 64, h: 64, label: 'Pad', color: '#0891b2' },
    'slider':        { w: 40, h: 120, label: 'Slider', color: '#059669' },
    'encoder':       { w: 60, h: 60, label: 'Enc', color: '#d97706' },
    'text':          { w: 160, h: 60, label: 'Text', color: '#a3a3a3' },
  }
  return {
    id: Math.random().toString(36).slice(2, 11),
    type,
    x,
    y,
    label: defaults[type].label!,
    color: defaults[type].color!,
    w: defaults[type].w!,
    h: defaults[type].h!,
    value: 0,
    ...(type === 'text' ? { text: '', textColor: '#e5e5e5', bgColor: '#171717', fontSize: TEXT_FONT_DEFAULT } : {}),
    ...partial,
  }
}

/**
 * The name shown under a control: only its target's name when assigned — "Action: RS-802: Cutoff (Ch 1)" →
 * "Cutoff CH1", "→ Cutoff (CC 74)" → "Cutoff" (`devices`: the instrument names taken off the front) — else its label.
 */
export function controlCaption(ctrl: Pick<ControlItem, 'label' | 'assignment'>, devices: string[] = []): string {
  const a = ctrl.assignment?.label
  if (!a) return ctrl.label
  let t = a.replace(/^Action:\s*/, '').replace(/^→\s*/, '').trim()
  const dev = devices.filter(Boolean).sort((x, y) => y.length - x.length).find(d => t.startsWith(`${d}: `))
  if (dev) t = t.slice(dev.length + 2)
  t = t.replace(/\s*\(CC \d+\)$/, '').replace(/\s*\(Ch (\d+)\)$/i, ' CH$1').trim()
  return t || ctrl.label
}
