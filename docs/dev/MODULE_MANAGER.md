# Module Manager (admin)

Moved here from the user guides (guides revision, G4): only the admin reaches it — **APPS › System › Admin Panel › Module Manager** (`ModuleManagerPanel.vue`).

- Every module of `core/modules/registry.ts` as a card, grouped by category, with a toggle; the header counts the enabled ones.
- A toggle writes `toolbarConfig[].enabled` (`useConfigStore.setModuleEnabled`) into `system/app_settings` — local IndexedDB, so it is this computer's setting.
- A disabled module: not in the launcher (`useAppLauncher.isEligible`), and `uiStore.openPanel/togglePanel` refuse to open it (`isModuleEnabled`). Its data is kept.
- `module-manager` and `admin` are always enabled (`isModuleEnabled`), so the panel can never lock itself out; it does not list itself.
