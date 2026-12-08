// The demo state (src/lib/demo-state.ts SY_DEMO_EXPORT) put back in a clean browser, before the app starts: the
// runner calls it on a page of the same origin that is not the app (then opens the app). Plain browser JS.
// eslint-disable-next-line no-unused-vars
async function restoreSycoreState(state) {
  localStorage.clear()
  for (const [k, v] of Object.entries(state.localStorage ?? {})) localStorage.setItem(k, v)
  const decode = (v) => {
    if (Array.isArray(v)) return v.map(decode)
    if (v && typeof v === 'object') {
      if (typeof v.__blob === 'string') { const b = atob(v.__blob); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: v.type || '' }) }
      const o = {}; for (const [k, x] of Object.entries(v)) o[k] = decode(x); return o
    }
    return v
  }
  await new Promise((res) => { const r = indexedDB.deleteDatabase(state.db); r.onsuccess = r.onerror = r.onblocked = () => res() })
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open(state.db, state.dbVersion)
    r.onupgradeneeded = () => { for (const [name, keyPath] of Object.entries(state.stores)) r.result.createObjectStore(name, keyPath ? { keyPath } : undefined) }
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
  let n = 0
  for (const [store, rows] of Object.entries(state.idb ?? {})) {
    if (!db.objectStoreNames.contains(store)) continue
    await new Promise((res, rej) => {
      const tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store)
      for (const [key, value] of rows) { if (key == null) os.put(decode(value)); else os.put(decode(value), key); n++ }
      tx.oncomplete = res; tx.onerror = () => rej(tx.error)
    })
  }
  db.close()
  return { keys: Object.keys(state.localStorage ?? {}).length, records: n }
}
