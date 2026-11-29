// Stand-ins for the globals that the Wails webview injects.
// Under plain `vite dev` they do not exist, so bindings would throw.
// Runs in the page before any app script; `state` is what State() returns.
export function installWailsMock(state: unknown): void {
  const noop = () => {}
  const w = window as any
  w.runtime = new Proxy({}, {
    get: (_t, name) => name === 'EventsOnMultiple' ? () => noop : noop,
  })
  // bindings.Roulette: State() resolves to `state`, every other method to null.
  w.go = {
    bindings: {
      Roulette: new Proxy({}, {
        get: (_t, name) => () => Promise.resolve(name === 'State' ? state : null),
      }),
    },
  }
}
