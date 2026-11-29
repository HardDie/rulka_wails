// Names shared with the Go side. app_test.go checks they match.
import {EventsOn} from '../../wailsjs/runtime/runtime'
import {State as getState} from '../../wailsjs/go/bindings/Roulette'
import type {State} from './model'

export type {State} from './model'
export {IMAGE_PREFIX, imageUrl} from './model'

// Wails event with every new roulette state (bindings.StateEvent).
export const STATE_EVENT = 'roulette:state'

// Calls `cb` with every new state; returns the unsubscribe function.
// Get the first state with the `State()` binding.
export function onState(cb: (st: State) => void): () => void {
  return EventsOn(STATE_EVENT, cb)
}

// Reports whether `next` should replace `cur`: snapshots and events can
// arrive out of order, and `version` grows with every change.
export function newer(cur: State | null, next: State | null | undefined): next is State {
  return !!next && (!cur || next.version >= cur.version)
}

// Calls `cb` with the first snapshot and every newer state.
// Returns the unsubscribe function.
export function watchState(cb: (st: State) => void): () => void {
  let cur: State | null = null
  const push = (st: State | null | undefined) => {
    if (newer(cur, st)) {
      cur = st
      cb(st)
    }
  }
  const off = onState(push)
  getState().then(push, () => {})
  return off
}
