// Stand-ins for the globals that the Wails webview injects.
// Under plain `vite dev` they do not exist, so bindings would throw.
// Runs in the page before any app script.
export function installWailsMock(): void {
  const noop = () => {}
  const w = window as any
  w.runtime = new Proxy({}, {
    get: (_t, name) => name === 'EventsOnMultiple' ? () => noop : noop,
  })
  // bindings.Roulette: every method resolves to null.
  w.go = {
    bindings: {
      Roulette: new Proxy({}, {get: () => () => Promise.resolve(null)}),
    },
  }
}
