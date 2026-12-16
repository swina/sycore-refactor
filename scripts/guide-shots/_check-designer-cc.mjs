// A check, not a guide: a controller's CC 48 (USBMidi2-ACX, CH 3) learned on RS-802 · CC 85 (Virtual Device CC table,
// or the "CC (MIDI action)") — what reaches the RS-802's port? npm run guide:shots -- _check-designer-cc
import base from './midi-flow.mjs'
const PORT = 'USBMidi2-ACX', OUT = 'RS802-OUT'
export default { ...base, dir: 'scripts/guide-shots/_probe', prefix: 'probe-',
  initScripts: (state) => {
    const ports = state?.midiPorts ?? { inputs: [], outputs: [] }
    return base.initScripts({ ...state, midiPorts: { inputs: [...ports.inputs, PORT], outputs: [...ports.outputs, PORT, OUT] } })
  },
  async setup(h) { await base.setup(h) },
  scenes: [{ file: 'probe-designer-cc', note: 'p', shot: 'body', pad: 0, run: async (h) => {
    const p = h.page
    const res = await p.evaluate(async ({ PORT, OUT }) => {
      const s = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
      const midi = s.get('midi'), map = s.get('mapping')
      midi.addVirtualInstrument('RS-802', OUT)
      midi.setVirtualInstrumentCcTable('RS-802', [{ cc: 85, name: 'Fx' }])
      midi.addRegistration('RS-802')
      await new Promise(r => setTimeout(r, 500))
      const sent = () => (window.__midiLog ?? []).filter(m => m.name === OUT).map(m => m.data)
      const out = {}
      // 1. Virtual Device · CC table (MIDI Learn entry on the controller's port)
      map.midiMappings = { ...map.midiMappings, [`${PORT}:CH3:CC48`]: { cc: 48, device: PORT, channel: 2, paramName: 'vdp_cc:RS-802:85' } }
      await new Promise(r => setTimeout(r, 400))
      window.__midiLog = []
      window.__midiIn(PORT, [0xb2, 48, 127]); window.__midiIn(PORT, [0xb2, 48, 0])
      await new Promise(r => setTimeout(r, 300))
      out.vdpCc = sent()
      out.mappingsAfter = Object.keys(map.midiMappings).filter(k => k.includes('CC48'))
      // 2. "CC (MIDI action)": an app mapping vi_cc
      const helper = Object.keys(map.midiMappings).filter(k => k.includes('CC48'))
      const next = { ...map.midiMappings }; helper.forEach(k => delete next[k]); map.midiMappings = next
      map.saveAppMidiMappings([...(map.appMidiMappings ?? []), { id: 'probe1', device: PORT, cc: 48, channel: 2, value: -1, action: 'vi_cc:RS-802:85', consume: true }])
      await new Promise(r => setTimeout(r, 400))
      window.__midiLog = []
      window.__midiIn(PORT, [0xb2, 48, 127]); window.__midiIn(PORT, [0xb2, 48, 0])
      await new Promise(r => setTimeout(r, 300))
      out.viCc = sent()
      out.appAfter = (map.appMidiMappings ?? []).filter(m => m.cc === 48).map(m => m.id + ':' + m.action)
      // 3. the controller cabled to RS-802 in MIDI Flow, mapping on CH 1 (the controller sends CH 3)
      map.saveAppMidiMappings((map.appMidiMappings ?? []).filter(m => m.id !== 'probe1'))
      map.midiMappings = { ...map.midiMappings, [`${PORT}:CH1:CC48`]: { cc: 48, device: PORT, channel: 0, paramName: 'vdp_cc:RS-802:85' } }
      midi.setRouting(PORT, ['RS-802'])
      await new Promise(r => setTimeout(r, 400))
      window.__midiLog = []
      window.__midiIn(PORT, [0xb2, 48, 127])
      await new Promise(r => setTimeout(r, 300))
      out.wrongCh = sent()
      // 4. same cable, mapping right (CH 3)
      const n2 = { ...map.midiMappings }; delete n2[`${PORT}:CH1:CC48`]
      map.midiMappings = { ...n2, [`${PORT}:CH3:CC48`]: { cc: 48, device: PORT, channel: 2, paramName: 'vdp_cc:RS-802:85' } }
      await new Promise(r => setTimeout(r, 400))
      window.__midiLog = []
      window.__midiIn(PORT, [0xb2, 48, 127])
      await new Promise(r => setTimeout(r, 300))
      out.cabledRight = sent()
      out.after4 = Object.keys(map.midiMappings).filter(k => k.includes('CC48'))
      return out
    }, { PORT, OUT })
    console.log('RESULT', JSON.stringify(res))
  } }],
}
