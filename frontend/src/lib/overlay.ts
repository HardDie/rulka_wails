// Pure helpers of the OBS page (ADR 015 §12, §13, §16, §17):
// page size and scale, clock skew and the /events stream client.
// No Wails import: the page runs in a plain browser.
import type {Clock} from './animator'
import {newer, type State} from './model'
import {sideways} from './strip'

// The work window in reference px (tokens.css --work-width / --work-height).
export const WORK_WIDTH = 1386
export const WORK_HEIGHT = 1040
// The page widens the work window by up to this much a side (ADR 025).
// Go keeps sideways cells that far: SideMargin in internal/roulette.
export const SIDE_MARGIN = 600
export const MAX_WORK_WIDTH = WORK_WIDTH + 2 * SIDE_MARGIN
// Largest valid `?scale=`.
export const MAX_SCALE = 10

// Fit (contain) scale of a `width` wide work window in a W x H viewport.
// An empty viewport keeps scale 1.
export function fitScale(w: number, h: number, width = WORK_WIDTH): number {
  if (!(w > 0) || !(h > 0)) return 1
  return Math.min(w / width, h / WORK_HEIGHT)
}

// Work window width in reference px that gives it the viewport's aspect.
// Never narrower than Rulka's window, nor wider than MAX_WORK_WIDTH: a
// narrower or wider source gets bars. A valid `?scale=` keeps Rulka's window.
export function pageWidth(search: string, w: number, h: number): number {
  if (!(w > 0) || !(h > 0) || parseScale(new URLSearchParams(search).get('scale')) !== null) return WORK_WIDTH
  return Math.min(Math.max((WORK_HEIGHT * w) / h, WORK_WIDTH), MAX_WORK_WIDTH)
}

// The state for a `width` wide work window: only the cell area grows, on
// both sides of its centre, so cells, arrows and motion stay as in the app.
export function widen(st: State, width: number): State {
  if (width === WORK_WIDTH) return st
  const {startRotation, fieldSize: pad} = st.config
  const field = sideways(startRotation)
    ? {...st.field, h: Math.max(width - pad.top - pad.bottom, 0)}
    : {...st.field, w: Math.max(width - pad.left - pad.right, 0)}
  return {...st, field}
}

// `?scale=` as a JS number; null when missing or not in (0, MAX_SCALE].
export function parseScale(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 && n <= MAX_SCALE ? n : null
}

// Scale of the page: `?scale=` when valid, else the fit.
// `warn` gets a message for a present but invalid value.
export function pageScale(search: string, w: number, h: number, warn: (msg: string) => void = () => {}): number {
  const raw = new URLSearchParams(search).get('scale')
  const n = parseScale(raw)
  if (n !== null) return n
  if (raw !== null) warn(`overlay: invalid ?scale=${raw}; fitting the window`)
  return fitScale(w, h, pageWidth(search, w, h))
}

// Top-left corner of the scaled work window, centred in the viewport.
// It may be negative: the overflow is clipped.
export function placeWindow(w: number, h: number, scale: number, width = WORK_WIDTH): {x: number; y: number} {
  return {x: (w - width * scale) / 2, y: (h - WORK_HEIGHT * scale) / 2}
}

// `?sound=0` mutes the page (the in-app preview uses it).
export function soundOn(search: string): boolean {
  return new URLSearchParams(search).get('sound') !== '0'
}

// Samples are kept this long (ms of the local clock).
export const SKEW_WINDOW = 60_000

/**
 * Skew estimates `server clock − local clock` in ms.
 * A sample is `at − now` when an event arrives; network delay only lowers
 * it, so the estimate is the largest sample of the last SKEW_WINDOW ms.
 * Before the first sample it is 0.
 */
export class Skew {
  private samples: {t: number; v: number}[] = []

  constructor(private local: Clock = {now: () => Date.now()}) {}

  // Adds a sample from the server time `at` (Unix ms) of an event that just arrived.
  add(at: number): void {
    if (!Number.isFinite(at)) return
    const t = this.local.now()
    this.samples.push({t, v: at - t})
    this.prune(t)
  }

  get value(): number {
    this.prune(this.local.now())
    let best = -Infinity
    for (const s of this.samples) best = Math.max(best, s.v)
    return best === -Infinity ? 0 : best
  }

  // The page clock: local time plus the skew (Date.now() scale of Go).
  clock(): Clock {
    return {now: () => this.local.now() + this.value}
  }

  private prune(now: number) {
    while (this.samples.length && now - this.samples[0].t > SKEW_WINDOW) this.samples.shift()
  }
}

// The part of EventSource the client uses.
export interface EventSourceLike {
  readonly readyState: number
  onopen: ((ev: Event) => void) | null
  onerror: ((ev: Event) => void) | null
  addEventListener(type: string, cb: (ev: MessageEvent) => void): void
  close(): void
}

// EventSource.CLOSED: the browser gave up and will not reconnect.
const CLOSED = 2

export interface StreamOptions {
  // Opens an event source; default `new EventSource(url)`.
  open?: (url: string) => EventSourceLike
  // Reopen delay after the browser gave up; matches `retry: 1000`.
  retry?: number
  setTimeout?: (cb: () => void, ms: number) => unknown
  clearTimeout?: (h: unknown) => void
}

export interface StreamHandlers {
  // Every accepted state.
  state(st: State): void
  // Server time `at` of every event (state and time), for Skew.add.
  at?(at: number): void
}

/**
 * Follows `GET /events` (ADR 015 §9, §11).
 * After each open the first state is taken as is: the app may have
 * restarted and its versions with it. Later states pass `newer()`.
 * EventSource reconnects by itself; when it gives up (CLOSED, e.g. the
 * server answered 503), the client opens a new one after `retry` ms.
 * Returns the function that closes the stream.
 */
export function followStream(url: string, h: StreamHandlers, o: StreamOptions = {}): () => void {
  const open = o.open ?? ((u: string) => new EventSource(u) as EventSourceLike)
  const retry = o.retry ?? 1000
  const later = o.setTimeout ?? ((cb, ms) => setTimeout(cb, ms))
  const clear = o.clearTimeout ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>))
  let cur: State | null = null
  let fresh = true
  let es: EventSourceLike | null = null
  let timer: unknown = null
  let closed = false

  const parse = (ev: MessageEvent): Record<string, unknown> | null => {
    try {
      const v = JSON.parse(String(ev.data))
      return v && typeof v === 'object' ? v : null
    } catch {
      return null
    }
  }
  const stamp = (v: Record<string, unknown>) => {
    if (typeof v.at === 'number') h.at?.(v.at)
  }

  const connect = () => {
    timer = null
    if (closed) return
    const s = open(url)
    es = s
    s.onopen = () => {
      fresh = true
    }
    s.onerror = () => {
      if (s.readyState !== CLOSED || closed || es !== s) return
      s.close()
      es = null
      timer = later(connect, retry)
    }
    s.addEventListener('state', (ev) => {
      const v = parse(ev)
      if (!v) return
      stamp(v)
      const st = v as unknown as State
      if (typeof st.version !== 'number') return
      if (fresh || newer(cur, st)) {
        fresh = false
        cur = st
        h.state(st)
      }
    })
    s.addEventListener('time', (ev) => {
      const v = parse(ev)
      if (v) stamp(v)
    })
  }

  connect()
  return () => {
    closed = true
    if (timer !== null) clear(timer)
    es?.close()
    es = null
  }
}
