// Port of internal/spin: the roulette strip motion in closed form (ADR 005).
// Keep both in step; testdata/fixtures.json in internal/spin checks them.

export const SNAP_TIME = 0.5
const DECELERATION_MIN = 1

export const Phase = {
  Accelerate: 0,
  Rolling: 1,
  Decelerate: 2,
  Snap: 3,
  Done: 4,
} as const
export type Phase = (typeof Phase)[keyof typeof Phase]

export interface Motion {
  moveSpeed: number
  acceleration: number
  evenMoveTimer: number
  deceleration: number
}

/** Strip geometry; cell i sits at y = top − i·step + offset, up positive. */
export interface Layout {
  cellHeight: number
  rawCellHeight: number
  gap: number
  field: number
  count: number
}

export interface State {
  offset: number
  speed: number
}

export interface Segment {
  phase: Phase
  start: number
  duration: number
  offset: number
  speed: number
  accel: number
}

export interface Plan {
  start: State
  segments: Segment[]
  /** Cell snapped to the centre, or −1. */
  winner: number
  final: number
  duration: number
}

/** Reports whether cell i has content; omitted means every cell has. */
export type HasContent = (i: number) => boolean

export const step = (l: Layout) => l.cellHeight + l.gap
export const border = (l: Layout) => l.field / 2 + l.cellHeight / 2 + l.gap
export const top = (l: Layout) => border(l) - l.rawCellHeight - l.gap
export const spawnY = (l: Layout) => -border(l) + step(l)
export const disposeY = (l: Layout) => border(l) + l.cellHeight / 2 + l.gap + 5
export const impactY = (l: Layout) => l.rawCellHeight / 2 + l.gap

export const cellY = (l: Layout, i: number, offset: number) => top(l) - i * step(l) + offset

/** First and last cell on the strip at offset (the highest since Fill). */
export function range(l: Layout, offset: number): [number, number] {
  const s = step(l)
  const first = Math.max(0, Math.ceil((top(l) + offset - disposeY(l)) / s))
  const last = Math.max(l.count, Math.ceil((top(l) + offset - spawnY(l)) / s))
  return [first, last]
}

/** Roulette.Central: nearest cell with content, below or under one step above; −1 if none. */
export function central(l: Layout, offset: number, has?: HasContent): number {
  let best = 1000
  let index = -1
  const [first, last] = range(l, offset)
  for (let i = first; i <= last; i++) {
    const y = cellY(l, i, offset)
    const d = Math.abs(y)
    if ((y < 0 || d < step(l)) && d < best && (!has || has(i))) {
      best = d
      index = i
    }
  }
  return index
}

/** Last cell above the arrow line at offset, or −1. */
export const touched = (l: Layout, offset: number) =>
  Math.ceil((top(l) + offset - impactY(l)) / step(l)) - 1

/** Last cell Fill marks as touched, or −1. */
export const initialTouched = (l: Layout) => Math.max(-1, Math.trunc(l.count / 2) - 2)

/** One frame of CheckArrowsTouch: new last touched cell and the tick count. */
export function ticks(l: Layout, prev: number, offset: number): [number, number] {
  const last = Math.max(prev, touched(l, offset))
  return [last, last - prev]
}

function segmentEnd(g: Segment): State {
  return {
    offset: g.offset + g.speed * g.duration + (g.accel * g.duration * g.duration) / 2,
    speed: g.speed + g.accel * g.duration,
  }
}

class Builder {
  plan: Plan
  at: State
  t = 0

  constructor(s: State) {
    this.plan = {start: {...s}, segments: [], winner: -1, final: s.offset, duration: 0}
    this.at = {...s}
  }

  add(phase: Phase, d: number, a: number) {
    if (d <= 0) return
    const g: Segment = {phase, start: this.t, duration: d, offset: this.at.offset, speed: this.at.speed, accel: a}
    this.plan.segments.push(g)
    this.at = segmentEnd(g)
    this.t += d
  }

  finish(m: Motion, l: Layout, has?: HasContent): Plan {
    if (this.at.speed > 0) {
      const d = Math.max(m.deceleration, DECELERATION_MIN)
      this.add(Phase.Decelerate, this.at.speed / d, -d)
    }
    this.at.speed = 0
    const i = central(l, this.at.offset, has)
    this.plan.winner = i
    if (i >= 0) {
      this.at.speed = -cellY(l, i, this.at.offset) / SNAP_TIME
      this.add(Phase.Snap, SNAP_TIME, 0)
      this.at.speed = 0
    }
    this.plan.final = this.at.offset
    this.plan.duration = this.t
    return this.plan
  }
}

/** Roulette.Roll from s: Accelerate, Rolling, Decelerate, winner snap. */
export function roll(m: Motion, l: Layout, s: State, has?: HasContent): Plan {
  const b = new Builder(s)
  let v = s.speed
  if (m.acceleration === 0) {
    v = m.moveSpeed
  } else if (v < m.moveSpeed) {
    b.add(Phase.Accelerate, (m.moveSpeed - v) / m.acceleration, m.acceleration)
    v = m.moveSpeed
  }
  b.at.speed = v
  b.add(Phase.Rolling, m.evenMoveTimer, 0)
  return b.finish(m, l, has)
}

/** Roulette.StopRoll from s: Decelerate, then the winner snap. */
export function stop(m: Motion, l: Layout, s: State, has?: HasContent): Plan {
  return new Builder(s).finish(m, l, has)
}

function segmentAt(p: Plan, t: number): Segment | undefined {
  return p.segments.find((g) => t >= g.start && t < g.start + g.duration)
}

/** Strip state t seconds after the plan started. */
export function at(p: Plan, t: number): State {
  if (t < 0) return {...p.start}
  const g = segmentAt(p, t)
  if (!g) return {offset: p.final, speed: 0}
  const tau = t - g.start
  return {offset: g.offset + g.speed * tau + (g.accel * tau * tau) / 2, speed: g.speed + g.accel * tau}
}

/** Phase running at t; Done after the end, the first phase before 0. */
export function phaseAt(p: Plan, t: number): Phase {
  if (p.segments.length === 0 || t >= p.duration) return Phase.Done
  if (t < 0) return p.segments[0].phase
  return segmentAt(p, t)!.phase
}

/** Strip offset t seconds after the plan started. */
export const offset = (p: Plan, t: number) => at(p, t).offset
