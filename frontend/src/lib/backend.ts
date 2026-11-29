// Names shared with the Go side. app_test.go checks they match.
import {EventsOn} from '../../wailsjs/runtime/runtime'
import * as Roulette from '../../wailsjs/go/bindings/Roulette'
import * as Global from '../../wailsjs/go/bindings/Global'
import {isLanguage, setLanguage, type Language} from './i18n'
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
  Roulette.State().then(push, () => {})
  return off
}

// Content list actions (bindings.Roulette). The new state arrives as an event.
// Rulka shows nothing for a busy or skipped load, so the result is dropped.
const drop = (p: Promise<unknown>): Promise<void> => p.then(() => {}, () => {})

export const content = {
  openFile: () => drop(Roulette.OpenFile()),
  openFolder: () => drop(Roulette.OpenFolder()),
  remove: (i: number) => drop(Roulette.Remove(i)),
  clear: () => drop(Roulette.Clear()),
}

// Roulette and settings actions (bindings.Roulette). Go clamps the config,
// applies it and pushes the new state; nothing here keeps a copy.
export const roulette = {
  spin: () => drop(Roulette.Spin()),
  stop: () => drop(Roulette.Stop()),
  rotate: () => drop(Roulette.Rotate()),
  regenerate: () => drop(Roulette.Regenerate()),
  updateConfig: (c: State['config']) => drop(Roulette.UpdateConfig(c)),
  setCellCount: (n: number) => drop(Roulette.SetCellCount(n)),
  saveConfig: () => drop(Roulette.SaveConfig()),
  // DeleteCurrentElementButton (DeleteWinnerRelatedContent).
  deleteWinner: () => drop(Roulette.DeleteWinner()),
  // A click on a Closed-mode cell (CellCover.OnPointerClick).
  toggleCover: (cell: number) => drop(Roulette.ToggleCover(cell)),
}

// Auto-roll timer (bindings.Roulette, ADR 014). Go ticks it and rolls;
// the new state arrives as an event.
type Fields = readonly number[]
export const timer = {
  toggle: () => drop(Roulette.TimerToggle()),
  stop: () => drop(Roulette.TimerStop()),
  switchDirection: () => drop(Roulette.TimerSwitchDirection()),
  setClock: (f: Fields) => drop(Roulette.SetTimerClock(f[0], f[1], f[2], f[3])),
  setPeriod: (f: Fields) => drop(Roulette.SetTimerPeriod(f[0], f[1], f[2], f[3])),
}

// UI language (bindings.Global). Go stores it in global.json (ADR 013).
export const language = {
  // Applies the stored language; Russian stays when the call fails.
  load: (): Promise<void> =>
    Promise.resolve()
      .then(() => Global.Language())
      .then((l) => setLanguage(l), () => {}),
  // A language button: switch at once, Go saves it.
  set: (l: Language): Promise<void> => {
    if (!isLanguage(l)) return Promise.resolve()
    setLanguage(l)
    return drop(Promise.resolve().then(() => Global.SetLanguage(l)))
  },
}
