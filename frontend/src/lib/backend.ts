// Names shared with the Go side. app_test.go checks they match.
import {EventsOn} from '../../wailsjs/runtime/runtime'
import * as Roulette from '../../wailsjs/go/bindings/Roulette'
import * as Settings from '../../wailsjs/go/bindings/Settings'
import * as Overlay from '../../wailsjs/go/bindings/Overlay'
import * as Update from '../../wailsjs/go/bindings/Update'
import {isLanguage} from './i18n'
import {newer, type State} from './model'
import {OBS_DEFAULT, asStatus, type ObsStatus} from './obs'
import {UPDATE_DEFAULT, asUpdate, type UpdateStatus} from './update'
import type {Form} from './form'
import type {Config} from './model'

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

// Roulette actions (bindings.Roulette). The new state arrives as an event.
export const roulette = {
  spin: () => drop(Roulette.Spin()),
  stop: () => drop(Roulette.Stop()),
  regenerate: () => drop(Roulette.Regenerate()),
  // DeleteCurrentElementButton (DeleteWinnerRelatedContent).
  deleteWinner: () => drop(Roulette.DeleteWinner()),
  // A click on a Closed-mode cell (CellCover.OnPointerClick).
  toggleCover: (cell: number) => drop(Roulette.ToggleCover(cell)),
}

// The settings form (bindings.Settings, ADR 017 §7): config, language
// and overlay. Go applies and writes a whole form in one Save.
const asForm = (f: unknown): Form | null => {
  const x = f as Form | null
  return x && typeof x === 'object' && x.config && isLanguage(x.language) && x.overlay ? x : null
}

export const settings = {
  // The form Go holds; null when the call fails.
  get: (): Promise<Form | null> =>
    Promise.resolve()
      .then(() => Settings.Get())
      .then(asForm, () => null),
  // The sound file picker (ADR 022): the chosen path; '' on cancel or failure.
  pickSound: (): Promise<string> =>
    Promise.resolve()
      .then(() => Settings.PickSound())
      .then((p) => (typeof p === 'string' ? p : ''), () => ''),
  // Applies a draft config without writing it (ADR 024); errors are dropped.
  preview: (c: Config): Promise<void> =>
    Promise.resolve()
      .then(() => Settings.Preview(c as unknown as Parameters<typeof Settings.Preview>[0]))
      .then(() => undefined, () => undefined),
  // Applies the saved config again; the saved form, null when the call fails.
  discard: (): Promise<Form | null> =>
    Promise.resolve()
      .then(() => Settings.Discard())
      .then(asForm, () => null),
  // Applies and writes `f`; resolves to the form Go now holds.
  // Rejects with Go's error text (bad value, write failure).
  save: (f: Form): Promise<Form> =>
    Promise.resolve()
      .then(() => Settings.Save(f as unknown as Parameters<typeof Settings.Save>[0]))
      .then(
        (x) => asForm(x) ?? Promise.reject(new Error('bad form from Go')),
        (e) => Promise.reject(e instanceof Error ? e : new Error(String(e))),
      ),
}

// Wails event with every overlay server status (bindings.OverlayStatusEvent).
export const OVERLAY_STATUS_EVENT = 'overlay:status'

// OBS overlay server (bindings.Overlay, ADR 016): the live parts.
// Enabled and port are part of the settings form.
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
  // Go puts the URL on the clipboard; true when it did.
  copyUrl: (): Promise<boolean> =>
    Promise.resolve()
      .then(() => Overlay.CopyURL())
      .then(() => true, () => false),
}

// Wails event with every updater status (bindings.UpdateStatusEvent).
export const UPDATE_STATUS_EVENT = 'update:status'

// Self-update (bindings.Update, ADR 021). Go owns the state; the results
// arrive as UPDATE_STATUS_EVENT, so the calls drop theirs.
export const update = {
  // main.AppVersion: "X.Y.Z" or "dev"; '' when the call fails.
  version: (): Promise<string> =>
    Promise.resolve()
      .then(() => Update.Version())
      .then((v) => (typeof v === 'string' ? v : ''), () => ''),
  // Calls `cb` with the current status and every change.
  // Returns the unsubscribe function.
  watch(cb: (st: UpdateStatus) => void): () => void {
    let cur = UPDATE_DEFAULT
    let pushed = false
    const off = EventsOn(UPDATE_STATUS_EVENT, (x: unknown) => {
      pushed = true
      cb((cur = asUpdate(x, cur)))
    })
    Promise.resolve()
      .then(() => Update.Status())
      .then((x) => !pushed && cb((cur = asUpdate(x, cur))), () => {})
    return off
  },
  check: () => drop(Promise.resolve().then(() => Update.Check())),
  download: () => drop(Promise.resolve().then(() => Update.Download())),
  cancel: () => drop(Promise.resolve().then(() => Update.Cancel())),
  restart: () => drop(Promise.resolve().then(() => Update.Restart())),
}
