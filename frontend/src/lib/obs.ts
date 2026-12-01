// The OBS page of the panel (ADR 017 §11). Pure: the server status as Go
// sends it, the status label and the preview URL. Enabled and port are
// part of the settings form (lib/form.ts); bindings.Overlay is called
// from backend.ts.
import {WORK_HEIGHT, WORK_WIDTH} from './overlay'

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

// The preview pane: the work window's aspect at the card's width, so the
// page fits its window into it as into a 1386 x 1040 OBS source.
export const PREVIEW_ASPECT = `${WORK_WIDTH} / ${WORK_HEIGHT}`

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
