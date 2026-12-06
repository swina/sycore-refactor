<script setup>
// A hardware-style knob (MicroFreak panel look): a cap with a pointer, drag up/down,
// wheel, double-click resets. Values 0..127 by default.
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: Number, default: 0 },
  min:        { type: Number, default: 0 },
  max:        { type: Number, default: 127 },
  defaultVal: { type: Number, default: 64 },
  size:       { type: Number, default: 44 },
  /** 'orange' | 'white' | 'dark' */
  cap:        { type: String, default: 'dark' },
  /** Ring colour (the value arc). */
  ring:       { type: String, default: '#f59e0b' },
  title:      { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const START = -135, SWEEP = 270
const frac = computed(() => (props.modelValue - props.min) / (props.max - props.min))
const deg = computed(() => START + frac.value * SWEEP)
const c = computed(() => props.size / 2)
const rRing = computed(() => props.size / 2 - 1.5)
const rCap = computed(() => props.size / 2 - 5)

function pxy(d, r) { const a = (d - 90) * Math.PI / 180; return [c.value + Math.cos(a) * r, c.value + Math.sin(a) * r] }
function arc(a, b, r) {
  const [sx, sy] = pxy(a, r), [ex, ey] = pxy(b, r)
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`
}
const track = computed(() => arc(START, START + SWEEP, rRing.value))
const fill = computed(() => (frac.value > 0.004 ? arc(START, deg.value, rRing.value) : ''))
const ptr = computed(() => { const [x1, y1] = pxy(deg.value, rCap.value * 0.25); const [x2, y2] = pxy(deg.value, rCap.value - 1.5); return { x1, y1, x2, y2 } })

const CAPS = {
  orange: { a: '#fb923c', b: '#c2410c', edge: '#7c2d12', ptr: '#1c1917' },
  white:  { a: '#fafafa', b: '#a3a3a3', edge: '#525252', ptr: '#171717' },
  dark:   { a: '#3f3f46', b: '#18181b', edge: '#09090b', ptr: '#fafafa' },
}
const capC = computed(() => CAPS[props.cap] ?? CAPS.dark)
const gid = `hwk-${Math.random().toString(36).slice(2, 9)}`

const clamp = v => Math.max(props.min, Math.min(props.max, Math.round(v)))
const set = v => emit('update:modelValue', clamp(v))
function down(e) {
  if (e.button !== 0) return            // right-click: the panel's menu (MIDI Learn), never a turn
  e.preventDefault()
  const y0 = e.clientY, v0 = props.modelValue
  const move = ev => set(v0 + ((y0 - ev.clientY) / 160) * (props.max - props.min) * (ev.shiftKey ? 0.2 : 1))
  const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up) }
  addEventListener('mousemove', move)
  addEventListener('mouseup', up)
}
</script>

<template>
  <svg :width="size" :height="size" class="select-none cursor-ns-resize block" @mousedown="down"
       @dblclick.stop="set(defaultVal)" @wheel.prevent="e => set(modelValue + (e.deltaY < 0 ? 1 : -1))">
    <title>{{ title }}</title>
    <defs>
      <radialGradient :id="gid" cx="38%" cy="32%" r="75%">
        <stop offset="0%" :stop-color="capC.a" />
        <stop offset="100%" :stop-color="capC.b" />
      </radialGradient>
    </defs>
    <path :d="track" fill="none" stroke="#27272a" stroke-width="2" stroke-linecap="round" />
    <path v-if="fill" :d="fill" fill="none" :stroke="ring" stroke-width="2" stroke-linecap="round" />
    <circle :cx="c" :cy="c + 1.5" :r="rCap" fill="#000" opacity="0.45" />
    <circle :cx="c" :cy="c" :r="rCap" :fill="`url(#${gid})`" :stroke="capC.edge" stroke-width="1" />
    <line :x1="ptr.x1" :y1="ptr.y1" :x2="ptr.x2" :y2="ptr.y2" :stroke="capC.ptr" stroke-width="2.2" stroke-linecap="round" />
  </svg>
</template>
