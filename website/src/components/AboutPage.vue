<script setup>
// /about — who we are: the Manifesto guide (docs/guides/MANIFESTO.md), under its own headline.
import { onMounted } from 'vue'
import { marked } from 'marked'
import { Play, BookOpen, ArrowLeft, Heart, GithubIcon } from 'lucide-vue-next'
import manifesto from '/docs/guides/MANIFESTO.md?raw'

const props = defineProps({
  appUrl: { type: String, required: true },
  patreonUrl: { type: String, required: true },
  githubUrl: { type: String, required: true },
})
const emit = defineEmits(['open-guide'])

// The guide's own title and subtitle give way to the page's headline.
const body = manifesto
  .replace(/^\s*#\s+.*\n+/, '')
  .replace(/^\*[^*\n]+\*\s*\n+/, '')
  .replace(/^---\s*\n+/, '')
const html = marked.parse(body)

onMounted(() => {
  document.title = 'About SY.CORE — tools that feel like instruments, not software'
})
</script>

<template>
  <div class="h-screen overflow-y-auto overflow-x-hidden bg-neutral-950 text-white font-sans scroll-smooth">
    <header class="sticky top-0 z-50 border-b border-neutral-800/80 bg-neutral-950/80 backdrop-blur-md">
      <nav class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
        <a href="/" class="flex items-center gap-2 font-mono text-xl font-black uppercase tracking-tight">
          <ArrowLeft class="h-4 w-4 text-neutral-500" />
          <span class="text-white">SY.</span><span class="text-synth-neon">CORE</span>
        </a>
        <div class="flex items-center gap-2 sm:gap-3">
          <button
            @click="emit('open-guide')"
            class="hidden font-mono text-[11px] uppercase tracking-widest text-neutral-400 transition-colors hover:text-synth-neon sm:block"
          >Guides</button>
          <a
            :href="props.appUrl"
            class="flex shrink-0 items-center gap-1.5 rounded-lg bg-synth-neon px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-white active:scale-95 sm:px-4"
          >
            <Play class="h-3 w-3 fill-current" />
            Launch App
          </a>
        </div>
      </nav>
    </header>

    <!-- Headline + payoff -->
    <section class="border-b border-neutral-800/60 bg-grid-neon">
      <div class="mx-auto max-w-4xl px-5 pb-16 pt-16 text-center md:pt-24">
        <p class="mb-4 font-mono text-[11px] uppercase tracking-[0.4em] text-synth-cyan">About SY.CORE</p>
        <h1 class="text-4xl font-extrabold leading-tight md:text-6xl">
          Build tools that feel like <span class="text-synth-neon text-glow-neon">instruments</span>, not software.
        </h1>
        <p class="mx-auto mt-6 max-w-2xl text-base text-neutral-400 md:text-lg">
          SY.CORE doesn't compete with any DAW, which remains the perfect place for final mixing and production.
          SY.CORE exists for the crucial moment just before: when you are not producing, but just playing.
        </p>
      </div>
    </section>

    <!-- The Manifesto -->
    <article class="manifesto mx-auto max-w-3xl px-5 py-16" v-html="html" />

    <!-- CTA -->
    <section class="border-t border-neutral-800/60 bg-grid-neon">
      <div class="mx-auto flex max-w-3xl flex-col items-center gap-6 px-5 py-16 text-center">
        <h2 class="text-2xl font-extrabold md:text-3xl">Plug in. Play.</h2>
        <div class="flex flex-col gap-3 sm:flex-row">
          <a :href="props.appUrl" class="flex items-center justify-center gap-2 rounded-lg bg-synth-neon px-6 py-3 font-mono text-xs font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-white">
            <Play class="h-4 w-4 fill-current" /> Launch SY.CORE
          </a>
          <button @click="emit('open-guide')" class="flex items-center justify-center gap-2 rounded-lg border border-neutral-700 px-6 py-3 font-mono text-xs font-black uppercase tracking-[0.2em] text-neutral-200 transition-colors hover:border-synth-neon hover:text-synth-neon">
            <BookOpen class="h-4 w-4" /> Guides
          </button>
        </div>
        <div class="flex flex-wrap justify-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-widest text-neutral-500">
          <a :href="props.patreonUrl" target="_blank" rel="noopener" class="flex items-center gap-1.5 hover:text-pink-400"><Heart class="h-3.5 w-3.5" /> Support on Patreon</a>
          <a :href="props.githubUrl" target="_blank" rel="noopener" class="flex items-center gap-1.5 hover:text-synth-neon"><GithubIcon class="h-3.5 w-3.5" /> Source on GitHub</a>
        </div>
      </div>
    </section>

    <footer class="border-t border-neutral-800/60 px-5 py-8 text-center font-mono text-[10px] uppercase tracking-widest text-neutral-600">
      <a href="/" class="hover:text-synth-neon">SY.CORE</a> · © SY.CORE Lab
    </footer>
  </div>
</template>

<style scoped>
.manifesto :deep(h2) {
  margin: 3rem 0 1rem;
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1.25;
  color: #fff;
}
.manifesto :deep(h2:first-child) { margin-top: 0; }
.manifesto :deep(p) {
  margin: 0 0 1.1rem;
  font-size: 1.0625rem;
  line-height: 1.75;
  color: rgb(212 212 212);
}
.manifesto :deep(strong) { color: #fff; }
.manifesto :deep(em) { color: rgb(229 229 229); }
.manifesto :deep(hr) {
  margin: 3rem 0;
  border: 0;
  border-top: 1px solid rgb(38 38 38);
}
</style>
