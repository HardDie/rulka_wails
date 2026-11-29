// jsdom has no ResizeObserver; Svelte's bind:clientHeight needs one.
// The stub never fires, so measured sizes stay at their fallbacks.
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
