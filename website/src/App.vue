<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import {
  Zap, Cpu, Cable, Layers, Clock, ListMusic, Radio, Database, Wifi, ArrowRight, Check, Sparkles, Network,
  Disc3, Play, SlidersHorizontal, Repeat, Workflow, Infinity as InfinityIcon, Search, MonitorSmartphone,
  Menu, X, Gift, CodeXml, Heart, Grid3x3, AudioWaveform, Drum, Piano, GithubIcon, Youtube, BookOpen,
  Keyboard, History, LayoutGrid, Dices, Route, Hand, ScrollText, Mic, Monitor, FlaskConical, MessagesSquare,
} from 'lucide-vue-next'
import GuidesPanel from './components/GuidesPanel.vue'
import AbletonLivePage from './components/AbletonLivePage.vue'
import AboutPage from './components/AboutPage.vue'

const isMobileNavOpen = ref(false)
const showGuides = ref(false)
const guideId = ref(null)
// /ableton-live: the dedicated SY.CORE × Ableton Live page (Vercel serves index.html for every path).
const currentPath = window.location.pathname.replace(/\/+$/, '')
const isAbletonPage = currentPath === '/ableton-live'
// /about: the Manifesto under its headline.
const isAboutPage = currentPath === '/about'
// /guides and /guides/<id> (e.g. /guides/microfreak): the homepage with that guide open — a link to share.
const guidePathMatch = currentPath.match(/^\/guides(?:\/([\w-]+))?$/)
if (guidePathMatch) {
  guideId.value = guidePathMatch[1] || null
  showGuides.value = true
}
function openGuide(id) {
  guideId.value = id
  showGuides.value = true
  isMobileNavOpen.value = false
}
const fullscreenImage = ref(null)
function closeFullscreen() { fullscreenImage.value = null }
function onPageClick(e) {
  if (e.target.tagName === 'IMG') fullscreenImage.value = e.target.src
}
function openDocs() {
  guideId.value = null
  showGuides.value = true
  isMobileNavOpen.value = false
}

const appUrl = 'https://sycoreapp.vercel.app'
const patreonUrl = 'https://www.patreon.com/cw/moodgiver/membership'
const githubUrl = 'https://github.com/swina/sycore-refactor'
const youtubeChannelUrl = 'https://www.youtube.com/@SYCORE-app'
const youtubePlaylistId = 'PLDF__YESXZuE'
const youtubePlaylistEmbedUrl = `https://www.youtube.com/embed/videoseries?list=${youtubePlaylistId}`

// Images live in public/help/… and are referenced root-relative: prefix the configured base.
const withBase = (path) => import.meta.env.BASE_URL + path.replace(/^\//, '')

// Scroll-reveal directive: fades/slides elements in when they enter the viewport (value = delay ms).
const vReveal = {
  mounted(el, binding) {
    el.classList.add('reveal')
    if (binding.value) el.style.transitionDelay = `${binding.value}ms`
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.add('reveal-visible'); io.disconnect() }
    }, { threshold: 0.12 })
    io.observe(el)
  },
}

function launchApp() { window.location.href = appUrl }

const navLinks = [
  { label: 'Rig', href: '#rig' },
  { label: 'Arrange', href: '#arrange' },
  { label: 'GEN', href: '#gen' },
  { label: 'Stage', href: '#stage' },
  { label: 'Instruments', href: '#instruments' },
  { label: 'Ableton Live', href: '/ableton-live' },
  { label: 'Free', href: '#free' },
  { label: 'Beta', href: '#beta' },
  { label: 'About', href: '/about' },
]

const heroBadges = ['Free & Open Source', 'Runs in the browser', 'No drivers', 'Works offline', 'Stage-ready']

// slide 3 — Breaking down technical barriers
const barriers = [
  { area: 'Control', before: 'Tedious, manual MIDI configuration for every track and every device.', after: 'One gesture, many targets: a knob moves the parameters you choose, on the instruments you choose.' },
  { area: 'Arrangement', before: 'Commit to bounced audio early — and the idea stops moving.', after: 'Lanes and sections of live MIDI, with assisted generation that never overwrites what you keep.' },
  { area: 'Live execution', before: 'Rebuild the studio tracks from scratch for the live set.', after: 'The same session, in the same environment, becomes the instrument you play on stage.' },
]

// SYS.01 — Unified control
const rigPoints = [
  { icon: Route, title: 'MIDI Flow', text: 'Devices appear on connection — no drivers. Patch them on a canvas with real cables: device → app → device, channel fan-out, note ranges, saved setups.' },
  { icon: Keyboard, title: 'Keyboard Split', text: 'One keyboard, several instruments: note ranges to MIDI channels, transpose, learnable splits, the wheels to the split you choose.' },
  { icon: SlidersHorizontal, title: 'One knob, many targets', text: 'Rig Controls and P1–P8 per Sequencer lane send a single gesture to several devices, each on its own channel and CC.' },
  { icon: Hand, title: 'MIDI Learn on everything', text: 'Every knob, pad and button can be learned. Mappings live in Controller Designer presets — one source for every controller, LEDs included.' },
  { icon: Clock, title: 'One clock', text: 'Drums, chords, lanes and external gear on the same clock — SY.CORE as master, or following Ableton Live through Link.' },
  { icon: Monitor, title: 'MIDI Monitor', text: 'See every message and who took it: the fastest way to find out why a synth is silent before the doors open.' },
]

// SYS.02 — Fluid arrangement
const arrangePoints = [
  { icon: Drum, title: 'Drum Machine', text: 'Style-based patterns, Simple or Complex, fills and Auto Fill, Euclidean rhythms, a bassline on the chords, any track out to your own drum machine.' },
  { icon: Piano, title: 'Chord Prog', text: '816 Modal Chords progressions by mood and root, key and genre libraries, a tempo per slot; the style shapes length, gate, voicing.' },
  { icon: Workflow, title: 'Sequencer lanes', text: 'Main, Bass and Arp lanes that follow the chords — or their own key. Step REC from your controllers, up to 64 steps, eight parameters per lane.' },
  { icon: ListMusic, title: 'Songs & sections', text: 'Intro, Build, Outro: each section picks the slots of every lane, volumes, density. Session Browser and Arranger to see and move it all.' },
  { icon: History, title: 'Nothing is lost', text: 'Every generated take is kept in History, with its style. Load it back, export it as MIDI, or zip the whole session.' },
]

// GEN
const genPoints = [
  'One vocabulary of styles: pick Techno and drums, sequences and chords all know what Techno means.',
  'One key: the lanes generate in the key of the chords, or in their own mode.',
  'Generate song — built in, no AI needed: key, style and tempo in, a song out. An AI composer is there if you want it.',
  'Vary and Mutate move a part and keep its motif. GEN from the Launchpad lands at the next bar.',
]

// SYS.03 — Creative continuity: Studio with the Launchpad's pages, cross-faded
// (scripts/guide-shots/_website-stage.mjs makes the pictures)
const lpPages = [
  { key: 'rig', label: 'Rig', text: 'the slots of every lane', color: 'text-amber-400 border-amber-400/60' },
  { key: 'studio', label: 'Studio', text: 'styles, octaves, steps, time', color: 'text-synth-neon border-synth-neon/60' },
  { key: 'step', label: 'Step', text: 'Step REC from the pads', color: 'text-red-400 border-red-400/60' },
  { key: 'looper', label: 'Looper', text: 'the MIDI Looper', color: 'text-synth-neon border-synth-neon/60' },
]
const lpPage = ref(0)
let lpTimer = null
const lpAuto = () => { clearInterval(lpTimer); lpTimer = setInterval(() => { lpPage.value = (lpPage.value + 1) % lpPages.length }, 3000) }
function pickLpPage(i) { lpPage.value = i; lpAuto() }
onMounted(() => { if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) lpAuto() })
onBeforeUnmount(() => clearInterval(lpTimer))
const stagePoints = [
  { title: 'Studio → Performance', text: 'Shape the parts in Studio; Performance plays the song: sections, fades, End → Next song. No export, no rebuild.' },
  { title: 'Launchpad pages', text: 'Rig, Studio, Step and Looper pages: slots, styles, step recording and the MIDI Looper under your fingers; Song puts the song\'s sections on the bottom row. LEDs in sync.' },
  { title: 'Hands on the mix', text: 'Mute / Solo per lane (held notes end and come back), Fade In / Out in bars, Drum density, Fill, Repeat, Key changes — all learnable.' },
  { title: 'Panic-proof', text: 'One Panic stops everything that sounds; Play goes on with the song. The engines run with their panels closed.' },
]

// Instrument by instrument (Manifesto: extend the voice, don't replace it)
const instruments = [
  {
    icon: Sparkles, name: 'Arturia MicroFreak', tag: 'Editor', img: '/help/home/microfreak-editor.webp',
    video: '/help/home/microfreak-teaser.mp4', poster: '/help/home/microfreak-teaser-poster.webp',
    text: 'The editor MIDI Control Center never gave you on stage: the front panel on screen, presets read and written over SysEx, Mod Matrix with its Assign destinations, LEDs, Arp / Seq settings. Generate a sound — Matrix included — by character, hear every change at once with Auto, keep it in a free slot. Octave shift for the notes SY.CORE sends.',
    guide: 'microfreak',
  },
  {
    icon: Radio, name: 'Roland S-1', tag: 'Sound Engine', img: '/help/guides/sycore-sound-engine-01.png',
    text: 'Where SY.CORE started. A generative engine that knows what makes an S-1 pad a pad and a bass a bass, bi-directional sync with the panel, two extra LFOs, velocity mapping, and a visualizer for every parameter.',
    guide: 'sound-engine',
  },
  {
    icon: Network, name: 'Multi Sound', tag: 'Program Change', img: '/help/guides/sycore-multi-sound-program-change.png',
    text: 'Every device\'s presets by name, not by number: MicroFreak banks scanned from the synth, SEQTRAK per part, Emulator X3 libraries. Bundle them into Performance Sets and recall a whole rig in one click.',
    guide: 'program-change',
  },
  {
    icon: Cpu, name: 'Softsynths', tag: 'Virtual Devices', img: null,
    text: 'Dexed, Vital, Surge XT and any standalone app join the same routing, the same clock and the same controllers as the hardware — through a virtual MIDI port.',
    guide: null,
  },
]

// The workspaces (docs/guides/SYCORE_WORKSPACES.md)
const workspaces = [
  { key: 'Alt+1', icon: Route, title: 'MIDI Flow', text: 'Devices, cables, splits, controllers.' },
  { key: 'Alt+2', icon: Grid3x3, title: 'Studio', text: 'Shape the parts: slots, lanes, captures, the Piano Roll.' },
  { key: 'Alt+3', icon: Layers, title: 'Arranger', text: 'The song\'s sections and what each one plays.' },
  { key: 'Alt+4', icon: Play, title: 'Performance', text: 'The song on stage, from the Launchpad and the Rig.' },
  { key: 'Alt+5', icon: AudioWaveform, title: 'Sound Design', text: 'S-1 Sound Engine, MicroFreak Editor, Multi Sound.' },
  { key: 'Alt+6', icon: LayoutGrid, title: 'Desktop', text: 'Your own layouts, saved and loaded back.' },
]

// And also — audio and the other tools
const alsoTools = [
  { icon: Disc3, title: 'Backing Track Player', text: 'Playlist, crossfades, gapless pre-loading, MIDI transport.' },
  { icon: Repeat, title: 'Samples Machine', text: '24 synced loop pads with a mixer and Performance Sets.' },
  { icon: InfinityIcon, title: 'Audio Looper', text: '8 tracks, BPM-aligned, hands-free recording.' },
  { icon: Mic, title: 'Audio Capture', text: 'Record, trim, loop and normalize anything you play.' },
  { icon: Search, title: 'Freesound Browser', text: '600,000+ free sounds into your playlist or pads.' },
  { icon: SlidersHorizontal, title: 'Audio Mixer', text: 'Channels named after MIDI Flow, learnable faders.' },
  { icon: Cable, title: 'MIDI Capture', text: 'Record MIDI into a piano roll, edit, export .mid.' },
  { icon: Monitor, title: 'DECK', text: 'A console view of the whole rig and its routing.' },
  { icon: ListMusic, title: 'Live Set', text: 'Pads for Performance Sets, tracks and loops.' },
  { icon: Clock, title: 'Live Timeline', text: 'Markers that fire changes at exact positions.' },
  { icon: Cpu, title: 'Sampler', text: '8 pads, pitch, envelopes, granular voices.' },
]

const roomPoints = [
  { icon: Wifi, title: 'Works fully offline', text: 'Install it as an app (PWA): it launches with no internet. A venue\'s Wi-Fi is never part of the show.' },
  { icon: Cable, title: 'No drivers', text: 'Web MIDI talks straight to Windows MIDI Services and CoreMIDI. Plug in, it\'s there.' },
  { icon: Database, title: 'Your data, on your device', text: 'Patterns, presets, routing and mappings are stored locally and back up to a single file.' },
  { icon: MonitorSmartphone, title: 'Zero install', text: 'A URL on Windows, macOS, Linux. Open a laptop cold at 6pm and play.' },
]

// Beta testers: the GitHub Discussions #2 (SY.CORE) and #3 (MicroFreak Editor)
const betaPrograms = [
  {
    icon: FlaskConical, tag: 'SY.CORE', title: 'SY.CORE Beta Testers', url: 'https://github.com/swina/sycore-refactor/discussions/2',
    why: 'SY.CORE drives gear it can\'t simulate. Timing over an hour, ten devices on one clock, a Launchpad in the middle of a song: a five-minute try never gets there, and no single rig covers them all.',
    asks: [
      'Timing and sync: SY.CORE as clock, or following Live or an external clock',
      'MIDI Flow on bigger rigs: many devices, multi-channel instruments, splits',
      'Performance with a controller: the Rig on a Launchpad, songs, the MIDI Looper',
      'Your synths: Program Change banks, CC maps',
    ],
    get: 'Early access, a direct line to fix your rig first, a say in what comes next, credit as a tester.',
  },
  {
    icon: Sparkles, tag: 'Arturia MicroFreak', title: 'MicroFreak Editor', url: 'https://github.com/swina/sycore-refactor/discussions/3',
    why: 'The editor talks to the MicroFreak over SysEx, a protocol Arturia doesn\'t publish: it was decoded from captures. Only real units, on different firmware, can confirm that every value lands where it should.',
    asks: [
      'Write accuracy: Wave, Timbre, Shape, Cycling Env Rise and Fall',
      'Assign destinations marked ? in the editor',
      'Cycling Env modes, Amp Mod, Arp and Seq together',
      'Workflow ideas: Panel, Bank and Sound Design modes, live use',
    ],
    get: 'Tell us your firmware version: every report on a real unit makes the editor safer for the next owner.',
  },
]

const freeCards = [
  { icon: Gift, title: 'Completely free', text: 'No license, no subscription, no pro tier. Every tool is yours from the first launch.' },
  { icon: CodeXml, title: 'Open source', text: 'MIT-licensed. Read how a bass becomes a bass, fork it, add the synth you own.' },
  { icon: Heart, title: 'Donationware', text: 'Donations are a thank-you, not a toll gate. The generated presets are free too — keep them free.' },
]
</script>

<template>
  <template v-if="isAbletonPage">
    <AbletonLivePage :app-url="appUrl" @open-guide="openGuide('ableton-guide')" />
    <GuidesPanel v-if="showGuides" :initial-id="guideId" @close="showGuides = false" />
  </template>
  <template v-else-if="isAboutPage">
    <AboutPage :app-url="appUrl" :patreon-url="patreonUrl" :github-url="githubUrl" @open-guide="openDocs" />
    <GuidesPanel v-if="showGuides" :initial-id="guideId" @close="showGuides = false" />
  </template>
  <div v-else class="h-screen overflow-y-auto overflow-x-hidden bg-neutral-950 text-white font-sans scroll-smooth" @click="onPageClick">

    <!-- ============ NAV ============ -->
    <header class="sticky top-0 z-50 border-b border-neutral-800/80 bg-neutral-950/80 backdrop-blur-md">
      <nav class="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
        <a href="#top" class="font-mono text-xl font-black uppercase tracking-tight">
          <span class="text-white">SY.</span><span class="text-synth-neon">CORE</span>
        </a>
        <div class="hidden items-center gap-5 lg:flex">
          <a v-for="link in navLinks" :key="link.href" :href="link.href"
            class="font-mono text-[11px] uppercase tracking-widest text-neutral-400 transition-colors hover:text-synth-neon">{{ link.label }}</a>
          <button @click="openDocs" class="font-mono text-[11px] uppercase tracking-widest text-neutral-400 transition-colors hover:text-synth-neon">Guides</button>
        </div>
        <div class="flex items-center gap-2 sm:gap-3">
          <button @click="launchApp"
            class="flex shrink-0 items-center gap-1.5 rounded-lg bg-synth-neon px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-white active:scale-95 sm:px-4">
            <Play class="h-3 w-3 fill-current" /> Launch App
          </button>
          <button class="-mr-2 p-2 text-neutral-400 lg:hidden" aria-label="Toggle navigation menu" @click="isMobileNavOpen = !isMobileNavOpen">
            <Menu v-if="!isMobileNavOpen" class="h-5 w-5" /><X v-else class="h-5 w-5" />
          </button>
        </div>
      </nav>
      <div v-if="isMobileNavOpen" class="border-t border-neutral-800 bg-neutral-950 px-5 py-3 lg:hidden">
        <a v-for="link in navLinks" :key="link.href" :href="link.href" @click="isMobileNavOpen = false"
          class="block py-2.5 font-mono text-xs uppercase tracking-widest text-neutral-400 hover:text-synth-neon">{{ link.label }}</a>
        <button @click="openDocs" class="block w-full py-2.5 text-left font-mono text-xs uppercase tracking-widest text-neutral-400 hover:text-synth-neon">Guides</button>
      </div>
    </header>

    <!-- ============ 1. HERO — the conductor ============ -->
    <section id="top" class="relative overflow-hidden">
      <div class="mx-auto max-w-6xl px-5 pb-16 pt-16 text-center md:pt-24">
        <p class="hero-fade hero-fade-1 mb-4 font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">The SY.CORE Ecosystem</p>
        <h1 class="hero-fade hero-fade-2 mx-auto max-w-3xl text-4xl font-extrabold leading-tight md:text-6xl">
          The intelligent conductor<br><span class="text-synth-neon text-glow-neon">for your studio and stage.</span>
        </h1>
        <p class="hero-fade hero-fade-3 mx-auto mt-6 max-w-2xl text-base text-neutral-400 md:text-lg">
          SY.CORE doesn't make the sound. It drives the gear you already love — synths, drum machines,
          softsynths — on one clock, from one set of hands, from the first idea to the last song of the night.
        </p>
        <div class="hero-fade hero-fade-4 mt-8 flex flex-wrap items-center justify-center gap-3">
          <button @click="launchApp"
            class="cta-pulse flex items-center gap-2 rounded-lg bg-synth-neon px-6 py-3 font-mono text-xs font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-white active:scale-95">
            <Zap class="h-4 w-4" /> Start playing
          </button>
          <a href="#problem"
            class="flex items-center gap-2 rounded-lg border border-neutral-700 px-6 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em] text-neutral-300 transition-colors hover:border-synth-cyan/50 hover:bg-synth-cyan/30 hover:text-synth-cyan active:scale-95">
            How it works <ArrowRight class="h-4 w-4" />
          </a>
        </div>
        <div class="hero-fade hero-fade-5 mt-8 flex flex-wrap justify-center gap-2">
          <span v-for="badge in heroBadges" :key="badge"
            class="flex items-center gap-1.5 rounded-md border border-synth-cyan/30 bg-synth-cyan/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-synth-neon">
            <Check class="h-3 w-3" /> {{ badge }}
          </span>
        </div>
        <figure class="hero-fade hero-fade-6 mt-12">
          <img :src="withBase('/help/guides/workspaces/workspaces-home.webp')" alt="SY.CORE Home: the six workspaces"
            class="img-float mx-auto w-full max-w-4xl rounded-xl border border-neutral-800 shadow-[0_0_60px_rgba(0,163,112,0.15)]" loading="eager" />
          <figcaption class="mt-3 font-mono text-[10px] uppercase tracking-widest text-neutral-600">Concept illustration — SY.CORE is software: it runs in your browser</figcaption>
        </figure>
      </div>
    </section>

    <!-- ============ 2. THE PROBLEM — traditional vs SY.CORE ============ -->
    <section id="problem" class="border-y border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <div v-reveal class="text-center">
          <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">Enhance, don't replace</p>
          <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Your rig is great. Getting it to play together isn't.</h2>
          <p class="mx-auto mt-4 max-w-2xl text-neutral-400">
            Every instrument has its own menus, its own memory, its own clock. SY.CORE sits in the middle and turns
            them into one instrument — without asking you to give any of them up.
          </p>
        </div>
        <div class="mt-12 overflow-hidden rounded-xl border border-neutral-800">
          <div class="hidden grid-cols-[160px_1fr_1fr] bg-neutral-900 font-mono text-[10px] uppercase tracking-widest md:grid">
            <div class="p-4"></div>
            <div class="p-4 text-neutral-500">Traditional setup</div>
            <div class="p-4 text-synth-neon">With SY.CORE</div>
          </div>
          <div v-for="(b, i) in barriers" :key="b.area" v-reveal="i * 100"
            class="grid border-t border-neutral-800 md:grid-cols-[160px_1fr_1fr]">
            <div class="p-4 font-mono text-sm font-black uppercase tracking-widest">{{ b.area }}</div>
            <div class="p-4 text-sm text-neutral-500"><span class="mr-2 font-mono text-[10px] uppercase text-neutral-600 md:hidden">Before</span>{{ b.before }}</div>
            <div class="p-4 text-sm text-neutral-200"><span class="mr-2 font-mono text-[10px] uppercase text-synth-neon md:hidden">SY.CORE</span>{{ b.after }}</div>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 3. SYS.01 — UNIFIED CONTROL ============ -->
    <section id="rig" class="mx-auto max-w-6xl px-5 py-20 scroll-mt-16">
      <p v-reveal class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">[SYS.01] Unified control</p>
      <h2 class="mt-3 max-w-3xl text-3xl font-extrabold md:text-4xl">Your rig, unified. <span class="text-synth-neon">From gesture to modulation.</span></h2>
      <p class="mt-4 max-w-2xl text-neutral-400">
        Hardware and software, old and new, all reachable from the same hands. Turn one knob and the cutoff of a
        MicroFreak, the reverb of an Emulator X3 multi and the filter of a softsynth move together — no MIDI spreadsheet.
      </p>
      <div class="mt-10 grid items-start gap-8 lg:grid-cols-2">
        <img v-reveal :src="withBase('/help/concept/unify.webp')" alt="Synths, drum machines, plugins and effects around SY.CORE" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
        <div class="grid gap-4 sm:grid-cols-2">
          <div v-for="(p, i) in rigPoints" :key="p.title" v-reveal="(i % 2) * 80"
            class="card-lift rounded-xl border border-neutral-800 bg-neutral-900/40 p-5 transition-colors hover:border-synth-cyan/40">
            <component :is="p.icon" class="h-5 w-5 text-synth-neon" />
            <h3 class="mt-2 font-mono text-xs font-black uppercase tracking-widest text-synth-cyan">{{ p.title }}</h3>
            <p class="mt-2 text-[13px] text-neutral-400">{{ p.text }}</p>
          </div>
        </div>
      </div>
      <div class="mt-8 grid gap-6 md:grid-cols-2">
        <img v-reveal :src="withBase('/help/guides/sycore-midi-flow.png')" alt="MIDI Flow canvas" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
        <img v-reveal="120" :src="withBase('/help/concept/control.webp')" alt="Knobs mapped to several targets" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
      </div>
      <div class="mt-6 flex flex-wrap gap-4 font-mono text-[11px] uppercase tracking-widest">
        <button @click="openGuide('midi-flow')" class="text-synth-cyan hover:text-white">MIDI Flow guide →</button>
        <button @click="openGuide('controller-designer')" class="text-synth-cyan hover:text-white">Controller Designer guide →</button>
        <button @click="openGuide('keyboard-split')" class="text-synth-cyan hover:text-white">Keyboard Split guide →</button>
      </div>
    </section>

    <!-- ============ 4. SYS.02 — FLUID ARRANGEMENT ============ -->
    <section id="arrange" class="border-y border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <p v-reveal class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">[SYS.02] Fluid arrangement</p>
        <h2 class="mt-3 max-w-3xl text-3xl font-extrabold md:text-4xl">Escape the loop. <span class="text-synth-neon">Arrange without committing.</span></h2>
        <p class="mt-4 max-w-2xl text-neutral-400">
          Drums, chords, sequences, bass and arpeggios are lanes of live MIDI driving your instruments. Put them in
          sections — Intro, Build, Outro — and keep everything editable. Nothing is bounced, nothing is frozen.
        </p>
        <div class="mt-10 grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
          <img v-reveal :src="withBase('/help/concept/arrange.webp')" alt="Lanes and sections on a pad grid" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
          <div class="flex flex-col gap-4">
            <div v-for="(p, i) in arrangePoints" :key="p.title" v-reveal="i * 70" class="flex items-start gap-3">
              <component :is="p.icon" class="mt-0.5 h-5 w-5 flex-none text-synth-neon" />
              <div>
                <h3 class="font-mono text-xs font-black uppercase tracking-widest">{{ p.title }}</h3>
                <p class="mt-1 text-[13px] text-neutral-400">{{ p.text }}</p>
              </div>
            </div>
          </div>
        </div>
        <div class="mt-8 grid gap-6 md:grid-cols-3">
          <img v-reveal :src="withBase('/help/guides/sycore-drum-machine.png')" alt="Drum Machine" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
          <img v-reveal="100" :src="withBase('/help/guides/sycore-chord-progression.png')" alt="Chord Prog" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
          <img v-reveal="200" :src="withBase('/help/guides/SY.CORE-Sequencer.png')" alt="Sequencer" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
        </div>
      </div>
    </section>

    <!-- ============ 5. GEN ============ -->
    <section id="gen" class="mx-auto max-w-6xl px-5 py-20 scroll-mt-16">
      <div class="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <p v-reveal class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">GEN — assisted generation</p>
          <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Spark new ideas. <span class="text-synth-neon">Keep the ones you love.</span></h2>
          <p class="mt-4 text-neutral-400">
            Press GEN and get a musical variation of what's playing — rhythm, harmony, melody — from the
            instruments you already have. It proposes; you decide. Nothing you keep is ever overwritten.
          </p>
          <ul class="mt-6 space-y-3">
            <li v-for="(g, i) in genPoints" :key="g" v-reveal="i * 80" class="flex items-start gap-3 text-sm text-neutral-300">
              <Dices class="mt-0.5 h-4 w-4 flex-none text-synth-neon" />{{ g }}
            </li>
          </ul>
          <button @click="openGuide('generative')" class="mt-6 font-mono text-[11px] uppercase tracking-widest text-synth-cyan hover:text-white">Generative engines guide →</button>
        </div>
        <img v-reveal="150" :src="withBase('/help/concept/gen.webp')" alt="The GEN button" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
      </div>
    </section>

    <!-- ============ 6. SYS.03 — CREATIVE CONTINUITY ============ -->
    <section id="stage" class="border-y border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <p v-reveal class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">[SYS.03] Creative continuity</p>
        <h2 class="mt-3 max-w-3xl text-3xl font-extrabold md:text-4xl">The studio becomes <span class="text-synth-neon">the stage instrument.</span></h2>
        <p class="mt-4 max-w-2xl text-neutral-400">
          Compose and perform in the same environment. The session you built in the studio is the one you play
          live — zero track rebuilding.
        </p>
        <div v-reveal class="mx-auto mt-10 max-w-5xl">
          <div class="relative overflow-hidden rounded-xl border border-neutral-800 shadow-[0_0_60px_rgba(0,163,112,0.12)]">
            <img v-for="(p, i) in lpPages" :key="p.key" :src="withBase(`/help/home/stage-${p.key}.webp`)"
              :alt="`Studio, the Launchpad on its ${p.label} page`" loading="lazy"
              class="img-zoom block w-full transition-opacity duration-700"
              :class="[i === 0 ? 'relative' : 'absolute inset-0', i === lpPage ? 'opacity-100 z-10' : 'opacity-0 z-0']" />
          </div>
          <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span class="font-mono text-[10px] uppercase tracking-widest text-neutral-500">Launchpad page</span>
            <button v-for="(p, i) in lpPages" :key="p.key" @click.stop="pickLpPage(i)"
              class="rounded-md border px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest transition-colors"
              :class="i === lpPage ? p.color + ' bg-neutral-900' : 'border-neutral-800 text-neutral-500 hover:text-neutral-300'">
              {{ p.label }}
            </button>
          </div>
          <p class="mt-2 text-center text-[13px] text-neutral-500">{{ lpPages[lpPage].label }} — {{ lpPages[lpPage].text }}</p>
        </div>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="(p, i) in stagePoints" :key="p.title" v-reveal="i * 80"
            class="card-lift rounded-xl border border-neutral-800 bg-neutral-950/60 p-5 transition-colors hover:border-synth-neon/40">
            <h3 class="font-mono text-xs font-black uppercase tracking-widest text-synth-neon">{{ p.title }}</h3>
            <p class="mt-2 text-[13px] text-neutral-400">{{ p.text }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- recap: the three pillars -->
    <section class="mx-auto max-w-6xl px-5 py-16">
      <img v-reveal :src="withBase('/help/concept/pillars.webp')" alt="Unified control, fluid arrangement, creative continuity" class="mx-auto w-full max-w-4xl rounded-xl border border-neutral-800" loading="lazy" />
      <p v-reveal class="mt-6 text-center font-mono text-sm font-bold uppercase tracking-widest text-synth-neon">Pure composition. Zero barriers. Focus on the music.</p>
    </section>

    <!-- ============ 7. INSTRUMENT BY INSTRUMENT ============ -->
    <section id="instruments" class="border-y border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <p v-reveal class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">Instrument by instrument</p>
        <h2 class="mt-3 max-w-3xl text-3xl font-extrabold md:text-4xl">Every instrument gets <span class="text-synth-neon">the piece it was missing.</span></h2>
        <p class="mt-4 max-w-2xl text-neutral-400">
          Software should extend an instrument's voice, not paper over it. For each synth SY.CORE builds exactly
          what its own workflow lacks — deep preset access, a real editor, a program-change catalogue, a shared clock.
        </p>
        <div class="mt-12 flex flex-col gap-14">
          <div v-for="(ins, i) in instruments" :key="ins.name" v-reveal
            class="grid items-center gap-8" :class="ins.img ? 'md:grid-cols-2' : ''">
            <div :class="ins.img && i % 2 ? 'md:order-2' : ''">
              <div class="flex items-center gap-3">
                <component :is="ins.icon" class="h-6 w-6 text-synth-neon" />
                <h3 class="font-mono text-lg font-black uppercase tracking-[0.2em]">{{ ins.name }}</h3>
                <span class="rounded border border-synth-cyan/30 bg-synth-cyan/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-synth-cyan">{{ ins.tag }}</span>
              </div>
              <p class="mt-4 text-sm text-neutral-400">{{ ins.text }}</p>
              <button v-if="ins.guide" @click="openGuide(ins.guide)" class="mt-4 font-mono text-[11px] uppercase tracking-widest text-synth-cyan hover:text-white">Read the guide →</button>
            </div>
            <div v-if="ins.img" class="space-y-4">
              <video v-if="ins.video" :src="withBase(ins.video)" :poster="withBase(ins.poster)" autoplay muted loop playsinline preload="metadata"
                :aria-label="`${ins.name}: 45-second teaser`" class="w-full rounded-xl border border-neutral-800 bg-black" @click.stop />
              <img :src="withBase(ins.img)" :alt="ins.name" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 8. WORKSPACES ============ -->
    <section id="workspaces" class="mx-auto max-w-6xl px-5 py-20 scroll-mt-16">
      <div v-reveal class="text-center">
        <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">One rig, six rooms</p>
        <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">A workspace for each moment.</h2>
        <p class="mx-auto mt-4 max-w-2xl text-neutral-400">
          Wiring, shaping, arranging, playing, sound design — each has its own screen, and they all share the same
          session. Switch with one key.
        </p>
      </div>
      <div class="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="(w, i) in workspaces" :key="w.title" v-reveal="(i % 3) * 80"
          class="card-lift flex items-start gap-4 rounded-xl border border-neutral-800 bg-neutral-900/40 p-5 transition-colors hover:border-synth-neon/40">
          <component :is="w.icon" class="mt-0.5 h-6 w-6 flex-none text-synth-neon" />
          <div>
            <div class="flex items-center gap-2">
              <h3 class="font-mono text-sm font-black uppercase tracking-widest">{{ w.title }}</h3>
              <span class="font-mono text-[9px] text-neutral-600">{{ w.key }}</span>
            </div>
            <p class="mt-1 text-[13px] text-neutral-400">{{ w.text }}</p>
          </div>
        </div>
      </div>
      <div class="mt-6 text-center">
        <button @click="openGuide('workspaces')" class="font-mono text-[11px] uppercase tracking-widest text-synth-cyan hover:text-white">Workspaces guide →</button>
      </div>
    </section>

    <!-- ============ 9. WORKS WITH YOUR DAW ============ -->
    <section id="ableton-live" class="border-y border-neutral-800/60 bg-grid-neon scroll-mt-16">
      <div class="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 lg:grid-cols-2">
        <div v-reveal>
          <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">Works with your DAW</p>
          <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Not a DAW. <span class="text-synth-neon">The moment before it.</span></h2>
          <p class="mt-4 text-neutral-400">
            Your DAW still gets the record you finish and mix. SY.CORE gets the part where you're just playing.
            With Ableton Live they share the tempo through Link, and the Rig Controller devices put SY.CORE's lanes,
            slots and controls inside Live.
          </p>
          <a href="/ableton-live"
            class="mt-6 inline-flex items-center gap-2 rounded-lg border border-synth-cyan/50 px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-synth-cyan transition-colors hover:bg-synth-cyan/20">
            SY.CORE for Ableton Live <ArrowRight class="h-4 w-4" />
          </a>
        </div>
        <img v-reveal="150" :src="withBase('/help/guides/sycore-ableton-devices.png')" alt="SY.CORE devices in Ableton Live" class="img-zoom w-full rounded-xl border border-neutral-800" loading="lazy" />
      </div>
    </section>

    <!-- ============ 10. AND ALSO ============ -->
    <section id="also" class="mx-auto max-w-6xl px-5 py-20 scroll-mt-16">
      <div v-reveal class="text-center">
        <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">And also</p>
        <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Audio and the rest of the stage.</h2>
        <p class="mx-auto mt-4 max-w-2xl text-neutral-400">Backing tracks, loops, recording and a few more tools — there when a set needs them.</p>
      </div>
      <div class="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="(t, i) in alsoTools" :key="t.title" v-reveal="(i % 4) * 60"
          class="flex items-start gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 p-4">
          <component :is="t.icon" class="mt-0.5 h-4 w-4 flex-none text-synth-cyan" />
          <div>
            <h3 class="font-mono text-[11px] font-black uppercase tracking-widest">{{ t.title }}</h3>
            <p class="mt-1 text-[12px] text-neutral-500">{{ t.text }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 11. BUILT TO SURVIVE A ROOM ============ -->
    <section id="technology" class="border-y border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <p v-reveal class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">Local-first</p>
        <h2 class="mt-3 max-w-2xl text-3xl font-extrabold md:text-4xl">Built to survive <span class="text-synth-neon">a room.</span></h2>
        <p class="mt-4 max-w-2xl text-neutral-400">
          A studio crash costs minutes. A stage crash costs the set. SY.CORE has to be the most reliable piece of gear
          in the rig — at a venue or at 2am at home, when the take you lose won't come back.
        </p>
        <div class="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="(r, i) in roomPoints" :key="r.title" v-reveal="i * 80" class="card-lift rounded-xl border border-neutral-800 bg-neutral-950/70 p-6">
            <component :is="r.icon" class="h-6 w-6 text-synth-cyan" />
            <h3 class="mt-3 font-mono text-sm font-black uppercase tracking-widest">{{ r.title }}</h3>
            <p class="mt-3 text-[13px] text-neutral-400">{{ r.text }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 12. FREE & OPEN ============ -->
    <section id="free" class="mx-auto max-w-6xl px-5 py-20 scroll-mt-16">
      <div v-reveal class="text-center">
        <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">No catch</p>
        <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Free. <span class="text-synth-neon">Open Source.</span> Donationware.</h2>
        <p class="mx-auto mt-4 max-w-2xl text-neutral-400">
          Tools that feel like instruments, not software — and an instrument you can't look inside is a black box.
        </p>
      </div>
      <div class="mt-12 grid gap-6 md:grid-cols-3">
        <div v-for="(card, i) in freeCards" :key="card.title" v-reveal="i * 120"
          class="card-lift rounded-xl border border-neutral-800 bg-neutral-900/40 p-8 text-center transition-colors hover:border-synth-neon/40">
          <component :is="card.icon" :class="['mx-auto h-8 w-8 text-synth-neon', card.icon === Heart ? 'heart-beat' : '']" />
          <h3 class="mt-4 font-mono text-sm font-black uppercase tracking-widest">{{ card.title }}</h3>
          <p class="mt-3 text-sm text-neutral-400">{{ card.text }}</p>
        </div>
      </div>
      <div class="mt-8 text-center">
        <button @click="openGuide('manifesto')" class="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-synth-cyan hover:text-white">
          <ScrollText class="h-4 w-4" /> Read the Manifesto — why SY.CORE exists
        </button>
      </div>
    </section>

    <!-- ============ 12b. BETA TESTERS ============ -->
    <section id="beta" class="border-y border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <div v-reveal class="text-center">
          <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">Beta testers wanted</p>
          <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Built around real gear. <span class="text-synth-neon">Tested on yours.</span></h2>
          <p class="mx-auto mt-4 max-w-2xl text-neutral-400">
            SY.CORE makes no sound of its own: it lives or dies by the instruments it drives. Every rig is different,
            and the bugs that matter only show up on a real one. That's why we need you.
          </p>
        </div>
        <div class="mt-12 grid gap-6 md:grid-cols-2">
          <div v-for="(b, i) in betaPrograms" :key="b.title" v-reveal="i * 120"
            class="card-lift flex flex-col rounded-xl border border-neutral-800 bg-neutral-950/60 p-8 transition-colors hover:border-synth-neon/40">
            <div class="flex items-center gap-3">
              <component :is="b.icon" class="h-6 w-6 text-synth-neon" />
              <span class="font-mono text-[10px] uppercase tracking-widest text-neutral-500">{{ b.tag }}</span>
            </div>
            <h3 class="mt-3 text-xl font-extrabold">{{ b.title }}</h3>
            <p class="mt-3 text-sm text-neutral-400">{{ b.why }}</p>
            <p class="mt-5 font-mono text-[10px] uppercase tracking-widest text-synth-cyan">What to test</p>
            <ul class="mt-2 space-y-1.5 text-sm text-neutral-300">
              <li v-for="a in b.asks" :key="a" class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-synth-neon" /> {{ a }}</li>
            </ul>
            <p class="mt-5 flex-1 text-[13px] text-neutral-500">{{ b.get }}</p>
            <a :href="b.url" target="_blank" rel="noopener"
              class="mt-6 inline-flex items-center justify-center gap-2 self-start rounded-lg border border-neutral-700 px-5 py-2.5 font-mono text-[11px] font-black uppercase tracking-[0.2em] text-neutral-200 transition-colors hover:border-synth-neon hover:text-synth-neon">
              <MessagesSquare class="h-4 w-4" /> Join the discussion
            </a>
          </div>
        </div>
        <p v-reveal class="mt-8 text-center text-[13px] text-neutral-500">
          Something broke? The app's <span class="text-neutral-300">MIDI Diagnostics</span> panel exports a report of your ports and messages: attach it to your post.
        </p>
      </div>
    </section>

    <!-- ============ 13. VIDEO · GUIDES ============ -->
    <section id="video" class="border-t border-neutral-800/60 bg-neutral-900/30 scroll-mt-16">
      <div class="mx-auto max-w-6xl px-5 py-20">
        <div v-reveal class="text-center">
          <p class="font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">See it · Read it</p>
          <h2 class="mt-3 text-3xl font-extrabold md:text-4xl">Watch it before you play it.</h2>
        </div>
        <div v-reveal="150" class="mt-10 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900/40">
          <div class="aspect-video w-full">
            <iframe class="h-full w-full" :src="youtubePlaylistEmbedUrl" title="SY.CORE video playlist" frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>
          </div>
        </div>
        <div v-reveal="250" class="mt-8 flex flex-wrap justify-center gap-3">
          <button @click="openDocs"
            class="inline-flex items-center gap-2 rounded-lg bg-synth-neon px-6 py-3 font-mono text-xs font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-white active:scale-95">
            <BookOpen class="h-4 w-4" /> Open the guides
          </button>
          <a :href="youtubeChannelUrl" target="_blank" rel="noopener"
            class="inline-flex items-center gap-2 rounded-lg border border-neutral-700 px-6 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em] text-neutral-300 transition-colors hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-400 active:scale-95">
            <Youtube class="h-4 w-4" /> YouTube channel
          </a>
        </div>
      </div>
    </section>

    <!-- ============ FINAL CTA ============ -->
    <section class="border-t border-neutral-800/60 bg-grid-neon">
      <div class="mx-auto max-w-6xl px-5 py-24 text-center">
        <h2 v-reveal class="mx-auto max-w-2xl text-3xl font-extrabold md:text-5xl">
          Plug in what you own.<br>
          <span class="glow-flicker text-synth-neon text-glow-neon">Play it as one instrument.</span>
        </h2>
        <button v-reveal="150" @click="launchApp"
          class="cta-pulse mt-10 inline-flex items-center gap-2 rounded-lg bg-synth-neon px-8 py-4 font-mono text-sm font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-white active:scale-95">
          <Play class="h-4 w-4 fill-current" /> Launch SY.CORE
        </button>
      </div>
    </section>

    <!-- ============ FOOTER ============ -->
    <footer class="border-t border-neutral-800/80 bg-neutral-950">
      <div class="mx-auto max-w-6xl px-5 py-12">
        <div class="flex flex-col items-start justify-between gap-8 md:flex-row">
          <div class="max-w-md">
            <span class="font-mono text-lg font-black uppercase">
              <span class="text-white">SY.</span><span class="text-synth-neon">CORE</span>
              <span class="ml-2 text-[10px] font-bold tracking-widest text-neutral-600">LAB</span>
            </span>
            <p class="mt-3 text-[13px] text-neutral-500">
              Music technology at the meeting point of hardware instruments, adaptive algorithms and human hands.
              Our mission: build tools that feel like instruments, not software.
            </p>
            <p class="mt-3 font-mono text-[10px] uppercase tracking-widest text-synth-neon">Completely free · Open source · Donationware</p>
            <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              <a :href="patreonUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-neutral-500 transition-colors hover:text-pink-400"><Heart class="h-3 w-3" /> Support on Patreon</a>
              <a :href="githubUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-neutral-500 transition-colors hover:text-synth-neon"><GithubIcon class="h-3 w-3" /> Source on GitHub</a>
              <a :href="youtubeChannelUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-neutral-500 transition-colors hover:text-red-400"><Youtube class="h-3 w-3" /> YouTube</a>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-x-12 gap-y-2">
            <a v-for="link in navLinks" :key="link.href" :href="link.href" class="font-mono text-[11px] uppercase tracking-widest text-neutral-500 hover:text-synth-neon">{{ link.label }}</a>
            <button @click="openDocs" class="text-left font-mono text-[11px] uppercase tracking-widest text-neutral-500 hover:text-synth-neon">Guides</button>
            <a href="/about" class="text-left font-mono text-[11px] uppercase tracking-widest text-neutral-500 hover:text-synth-neon">Manifesto</a>
            <button @click="launchApp" class="text-left font-mono text-[11px] uppercase tracking-widest text-synth-neon hover:text-white">Launch App</button>
          </div>
        </div>
        <div class="mt-10 border-t border-neutral-900 pt-6 text-center font-mono text-[10px] uppercase tracking-widest text-neutral-600">
          © SY.CORE Lab
        </div>
      </div>
    </footer>

    <!-- Fullscreen Image Modal -->
    <Teleport to="body">
      <div v-if="fullscreenImage" class="fixed inset-0 z-[700] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" @click="closeFullscreen">
        <img :src="fullscreenImage" class="max-h-full max-w-full rounded-xl border border-neutral-700 shadow-2xl" @click.stop />
      </div>
    </Teleport>

    <!-- Documentation Guides -->
    <GuidesPanel v-if="showGuides" :initial-id="guideId" @close="showGuides = false" />
  </div>
</template>

<style scoped>
/* ---- Scroll reveal (driven by the v-reveal directive) ---- */
.reveal {
  opacity: 0;
  transform: translateY(24px);
  transition: opacity 0.7s ease, transform 0.7s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: opacity, transform;
}
.reveal-visible {
  opacity: 1;
  transform: translateY(0);
}

/* ---- Hero entrance ---- */
@keyframes hero-fade-up {
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
}
.hero-fade { animation: hero-fade-up 0.8s cubic-bezier(0.16, 1, 0.3, 1) both; }
.hero-fade-1 { animation-delay: 0.05s; }
.hero-fade-2 { animation-delay: 0.15s; }
.hero-fade-3 { animation-delay: 0.3s; }
.hero-fade-4 { animation-delay: 0.45s; }
.hero-fade-5 { animation-delay: 0.6s; }
.hero-fade-6 { animation-delay: 0.75s; }

/* ---- Neon flicker on key headlines ---- */
@keyframes glow-flicker {
  0%, 100% { text-shadow: 0 0 10px rgba(0, 255, 204, 0.5); }
  45%      { text-shadow: 0 0 18px rgba(0, 255, 204, 0.85), 0 0 42px rgba(0, 255, 204, 0.35); }
  48%      { text-shadow: 0 0 6px rgba(0, 255, 204, 0.3); }
  52%      { text-shadow: 0 0 20px rgba(0, 255, 204, 0.9); }
}
.glow-flicker { animation: glow-flicker 4s ease-in-out infinite; }

.counter-glow { animation: glow-flicker 3s ease-in-out infinite; }

/* ---- Pulsing CTA glow ---- */
@keyframes cta-pulse {
  0%, 100% { box-shadow: 0 0 16px rgba(0, 255, 204, 0.35); }
  50%      { box-shadow: 0 0 32px rgba(0, 255, 204, 0.65); }
}
.cta-pulse { animation: cta-pulse 2.4s ease-in-out infinite; }

/* ---- Hero screenshot slow float ---- */
@keyframes img-float {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-8px); }
}
.img-float { animation: img-float 7s ease-in-out infinite; }

/* ---- Screenshot hover zoom ---- */
.img-zoom {
  transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.5s ease;
  cursor: pointer;
}
.img-zoom:hover {
  transform: scale(1.015);
  box-shadow: 0 0 40px rgba(0, 255, 204, 0.12);
}

/* ---- Card hover lift ---- */
.card-lift {
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.35s ease, box-shadow 0.35s ease;
}
.card-lift:hover {
  transform: translateY(-4px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

/* ---- Donationware heart ---- */
@keyframes heart-beat {
  0%, 30%, 100% { transform: scale(1); }
  10%           { transform: scale(1.2); }
  20%           { transform: scale(1.05); }
}
.heart-beat { animation: heart-beat 1.8s ease-in-out infinite; }

/* ---- Accessibility: respect reduced motion ---- */
@media (prefers-reduced-motion: reduce) {
  .reveal { opacity: 1; transform: none; transition: none; }
  .hero-fade,
  .glow-flicker,
  .counter-glow,
  .cta-pulse,
  .img-float,
  .heart-beat {
    animation: none;
  }
}
</style>
