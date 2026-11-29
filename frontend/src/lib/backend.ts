// Names shared with the Go side. app_test.go checks they match.
import type {roulette} from '../../wailsjs/go/models'
import {EventsOn} from '../../wailsjs/runtime/runtime'

// Roulette state pushed by Go (internal/roulette.State).
export type State = roulette.State

// Wails event with every new roulette state (bindings.StateEvent).
export const STATE_EVENT = 'roulette:state'

// URL path of loaded images (media.Prefix).
export const IMAGE_PREFIX = '/img/'

// URL of the image of entry `id` (media.URL).
export function imageUrl(id: number): string {
  return IMAGE_PREFIX + id
}

// Calls `cb` with every new state; returns the unsubscribe function.
// Get the first state with the `State()` binding.
export function onState(cb: (st: State) => void): () => void {
  return EventsOn(STATE_EVENT, cb)
}
