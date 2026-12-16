/**
 * Map already-validated { pc, name, bankmsb?, category? } entries into the
 * preset array shape used by user-imported banks (see useUserBanksStore).
 * Shared by parseStandardJson (file-based) and other parsers (e.g.
 * useArturiaSqliteParser) that produce entries in the same shape.
 */
export function mapStandardEntries(entries) {
  return entries
    .slice()
    .sort((a, b) => a.pc - b.pc)
    .map((p, i) => ({
      no:      i + 1,
      name:    p.name,
      program: p.pc,
      msb:     p?.bankmsb ? p.bankmsb : 0,
      lsb:     0,
      bank:    0,
      category: p?.category ? p.category : ''
    }))
}

/**
 * Validate parsed "Standard" program-change JSON into mapped presets.
 * Accepts a plain array or a device export `{ presets: [...] }` (e.g. the
 * HYBRID-12 / RS-802 exports). `pc` is 1–128; when any entry has `pc: 0`
 * the whole file is read as 0-based (0–127) and shifted by one.
 * Throws on invalid data.
 */
export function standardPresetsFrom(data) {
  const list = Array.isArray(data) ? data
    : (data && Array.isArray(data.presets)) ? data.presets
    : null
  if (!list || list.length === 0) {
    throw new Error('Expected a JSON array (or { "presets": [...] }) of { "pc", "name" } entries.')
  }
  const zeroBased = list.some(d => d && d.pc === 0)
  const shift = zeroBased ? 1 : 0
  const entries = list
    .filter(d => d && typeof d.name === 'string' && d.name.trim() && Number.isInteger(d.pc))
    .map(d => ({ ...d, name: d.name.trim(), pc: d.pc + shift }))
    .filter(d => d.pc >= 1 && d.pc <= 128)
  if (entries.length === 0) {
    throw new Error('No valid entries found — each item needs a "name" and a "pc" (1-128, or 0-127).')
  }
  return mapStandardEntries(entries)
}

/**
 * Parse a "Standard" program-change JSON file into the preset array shape
 * used by user-imported banks (see useUserBanksStore).
 * Input: [{ "pc": 1-128, "name": "..." }, ...] or { "presets": [...] },
 * pc 0-based when any entry has pc 0.
 * Returns: [{ no, name, program, msb, lsb: 0, bank: 0, category }]
 * Throws on invalid file.
 */
export async function parseStandardJson(file) {
  const text = await file.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON file.')
  }
  return standardPresetsFrom(data)
}
