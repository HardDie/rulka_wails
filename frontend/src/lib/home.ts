// Home page rules (ADR 017 §5): what the cards show and which buttons
// are enabled. Pure: the page reads the roulette state through these.
import type {State} from './model'

// Number of images in the list.
export function imageCount(st: State | null | undefined): number {
  return st?.items?.length ?? 0
}

// Folder of the last successful load; '' before the first one.
export function lastFolder(st: State | null | undefined): string {
  return st?.lastFolder ?? ''
}

// Load and roll buttons: disabled while images load.
export function canLoad(st: State | null | undefined): boolean {
  return !st?.loading
}

// Delete winner: only while the state names a winner.
// Go clears it on a new spin and after a delete.
export function canDeleteWinner(st: State | null | undefined): boolean {
  return !!st?.winner
}

// Images page (ADR 017 §6): Clear needs images and no load running.
export function canClear(st: State | null | undefined): boolean {
  return canLoad(st) && imageCount(st) > 0
}

// Thumbnail smoothing follows the saved image filtering (`filtation`).
export function thumbRendering(st: State | null | undefined): 'auto' | 'pixelated' {
  return st?.config?.imageParameters?.filtation ? 'auto' : 'pixelated'
}
