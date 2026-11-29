// @vitest-environment node
import {describe, expect, it} from 'vitest'
import {Animator, COVER_TIME, SWING_TIME, swing, type Events, type Frame} from './animator'
import {initialTouched, touched, type Plan} from './spin'
import {makeState, planMax, refState, spinState} from '../../test/states'
import type {State} from './model'
import {FakeTime} from '../../test/time'

interface Log {
  frames: Frame[]
  starts: number
  ticks: number[]
  ends: Plan[]
  events: Events
}

function log(time: FakeTime): Log {
  const l: Log = {
    frames: [],
    starts: 0,
    ticks: [],
    ends: [],
    events: {
      frame: (f) => l.frames.push(f),
      start: () => l.starts++,
      tick: () => l.ticks.push(time.t),
      end: (p) => l.ends.push(p),
    },
  }
  return l
}

const setup = (t0?: number) => {
  const time = new FakeTime(t0)
  const l = log(time)
  const anim = new Animator(l.events, time, time)
  return {time, l, anim}
}

const last = (l: Log) => l.frames[l.frames.length - 1]
const planOf = (st: State) => st.spin!.plan as unknown as Plan

describe('swing', () => {
  it('steps like RouletteArrow at 60 fps: 1 on the trigger frame, peak at 9, rest at 19', () => {
    expect(SWING_TIME).toBeCloseTo(19 / 60)
    expect(swing(-0.01)).toBe(0)
    expect(swing(NaN)).toBe(0)
    expect(swing(0)).toBeCloseTo(0.1)
    expect(swing(4 / 60)).toBeCloseTo(0.5)
    expect(swing(9 / 60)).toBeCloseTo(1)
    expect(swing(14 / 60)).toBeCloseTo(0.5)
    expect(swing(18 / 60)).toBeCloseTo(0.1)
    expect(swing(SWING_TIME)).toBe(0)
  })
})

describe('Animator', () => {
  it('draws the rest offset and stays idle', () => {
    const {time, l, anim} = setup()
    const st = refState()
    st.strip.offset = 42
    anim.update(st)
    expect(last(l)).toEqual({offset: 42, swing: 0, covers: new Map([0, 1, 2, 3, 4, 5].map((i) => [i, 0]))})
    expect(time.queue.size).toBe(0)
    expect(l.starts).toBe(0)
  })

  for (const fps of [30, 60, 144]) {
    it(`ends on the plan's final offset at ${fps} fps, one tick per crossed cell`, () => {
      const {time, l, anim} = setup()
      const st = spinState({startedAt: time.t})
      const plan = planOf(st)
      anim.update(st)
      expect(l.starts).toBe(1)
      time.runAll(fps)

      expect(last(l).offset).toBe(plan.final)
      expect(l.ends).toEqual([plan])
      // The end fires on the first frame at or after the plan's duration.
      expect(time.t - st.spin!.startedAt).toBeGreaterThanOrEqual(plan.duration * 1000)
      // Every cell that passed the arrow line ticked once (< 1 cell per frame here).
      const want = touched(st.layout, planMax(plan)) - initialTouched(st.layout)
      expect(want).toBeGreaterThan(50)
      expect(l.ticks).toHaveLength(want)
      // Nothing left to draw.
      expect(time.queue.size).toBe(0)
      expect(last(l).swing).toBe(0)
    })
  }

  it('ticks on the first frame after each crossing', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    const plan = planOf(st)
    const t0 = time.t
    anim.update(st)
    time.runAll(60)
    // First frame ticks at once: Fill leaves cells[1] unmarked (Rulka's quirk).
    expect(l.ticks[0]).toBe(t0)
    // Later ticks: a new cell is above the line now, and was not a frame ago.
    for (const at of l.ticks.slice(1)) {
      const t = (at - t0) / 1000
      expect(touched(st.layout, offsetAt(plan, t))).toBeGreaterThan(touched(st.layout, offsetAt(plan, t - 1 / 60)))
    }
  })

  it('caps the ticks at one per frame', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    anim.update(st)
    time.runAll(2)
    const want = touched(st.layout, planMax(planOf(st))) - initialTouched(st.layout)
    expect(l.ticks.length).toBeLessThan(want)
    expect(new Set(l.ticks).size).toBe(l.ticks.length)
  })

  it('swings the arrows after a tick', () => {
    const {time, l, anim} = setup()
    anim.update(spinState({startedAt: time.t}))
    expect(last(l).swing).toBeCloseTo(0.1)
    time.frame(9000 / 60)
    expect(last(l).swing).toBeCloseTo(1)
  })

  it('catches up with a plan that started earlier', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t - 4000})
    anim.update(st)
    const plan = planOf(st)
    expect(last(l).offset).toBeCloseTo(offsetAt(plan, 4))
    expect(l.ticks).toHaveLength(1)
    time.runAll(60)
    expect(l.ends).toHaveLength(1)
  })

  it('keeps the arrow mark when a new plan replaces the running one', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    anim.update(st)
    for (let i = 0; i < 120; i++) time.frame(1000 / 60)
    const n = l.ticks.length
    // Spin again: Go settles touched at the moment it got the call, a bit behind.
    const again = {...st, version: 3, strip: {...st.strip, touched: initialTouched(st.layout)}, spin: {...st.spin!, startedAt: time.t}} as State
    anim.update(again)
    expect(l.starts).toBe(2)
    expect(l.ticks.length).toBe(n)
    expect(l.ends).toHaveLength(0)
  })

  it('takes a replanned snap of the same plan without a new start', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    anim.update(st)
    const plan = planOf(st)
    const moved = {...plan, final: plan.final + 5}
    anim.update({...st, version: 3, spin: {...st.spin!, plan: moved}} as unknown as State)
    expect(l.starts).toBe(1)
    time.runAll(60)
    expect(last(l).offset).toBe(plan.final + 5)
  })

  it('announces the winner when Go finishes first', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    const plan = planOf(st)
    anim.update(st)
    time.t += plan.duration * 1000 - 50
    anim.update({...st, version: 3, spin: undefined, spinning: false, winner: {cell: plan.winner, item: 1}, strip: {...st.strip, offset: plan.final}} as State)
    expect(l.ends).toEqual([plan])
    expect(last(l).offset).toBe(plan.final)
    time.runAll(60)
    expect(l.ends).toHaveLength(1)
  })

  it('announces an empty winner at the end', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    anim.update(st)
    time.t += planOf(st).duration * 1000
    anim.update({...st, version: 3, spin: undefined} as State)
    expect(l.ends).toHaveLength(1)
  })

  it('drops a cancelled plan silently and resets the arrows', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    anim.update(st)
    time.frame(1000 / 60)
    expect(last(l).swing).toBeGreaterThan(0)
    // Cell width changed: the spin stops where it is, same strip.
    anim.update({...st, version: 3, spin: undefined, strip: {...st.strip, offset: 7}} as State)
    expect(l.ends).toHaveLength(0)
    expect(last(l)).toMatchObject({offset: 7, swing: 0})
    expect(time.queue.size).toBe(0)
  })

  it('drops the plan without a winner on a rebuild', () => {
    const {time, l, anim} = setup()
    const st = spinState({startedAt: time.t})
    anim.update(st)
    time.t += planOf(st).duration * 1000
    anim.update({...refState(), version: 3, strip: {...refState().strip, gen: 2}} as State)
    expect(l.ends).toHaveLength(0)
    expect(last(l).offset).toBe(0)
  })

  it('slides a cover open over 60 frames and back from where it is', () => {
    const {time, l, anim} = setup()
    const st = makeState({images: 3, cells: [1, 2, 3]})
    st.config.cellMode = 2
    anim.update(st)
    expect(last(l).covers.get(2)).toBe(0)
    const open = structuredClone(st)
    open.strip.cells[2].open = true
    anim.update(open)
    time.frame(COVER_TIME * 500)
    expect(last(l).covers.get(2)).toBeCloseTo(0.5)
    expect(last(l).covers.get(1)).toBe(0)
    // Toggled back half way: it returns from 0.5 in half the time.
    anim.update(st)
    time.frame(COVER_TIME * 250)
    expect(last(l).covers.get(2)).toBeCloseTo(0.25)
    const n = time.runAll(60)
    expect(n).toBeLessThanOrEqual(16)
    expect(last(l).covers.get(2)).toBe(0)
  })

  it('shows covers open at once in the first state and after a rebuild', () => {
    const {time, l, anim} = setup()
    const st = makeState({images: 3, cells: [1, 2, 3]})
    st.config.cellMode = 2
    st.strip.cells[0].open = true
    anim.update(st)
    expect(last(l).covers.get(0)).toBe(1)
    const rebuilt = structuredClone(st)
    rebuilt.strip.gen = 2
    rebuilt.strip.cells[1].open = true
    anim.update(rebuilt)
    expect(last(l).covers.get(1)).toBe(1)
    expect(time.queue.size).toBe(0)
  })

  it('stops after dispose', () => {
    const {time, l, anim} = setup()
    anim.update(spinState({startedAt: time.t}))
    anim.dispose()
    expect(time.queue.size).toBe(0)
    anim.update(refState())
    expect(l.frames).toHaveLength(1)
  })
})

function offsetAt(p: Plan, t: number) {
  // Local copy of spin.offset to keep the test independent of the animator.
  if (t < 0) return p.start.offset
  const g = p.segments.find((s) => t >= s.start && t < s.start + s.duration)
  if (!g) return p.final
  const tau = t - g.start
  return g.offset + g.speed * tau + (g.accel * tau * tau) / 2
}
