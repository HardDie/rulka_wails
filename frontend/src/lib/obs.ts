// Tab 2: the OBS overlay window (ADR 016). Pure: the toggle and copy
// buttons, port parsing, status view. Go owns the server and
// overlay.json; bindings.Overlay is called from backend.ts.
import type {GridButton} from './contentList'
import {SAVE_BORDER_HOT, VIEWER_BORDER} from './theme'
import {WORK_HEIGHT, WORK_WIDTH} from './overlay'
import usersOn from '../assets/icons/usersOn.png'
import usersOff from '../assets/icons/usersOff.png'
import saveTxt from '../assets/icons/saveTxt.png'

// Port range of internal/overlay (PortMin, PortMax).
// app_test.go checks the numbers.
export const OBS_LIMITS = {
  port: [1024, 65535],
} as const satisfies Record<string, readonly [number, number]>

// Characters of the port field.
export const PORT_CHARS = 5

// overlay.State.
export type ObsState = 'stopped' | 'running' | 'error'

// overlay.Status: the server as the status event carries it.
export interface ObsStatus {
  state: ObsState
  host: string
  port: number
  // Page URL for OBS; an unspecified host shows 127.0.0.1.
  url: string
  // Last start or port-change failure; empty when fine.
  error: string
}

// overlay.Settings: overlay.json.
export interface ObsSettings {
  enabled: boolean
  port: number
  host: string
}

// Until Go answers: the defaults of overlay.Default().
export const OBS_DEFAULT: ObsStatus = {
  state: 'stopped',
  host: '127.0.0.1',
  port: 4747,
  url: 'http://127.0.0.1:4747/',
  error: '',
}

// Buttons on the 68 px grid, row 0.
export const OBS_BUTTONS = {
  toggle: {el: 'ObsToggle', icon: usersOff, tooltip: 'PORT_TOOLTIP_OBS_TOGGLE', col: 0, row: 0},
  copy: {el: 'CopyUrl', icon: saveTxt, tooltip: 'PORT_TOOLTIP_OBS_COPY_URL', col: 1, row: 0},
} satisfies Record<string, GridButton>

// The toggle: a yellow frame when on, grey when off (Rulka's On/Off pairs).
export function toggleButton(enabled: boolean): GridButton {
  return {...OBS_BUTTONS.toggle, icon: enabled ? usersOn : usersOff}
}

export function validPort(n: number): boolean {
  return Number.isInteger(n) && n >= OBS_LIMITS.port[0] && n <= OBS_LIMITS.port[1]
}

export interface ParsedPort {
  // Text the field shows: digits only, PORT_CHARS at most.
  text: string
  // The port, or null when the text is empty or out of range.
  port: number | null
}

// What the user typed. Unlike the config fields nothing is clamped:
// a port is sent only when it is valid and the user commits it.
export function parsePort(raw: string): ParsedPort {
  const text = raw.replace(/[^0-9]/g, '').slice(0, PORT_CHARS)
  const n = Number(text)
  return {text, port: text !== '' && validPort(n) ? n : null}
}

// The port to send on Enter or blur; null: nothing to send.
export function commitPort(raw: string, current: number): number | null {
  const {port} = parsePort(raw)
  return port !== null && port !== current ? port : null
}

// Status dot color: green as the work frame, red as the unsaved Save frame.
export const DOT_COLORS: Record<ObsState, string> = {
  stopped: '#848484',
  running: VIEWER_BORDER,
  error: SAVE_BORDER_HOT,
}

// i18n key of the status label.
export function statusKey(s: ObsStatus): string {
  return `PORT_OBS_STATUS_${s.state.toUpperCase()}`
}

// Accepts a status from Go; anything else keeps `cur`.
export function asStatus(x: unknown, cur: ObsStatus): ObsStatus {
  const s = x as ObsStatus | null
  if (!s || typeof s !== 'object' || !['stopped', 'running', 'error'].includes(s.state)) return cur
  return {state: s.state, host: s.host ?? '', port: s.port ?? cur.port, url: s.url ?? '', error: s.error ?? ''}
}

// In-app preview (P4.6, ADR 016): the OBS page under the controls, in
// reference px of Windows. The work window's aspect at the window's width,
// so the page fits it as into a 1386 x 1040 OBS source (ADR 015 §16).
export const PREVIEW = {
  top: 272,
  width: 404,
  height: (404 * WORK_HEIGHT) / WORK_WIDTH,
} as const

// The page URL for the preview iframe, or null for the placeholder.
// Only while the server runs and tab 2 is open; `?sound=0` so the
// window does not play every clip twice (ADR 015 §17.5).
export function previewUrl(s: ObsStatus, open: boolean): string | null {
  if (!open || s.state !== 'running' || !s.url) return null
  try {
    const u = new URL(s.url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    u.searchParams.set('sound', '0')
    return u.href
  } catch {
    return null
  }
}
