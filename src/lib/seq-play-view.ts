// The Sequencer play view's step view, shared by its header (the View selector) and the view itself:
// 'notes' (every step with its note name) or 'lanes' (bars at their pitch). In lanes, View 4 / 8 / 16 is
// the window shown (seqViewSize): a longer pattern (up to 64) scrolls a page of that size at a time,
// following the playhead while it plays (seqViewPage). Per browser.
import { ref } from 'vue'

export type SeqPlayView = 'notes' | 'lanes'
export type SeqViewSize = 4 | 8 | 16
export const SEQ_VIEW_SIZES: readonly SeqViewSize[] = [4, 8, 16]
const KEY = 'SYCORE_SEQ_PLAY_VIEW'
const SIZE_KEY = 'SYCORE_SEQ_PLAY_VIEW_SIZE'
const read = (): SeqPlayView => { try { const v = localStorage.getItem(KEY); return v && v !== 'notes' ? 'lanes' : 'notes' } catch { return 'notes' } }
const readSize = (): SeqViewSize => { try { const n = Number(localStorage.getItem(SIZE_KEY)); return (SEQ_VIEW_SIZES as readonly number[]).includes(n) ? (n as SeqViewSize) : 16 } catch { return 16 } }

export const seqPlayView = ref<SeqPlayView>(read())
export const seqViewSize = ref<SeqViewSize>(readSize())
export function setSeqPlayView(v: SeqPlayView) {
  seqPlayView.value = v
  try { localStorage.setItem(KEY, v) } catch {}
}
export function setSeqViewSize(n: SeqViewSize) {
  seqViewSize.value = n
  try { localStorage.setItem(SIZE_KEY, String(n)) } catch {}
}
/** Re-read (tests, account switch). */
export function reloadSeqPlayView() { seqPlayView.value = read(); seqViewSize.value = readSize() }

/** The page of `size` steps shown: the playhead's while playing (`step` ≥ 0), else `manual`; clamped. */
export function seqViewPage(numSteps: number, size: number, step: number | null, manual: number): { page: number; pages: number; start: number; end: number } {
  const n = Math.max(1, numSteps), sz = Math.max(1, size)
  const pages = Math.ceil(n / sz)
  const raw = step != null && step >= 0 ? Math.floor(step / sz) : manual
  const page = Math.max(0, Math.min(pages - 1, raw))
  const start = page * sz
  return { page, pages, start, end: Math.min(n, start + sz) }
}
