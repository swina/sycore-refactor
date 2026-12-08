// Virtual MIDI for the guide screenshots (scripts/guide-shots): injected into the page before the app loads
// (Playwright addInitScript), it replaces Web MIDI with the ports given — the user's own, from the demo state —
// and a MicroFreak (when `unit`, data/microfreak-unit.json, is given) that answers the editor's SysEx as the unit
// does (lib/microfreak/sysex.ts, reader.ts): names, preset data (146 rows; an Init slot all FF: the unit keeps no
// data there), and writes (acknowledged, stored, read back). The other ports take what is sent and send nothing.
// Plain browser JS: no imports.
// eslint-disable-next-line no-unused-vars
function installVirtualMidi({ unit = null, ports = { inputs: [], outputs: [] } } = {}) {
  // the unit's port as the computer names it (Windows: "Arturia MicroFreak"), else "MicroFreak"
  const NAME = [...(ports.outputs ?? [])].find(n => /microfreak/i.test(n)) ?? 'MicroFreak'
  // window.__midiIn(name, bytes): a message played into an input port; window.__midiLog: what the output ports
  // were sent (name, bytes, time due) — for checks run on the virtual ports (the MIDI Looper's)
  const inputsByName = (window.__virtualInputs ??= {})
  window.__midiIn = (name, bytes, ts) => {
    const p = inputsByName[name]
    if (!p) return false
    const ev = { data: Uint8Array.from(bytes), timeStamp: ts ?? performance.now(), target: p }
    p._listeners.forEach(h => { try { h(ev) } catch (e) { console.error(e) } })
    if (p.onmidimessage) p.onmidimessage(ev)
    return true
  }
  const mkPort = (name, type, i) => {
    const port = {
      id: `v-${type}-${i}`, name, manufacturer: '', type, state: 'connected', connection: 'open', version: '1',
      onmidimessage: null, onstatechange: null, clear() {}, _listeners: new Set(),
      // what was sent, by port and status (window.__midiSent: for checks run on the virtual ports)
      send(data, at) {
        const k = name + ':' + (data[0] >= 0xf0 ? data[0] : data[0] & 0xf0); const c = (window.__midiSent ??= {}); c[k] = (c[k] ?? 0) + 1
        if (data[0] < 0xf0) { const log = (window.__midiLog ??= []); log.push({ name, data: Array.from(data), at: at ?? performance.now() }); if (log.length > 5000) log.shift() }
      },
      addEventListener(t, h) { if (t === 'midimessage') port._listeners.add(h) },
      removeEventListener(t, h) { if (t === 'midimessage') port._listeners.delete(h) },
      dispatchEvent() { return true },
      open() { return Promise.resolve(this) }, close() { return Promise.resolve(this) },
    }
    if (type === 'input') inputsByName[name] = port
    return port
  }
  const others = (list, type) => [...new Set(list)].filter(n => n && !(unit && n === NAME)).map((n, i) => mkPort(n, type, i))
  if (!unit) {
    const ins = others(ports.inputs ?? [], 'input'), outs = others(ports.outputs ?? [], 'output')
    const access = { inputs: new Map(ins.map(p => [p.id, p])), outputs: new Map(outs.map(p => [p.id, p])), sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true } }
    Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: () => Promise.resolve(access) })
    return
  }
  const FF_ROW = new Array(32).fill(0x7f)              // unpacks to 28 × FF
  const named = unit.slots.map((s, i) => ({ ...s, slot: i + 1 }))
  const userDumps = Object.keys(unit.dumps)
  const rowsOf = (s) => {
    if (s.rows) return s.rows
    if (/^init$/i.test(s.name.trim())) return null
    return unit.dumps[s.dump ?? userDumps[s.slot % userDumps.length]]
  }
  let current = 0                                        // the slot the name / ID request selected (0-based)
  let ptr = 0                                            // the next data row it sends
  const pending = { index: null, name: '', category: 0, rows: [] }

  const listeners = new Set()
  const input = {
    id: 'vmf-in', name: NAME, manufacturer: 'Arturia', type: 'input', state: 'connected', connection: 'open', version: '5',
    onmidimessage: null, onstatechange: null,
    addEventListener(t, h) { if (t === 'midimessage') listeners.add(h) },
    removeEventListener(t, h) { if (t === 'midimessage') listeners.delete(h) },
    open() { return Promise.resolve(input) }, close() { return Promise.resolve(input) },
    dispatchEvent() { return true },
  }
  const reply = (bytes) => setTimeout(() => {
    const ev = { data: Uint8Array.from(bytes), timeStamp: performance.now(), target: input, receivedTime: performance.now() }
    listeners.forEach(h => { try { h(ev) } catch (e) { console.error(e) } })
    if (input.onmidimessage) input.onmidimessage(ev)
  }, 1)
  const H = [0xf0, 0x00, 0x20, 0x6b, 0x07, 0x01]
  const ack = (cnt) => reply([...H, cnt, 0x00, 0x18, 0xf7])

  function nameReply(index) {
    const s = named[index]
    const [bank, prog] = [Math.floor(index / 128), index % 128]
    const init = /^init$/i.test(s.name.trim())
    const field = new Array(23).fill(0)
    s.name.slice(0, 22).split('').forEach((c, i) => { field[i] = c.charCodeAt(0) & 0x7f })
    return [...H, 0x00, 0x23, 0x52, bank, prog, 0x00, init ? 0x18 : 0x10, 0, 0, 0, 0, prog, 0x01, s.category & 0x7f, 0x33, ...field, 0xf7]
  }

  function onSysEx(m) {
    const cnt = m[6], c = m[7], t = m[8]
    if (c === 0x01 && t === 0x19) {                      // name (…00) / ID (…01) request: selects the slot
      current = m[9] * 128 + m[10]
      ptr = 0
      if (m[11] === 0x01) reply([...H, 0x01, 0x00, 0x15, 0xf7])
      else reply(nameReply(current))
      return
    }
    if (c === 0x01 && t === 0x18) {                      // data request: the next row of the selected slot
      const rows = rowsOf(named[current])
      const row = rows ? rows[ptr] : FF_ROW
      const last = ptr >= 145
      ptr = Math.min(145, ptr + 1)
      reply([...H, cnt, 0x20, last ? 0x17 : 0x16, ...(row ?? FF_ROW), 0xf7])
      return
    }
    if (c === 0x23 && t === 0x52) {                      // write: the name (and category)
      pending.index = m[9] * 128 + m[10]
      pending.category = m[19] ?? 0
      pending.name = String.fromCharCode(...m.slice(21, -1).filter(b => b)).trim()
      pending.rows = []
      ack(cnt); return
    }
    if (c === 0x20) {                                    // write: a data row
      pending.rows.push(Array.from(m.slice(9, -1)))
      if (pending.rows.length === 146 && pending.index != null) {
        const s = named[pending.index]
        s.name = pending.name; s.category = pending.category; s.rows = pending.rows; delete s.dump
      }
      ack(cnt); return
    }
    ack(cnt)                                             // write begin / start, anything else: acknowledged
  }

  const output = {
    id: 'vmf-out', name: NAME, manufacturer: 'Arturia', type: 'output', state: 'connected', connection: 'open', version: '5',
    onstatechange: null,
    send(data) { const m = Array.from(data); if (m[0] === 0xf0 && m[1] === 0x00 && m[2] === 0x20 && m[3] === 0x6b) onSysEx(m) },
    clear() {}, open() { return Promise.resolve(output) }, close() { return Promise.resolve(output) },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true },
  }
  const access = {
    inputs: new Map([[input.id, input], ...others(ports.inputs ?? [], 'input').map(p => [p.id, p])]),
    outputs: new Map([[output.id, output], ...others(ports.outputs ?? [], 'output').map(p => [p.id, p])]),
    sysexEnabled: true, onstatechange: null,
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true },
  }
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: () => Promise.resolve(access) })
  try { const q = navigator.permissions?.query?.bind(navigator.permissions); if (q) navigator.permissions.query = (d) => (d?.name === 'midi' ? Promise.resolve({ state: 'granted', onchange: null }) : q(d)) } catch { /* */ }
  window.__virtualMicroFreak = { named }
}
