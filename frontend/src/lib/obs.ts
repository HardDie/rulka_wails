// The OBS page of the panel (ADR 017 §11). Pure: the server status as Go
// sends it, the status label, the source size and the preview URL. Enabled and port are
// part of the settings form (lib/form.ts); bindings.Overlay is called
// from backend.ts.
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

// Until Go answers: the defaults of overlay.Default().
// app_test.go checks the numbers.
export const OBS_DEFAULT: ObsStatus = {
  state: 'stopped',
  host: '127.0.0.1',
  port: 4747,
  url: 'http://127.0.0.1:4747/',
  error: '',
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

// The "Size" card (ADR 025): a helper for the numbers to type into the
// OBS source. The page follows the source by itself; nothing is saved.
export interface SourceSize {
  width: number
  height: number
}
export type Shape = '16:9' | '4:3' | 'custom'

export const PRESETS: Record<Exclude<Shape, 'custom'>, SourceSize> = {
  '16:9': {width: 1920, height: 1080},
  '4:3': {width: 1440, height: 1080},
}

// Limits of the custom size, as of an OBS Browser Source.
export const SIZE_RANGE = [1, 8192] as const

// The allowed range when `v` is not a valid side, for UiNumber.
export function sizeError(v: number): readonly [number, number] | undefined {
  return Number.isInteger(v) && v >= SIZE_RANGE[0] && v <= SIZE_RANGE[1] ? undefined : SIZE_RANGE
}

// The preview pane takes the source's aspect; the page in it does the rest.
// An invalid size keeps `cur`.
export function previewSize(s: SourceSize, cur: SourceSize): SourceSize {
  return sizeError(s.width) || sizeError(s.height) ? cur : s
}

// The page URL for the preview iframe, or null for the placeholder.
// Only while the server runs; the iframe exists only while the OBS page
// is open. `?sound=0` so the window does not play every clip twice
// (ADR 015 §17.5).
export function previewUrl(s: ObsStatus): string | null {
  if (s.state !== 'running' || !s.url) return null
  try {
    const u = new URL(s.url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    u.searchParams.set('sound', '0')
    return u.href
  } catch {
    return null
  }
}
