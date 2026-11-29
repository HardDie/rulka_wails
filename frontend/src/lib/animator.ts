// Frame loop of the strip: turns Go's spin plan into frames (ADR 005, ADR 010).
// No Wails import, no DOM besides requestAnimationFrame (injectable), so the
// OBS page (P4) reuses it and Vitest drives it with a fake clock.
import {offset as planOffset, ticks, type Plan} from './spin'
import type {State} from './model'

// Milliseconds on the same scale as State.spin.startedAt (Date.now()).
export interface Clock {
  now(): number
}

// Frame scheduler; requestAnimationFrame in the browser.
export interface Frames {
  request(cb: () => void): unknown
  cancel(handle: unknown): void
}

export const systemClock: Clock = {now: () => Date.now()}

export const animationFrames: Frames = {
  request: (cb) => requestAnimationFrame(() => cb()),
  cancel: (h) => cancelAnimationFrame(h as number),
}

// Rulka counts these animations in frames; the port runs them at 60 fps.
export const UNITY_FPS = 60
// RouletteArrow: `frames` 10 out, 10 back; maxAngle +25 (left), −25 (right).
export const ARROW_FRAMES = 10
// The trigger frame already shows the first step; rest after 19 frames.
export const SWING_TIME = (2 * ARROW_FRAMES - 1) / UNITY_FPS
// CellCover.uncoverTicks.
export const COVER_FRAMES = 60
export const COVER_TIME = COVER_FRAMES / UNITY_FPS

// A plan whose state disappears this close to its end counts as finished.
export const END_SLACK = 0.1

/**
 * Swing of the arrows dt seconds after a tick, 0..1: RouletteArrow turns
 * one step per frame (the first on the trigger frame), 10 out, 10 back.
 * Linear in time, so it is smooth at any frame rate.
 */
export function swing(dt: number): number {
  if (!(dt >= 0)) return 0
  const f = dt * UNITY_FPS + 1
  if (f >= 2 * ARROW_FRAMES) return 0
  return f <= ARROW_FRAMES ? f / ARROW_FRAMES : (2 * ARROW_FRAMES - f) / ARROW_FRAMES
}

/** What the strip draws at one moment. */
export interface Frame {
  // Strip offset, reference px, up positive.
  offset: number
  // Arrow swing 0..1; each arrow multiplies it by its own max angle.
  swing: number
  // Closed mode: cover slide per cell index, 0 = covering, 1 = slid away.
  covers: Map<number, number>
}

export type Spin = NonNullable<State['spin']>

export interface Events {
  // Every frame and every state update.
  frame(f: Frame): void
  // A new plan started: Roll (spin.stop false) or the Stop button.
  start?(spin: Spin): void
  // At least one cell passed the arrow line this frame (RouletteArrow.Trigger).
  tick?(): void
  // The plan reached its end (AnnounceWinner); plan.winner may be −1.
  end?(plan: Plan): void
}

export const planOf = (s: Spin) => s.plan as unknown as Plan

interface Run {
  key: string
  spin: Spin
  // Last cell that ticked the arrows (spin.ticks).
  prev: number
  ended: boolean
}

interface Slide {
  from: number
  to: number
  at: number
}

/**
 * Animator follows the roulette state and draws frames while something moves.
 * Call update() with every new state; it calls events.frame at once and then
 * once per animation frame until the spin, the arrow swing and every cover
 * slide are done.
 */
export class Animator {
  private st: State | null = null
  private run: Run | null = null
  private lastTick: number | null = null
  private slides = new Map<number, Slide>()
  private handle: unknown = null
  private disposed = false

  constructor(
    private events: Events,
    private clock: Clock = systemClock,
    private frames: Frames = animationFrames,
  ) {}

  update(st: State): void {
    if (this.disposed) return
    const now = this.clock.now()
    const prevSt = this.st
    const sameGen = !!prevSt && prevSt.strip.gen === st.strip.gen
    if (!sameGen) {
      this.lastTick = null
      this.slides.clear()
    }
    this.st = st
    this.trackCovers(st, now, !!prevSt && sameGen)
    this.trackSpin(st, now, sameGen)
    this.cancel()
    this.step()
  }

  dispose(): void {
    this.disposed = true
    this.cancel()
  }

  private trackSpin(st: State, now: number, sameGen: boolean) {
    const s = st.spin
    const run = this.run
    if (s) {
      const key = `${st.strip.gen}:${s.startedAt}:${s.stop}`
      if (run && run.key === key) {
        run.spin = s // replanned snap, same start
        return
      }
      // Go settled `touched` when the plan started; the view may be ahead.
      const prev = sameGen && run ? Math.max(run.prev, st.strip.touched) : st.strip.touched
      this.run = {key, spin: s, prev, ended: false}
      this.events.start?.(s)
      return
    }
    if (run && !run.ended) {
      const t = (now - run.spin.startedAt) / 1000
      const p = planOf(run.spin)
      if (sameGen && (st.winner || t >= p.duration - END_SLACK)) this.events.end?.(p)
      else this.lastTick = null // cancelled: Roulette.Stop resets the arrows
    }
    this.run = null
  }

  private trackCovers(st: State, now: number, animate: boolean) {
    const closed = st.config.cellMode === 2
    const seen = new Set<number>()
    st.strip.cells.forEach((c, k) => {
      const i = st.strip.first + k
      seen.add(i)
      const to = closed && c.open ? 1 : 0
      const s = this.slides.get(i)
      if (!s || !animate) {
        this.slides.set(i, {from: to, to, at: now})
      } else if (s.to !== to) {
        this.slides.set(i, {from: slideAt(s, now), to, at: now})
      }
    })
    for (const i of this.slides.keys()) if (!seen.has(i)) this.slides.delete(i)
  }

  private offsetAt(now: number): number {
    if (!this.st) return 0
    if (!this.run) return this.st.strip.offset
    return planOffset(planOf(this.run.spin), (now - this.run.spin.startedAt) / 1000)
  }

  private swingAt(now: number): number {
    return this.lastTick === null ? 0 : swing((now - this.lastTick) / 1000)
  }

  private coversAt(now: number): Map<number, number> {
    const m = new Map<number, number>()
    for (const [i, s] of this.slides) m.set(i, slideAt(s, now))
    return m
  }

  private busy(now: number): boolean {
    if (this.run && !this.run.ended) return true
    if (this.swingAt(now) > 0) return true
    for (const s of this.slides.values()) if (slideAt(s, now) !== s.to) return true
    return false
  }

  private step = () => {
    this.handle = null
    if (this.disposed || !this.st) return
    const now = this.clock.now()
    const run = this.run
    if (run && !run.ended) {
      const p = planOf(run.spin)
      const t = (now - run.spin.startedAt) / 1000
      const [last, n] = ticks(this.st.layout, run.prev, planOffset(p, t))
      run.prev = last
      if (n > 0) {
        this.lastTick = now
        this.events.tick?.()
      }
      if (t >= p.duration) {
        run.ended = true
        this.events.end?.(p)
      }
    }
    this.events.frame({offset: this.offsetAt(now), swing: this.swingAt(now), covers: this.coversAt(now)})
    if (this.busy(now)) this.schedule()
  }

  private schedule() {
    if (this.handle === null) this.handle = this.frames.request(this.step)
  }

  private cancel() {
    if (this.handle !== null) this.frames.cancel(this.handle)
    this.handle = null
  }
}

// Cover position of a slide at now; it moves 1 per COVER_TIME.
function slideAt(s: Slide, now: number): number {
  const d = s.to - s.from
  if (d === 0) return s.to
  const k = (now - s.at) / 1000 / (COVER_TIME * Math.abs(d))
  return k >= 1 ? s.to : s.from + d * Math.max(k, 0)
}
