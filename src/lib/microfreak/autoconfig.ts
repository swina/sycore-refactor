/**
 * autoconfig.ts — a MicroFreak plugged in is set up by itself (docs/plans/microfreak-onboarding.md, M2):
 * its ports (out and in, "Arturia MicroFreak") registered and enabled, as the Roland S-1 is
 * (composables/useMidiInit.js). Only ports not registered yet: never over the user's own setup.
 * The editor picks the port by itself (MicroFreakEditorPanel `devices`). The output also gets the MicroFreak's
 * Program Change template (`mfprojz`: Multi Sound shows its bank, the editor's bank read goes there) and PC on —
 * on an existing registration only when it has no template yet (filling, never replacing a choice).
 * Sound Design and Multi Sound show it with no cable in MIDI Flow (lib/sound-design.ts editorFor).
 */
export const isMicroFreakPort = (name: string | undefined | null) => !!name && /microfreak/i.test(name)

interface MidiStoreLike {
  outputs: { name?: string }[]
  inputs: { name?: string }[]
  routingConfig: { registrations: Record<string, any> }
  addRegistration(name: string): void
  updateRegistration(name: string, field: string, value: unknown): void
  saveRoutingConfig(): void
}

/** Registers the MicroFreak's ports not registered yet; the names registered (none: nothing changed). */
export function autoRegisterMicroFreak(store: MidiStoreLike): string[] {
  const added: string[] = []
  const regs = store.routingConfig.registrations
  let changed = false
  for (const o of store.outputs) {
    const name = o.name
    if (!isMicroFreakPort(name)) continue
    if (!regs[name!]) {
      store.addRegistration(name!)
      store.updateRegistration(name!, 'outEnabled', true)
      added.push(name!)
    }
    if (!regs[name!]?.pcTemplate) {
      store.updateRegistration(name!, 'pcTemplate', 'mfprojz')
      store.updateRegistration(name!, 'pcEnabled', true)
      changed = true
    }
  }
  for (const i of store.inputs) {
    const name = i.name
    if (!isMicroFreakPort(name) || regs[name!] || added.includes(name!)) continue
    store.addRegistration(name!)
    store.updateRegistration(name!, 'inEnabled', true)
    added.push(name!)
  }
  if (added.length || changed) store.saveRoutingConfig()
  return added
}
