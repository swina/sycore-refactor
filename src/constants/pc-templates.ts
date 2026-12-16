/**
 * Program Change bank/patch templates — the set of device-specific bank
 * formats MidiDeviceProgramChangePanel.vue knows how to show. Assigned
 * per-device from MIDI Devices (DeviceRegistration.pcTemplate); unassigned
 * devices fall back to the panel's legacy auto-detect behavior.
 *
 * Single source of truth shared by the MIDI Devices picker and the Program
 * Change panel's per-template branching, so they can't drift out of sync.
 */
import type { PcTemplateId } from '@/types/midi'
import catalogIndex from '@/data/program_change/program_change.json'

export interface PcTemplateMeta {
  id: PcTemplateId
  label: string
  description: string
}

export const PC_TEMPLATES: PcTemplateMeta[] = [
  { id: 'mfprojz',    label: 'Arturia MicroFreak',        description: 'Built-in factory banks, plus import a .mfprojz bank from Arturia MIDI Control Center.' },
  { id: 'roland-s1',  label: 'Roland S-1 Sound Engine',   description: "SY.CORE's own internal Sound Library / preset browser." },
  { id: 'emulatorx3', label: 'E-MU Emulator X3',          description: 'Import an Emulator X3 preset/sample listing (.txt export).' },
  { id: 'seqtrak',    label: 'Yamaha SEQTRAK',            description: 'Built-in AWM2/DX/Drums/Sampler banks.' },
  { id: 'json',       label: 'Standard JSON',             description: 'Import a bank from a { pc, name } JSON array or a device export { presets }.' },
  { id: 'kawai-k1',   label: "Kawai K1 (NILS' KAWAY)",    description: 'Import a Kawai K1 SysEx bank dump (.syx).' },
  { id: 'access-virus', label: 'Access Virus',              description: 'Import an Access Virus SysEx bank dump (.syx) — 128 programs, extracts names from the @-prefixed field.' },
  { id: 'sycore-fmos', label: 'SY.CORE FMOS (FM-1)',     description: "SY.CORE's own FM-1 firmware: every engine's factory presets (Bank Select = engine, then Program Change)." },
  { id: 'arturia',    label: 'Arturia Analog Lab',        description: 'Import Analog Lab playlists from an Arturia db.db3 database — every playlist becomes its own bank.' },
]

/** The built-in catalog's devices a template above already shows (their key in program_change.json). */
export const TEMPLATE_CATALOG_KEY: Partial<Record<PcTemplateId, string>> = {
  mfprojz: 'Arturia MicroFreak',
  seqtrak: 'SEQTRAK-1',
  'sycore-fmos': 'SY.CORE FMOS',
}

/** A catalog device as a PC Template: `catalog:<its key>`. */
export const catalogTemplateId = (key: string): PcTemplateId => `catalog:${key}`
/** The catalog key a template shows (a template above, or `catalog:<key>`); null: none. */
export function catalogKeyOf(tmpl: string | null | undefined): string | null {
  if (!tmpl) return null
  if (tmpl.startsWith('catalog:')) {
    const key = tmpl.slice('catalog:'.length)
    return key in catalogIndex ? key : null
  }
  return TEMPLATE_CATALOG_KEY[tmpl as PcTemplateId] ?? null
}

/** Every other device of the catalog (program_change.json), as a PC Template: one added there shows up
 *  in MIDI Devices' PC Template without a code change. Its files go in public/data/program_change/. */
export const CATALOG_TEMPLATES: PcTemplateMeta[] = Object.keys(catalogIndex)
  .filter(key => !Object.values(TEMPLATE_CATALOG_KEY).includes(key))
  .map(key => ({
    id: catalogTemplateId(key),
    label: key,
    description: `Built-in catalog: ${Object.keys((catalogIndex as Record<string, object>)[key]).join(', ')} (program_change.json).`,
  }))
