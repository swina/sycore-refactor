<script setup>
// Work data of other profiles on this computer (kept by the open-access migration, lib/data-v2.ts):
// Import brings one in — it replaces the computer's work data (kept as a backup), then the page reloads.
import { ref, onMounted } from 'vue'
import { db, collection, getDocs } from '@/lib/idb'
import { profilesInStorage, importProfileData } from '@/lib/data-v2'

const rows = ref([])          // [{ uid, email, keys }]
const busy = ref('')
const confirmUid = ref(null)

onMounted(async () => {
  const counts = profilesInStorage()
  let users = []
  try { users = (await getDocs(collection(db, 'users'))).docs.map(d => d.data()) } catch {}
  const emailOf = uid => users.find(u => u.uid === uid)?.email || (() => { try { return atob(uid + '='.repeat((4 - uid.length % 4) % 4)) } catch { return uid } })()
  const uids = new Set([...counts.keys(), ...users.map(u => u.uid).filter(Boolean)])
  rows.value = [...uids].map(uid => ({ uid, email: emailOf(uid), keys: counts.get(uid) ?? 0 }))
    .filter(r => r.keys > 0)
})

async function doImport(r) {
  busy.value = r.uid
  try {
    await importProfileData(r.uid)
    location.reload()
  } catch (e) {
    console.error('[ProfileDataImport]', e)
    busy.value = ''
  }
}
</script>

<template>
  <div v-if="rows.length" class="border-t border-neutral-800 pt-4 space-y-2">
    <div class="text-xs font-mono text-neutral-500 uppercase tracking-widest">Work data of other profiles</div>
    <p class="text-[10px] font-mono text-neutral-600 leading-relaxed">
      Your work (patterns, banks, MIDI Flow, devices…) now belongs to this computer, the same with or without a profile.
      Other profiles' work is still here: import one to use it — it replaces the current work, which is kept as a backup.
    </p>
    <div v-for="r in rows" :key="r.uid" class="flex items-center gap-2">
      <span class="flex-1 min-w-0 truncate text-[11px] font-mono text-neutral-300">{{ r.email }}</span>
      <span class="text-[10px] font-mono text-neutral-600">{{ r.keys }} settings</span>
      <template v-if="confirmUid === r.uid">
        <button @click="doImport(r)" :disabled="!!busy" class="px-2 py-0.5 rounded bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-bold disabled:opacity-40">{{ busy === r.uid ? 'Importing…' : 'Replace & reload' }}</button>
        <button @click="confirmUid = null" :disabled="!!busy" class="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-[10px]">Cancel</button>
      </template>
      <button v-else @click="confirmUid = r.uid" class="px-2 py-0.5 rounded border border-neutral-700 hover:border-synth-neon text-[10px] text-neutral-300">Import</button>
    </div>
  </div>
</template>
