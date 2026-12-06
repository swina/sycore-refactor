/**
 * names.ts — a name for a generated MicroFreak preset that fits its character ("Velvet Pad", "Sub Rumble",
 * "Glass Keys"…), at most NAME_MAX (14) characters: what the unit keeps. Random, never the same twice in a row.
 */
import { NAME_MAX } from './sysex'
import type { Character } from './editor'

const WORDS: Record<Character, { a: string[]; n: string[] }> = {
  Bass:    { a: ['Deep', 'Sub', 'Rubber', 'Dark', 'Fat', 'Low', 'Dirty', 'Round', 'Acid', 'Warm'], n: ['Bass', 'Rumble', 'Floor', 'Growl', 'Pulse', 'Thump', 'Hum', 'Drive'] },
  Pad:     { a: ['Velvet', 'Misty', 'Slow', 'Glass', 'Warm', 'Dream', 'Cloud', 'Soft', 'Wide', 'Haze'], n: ['Pad', 'Air', 'Veil', 'Bloom', 'Drift', 'Sky', 'Halo', 'Mist'] },
  Strings: { a: ['Silk', 'Lush', 'Old', 'Bowed', 'Golden', 'Slow', 'Choir', 'Tape'], n: ['Strings', 'Ensemble', 'Bows', 'Section', 'Swell', 'Cello'] },
  Lead:    { a: ['Bright', 'Sharp', 'Hot', 'Saw', 'Laser', 'Neon', 'Wild', 'Solo', 'Screaming'], n: ['Lead', 'Line', 'Voice', 'Wire', 'Beam', 'Whistle'] },
  Brass:   { a: ['Brass', 'Bold', 'Royal', 'Punchy', 'Golden', 'Big', 'Bright'], n: ['Brass', 'Horns', 'Stab', 'Fanfare', 'Blast', 'Section'] },
  Keys:    { a: ['Glass', 'Electric', 'Soft', 'Tine', 'Dusty', 'Bell', 'Clear', 'Toy'], n: ['Keys', 'Piano', 'Bells', 'Tines', 'Chime', 'Ivory'] },
  Pluck:   { a: ['Quick', 'Bright', 'Tiny', 'Wood', 'Drip', 'Pizz', 'Short', 'Glass'], n: ['Pluck', 'Pick', 'Drop', 'Ping', 'Snap', 'Harp'] },
  Perc:    { a: ['Metal', 'Wood', 'Tin', 'Dry', 'Click', 'Noise', 'Clang', 'Tight'], n: ['Perc', 'Hit', 'Knock', 'Clap', 'Tick', 'Drum', 'Zap'] },
  Texture: { a: ['Dust', 'Grain', 'Broken', 'Rust', 'Static', 'Hollow', 'Night', 'Lost'], n: ['Texture', 'Field', 'Noise', 'Machine', 'Signal', 'Swarm', 'Ghost'] },
  Free:    { a: ['Odd', 'Strange', 'Free', 'Random', 'Wild', 'New', 'Mystery', 'Alien'], n: ['Sound', 'Tone', 'Freak', 'Shape', 'Thing', 'Patch'] },
}

let last = ''

/** A fitting name for a sound of `character`, NAME_MAX at most, not the last one given. */
export function presetName(character: Character, rnd: () => number = Math.random): string {
  const w = WORDS[character] ?? WORDS.Free
  const pick = (l: string[]) => l[Math.floor(rnd() * l.length) % l.length]
  for (let k = 0; k < 20; k++) {
    const a = pick(w.a), n = pick(w.n)
    if (a === n) continue
    const name = `${a} ${n}`
    if (name.length <= NAME_MAX && name !== last) { last = name; return name }
  }
  last = pick(w.n).slice(0, NAME_MAX)
  return last
}
