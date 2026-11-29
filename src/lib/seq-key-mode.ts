/**
 * seq-key-mode.ts — what a Sequencer lane (Main / Bass / Arp) follows, per lane:
 *   cp   — the Chord Prog: its key (a bank in another key aligned into it) and its chords, no cable needed
 *   own  — its bank's key; it follows the notes routed to it (a Chord Prog cable included): a chord played
 *          into it as on Key (the lowest held the root, three or more the chord for Fit CHD)
 *   key  — only a note or a chord played into it (a controller, an app routed to it): the lowest note held
 *          moves the pattern, a chord held is the chord it fits to (Fit CHD); the Chord Prog is ignored
 *   stay — the pattern as written: it follows nothing
 */
export type SeqKeyMode = 'cp' | 'own' | 'key' | 'stay'
export const SEQ_KEY_MODES: readonly SeqKeyMode[] = ['cp', 'own', 'key', 'stay']
export const SEQ_KEY_MODE_LABEL: Record<SeqKeyMode, string> = { cp: 'CP', own: 'Own', key: 'Key', stay: 'Stay' }
export const SEQ_KEY_MODE_HINT: Record<SeqKeyMode, string> = {
  cp: "CP: the Chord Prog's key and chords (no cable needed)",
  own: "Own: its bank's key; it follows the notes routed to it (a chord played: the lowest the root, the chord with Fit CHD)",
  key: 'Key: only a note or chord played into it (the Chord Prog ignored)',
  stay: 'Stay: the pattern as written, it follows nothing',
}
export const seqKeyModeOf = (v: unknown): SeqKeyMode | null =>
  (SEQ_KEY_MODES as readonly unknown[]).includes(v) ? (v as SeqKeyMode) : null
/** The next mode (a learned button steps through them). */
export const nextSeqKeyMode = (m: SeqKeyMode): SeqKeyMode => SEQ_KEY_MODES[(SEQ_KEY_MODES.indexOf(m) + 1) % SEQ_KEY_MODES.length]

/**
 * Where a lane's Key / Scale come from — the priorities, top first:
 *   1. the Chord Prog ON (not Seq Free) and the lane on CP → the Chord Prog's key (and its chords)
 *   2. the lane's Scale on Seq → the Sequencer Scale, shared by the lanes on Seq (lib/seq-scale.ts)
 *   3. otherwise → the lane's own (its bank's) key / scale
 * Key and Stay say what moves the pattern (a note played into it / nothing), not where its scale comes
 * from: on them the scale is the Sequencer's or the lane's own. A lane on CP with the Chord Prog OFF
 * is as on Own.
 */
export type LaneScaleSource = 'cp' | 'seq' | 'own'
export function laneScaleSource(mode: SeqKeyMode, cpOn: boolean, scaleSeq: boolean): LaneScaleSource {
  if (mode === 'cp' && cpOn) return 'cp'
  return scaleSeq ? 'seq' : 'own'
}
export const LANE_SCALE_SOURCE_LABEL: Record<LaneScaleSource, string> = { cp: 'CP', seq: 'SEQ', own: 'OWN' }
