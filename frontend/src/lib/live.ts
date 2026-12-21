// Live settings (ADR 024): Preview, Discard and Save reach Go one at a
// time, in call order, so a late preview never undoes a Discard or a Save.
// A preview still waiting is replaced by the newest one; Discard and Save
// drop it. Pure: the calls are passed in.

export interface LiveApi<C, F> {
  preview(c: C): Promise<unknown>
  discard(): Promise<F | null>
  save(f: F): Promise<F>
}

export interface Live<C, F> {
  preview(c: C): void
  discard(): Promise<F | null>
  save(f: F): Promise<F>
}

export function live<C, F>(api: LiveApi<C, F>): Live<C, F> {
  let tail: Promise<unknown> = Promise.resolve()
  // The waiting preview; `c` is cleared when Discard or Save drops it.
  let slot: {c?: C} | null = null

  const run = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = tail.then(fn)
    tail = p.catch(() => undefined)
    return p
  }
  const drop = () => {
    if (slot) delete slot.c
    slot = null
  }

  return {
    preview(c) {
      if (slot) {
        slot.c = c
        return
      }
      const s: {c?: C} = (slot = {c})
      void run(async () => {
        if (slot === s) slot = null
        if (s.c !== undefined) await api.preview(s.c)
      })
    },
    discard() {
      drop()
      return run(() => api.discard())
    },
    save(f) {
      drop()
      return run(() => api.save(f))
    },
  }
}
