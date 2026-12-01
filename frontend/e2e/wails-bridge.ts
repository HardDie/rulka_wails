// The Wails globals backed by real Go (P5.1): the e2eserver bridge
// (internal/overlay/e2eserver/bridge.go) runs one app session per test.
// Runs in the page before any app script, like wails-mock.ts.
// `window.go.bindings.{Roulette,Settings,Overlay}.X(...)` is a POST to the
// session's /call/{struct}/X; a Go error rejects with its text, as in
// Wails. `window.runtime.EventsOnMultiple` gets the session's events
// from SSE. Calls wait for the stream to open, so no event is lost.
// Other runtime functions do nothing.
export interface BridgeOptions {
  // The session URL: http://127.0.0.1:{bridge}/s/{id}
  session: string
}

export function installWailsBridge({session}: BridgeOptions): void {
  const w = window as any
  const listeners = new Map<string, Set<(...a: unknown[]) => void>>()
  const es = new EventSource(`${session}/events`)
  const open = new Promise<void>((resolve) => es.addEventListener('open', () => resolve(), {once: true}))
  es.onmessage = (m) => {
    const ev = JSON.parse(m.data) as {name: string; data: unknown[] | null}
    for (const cb of [...(listeners.get(ev.name) ?? [])]) cb(...(ev.data ?? []))
  }
  const noop = () => {}
  w.runtime = new Proxy({}, {
    get: (_t, name) => name === 'EventsOnMultiple'
      ? (event: string, cb: (...a: unknown[]) => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event)!.add(cb)
        return () => listeners.get(event)!.delete(cb)
      }
      : noop,
  })
  const calls: string[] = []
  w.__bridgeCalls = calls
  const binding = (struct: string) => new Proxy({}, {
    get: (_t, name: string) => async (...args: unknown[]) => {
      calls.push(`${struct}.${name}`)
      await open
      const res = await fetch(`${session}/call/${struct}/${name}`, {method: 'POST', body: JSON.stringify(args)})
      if (!res.ok) throw `${struct}.${name}: ${res.status} ${await res.text()}`
      const out = await res.json() as {result: unknown; error?: string}
      if (out.error) throw out.error
      return out.result
    },
  })
  w.go = {bindings: {Roulette: binding('Roulette'), Settings: binding('Settings'), Overlay: binding('Overlay')}}
}
