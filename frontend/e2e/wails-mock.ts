// Stand-ins for the globals that the Wails webview injects.
// Under plain `vite dev` they do not exist, so bindings would throw.
// Runs in the page before any app script.
// `state` is what State() returns; `folder` is what a folder pick loads,
// from '/home/streamer/Pictures/roulette' (`lastFolder`).
// The content bindings change the state and push it as a
// `roulette:state` event, like the Go service. `window.__wailsCalls` lists
// every binding call. bindings.Settings (ADR 017 §7): Get gives the form;
// Save rejects an unknown language or a bad port, else applies the config
// (recounting the cells on a rotation or field change, as Go does), the
// language and the overlay, and stores all three in localStorage; the next
// page load (reload) starts from them, like the app reading its files.
// DeleteWinner and ToggleCover follow roulette.Service. A spin plan in the
// state ends on a timer at its duration, like Go's finish: offset =
// plan.final, `winner` set, the winner uncovered in Closed mode.
// A delete during a spin uses the rest offset: the mock does not evaluate plans.
// The auto-roll timer follows internal/autoroll as the service ticks it:
// a tick each second after a start; a period hit is Go's Spin, recorded in
// `__wailsCalls` as ['Spin', 'timer']; a count-down ends at zero.
// The overlay follows overlay.Server without a real listener: a port in
// `overlayBusy` fails like a busy one (not a Save error); status changes
// go out as `overlay:status`. CopyURL puts the URL in `window.__wailsClipboard`.
// `window.__wailsPickerCancel = true` makes the next picks cancelled.
// `window.__wailsSaveError = 'text'` makes Settings.Save fail with it.
export interface MockOptions {
  state: unknown
  folder?: unknown[]
  overlayBusy?: number[]
}

export function installWailsMock({state, folder = [], overlayBusy = []}: MockOptions): void {
  const noop = () => {}
  const w = window as any
  const st = state as any
  const SAVED = 'wails-mock:config'
  const saved = localStorage.getItem(SAVED)
  if (st && saved) st.config = JSON.parse(saved)
  w.__wailsState = st
  const listeners = new Map<string, Set<(s: unknown) => void>>()
  const calls: unknown[][] = []
  w.__wailsCalls = calls

  w.runtime = new Proxy({}, {
    get: (_t, name) => name === 'EventsOnMultiple'
      ? (event: string, cb: (s: unknown) => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event)!.add(cb)
        return () => listeners.get(event)!.delete(cb)
      }
      : noop,
  })

  const emit = () => {
    if (!st) return
    st.version = (st.version ?? 0) + 1
    for (const cb of listeners.get('roulette:state') ?? []) cb(structuredClone(st))
  }
  const loaded = {cancelled: false, busy: false, skipped: []}
  // A closed picker: bindings call Clear() and report it.
  const cancelPick = () => ((st.items = []), emit(), {cancelled: true, busy: false, skipped: []})
  // Folder a pick loads from (MOCK_FOLDER in fixtures.ts).
  const MOCK_FOLDER = '/home/streamer/Pictures/roulette'

  // Go's finish: the plan has run out, the strip rests on plan.final.
  const planEnd = () => st.spin.startedAt + st.spin.plan.duration * 1000
  const settle = () => {
    const sp = st.spin
    if (!sp || Date.now() < planEnd()) return
    const cell = st.strip.cells[sp.plan.winner - st.strip.first]
    st.strip.offset = sp.plan.final
    st.spin = null
    st.spinning = st.rolling = false
    st.winner = sp.plan.winner >= 0 ? {cell: sp.plan.winner, item: cell?.item ?? 0} : null
    // AnnounceWinner: Uncover toggles the winner's cover in Closed mode.
    if (cell && st.config.cellMode === 2) cell.open = !cell.open
  }
  // Armed on the first State() call: by then a fake clock is in place
  // (this script runs before Playwright's clock script).
  let armed = false
  const arm = () => {
    if (armed || !st?.spin) return
    armed = true
    setTimeout(() => {
      settle()
      emit()
    }, Math.max(0, planEnd() - Date.now()))
  }
  // Roulette.Central(allowNullContent: true) over the cells on the strip.
  const central = (): number => {
    const l = st.layout
    const step = l.cellHeight + l.gap
    const top = l.field / 2 + l.cellHeight / 2 + l.gap - l.rawCellHeight - l.gap
    let best = 1000
    let found = -1
    st.strip.cells.forEach((_c: unknown, k: number) => {
      const i = st.strip.first + k
      const y = top - i * step + st.strip.offset
      if ((y < 0 || Math.abs(y) < step) && Math.abs(y) < best) {
        best = Math.abs(y)
        found = i
      }
    })
    return found
  }
  // DeleteWinnerRelatedContent: drop the first two list items with the
  // winner's name, empty its cell; other cells keep their images (retained).
  const deleteWinner = () => {
    settle()
    const cell = st.strip.cells[central() - st.strip.first]
    if (!cell || !cell.item) return null
    const known = [...(st.strip.retained ?? []), ...st.items]
    const e = known.find((x: any) => x.id === cell.item)
    for (let n = 0; n < 2; n++) {
      const k = st.items.findIndex((x: any) => x.name === e.name)
      if (k >= 0) st.items.splice(k, 1)
    }
    cell.item = 0
    const shown = new Set(st.strip.cells.map((c: any) => c.item))
    const kept = new Set(st.items.map((x: any) => x.id))
    st.strip.retained = known.filter((x: any, k: number) =>
      shown.has(x.id) && !kept.has(x.id) && known.findIndex((y: any) => y.id === x.id) === k)
    st.winner = null
    emit()
    return e
  }
  const toggleCover = (i: number) => {
    const cell = st.strip.cells[i - st.strip.first]
    if (!cell || st.config.cellMode !== 2) return false
    cell.open = !cell.open
    emit()
    return true
  }
  // Auto-roll timer.
  const timer = () => (st.autoRoll ??= {
    running: false, forward: true, clock: [0, 0, 0, 0], period: [0, 0, 0, 0], event: '', seq: 0,
  })
  const seconds = (f: number[]) => ((f[0] * 24 + f[1]) * 60 + f[2]) * 60 + f[3]
  const split = (n: number) => [n / 86400, (n % 86400) / 3600, (n % 3600) / 60, n % 60].map((x) => Math.trunc(x) || 0)
  const clampFields = (f: number[]) => f.map((v) => Math.min(Math.max(v, 0), 99))
  let cur = 0
  let period = 0
  let begun = false
  let tick: ReturnType<typeof setTimeout> | null = null
  const event = (e: string) => {
    timer().event = e
    timer().seq++
  }
  const halt = () => {
    if (tick) clearTimeout(tick)
    tick = null
  }
  const tickOnce = () => {
    const a = timer()
    cur += a.forward ? 1 : -1
    a.clock = split(cur)
    if (period > 0 && cur % period === 0) calls.push(['Spin', 'timer'])
    if (cur === 0) {
      a.running = false
      event('end')
      tick = null
    } else {
      tick = setTimeout(tickOnce, 1000)
    }
    emit()
  }
  const timerCalls: Record<string, (...a: any[]) => unknown> = {
    TimerToggle: () => {
      const a = timer()
      halt()
      if (a.running) {
        a.running = false
        event('pause')
      } else {
        cur = seconds(a.clock)
        period = seconds(a.period)
        a.period = split(period)
        a.running = begun = true
        event('start')
        tick = setTimeout(tickOnce, 1000)
      }
      emit()
      return timer().event
    },
    TimerStop: () => {
      if (!begun) return false
      halt()
      Object.assign(timer(), {running: false, clock: [0, 0, 0, 0]})
      event('stop')
      emit()
      return true
    },
    TimerSwitchDirection: () => ((timer().forward = !timer().forward), emit(), null),
    SetTimerClock: (...f: number[]) => ((timer().clock = clampFields(f)), emit(), null),
    SetTimerPeriod: (...f: number[]) => ((timer().period = clampFields(f)), emit(), null),
  }
  const content: Record<string, (...a: any[]) => unknown> = {
    ...timerCalls,
    State: () => (arm(), st),
    // A load remembers its folder, like content.Library.
    // `window.__wailsPickerCancel = true`: the picker is closed; the list clears (UC-06).
    OpenFolder: () => (w.__wailsPickerCancel ? cancelPick()
      : ((st.items = structuredClone(folder)), (st.lastFolder = MOCK_FOLDER), emit(), loaded)),
    OpenFile: () => (w.__wailsPickerCancel ? cancelPick()
      : ((st.items = structuredClone(folder.slice(0, 1))), (st.lastFolder = MOCK_FOLDER), emit(), loaded)),
    Remove: (i: number) => (st.items.splice(i, 1), emit(), null),
    Clear: () => ((st.items = []), emit(), null),
    Regenerate: () => (emit(), null),
    Spin: () => true,
    Stop: () => true,
    DeleteWinner: deleteWinner,
    ToggleCover: toggleCover,
  }

  // The overlay server: overlay.json and its status.
  const OVERLAY = 'wails-mock:overlay'
  const ov = {enabled: false, port: 4747, host: '127.0.0.1', ...JSON.parse(localStorage.getItem(OVERLAY) ?? '{}')}
  const pageUrl = (port: number) => `http://127.0.0.1:${port}/`
  const busyError = (port: number) => `overlay listen 127.0.0.1:${port}: bind: address already in use`
  const ostatus = {state: 'stopped', host: ov.host, port: ov.port, url: pageUrl(ov.port), error: ''}
  const setStatus = (state: string, port: number, error = '') => {
    Object.assign(ostatus, {state, port, url: pageUrl(port), error})
    for (const cb of listeners.get('overlay:status') ?? []) cb(structuredClone(ostatus))
  }
  const start = () => (overlayBusy.includes(ov.port) ? setStatus('error', ov.port, busyError(ov.port)) : setStatus('running', ov.port))
  if (ov.enabled) start()
  w.__wailsClipboard = ''
  // overlay.Server.SetPort, then Start or Stop; a busy port only shows in the status.
  const applyOverlay = (o: {enabled: boolean; port: number}) => {
    if (ostatus.state === 'running' && o.port !== ov.port) {
      if (overlayBusy.includes(o.port)) setStatus('running', ov.port, busyError(o.port))
      else {
        ov.port = o.port
        setStatus('running', o.port)
      }
    } else if (ostatus.state !== 'running') {
      ov.port = o.port
      if (ostatus.state === 'error') start()
      else setStatus('stopped', o.port)
    }
    if (o.enabled && ostatus.state === 'stopped') start()
    if (!o.enabled && ostatus.state !== 'stopped') setStatus('stopped', ov.port)
    ov.enabled = o.enabled
    localStorage.setItem(OVERLAY, JSON.stringify(ov))
  }
  const overlayCalls: Record<string, (...a: any[]) => unknown> = {
    Status: () => ({...ostatus}),
    URL: () => ostatus.url,
    CopyURL: () => (w.__wailsClipboard = ostatus.url),
  }

  // bindings.Settings: the form of config, language and overlay.
  const LANGUAGE = 'wails-mock:language'
  const form = () => ({
    config: structuredClone(st.config),
    language: localStorage.getItem(LANGUAGE) ?? 'ru',
    overlay: {enabled: ov.enabled, port: ov.port},
  })
  // roulette.FieldSize and recount, as Go applies a rotation or field change.
  const applyConfig = (c: any) => {
    const old = st.config
    const side = Math.round(c.startRotation / 90) % 2 !== 0
    const f = c.fieldSize
    const field = {w: (side ? 1040 : 1386) - f.left - f.right, h: (side ? 1386 : 1040) - f.top - f.bottom}
    if (c.startRotation !== old.startRotation || JSON.stringify(f) !== JSON.stringify(old.fieldSize)) {
      const n = Math.round(field.h / (Math.max(c.cellHeight, 30) + c.cellGap))
      c.cellHeight = Math.round((field.h - (n - 1) * c.cellGap) / n)
    }
    const count = Math.round(field.h / (Math.max(c.cellHeight, 30) + c.cellGap))
    st.config = c
    st.field = field
    Object.assign(st.layout, {cellHeight: c.cellHeight, rawCellHeight: c.cellHeight, gap: c.cellGap, field: field.h, count})
    localStorage.setItem(SAVED, JSON.stringify(c))
    emit()
  }
  const settingsCalls: Record<string, (...a: any[]) => unknown> = {
    Get: form,
    Save: (f: any) => {
      if (!['ru', 'en'].includes(f.language)) throw new Error(`unknown language "${f.language}"`)
      const p = f.overlay.port
      if (!Number.isInteger(p) || p < 1024 || p > 65535) throw new Error(`port ${p} outside 1024-65535`)
      if (w.__wailsSaveError) throw new Error(w.__wailsSaveError)
      applyConfig(structuredClone(f.config))
      localStorage.setItem(LANGUAGE, f.language)
      applyOverlay(f.overlay)
      return form()
    },
  }

  // bindings.Roulette: the methods above; every other one resolves to null.
  w.go = {
    bindings: {
      Overlay: new Proxy({}, {
        get: (_t, name: string) => (...args: unknown[]) => {
          calls.push([`Overlay.${name}`, ...args])
          try {
            return Promise.resolve(overlayCalls[name] ? overlayCalls[name](...args) : null)
          } catch (e) {
            return Promise.reject(e)
          }
        },
      }),
      Settings: new Proxy({}, {
        get: (_t, name: string) => (...args: unknown[]) => {
          calls.push([`Settings.${name}`, ...args])
          try {
            return Promise.resolve(settingsCalls[name] ? settingsCalls[name](...args) : null)
          } catch (e) {
            return Promise.reject((e as Error).message)
          }
        },
      }),
      Roulette: new Proxy({}, {
        get: (_t, name: string) => (...args: unknown[]) => {
          calls.push([name, ...args])
          return Promise.resolve(content[name] ? content[name](...args) : null)
        },
      }),
    },
  }
}
