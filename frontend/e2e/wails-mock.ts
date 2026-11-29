// Stand-ins for the globals that the Wails webview injects.
// Under plain `vite dev` they do not exist, so bindings would throw.
// Runs in the page before any app script.
// `state` is what State() returns; `folder` is what a folder pick loads.
// The content and settings bindings change the state and push it as a
// `roulette:state` event, like the Go service. `window.__wailsCalls` lists
// every binding call. SaveConfig stores the config in localStorage; the next
// page load (reload) starts from it, like the app reading its config file.
export interface MockOptions {
  state: unknown
  folder?: unknown[]
}

export function installWailsMock({state, folder = []}: MockOptions): void {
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
  // Config change: unsaved until SaveConfig, as in internal/roulette.
  const configure = (fn: (c: any) => void) => {
    const before = JSON.stringify(st.config)
    fn(st.config)
    if (JSON.stringify(st.config) !== before) st.unsaved = true
    emit()
  }
  const loaded = {cancelled: false, busy: false, skipped: []}
  const content: Record<string, (...a: any[]) => unknown> = {
    State: () => st,
    OpenFolder: () => ((st.items = structuredClone(folder)), emit(), loaded),
    OpenFile: () => ((st.items = structuredClone(folder.slice(0, 1))), emit(), loaded),
    Remove: (i: number) => (st.items.splice(i, 1), emit(), null),
    Clear: () => ((st.items = []), emit(), null),
    Regenerate: () => (emit(), null),
    Spin: () => true,
    Stop: () => true,
    UpdateConfig: (c: unknown) => (configure((cur) => Object.assign(cur, structuredClone(c))), null),
    Rotate: () => (configure((c) => (c.startRotation = (c.startRotation + 90) % 360)), null),
    SetCellCount: (n: number) => {
      const l = st.layout
      const h = Math.round((l.field - (n - 1) * st.config.cellGap) / n)
      Object.assign(l, {count: n, cellHeight: h, rawCellHeight: h})
      configure((c) => (c.cellHeight = h))
      return null
    },
    SaveConfig: () => {
      localStorage.setItem(SAVED, JSON.stringify(st.config))
      st.unsaved = false
      emit()
      return null
    },
  }

  // bindings.Roulette: the methods above; every other one resolves to null.
  w.go = {
    bindings: {
      Roulette: new Proxy({}, {
        get: (_t, name: string) => (...args: unknown[]) => {
          calls.push([name, ...args])
          return Promise.resolve(content[name] ? content[name](...args) : null)
        },
      }),
    },
  }
}
