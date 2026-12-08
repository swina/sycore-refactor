// Backup & Restore guide (docs/guides/SYCORE_SESSION_MANAGER.md): the footer's Backup button and its modal, on the
// demo state; the Restore step with the backup the scene itself makes (nothing is restored).
import base from './midi-flow.mjs'

const MODAL = '[data-modal-panel]:has([data-backup])'

export default {
  ...base,
  guide: 'docs/guides/SYCORE_SESSION_MANAGER.md',
  dir: 'public/help/guides/session-manager',
  prefix: 'session-manager-',
  async setup(h) {
    await base.setup(h)
    await h.click('[data-footer-backup]'); await h.waitFor('[data-backup]'); await h.wait(600)
  },
  scenes: [
    { file: 'session-manager-backup', note: 'The modal, after a backup',
      run: async (h) => {
        const [dl] = await Promise.all([h.page.waitForEvent('download'), h.click('[data-backup-export]')])
        h.backupPath = await dl.path(); h.backupName = dl.suggestedFilename(); await h.wait(500)
      },
      shot: MODAL, pad: 0 },
    { file: 'session-manager-restore', note: 'A backup chosen: Restore',
      run: async (h) => {
        await h.page.setInputFiles('[data-backup] input[type=file]', { name: h.backupName, mimeType: 'application/json', buffer: (await import('node:fs')).readFileSync(h.backupPath) })
        await h.waitFor('[data-backup-pending]'); await h.wait(400)
      },
      shot: MODAL, pad: 0 },
  ],
}
