import { ref } from 'vue'

/** True while the app starts (main.js): Home shows "Loading the setup…" until the last workspace comes in. */
export const startupLoading = ref(true)
