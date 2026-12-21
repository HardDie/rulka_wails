// Roulette state types and image URLs, without any Wails import.
// The app window and the OBS page (P4) both draw from these.
import type {config, roulette} from '../../wailsjs/go/models'

// An image entry (internal/roulette.Entry). The OBS stream leaves out
// `path` (ADR 015 §8.5); the window gets it.
export type Entry = Omit<roulette.Entry, 'path'> & {path?: string}

// Strip with path-free retained entries on the OBS page.
export type Strip = Omit<roulette.Strip, 'retained'> & {retained: Entry[]}

// Roulette state pushed by Go (internal/roulette.State).
// The OBS stream also leaves out `lastFolder`.
export type State = Omit<roulette.State, 'items' | 'strip' | 'lastFolder'> & {
  items: Entry[]
  strip: Strip
  lastFolder?: string
}
export type Config = config.Config

// URL path of loaded images (media.Prefix). app_test.go checks it.
export const IMAGE_PREFIX = '/img/'

// URL path of the user's sound files (media.SoundPrefix). app_test.go checks it.
export const SOUND_PREFIX = '/sound/'

// URL of the image of entry `id` (media.URL).
export function imageUrl(id: number): string {
  return IMAGE_PREFIX + id
}

// Reports whether `next` should replace `cur`: snapshots and events can
// arrive out of order, and `version` grows with every change.
export function newer(cur: State | null, next: State | null | undefined): next is State {
  return !!next && (!cur || next.version >= cur.version)
}
