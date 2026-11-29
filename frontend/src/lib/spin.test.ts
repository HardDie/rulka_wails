// @vitest-environment node
import {describe, expect, it} from 'vitest'
import {
  at,
  central,
  initialTouched,
  offset,
  Phase,
  phaseAt,
  range,
  roll,
  stop,
  ticks,
  touched,
  type Layout,
  type Motion,
  type Plan,
  type State,
} from './spin'
import fixtures from '../../../internal/spin/testdata/fixtures.json'

// Shared with internal/spin/fixtures_test.go, which fails when it is stale.
interface Sample {
  t: number
  offset: number
  speed: number
  phase: Phase
  touched: number
  central: number
}
interface Case {
  name: string
  op: 'roll' | 'stop'
  motion: Motion
  layout: Layout
  start: State
  empty: number[]
  emptyAll: boolean
  plan: Plan
  samples: Sample[]
}
const cases = (fixtures as unknown as {cases: Case[]}).cases

const TOL = 0.5 // px, Go vs TS

describe('spin fixtures (Go = TS)', () => {
  it('has cases', () => {
    expect(cases.length).toBeGreaterThan(10)
  })

  for (const c of cases) {
    it(c.name, () => {
      const has = (i: number) => !c.emptyAll && !c.empty.includes(i)
      const p = c.op === 'stop' ? stop(c.motion, c.layout, c.start, has) : roll(c.motion, c.layout, c.start, has)

      expect(p.winner).toBe(c.plan.winner)
      expect(p.segments.map((g) => g.phase)).toEqual(c.plan.segments.map((g) => g.phase))
      p.segments.forEach((g, i) => {
        const w = c.plan.segments[i]
        expect(Math.abs(g.start - w.start)).toBeLessThan(1e-9)
        expect(Math.abs(g.duration - w.duration)).toBeLessThan(1e-9)
        expect(Math.abs(g.offset - w.offset)).toBeLessThan(TOL)
        expect(Math.abs(g.speed - w.speed)).toBeLessThan(TOL)
      })
      expect(Math.abs(p.final - c.plan.final)).toBeLessThan(TOL)
      expect(Math.abs(p.duration - c.plan.duration)).toBeLessThan(1e-9)

      for (const s of c.samples) {
        // Offsets from both the TS plan and the Go plan.
        expect(Math.abs(offset(p, s.t) - s.offset), `t=${s.t}`).toBeLessThan(TOL)
        expect(Math.abs(offset(c.plan, s.t) - s.offset), `t=${s.t}`).toBeLessThan(TOL)
        expect(Math.abs(at(p, s.t).speed - s.speed), `t=${s.t}`).toBeLessThan(TOL)
        expect(phaseAt(p, s.t), `t=${s.t}`).toBe(s.phase)
        expect(touched(c.layout, s.offset), `t=${s.t}`).toBe(s.touched)
        expect(central(c.layout, s.offset, has), `t=${s.t}`).toBe(s.central)
      }
    })
  }
})

describe('spin layout', () => {
  const l: Layout = {cellHeight: 196, rawCellHeight: 196, gap: 10, field: 1020, count: 5}

  it('Fill spawns count + 1 cells and centres cell 2', () => {
    expect(range(l, 0)).toEqual([0, 5])
    expect(range(l, 320)).toEqual([1, 6])
    expect(central(l, 0)).toBe(2)
    expect(central(l, 0, () => false)).toBe(-1)
  })

  it('ticks once per cell, with the first-frame quirk', () => {
    let last = initialTouched(l)
    expect(last).toBe(0)
    let n: number
    ;[last, n] = ticks(l, last, 1)
    expect([last, n]).toEqual([1, 1])
    ;[last, n] = ticks(l, last, 108)
    expect(n).toBe(0)
    ;[last, n] = ticks(l, last, 108.5)
    expect([last, n]).toEqual([2, 1])
    expect(ticks(l, last, 0)).toEqual([2, 0])
    expect(initialTouched({...l, field: 196, count: 1})).toBe(-1)
  })

  it('stops with the winner on the centre line', () => {
    const m: Motion = {moveSpeed: 2000, acceleration: 800, evenMoveTimer: 2, deceleration: 300}
    const p = roll(m, l, {offset: 0, speed: 0})
    expect(offset(p, p.duration)).toBe(p.final)
    expect(offset(p, -1)).toBe(0)
    expect(phaseAt(p, -1)).toBe(Phase.Accelerate)
    expect(phaseAt(p, p.duration)).toBe(Phase.Done)
    expect(phaseAt({...p, segments: []}, 0)).toBe(Phase.Done)
    expect(at(p, 99)).toEqual({offset: p.final, speed: 0})
    const y = 412 - p.winner * 206 + p.final
    expect(Math.abs(y)).toBeLessThan(1e-9)
  })

  it('raises a zero deceleration to 1', () => {
    const m: Motion = {moveSpeed: 10, acceleration: 0, evenMoveTimer: 0, deceleration: 0}
    const p = roll(m, l, {offset: 0, speed: 0})
    expect(p.segments[0]).toMatchObject({phase: Phase.Decelerate, duration: 10, accel: -1})
  })
})
