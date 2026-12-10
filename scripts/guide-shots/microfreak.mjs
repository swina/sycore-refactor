// MicroFreak Editor guide (docs/guides/SYCORE_MICROFREAK_EDITOR.md): its pictures, on the virtual MicroFreak
// (virtual-midi.js + data/microfreak-unit.json: a real unit's bank names and a few of its presets).
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const unit = JSON.parse(readFileSync(join(here, 'data/microfreak-unit.json'), 'utf8'))
const virtual = readFileSync(join(here, 'virtual-midi.js'), 'utf8')
// My presets: the user's slots 449..468 (as SY.CORE remembers them)
const mine = Object.fromEntries(unit.slots.map((s, i) => [i + 1, s.name]).filter(([n]) => n >= 449 && n <= 468))
// Samples & Wavetables: the virtual unit doesn't answer the sample reads, so the dialog starts from a saved read —
// the factory samples (the slots and checksums known from a real unit; the others in order, checksums made up)
const KNOWN = { 0: ['Piano Pop', 0x1f2e], 1: ['Piano Lofi', 0x3519], 2: ['Piano Clean', 0x2b70], 6: ['Acc Guitar', 0xa142], 10: ['Cyber Pad', 0x383c], 14: ['Voice Aah', 0xf5e7] }
const OTHERS = ['E Piano', 'PGTS Keys', 'Shamisen', 'Harp', 'Pluck', 'Harp Arp', 'String Stacc', 'Acc Strings', 'Braam', '808 Drive', 'Neuro',
  'Unison Pad', 'Wind Pad', 'Bird Pad', 'Synth Layer', 'SQ Choir', 'Vocal', 'Voice Riff', 'Digital Voic', 'Three Words', 'Formant', 'Morph Lead',
  'Harmonic', 'Spector', 'Spectral', 'Harsh FM', 'Blue Jingle', 'Chord Jingle', 'Major Jingle', 'Dub Jingle', 'Synth Arp', 'Lofi Chords', 'Emotion',
  'Eth Bells', 'Old FX', 'Water Drop', 'Zap', 'Future Drums', 'Drum Break', 'Furniture', 'Water Stream', 'Aliasing', 'Birds', 'ProVS Noise', 'Vinyl']
const samples = Array.from({ length: 128 }, (_, slot) => {
  const k = KNOWN[slot] ?? (slot < 52 ? [OTHERS.shift(), 0x4000 + slot * 0x111] : null)
  return k ? { slot, name: k[0], bytes: 130528 + (slot % 5) * 41216, hash: k[1], empty: false } : { slot, name: '', bytes: 0, hash: 0, empty: true }
})
const wavetables = Array.from({ length: 16 }, (_, slot) => ({ slot, name: ['Formant Sweep', 'Bell Morph', 'Vowels'][slot] ?? '', empty: slot > 2 }))
const name = n => unit.slots[n - 1]?.name ?? `Preset ${n}`
const use = (preset, osc, smpSlot) => ({ preset, name: name(preset), osc, kind: osc === 18 ? 'wavetable' : 'sample', smp: smpSlot, raw: smpSlot * 258, hash: osc === 18 ? null : samples[smpSlot].hash })
const audioUses = [use(12, 19, 0), use(27, 20, 1), use(33, 19, 6), use(58, 21, 10), use(91, 21, 10), use(140, 19, 14), use(212, 22, 2), use(305, 18, 1)]

const closeModal = (h) => h.page.click('[data-modal-panel]:last-of-type [data-modal-close]')
const loadSlot = async (h, n) => {
  await h.type('[data-mf-toolbar] input[type="number"]', n)
  await h.press('Enter')
  await h.waitText(`Loaded ${n} `)
}

export default {
  guide: 'docs/guides/SYCORE_MICROFREAK_EDITOR.md',
  dir: 'public/help/guides/sound-design',
  prefix: 'microfreak-',
  url: '/microfreak',
  storage: {
    anon_SYCORE_MF_MY_SLOTS: JSON.stringify(mine),
    anon_SYCORE_MF_AUDIO_LIST: JSON.stringify({ at: '2026-12-10T18:00:00Z', samples, wavetables }),
    anon_SYCORE_MF_AUDIO_SCAN: JSON.stringify({ at: '2026-12-10T18:05:00Z', uses: audioUses }),
  },
  initScripts: [`${virtual}\ninstallVirtualMidi({ unit: ${JSON.stringify(unit)} });`],
  async setup(h) {
    await h.wait(1500)
    await h.press('Escape')                       // the Home overview, over the app at first
  },
  scenes: [
    {
      file: 'microfreak-welcome', note: 'the welcome card, the bank read',
      run: async (h) => {
        await h.page.waitForFunction(() => localStorage.getItem('anon_SYCORE_MF_SLOT_LAYOUT'), null, { timeout: 120000 })
        await h.waitText('Welcome · MicroFreak Editor')
        await h.wait(800)
      },
      shot: '[data-modal-panel]',
      after: async (h) => { await closeModal(h); await h.wait(300) },
    },
    {
      file: 'microfreak-editor', note: 'preset 464 loaded (its Seq A on the display)',
      run: async (h) => { await loadSlot(h, 464); await h.wait(3500) },
      shot: '[data-mf-editor]', pad: 0,
    },
    {
      file: 'microfreak-matrix', note: 'the Mod Matrix and the display',
      run: async (h) => { await h.hover('.mf-matrix') },
      shot: ['.mf-matrix', '.mf-display'],
    },
    {
      file: 'microfreak-new-preset', note: 'New preset ▾ open',
      run: async (h) => { await h.click('[data-mf-new-button]'); await h.waitFor('[data-mf-new-menu]') },
      shot: ['[data-mf-toolbar]', '[data-mf-new-menu]'],
      // the menu's backdrop (all the window) closes it on a press
      after: async (h) => { await h.page.mouse.click(700, 700); await h.wait(300) },
    },
    {
      file: 'microfreak-write', note: 'Write to slot open',
      run: async (h) => { await h.click('[data-mf-menu="write"]'); await h.waitFor('[data-mf-menu-panel="write"]') },
      shot: ['[data-mf-menu="write"]', '[data-mf-menu-panel="write"]'],
      after: async (h) => { await h.click('[data-mf-menu="write"]') },
    },
    {
      file: 'microfreak-auto', note: 'Auto on, its (i)',
      run: async (h) => { await h.click('[data-mf-auto]'); await h.click('[data-mf-auto-info]'); await h.waitFor('[data-mf-auto-modal]') },
      shot: '[data-modal-panel]',
      after: async (h) => { await closeModal(h); await h.click('[data-mf-auto]') },
    },
    {
      file: 'microfreak-seq', note: 'SEQ on the display',
      run: async (h) => { await h.hover('.mf-display') },
      shot: ['.mf-display'], pad: 14,
    },
    {
      file: 'microfreak-sequence-generator', note: "the preset's Seq A in the Sequence Generator",
      run: async (h) => { await h.click('[data-mf-seq-load]'); await h.waitFor('[data-mf-seq-step]') },
      shot: '[data-mf-panel-seq]',
    },
    {
      file: 'microfreak-my-presets', note: 'My presets › Find',
      run: async (h) => { await h.click('[data-mf-my-presets]'); await h.click('[data-mf-find]'); await h.waitFor('[data-mf-preset-delete]', 60000) },
      shot: '[data-modal-panel]',
      after: closeModal,
    },
    {
      file: 'microfreak-samples', note: 'Samples & Wavetables (a saved read: the virtual unit has no samples)',
      run: async (h) => { await h.click('[data-mf-audio-open]'); await h.waitFor('[data-mf-audio-slot]'); await h.wait(400) },
      shot: '[data-modal-panel]',
      after: closeModal,
    },
  ],
}
