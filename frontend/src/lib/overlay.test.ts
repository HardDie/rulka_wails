import {describe, expect, it, vi} from 'vitest'
import {
  fitScale,
  followStream,
  MAX_SCALE,
  MAX_WORK_WIDTH,
  pageScale,
  pageWidth,
  parseScale,
  placeWindow,
  Skew,
  SKEW_WINDOW,
  soundOn,
  widen,
  WORK_HEIGHT,
  WORK_WIDTH,
  type EventSourceLike,
} from './overlay'
import {makeState} from '../../test/states'

describe('scale', () => {
  it('fits the work window into the viewport (contain)', () => {
    expect(fitScale(WORK_WIDTH, WORK_HEIGHT)).toBe(1)
    expect(fitScale(1920, 1080)).toBeCloseTo(1080 / 1040, 10)
    expect(fitScale(693, 1080)).toBeCloseTo(0.5, 10)
    expect(fitScale(0, 100)).toBe(1)
    expect(fitScale(100, NaN)).toBe(1)
  })

  it('parses ?scale= as a JS number in (0, 10]', () => {
    expect(parseScale('0.5')).toBe(0.5)
    expect(parseScale('2')).toBe(2)
    expect(parseScale(' 1e0 ')).toBe(1)
    expect(parseScale(String(MAX_SCALE))).toBe(MAX_SCALE)
    for (const bad of [null, '', ' ', '0', '-1', '10.01', 'abc', 'Infinity', 'NaN', '1px']) {
      expect(parseScale(bad), String(bad)).toBeNull()
    }
  })

  it('uses ?scale= when valid, else the fit with a warning for a bad value', () => {
    const warn = vi.fn()
    expect(pageScale('?scale=0.5', 1920, 1080, warn)).toBe(0.5)
    expect(pageScale('', 693, 520, warn)).toBeCloseTo(0.5, 10)
    expect(warn).not.toHaveBeenCalled()
    expect(pageScale('?scale=99', 693, 520, warn)).toBeCloseTo(0.5, 10)
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0][0]).toContain('99')
    expect(pageScale('?scale=0', 1386, 1040)).toBe(1)
  })

  it('widens the window to the source aspect, within limits', () => {
    expect(pageWidth('', 1386, 1040)).toBe(WORK_WIDTH)
    expect(pageWidth('', 1920, 1080)).toBeCloseTo((1040 * 16) / 9, 10)
    expect(pageWidth('?scale=abc', 1920, 1080)).toBeCloseTo((1040 * 16) / 9, 10)
    // Narrower sources, an empty viewport and ?scale= keep Rulka's window.
    expect(pageWidth('', 1080, 1920)).toBe(WORK_WIDTH)
    expect(pageWidth('', 0, 0)).toBe(WORK_WIDTH)
    expect(pageWidth('?scale=0.5', 1920, 1080)).toBe(WORK_WIDTH)
    expect(pageWidth('', 5000, 1000)).toBe(MAX_WORK_WIDTH)
  })

  it('a widened window fills the source without bars', () => {
    for (const [w, h] of [[1920, 1080], [1440, 1080], [2560, 1080]]) {
      const scale = pageScale('', w, h)
      const width = pageWidth('', w, h)
      expect(scale).toBeCloseTo(h / WORK_HEIGHT, 10)
      expect(width * scale).toBeCloseTo(w, 8)
      expect(placeWindow(w, h, scale, width).x).toBeCloseTo(0, 8)
    }
  })

  it('widens only the cell area along the screen width', () => {
    const st = makeState({images: 3})
    expect(widen(st, WORK_WIDTH)).toBe(st)
    const pad = st.config.fieldSize
    const wide = widen(st, 1848)
    expect(wide.field).toEqual({w: 1848 - pad.left - pad.right, h: st.field.h})
    expect(wide.config).toBe(st.config)
    expect(wide.layout).toBe(st.layout)
    const side = makeState({images: 3})
    side.config.startRotation = 270
    expect(widen(side, 1848).field).toEqual({w: st.field.w, h: 1848 - pad.top - pad.bottom})
  })

  it('centres the scaled window', () => {
    expect(placeWindow(1386, 1040, 0.5)).toEqual({x: 346.5, y: 260})
    expect(placeWindow(1386, 1040, 1)).toEqual({x: 0, y: 0})
    expect(placeWindow(1386, 1040, 2)).toEqual({x: -693, y: -520})
  })

  it('mutes only on ?sound=0', () => {
    expect(soundOn('')).toBe(true)
    expect(soundOn('?sound=1')).toBe(true)
    expect(soundOn('?scale=1&sound=0')).toBe(false)
  })
})

describe('Skew', () => {
  const local = () => {
    const c = {t: 1000, now: () => c.t}
    return c
  }

  it('is 0 before the first sample', () => {
    expect(new Skew(local()).value).toBe(0)
  })

  it('takes the largest sample: the least network delay', () => {
    const c = local()
    const s = new Skew(c)
    s.add(c.t + 500 - 20) // 20 ms on the way
    s.add(c.t + 500 - 3)
    s.add(c.t + 500 - 50)
    expect(s.value).toBe(497)
    s.add(NaN)
    expect(s.value).toBe(497)
  })

  it('forgets samples older than 60 s', () => {
    const c = local()
    const s = new Skew(c)
    s.add(c.t + 100) // best, early
    c.t += 30_000
    s.add(c.t + 40)
    c.t += SKEW_WINDOW - 30_000 + 1
    expect(s.value).toBe(40)
    c.t += 30_000
    expect(s.value).toBe(0)
  })

  it('gives a clock on the server scale', () => {
    const c = local()
    const s = new Skew(c)
    s.add(c.t - 250)
    expect(s.clock().now()).toBe(750)
    c.t = 2000
    expect(s.clock().now()).toBe(1750)
  })
})

class FakeSource implements EventSourceLike {
  readyState = 0
  onopen: ((ev: Event) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  closed = false
  private listeners = new Map<string, ((ev: MessageEvent) => void)[]>()
  constructor(public url: string) {}
  addEventListener(type: string, cb: (ev: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), cb])
  }
  close() {
    this.closed = true
    this.readyState = 2
  }
  open() {
    this.readyState = 1
    this.onopen?.(new Event('open'))
  }
  emit(type: string, data: unknown) {
    const ev = new MessageEvent(type, {data: typeof data === 'string' ? data : JSON.stringify(data)})
    for (const cb of this.listeners.get(type) ?? []) cb(ev)
  }
  fail(closed: boolean) {
    this.readyState = closed ? 2 : 0
    this.onerror?.(new Event('error'))
  }
}

function harness() {
  const sources: FakeSource[] = []
  const timers: {cb: () => void; ms: number}[] = []
  const states: number[] = []
  const ats: number[] = []
  const close = followStream(
    '/events',
    {state: (st) => states.push(st.version), at: (t) => ats.push(t)},
    {
      open: (u) => {
        const s = new FakeSource(u)
        sources.push(s)
        return s
      },
      setTimeout: (cb, ms) => timers.push({cb, ms}),
      clearTimeout: vi.fn(),
    },
  )
  const st = (version: number) => ({...makeState(), version})
  return {sources, timers, states, ats, close, st}
}

describe('followStream', () => {
  it('takes the snapshot, then only newer states', () => {
    const h = harness()
    const s = h.sources[0]
    expect(s.url).toBe('/events')
    s.open()
    s.emit('state', h.st(5))
    s.emit('state', h.st(4))
    s.emit('state', h.st(5))
    s.emit('state', h.st(7))
    expect(h.states).toEqual([5, 5, 7])
  })

  it('takes the first state after a reconnect even when its version restarted', () => {
    const h = harness()
    const s = h.sources[0]
    s.open()
    s.emit('state', h.st(40))
    s.fail(false) // the browser reconnects by itself
    s.open()
    s.emit('state', h.st(2)) // the app restarted
    s.emit('state', h.st(1))
    s.emit('state', h.st(3))
    expect(h.states).toEqual([40, 2, 3])
    expect(h.sources).toHaveLength(1)
  })

  it('reports the server time of state and time events', () => {
    const h = harness()
    const s = h.sources[0]
    s.open()
    s.emit('state', {...h.st(1), at: 111})
    s.emit('time', {at: 222})
    s.emit('time', {})
    expect(h.ats).toEqual([111, 222])
  })

  it('ignores broken data', () => {
    const h = harness()
    const s = h.sources[0]
    s.open()
    s.emit('state', 'not json')
    s.emit('state', 'null')
    s.emit('state', {at: 1})
    s.emit('time', '[')
    expect(h.states).toEqual([])
    expect(h.ats).toEqual([1])
  })

  it('opens a new source after the browser gave up', () => {
    const h = harness()
    h.sources[0].open()
    h.sources[0].emit('state', h.st(9))
    h.sources[0].fail(true)
    expect(h.sources[0].closed).toBe(true)
    expect(h.timers).toHaveLength(1)
    expect(h.timers[0].ms).toBe(1000)
    h.timers[0].cb()
    expect(h.sources).toHaveLength(2)
    h.sources[1].open()
    h.sources[1].emit('state', h.st(1))
    expect(h.states).toEqual([9, 1])
  })

  it('stops on close: no reopen, source closed', () => {
    const h = harness()
    const s = h.sources[0]
    h.close()
    expect(s.closed).toBe(true)
    s.fail(true)
    expect(h.timers).toHaveLength(0)
  })

  it('cancels a pending reopen on close', () => {
    const h = harness()
    h.sources[0].fail(true)
    expect(h.timers).toHaveLength(1)
    h.close()
    h.timers[0].cb()
    expect(h.sources).toHaveLength(1)
  })

  it('defaults to EventSource and real timers', () => {
    const made: string[] = []
    const ES = vi.fn(function (this: any, u: string) {
      made.push(u)
      this.readyState = 0
      this.addEventListener = () => {}
      this.close = vi.fn()
    })
    vi.stubGlobal('EventSource', ES)
    try {
      const close = followStream('/x', {state: () => {}})
      expect(made).toEqual(['/x'])
      close()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
