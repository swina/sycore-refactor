// Bank select + program of a catalog sound (program_change.json banks).
//
// `program + program_base` is the 0-based absolute program; bank MSB and the
// PC byte both come from it — the bank from the catalog's own msb when the bank
// says so (cfg.msb), else program / 128. (The old inline formula took
// program % 128 before applying the base: on a 1-based catalog, 128 sent PC 0 —
// clamped from −1 — with MSB 1, i.e. preset 129.)

export interface PcBankConfig {
  msb?: boolean
  lsb?: boolean
  program_field?: string
  program_base?: number
}

export interface PcAddress { msb: number; lsb: number; progNum: number }

export function catalogPcAddress(sound: Record<string, any>, cfg: PcBankConfig | null | undefined): PcAddress {
  const prog = Number(sound[cfg?.program_field ?? 'program'] ?? 0)
  const idx = Math.max(0, prog + (cfg?.program_base ?? 0))
  return {
    msb: cfg?.msb ? (sound.msb ?? 0) : Math.floor(idx / 128),
    lsb: cfg?.lsb ? (sound.lsb ?? 0) : 0,
    progNum: idx % 128,
  }
}

/** The sounds of a catalog data file: a plain array, or an export wrapping them in
 *  `presets` (e.g. sycore-rs802-presets.json: { format, version, presets: [...] }). */
export function catalogSounds(json: any): Record<string, any>[] {
  if (Array.isArray(json)) return json
  if (Array.isArray(json?.presets)) return json.presets
  return []
}

/**
 * A bank file for a catalog device (Multi Sounds › Load Bank), in the catalog bank's own format
 * (`cfg`: its program_field, msb / lsb): the sounds as catalogSounds reads them, each with a name
 * and a whole-number program — others dropped. Throws when the file has none (wrong format).
 */
export function parseCatalogBankFile(json: any, cfg: PcBankConfig | null | undefined): Record<string, any>[] {
  const field = cfg?.program_field ?? 'program'
  const list = catalogSounds(json)
  if (!list.length) throw new Error('No presets found: expected an array, or { presets: [...] }')
  const ok = list.filter(s => s && typeof s.name === 'string' && s.name.trim() && Number.isInteger(Number(s[field])) && s[field] !== '' && s[field] != null)
  if (!ok.length) throw new Error(`No preset has a name and a "${field}" number: not this device's bank format`)
  return ok
}
