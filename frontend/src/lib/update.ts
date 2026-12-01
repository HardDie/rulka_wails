// The update panel of Home (P8.5, ADR 021). Pure: the updater status as
// Go sends it (bindings.UpdateStatus) and what the panel shows for it.
// bindings.Update is called from backend.ts; Go owns the state.

// bindings.Update* states.
export const UPDATE_STATES = ['idle', 'checking', 'upToDate', 'available', 'downloading', 'ready', 'error', 'dev'] as const
export type UpdateState = (typeof UPDATE_STATES)[number]

// bindings.UpdateStatus.
export interface UpdateStatus {
  state: UpdateState
  // Running version: "X.Y.Z" or "dev".
  current: string
  // Newest release, once checked.
  latest: string
  // Release page of `latest`.
  notesUrl: string
  // Archive bytes while downloading; total is -1 when unknown.
  done: number
  total: number
  // Last failure, in the error state.
  error: string
}

// Until Go answers.
export const UPDATE_DEFAULT: UpdateStatus = {
  state: 'idle', current: '', latest: '', notesUrl: '', done: 0, total: 0, error: '',
}

const str = (x: unknown) => (typeof x === 'string' ? x : '')
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)

// Accepts a status from Go; anything else keeps `cur`.
export function asUpdate(x: unknown, cur: UpdateStatus): UpdateStatus {
  const s = x as Record<string, unknown> | null
  if (!s || typeof s !== 'object' || !(UPDATE_STATES as readonly unknown[]).includes(s.state)) return cur
  return {
    state: s.state as UpdateState,
    current: str(s.current),
    latest: str(s.latest),
    notesUrl: str(s.notesUrl),
    done: num(s.done, 0),
    total: num(s.total, 0),
    error: str(s.error),
  }
}

// "X.Y.Z" or "vX.Y.Z" as numbers, as internal/update.ParseVersion.
export function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m ? m.slice(1).map(Number) : null
}

// True when `a` is a higher release than `b`.
export function isNewer(a: string, b: string): boolean {
  const x = parseVersion(a)
  const y = parseVersion(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

// The Home corner text: "v0.2.0"; a dev build (not X.Y.Z) is "dev";
// nothing until Go answers.
export function versionLabel(v: string | null | undefined): string {
  if (!v) return ''
  const p = parseVersion(v)
  return p ? `v${p.join('.')}` : 'dev'
}

// Opening the panel checks once, while nothing was asked yet.
export function needsCheck(s: UpdateStatus): boolean {
  return s.state === 'idle'
}

// Download progress in whole percent; null when the size is unknown.
export function percent(s: UpdateStatus): number | null {
  if (s.state === 'ready') return 100
  if (s.state !== 'downloading' || s.total <= 0) return null
  return Math.max(0, Math.min(100, Math.floor((s.done / s.total) * 100)))
}

// Bytes in MB (2^20) with one decimal: "3.8".
export function formatMB(bytes: number): string {
  return (Math.max(0, bytes) / 1048576).toFixed(1)
}

// "1.9 / 3.8" or, with an unknown size, "1.9". The unit is PORT_UPDATE_MB.
export function progressMB(s: UpdateStatus): string {
  return s.total > 0 ? `${formatMB(s.done)} / ${formatMB(s.total)}` : formatMB(s.done)
}

export type UpdateAction = 'check' | 'download' | 'cancel' | 'restart'

export interface UpdateButton {
  action: UpdateAction
  // data-el of the button.
  el: string
  // i18n key of the label.
  label: string
  primary: boolean
}

// What the panel shows for a status.
export interface UpdateView {
  // i18n key of the message.
  message: string
  // Shown after the message: a version or an error text.
  value: string
  // Release page, as plain text.
  notes: string
  // The progress bar.
  progress: boolean
  buttons: UpdateButton[]
}

const CHECK: UpdateButton = {action: 'check', el: 'UpdateCheck', label: 'PORT_UPDATE_CHECK', primary: false}
const DOWNLOAD: UpdateButton = {action: 'download', el: 'UpdateDownload', label: 'PORT_UPDATE_DOWNLOAD', primary: true}
const CANCEL: UpdateButton = {action: 'cancel', el: 'UpdateCancel', label: 'PORT_UPDATE_CANCEL', primary: false}
const RESTART: UpdateButton = {action: 'restart', el: 'UpdateRestart', label: 'PORT_UPDATE_RESTART', primary: true}

// Retry repeats the step that failed: a download once a newer release
// was found (Go keeps it), else the check.
export function retryAction(s: UpdateStatus): UpdateAction {
  return isNewer(s.latest, s.current) ? 'download' : 'check'
}

export function updateView(s: UpdateStatus): UpdateView {
  const v = {message: '', value: '', notes: '', progress: false, buttons: [] as UpdateButton[]}
  switch (s.state) {
    case 'dev':
      return {...v, message: 'PORT_UPDATE_DEV'}
    case 'checking':
      return {...v, message: 'PORT_UPDATE_CHECKING'}
    case 'upToDate':
      return {...v, message: 'PORT_UPDATE_UP_TO_DATE', value: versionLabel(s.current), buttons: [CHECK]}
    case 'available':
      return {...v, message: 'PORT_UPDATE_AVAILABLE', value: versionLabel(s.latest), notes: s.notesUrl, buttons: [DOWNLOAD]}
    case 'downloading':
      return {...v, message: 'PORT_UPDATE_DOWNLOADING', value: versionLabel(s.latest), progress: true, buttons: [CANCEL]}
    case 'ready':
      return {...v, message: 'PORT_UPDATE_READY', value: versionLabel(s.latest), progress: true, buttons: [RESTART]}
    case 'error':
      return {
        ...v,
        message: 'PORT_UPDATE_ERROR',
        value: s.error,
        buttons: [{action: retryAction(s), el: 'UpdateRetry', label: 'PORT_UPDATE_RETRY', primary: false}],
      }
    default:
      return {...v, message: 'PORT_UPDATE_IDLE', buttons: [CHECK]}
  }
}
