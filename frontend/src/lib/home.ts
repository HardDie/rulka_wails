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
