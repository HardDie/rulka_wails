// Auto-roll timer controls (TriggerTimer and Period, Mechanics §9).
// Go owns the timer (internal/autoroll, ADR 014); this module turns its
// state into field texts, icons and sounds, and typed text into fields.
import type {autoroll} from '../../wailsjs/go/models'
import rollButton from '../assets/icons/rollButton.png'
import pauseButton from '../assets/icons/pauseButton.png'
import revertedDirection from '../assets/icons/revertedDirection.png'
import forwardDirection from '../assets/icons/forwardDirection.png'

export type TimerState = autoroll.State

// Days, hours, minutes, seconds: the four input fields.
export type Fields = [number, number, number, number]

// Each field is an integer TMP_InputField of 2 chars.
export const FIELD_CHARS = 2

// Timer before the first state: CustomTimer.Start, counting up.
export const TIMER_IDLE: TimerState = {
  running: false, forward: true, clock: [0, 0, 0, 0], period: [0, 0, 0, 0], event: '', seq: 0,
}

// SetFields: ToString("D2"); a negative value keeps its sign ("-01").
export function formatField(n: number): string {
  const s = String(Math.abs(n)).padStart(2, '0')
  return n < 0 ? '-' + s : s
}

// Field texts of `f`; missing ones are "00".
export function formatFields(f: readonly number[] | null | undefined): string[] {
  return [0, 1, 2, 3].map((i) => formatField(f?.[i] ?? 0))
}

// Typed text: digits only, at most 2. Empty reads as 0 (int.TryParse).
export function parseField(text: string): {text: string; value: number} {
  const t = text.replace(/\D/g, '').slice(0, FIELD_CHARS)
  return {text: t, value: t === '' ? 0 : Number(t)}
}

// `f` with field `i` set to `v`.
export function withField(f: readonly number[] | null | undefined, i: number, v: number): Fields {
  const out: Fields = [f?.[0] ?? 0, f?.[1] ?? 0, f?.[2] ?? 0, f?.[3] ?? 0]
  out[i] = v
  return out
}

// Play button: rollButton while paused, pauseButton while running.
export function playIcon(t: TimerState): string {
  return t.running ? pauseButton : rollButton
}

// Direction toggle (ToggleImage): on (counting up) shows revertedDirection.
export function directionIcon(t: TimerState): string {
  return t.forward ? revertedDirection : forwardDirection
}

// Common clips the timer plays (GlobalConfig.commonClips).
export type CommonClip = 'TimerStart' | 'TimerStop' | 'ButtonClick'

// Sound of each event. A manual stop is silent: its ClickSound ID
// (SOUND_TIMER_STOP_TXT) is not in the image module's store.
const EVENT_CLIPS: Record<string, CommonClip | undefined> = {
  start: 'TimerStart',
  pause: 'ButtonClick',
  end: 'TimerStop',
}

/**
 * TimerSounds picks the clip for each new timer event. The first state
 * only sets the baseline: a reload plays nothing.
 */
export class TimerSounds {
  private seq: number | null = null

  next(t: TimerState | null | undefined): CommonClip | null {
    if (!t) return null
    const prev = this.seq
    this.seq = t.seq
    if (prev === null || t.seq <= prev) return null
    return EVENT_CLIPS[t.event] ?? null
  }
}
