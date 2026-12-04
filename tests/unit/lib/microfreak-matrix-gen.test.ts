import { describe, it, expect } from 'vitest'
import { randomMatrix, mutateMatrix, CHARACTERS, type Matrix } from '@/lib/microfreak/editor'

const ROWS = ['Pitch', 'Wave', 'Timbre', 'Cutoff', 'Assign 1', 'Assign 2', 'Assign 3']
const COLS = ['Cyc Env', 'Env', 'LFO', 'Press', 'Key/Arp']
const shape: Matrix = ROWS.map(row => ({ row, cells: COLS.map(col => ({ col, amount: 40 })) }))

/** A seeded rng (mulberry32): the same run every time. */
function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const cellsOn = (m: Matrix) => m.flatMap(r => r.cells.filter(c => c.amount).map(c => ({ row: r.row, col: c.col, amount: c.amount })))
const amountOf = (m: Matrix, src: string, dst: string) => m.find(r => r.row === dst)!.cells.find(c => c.col === src)!.amount

describe('MicroFreak Matrix generator', () => {
  it('keeps the shape, clears the previous cells, few cells on, within ±100', () => {
    for (const ch of CHARACTERS) for (let s = 1; s <= 30; s++) {
      const { matrix } = randomMatrix(ch, shape, seeded(s))
      expect(matrix.map(r => r.row)).toEqual(ROWS)
      expect(matrix.every(r => r.cells.map(c => c.col).join() === COLS.join())).toBe(true)
      const on = cellsOn(matrix)
      expect(on.length).toBeGreaterThanOrEqual(1)
      expect(on.length).toBeLessThanOrEqual(6)
      expect(on.every(c => Math.abs(c.amount) <= 100)).toBe(true)
    }
  })

  it('each character has its core cell; Pitch stays small but in Free', () => {
    for (let s = 1; s <= 30; s++) {
      expect(amountOf(randomMatrix('Bass', shape, seeded(s)).matrix, 'Env', 'Cutoff')).toBeGreaterThanOrEqual(20)
      expect(amountOf(randomMatrix('Pluck', shape, seeded(s)).matrix, 'Cyc Env', 'Cutoff')).toBeGreaterThanOrEqual(25)
      const lead = randomMatrix('Lead', shape, seeded(s)).matrix
      expect(amountOf(lead, 'Press', 'Pitch')).toBeGreaterThanOrEqual(3)
      for (const ch of ['Bass', 'Pad', 'Lead', 'Pluck'] as const) {
        const pitch = randomMatrix(ch, shape, seeded(s)).matrix.find(r => r.row === 'Pitch')!
        expect(pitch.cells.every(c => Math.abs(c.amount) <= 8)).toBe(true)
      }
    }
  })

  it('gives a destination only to the Assign rows it uses, distinct', () => {
    for (const ch of CHARACTERS) for (let s = 1; s <= 30; s++) {
      const { matrix, assigns } = randomMatrix(ch, shape, seeded(s))
      assigns.forEach((a, i) => {
        const used = matrix.find(r => r.row === `Assign ${i + 1}`)!.cells.some(c => c.amount)
        expect(a !== null).toBe(used)
      })
      const named = assigns.filter(Boolean)
      expect(new Set(named).size).toBe(named.length)
    }
  })

  it('mutate moves the cells on, keeps the shape and ±100, Pitch only a little', () => {
    const m: Matrix = ROWS.map(row => ({ row, cells: COLS.map(col => ({ col, amount: 0 })) }))
    m[3].cells[1].amount = 90       // Env → Cutoff
    m[0].cells[3].amount = 5        // Press → Pitch
    for (let s = 1; s <= 30; s++) {
      const out = mutateMatrix(m, 0.5, seeded(s))
      expect(out.map(r => r.row)).toEqual(ROWS)
      expect(cellsOn(out).every(c => Math.abs(c.amount) <= 100)).toBe(true)
      const pitch = amountOf(out, 'Press', 'Pitch')
      expect(Math.abs(pitch - 5)).toBeLessThanOrEqual(5)
    }
    expect(m[3].cells[1].amount).toBe(90)        // the input is not changed
    expect(mutateMatrix(m, 0, seeded(1))).toEqual(m)
  })
})
