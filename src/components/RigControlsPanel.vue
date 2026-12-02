<script setup>
import ResizeHandles from '@/components/ui/ResizeHandles.vue'
import RigControlSections from '@/components/RigControlSections.vue'
import ChordNowDisplay from '@/components/ChordNowDisplay.vue'
// Rig Controls (Performance): the Rig Controller's controls in their own column — Transport / Clock,
// Performance, Now / Next and Play. Their state and actions are the Rig engine's (core/engines/rig.js):
// they work with the Rig panel closed. Opened by Studio / Performance, or on its own from APPS (Performance
// Tools › Rig Controls) — then it has a ✕ and goes into a desktop like any app.
import { computed } from 'vue'
import { Play, Square, Pause, X } from 'lucide-vue-next'
import { songRun, songPaused } from '@/lib/songs'
import { useDraggableResizable } from '@/composables/useDraggableResizable'
import { useRigEngine } from '@/core/engines/rig'
import { countIn } from '@/lib/count-in'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { useUiStore } from '@/stores/useUiStore'

const emit = defineEmits(['close'])
const { panelStyle, onDragStart, onResizeStart, isMinimized, bringToFront } = useDraggableResizable({
  storageKey: 'SYCORE_POS_RIG_CONTROLS',
  minimizeLabel: 'Rig Controls',
  initialWidth: 180,
  initialHeight: 600,
  minWidth: 160,
  minHeight: 300,
  zIndex: 160,
  panelId: 'rig-controls',
})
const { s, live, playOn, togglePlay, toggleMixer, pauseSong, learnedRing, learnMenu } = useRigEngine()
const ws = useWorkspaceStore()
const ui = useUiStore()
// a workspace that lays it out (Studio, Performance) closes it itself; elsewhere a ✕
const managed = computed(() => {
  const w = ws.workspaces.find(x => x.id === ws.active)
  return [w?.panels, w?.withLive?.panels, w?.withLive?.unlinked?.panels, w?.slot?.panels].some(p => p?.includes('rig-controls'))
})
</script>

<template>
  <div class="bg-neutral-950 border border-white/10 rounded-xl shadow-2xl flex flex-col overflow-hidden relative" :style="panelStyle" v-show="!isMinimized" @mousedown.capture="bringToFront">
    <div v-if="managed" class="shrink-0 h-3 touch-none cursor-grab active:cursor-grabbing bg-white/[0.03] hover:bg-white/[0.07]" title="Rig Controls — drag to move" @pointerdown="onDragStart" />
    <div v-else class="shrink-0 h-6 flex items-center pl-2 pr-1 touch-none cursor-grab active:cursor-grabbing bg-white/[0.03] hover:bg-white/[0.07]" title="Rig Controls — drag to move" @pointerdown="onDragStart">
      <span class="text-[9px] font-mono font-bold uppercase tracking-widest text-neutral-500">Rig Controls</span>
      <button type="button" class="ml-auto p-0.5 rounded text-neutral-500 hover:text-white hover:bg-white/10" title="Close"
              @pointerdown.stop @click="emit('close')"><X class="w-3 h-3" /></button>
    </div>
    <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-2 pb-2 pt-0.5">
      <div class="flex flex-col gap-2 text-xs min-h-0 h-full">
        <RigControlSections only="transport" />
        <RigControlSections only="performance" />
        <!-- Performance: the Audio Mixer, floating over the layout (open / close) -->
        <button v-if="ws.floatingPanels.includes('audio-mixer')" type="button"
                class="shrink-0 px-2 py-1.5 rounded-md border text-[10px] font-bold uppercase tracking-wider"
                :class="[ui.isPanelOpen('audio-mixer') ? 'bg-amber-500/80 border-amber-300 text-black' : 'bg-white/[0.04] border-white/10 text-neutral-300 hover:bg-white/10', learnedRing('rig_mixer')]"
                :title="(ui.isPanelOpen('audio-mixer') ? 'Close the Audio Mixer' : 'The Audio Mixer, floating over the layout') + ' — right-click: MIDI Learn'"
                @click="toggleMixer" @contextmenu="learnMenu($event, 'rig_mixer', 'Mixer')">Mixer</button>
        <!-- no Controller template here: set up in EDIT (the Rig layout), not while performing -->
        <!-- Now / Next (the Chord Prog's chords) right above Play -->
        <ChordNowDisplay stacked class="mt-auto" />
        <!-- Pause: the song kept (Play goes on from its section); Play's Stop rewinds it -->
        <button v-if="songRun || songPaused" type="button"
                class="shrink-0 px-2 py-1.5 rounded-md border text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1"
                :class="[songPaused && !songRun ? 'bg-sky-500/80 border-sky-300 text-black' : 'bg-white/[0.04] border-sky-400/40 text-sky-300 hover:bg-sky-500/20', learnedRing('rig_pause')]"
                :title="(songPaused && !songRun ? 'Paused: press (or Play) to go on from its section' : 'Pause the song: the transport stops at the bar end, Play goes on from this section (Stop: from the start)') + ' — right-click: MIDI Learn'"
                @click="pauseSong" @contextmenu="learnMenu($event, 'rig_pause', 'Pause song')">
          <Pause class="w-3 h-3" /> {{ songPaused && !songRun ? 'Paused' : 'Pause' }}
        </button>
        <button class="shrink-0 h-14 flex items-center justify-center gap-2 rounded-lg border text-sm font-black uppercase tracking-widest select-none"
                :class="[playOn ? 'bg-emerald-500/80 border-emerald-300 text-black' : 'bg-neutral-800 border-white/15 text-neutral-200 hover:bg-neutral-700', learnedRing('rig_play')]"
                :title="(live && s.clock.source === 'EXT' ? 'Play / Stop Ableton Live (SY.CORE Link)' : 'Play / Stop the clock') + ' — right-click: MIDI Learn'"
                @click="togglePlay" @contextmenu="learnMenu($event, 'rig_play', 'Play / Stop')">
          <component :is="playOn ? Square : Play" class="w-5 h-5" /> {{ countIn.active ? `Count ${countIn.left}` : playOn ? 'Stop' : 'Play' }}
        </button>
      </div>
    </div>
    <ResizeHandles :start="onResizeStart" />
  </div>
</template>
