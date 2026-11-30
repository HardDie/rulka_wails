// Names shared with the Go side. app_test.go checks they match.
import {EventsOn} from '../../wailsjs/runtime/runtime'
import * as Roulette from '../../wailsjs/go/bindings/Roulette'
import * as Global from '../../wailsjs/go/bindings/Global'
import * as Overlay from '../../wailsjs/go/bindings/Overlay'
import {isLanguage, setLanguage, type Language} from './i18n'
import {newer, type State} from './model'
import {OBS_DEFAULT, asStatus, type ObsSettings, type ObsStatus} from './obs'

export type {State} from './model'
export {IMAGE_PREFIX, imageUrl} from './model'

// Wails event with every new roulette state (bindings.StateEvent).
export const STATE_EVENT = 'roulette:state'

// Calls `cb` with every new state; returns the unsubscribe function.
// Get the first state with the `State()` binding.
export function onState(cb: (st: State) => void): () => void {
  return EventsOn(STATE_EVENT, cb)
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

// Wails event with every overlay server status (bindings.OverlayStatusEvent).
export const OVERLAY_STATUS_EVENT = 'overlay:status'

// OBS overlay server (bindings.Overlay, ADR 016). Go saves overlay.json.
export const obs = {
  // Calls `cb` with the current status and every change.
  // Returns the unsubscribe function.
  watch(cb: (st: ObsStatus) => void): () => void {
    let cur = OBS_DEFAULT
    let pushed = false
    const off = EventsOn(OVERLAY_STATUS_EVENT, (x: unknown) => {
      pushed = true
      cb((cur = asStatus(x, cur)))
    })
    Promise.resolve()
      .then(() => Overlay.Status())
      .then((x) => !pushed && cb((cur = asStatus(x, cur))), () => {})
    return off
  },
  // overlay.json now; null when the call fails.
  settings: (): Promise<ObsSettings | null> =>
    Promise.resolve()
      .then(() => Overlay.Settings())
      .then((s) => s as ObsSettings, () => null),
  // The toggle. Failures show in the status.
  setEnabled: (on: boolean) => drop(Promise.resolve().then(() => Overlay.SetEnabled(on))),
  // The port field. Failures show in the status.
  setPort: (p: number) => drop(Promise.resolve().then(() => Overlay.SetPort(p))),
  // Go puts the URL on the clipboard; true when it did.
  copyUrl: (): Promise<boolean> =>
    Promise.resolve()
      .then(() => Overlay.CopyURL())
      .then(() => true, () => false),
}
