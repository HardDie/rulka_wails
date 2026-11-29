// Roulette state types and image URLs, without any Wails import.
// The app window and the OBS page (P4) both draw from these.
import type {config, roulette} from '../../wailsjs/go/models'

// Roulette state pushed by Go (internal/roulette.State).
export type State = roulette.State
export type Entry = roulette.Entry
export type Config = config.Config

// URL path of loaded images (media.Prefix). app_test.go checks it.
export const IMAGE_PREFIX = '/img/'

// URL of the image of entry `id` (media.URL).
export function imageUrl(id: number): string {
  return IMAGE_PREFIX + id
}
