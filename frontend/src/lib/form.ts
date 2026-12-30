// The settings form and its draft (ADR 017 §7–§10). Pure.
// Go's bindings.Form is the saved shape; App.svelte keeps `base` (the
// last form from Get or Save) and `draft` (what the Settings and OBS
// pages edit). The frontend never clamps: invalid fields block Save.
import type {Config} from './model'
import {isLanguage, type Language} from './i18n'
import {WORK_HEIGHT, WORK_WIDTH} from './overlay'

// bindings.OverlayForm: overlay.json without the host.
export interface OverlayForm {
  enabled: boolean
  port: number
}

// bindings.Form.
export interface Form {
  config: Config
  language: Language
  overlay: OverlayForm
}

// A form being edited. `cellCount` holds a typed count while it is
// invalid; a valid count rewrites the cell height and is dropped.
export interface Draft extends Form {
  cellCount?: number
}

// Input limits as typed: volumes and the arrow size in percent. They mirror
// internal/config/clamp.go and internal/overlay; app_test.go checks them.
export const LIMITS = {
  moveSpeed: [1, 9999],
  acceleration: [0, 9999],
  decceleration: [1, 9999],
  evenMoveTimer: [0, 999],
  cellWidth: [1, 1600],
  cellHeight: [1, 900],
  cellGap: [0, 1600],
  cellCount: [1, 99],
  paddingSide: [0, 500],
  paddingTop: [0, 250],
  fieldSide: [0, 800],
  fieldTop: [0, 500],
  volume: [0, 100],
  arrowSize: [1, 100],
  port: [1024, 65535],
} as const satisfies Record<string, readonly [number, number]>
export type LimitId = keyof typeof LIMITS

// RouletteConfig getter floors (config.CellWidthFloor, CellHeightFloor).
export const CELL_WIDTH_FLOOR = 100
export const CELL_HEIGHT_FLOOR = 30

// ---- Cell count (Go: roulette.FieldSize, config.CellsCount, WithCellsCount) ----

// Unity's Mathf.RoundToInt and Go's math.RoundToEven: halves go to even.
export function roundHalfEven(x: number): number {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

// roulette.FieldSize: the cell area of the rotated work window.
export function fieldSize(c: Config): {w: number; h: number} {
  const side = Math.round(c.startRotation / 90) % 2 !== 0
  const [w, h] = side ? [WORK_HEIGHT, WORK_WIDTH] : [WORK_WIDTH, WORK_HEIGHT]
  const f = c.fieldSize
  return {w: Math.max(w - f.left - f.right, 0), h: Math.max(h - f.top - f.bottom, 0)}
}

// config.CellsCount: cells that fill the field at the config's height.
export function cellsCount(c: Config): number {
  return roundHalfEven(fieldSize(c).h / (Math.max(c.cellHeight, CELL_HEIGHT_FLOOR) + c.cellGap))
}

// config.WithCellsCount: the height that makes n cells fill the field.
export function withCellsCount(c: Config, n: number): Config {
  n = Math.max(LIMITS.cellCount[0], Math.min(n, LIMITS.cellCount[1]))
  const out = structuredClone(c)
  out.cellHeight = roundHalfEven((fieldSize(c).h - (n - 1) * c.cellGap) / n)
  return out
}

// roulette.recount (SetWorkFieldSize): the count at the current height,
// then the height for that count. Go runs it on a rotation or field change.
export function recount(c: Config): Config {
  return withCellsCount(c, cellsCount(c))
}

// ---- Fields ----

const inRange = (v: number, [lo, hi]: readonly [number, number]) => Number.isFinite(v) && v >= lo && v <= hi

// A number field of the Settings or OBS page.
export interface NumField {
  // data-el and error key.
  id: string
  limit: LimitId
  get(d: Draft): number
  // A copy of d with the field set to v (NaN: empty).
  set(d: Draft, v: number): Draft
}

const copy = (d: Draft): Draft => structuredClone(d)

// A plain config number.
function configField(id: keyof Config & LimitId): NumField {
  return {
    id,
    limit: id,
    get: (d) => d.config[id] as number,
    set: (d, v) => {
      const out = copy(d)
      ;(out.config[id] as number) = v
      return out
    },
  }
}

type Side = 'left' | 'right' | 'top' | 'bottom'

function fieldPaddingValid(c: Config): boolean {
  const f = c.fieldSize
  return [f.left, f.right].every((v) => inRange(v, LIMITS.fieldSide)) &&
    [f.top, f.bottom].every((v) => inRange(v, LIMITS.fieldTop))
}

// Image padding (imageParameters.padding) and field padding (fieldSize).
// A field padding change recounts the cells, as Go does, once it is valid.
function sideField(kind: 'padding' | 'field', side: Side): NumField {
  const vertical = side === 'top' || side === 'bottom'
  const limit: LimitId = kind === 'padding'
    ? (vertical ? 'paddingTop' : 'paddingSide')
    : (vertical ? 'fieldTop' : 'fieldSide')
  const pick = (c: Config) => (kind === 'padding' ? c.imageParameters.padding : c.fieldSize)
  return {
    id: `${kind}${side[0].toUpperCase()}${side.slice(1)}`,
    limit,
    get: (d) => pick(d.config)[side],
    set: (d, v) => {
      const out = copy(d)
      pick(out.config)[side] = v
      if (kind === 'field' && fieldPaddingValid(out.config) && inRange(out.config.cellGap, LIMITS.cellGap)) {
        out.config = recount(out.config)
      }
      return out
    },
  }
}

// The derived cell count. A valid count rewrites the height (Go repeats it).
export const CELL_COUNT: NumField = {
  id: 'cellCount',
  limit: 'cellCount',
  get: (d) => d.cellCount ?? shownCount(d.config),
  set: (d, v) => {
    const out = copy(d)
    delete out.cellCount
    if (inRange(v, LIMITS.cellCount) && heightInputsValid(out.config)) {
      out.config = withCellsCount(out.config, v)
    } else {
      out.cellCount = v
    }
    return out
  },
}

function heightInputsValid(c: Config): boolean {
  return inRange(c.cellGap, LIMITS.cellGap) && fieldPaddingValid(c)
}

// The count shown for a config; NaN while its inputs are invalid.
function shownCount(c: Config): number {
  if (!inRange(c.cellHeight, LIMITS.cellHeight) || !heightInputsValid(c)) return NaN
  return cellsCount(c)
}

// Sounds group (ADR 017 §10), top to bottom: the form shows percent.
export const SOUNDS = [
  {id: 'BACKGROUND_MUSIC_IMG', key: 'MUSIC'},
  {id: 'ARROW_SOUND_IMG', key: 'ARROW'},
  {id: 'ROLL_WINNER_IMG', key: 'WINNER'},
  {id: 'SOUND_BUTTON_STOP_CLICK_IMG', key: 'STOP'},
] as const

// Volume of a sound entry; 1 when the entry is missing.
export function volume(c: Config, id: string): number {
  return c.customSounds?.find((s) => s.elementID === id)?.volume ?? 1
}

// Percent shown; NaN stays NaN.
const percent = (v: number) => Math.round(v * 1e4) / 100

// A volume field; a missing entry is added (CustomAudioEditor.ChangeVolume).
export function volumeField(id: string): NumField {
  return {
    id: `volume:${id}`,
    limit: 'volume',
    get: (d) => percent(volume(d.config, id)),
    set: (d, v) => {
      const out = copy(d)
      const sounds = out.config.customSounds ?? []
      const s = sounds.find((x) => x.elementID === id)
      if (s) s.volume = v / 100
      else sounds.push({elementID: id, filePath: '', showElement: false, volume: v / 100})
      out.config.customSounds = sounds
      return out
    },
  }
}

// Sound files (ADR 022): config.SoundExtensions; app_test.go checks them.
export const SOUND_EXTENSIONS = ['.mp3', '.wav', '.ogg'] as const

// The user's file of a sound entry; '' plays the default clip.
export function soundFile(c: Config, id: string): string {
  return c.customSounds?.find((s) => s.elementID === id)?.filePath ?? ''
}

// A copy of d with the sound's file set; '' resets it to the default.
// A missing entry is added at full volume.
export function withSoundFile(d: Draft, id: string, path: string): Draft {
  const out = copy(d)
  const sounds = out.config.customSounds ?? []
  const s = sounds.find((x) => x.elementID === id)
  if (s) s.filePath = path
  else sounds.push({elementID: id, filePath: path, showElement: false, volume: 1})
  out.config.customSounds = sounds
  return out
}

// The last part of a Windows or POSIX path.
export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? ''
}

// Arrow size: arrowConfig.cellCoverage (0.01–1) shown in percent of the
// cell height, as Rulka's ArrowSize field (RouletteArrowController).
export const ARROW_SIZE: NumField = {
  id: 'arrowSize',
  limit: 'arrowSize',
  get: (d) => percent(d.config.arrowConfig.cellCoverage),
  set: (d, v) => {
    const out = copy(d)
    out.config.arrowConfig.cellCoverage = v / 100
    return out
  },
}

// The OBS port: a field of the OBS page (ADR 017 §11).
export const PORT: NumField = {
  id: 'port',
  limit: 'port',
  get: (d) => d.overlay.port,
  set: (d, v) => ({...copy(d), overlay: {...d.overlay, port: v}}),
}

// Number fields of the Settings page, by group.
export const FIELDS = {
  moveSpeed: configField('moveSpeed'),
  acceleration: configField('acceleration'),
  decceleration: configField('decceleration'),
  evenMoveTimer: configField('evenMoveTimer'),
  cellWidth: configField('cellWidth'),
  cellHeight: configField('cellHeight'),
  cellGap: configField('cellGap'),
  cellCount: CELL_COUNT,
  paddingLeft: sideField('padding', 'left'),
  paddingRight: sideField('padding', 'right'),
  paddingTop: sideField('padding', 'top'),
  paddingBottom: sideField('padding', 'bottom'),
  fieldLeft: sideField('field', 'left'),
  fieldRight: sideField('field', 'right'),
  fieldTop: sideField('field', 'top'),
  fieldBottom: sideField('field', 'bottom'),
  arrowSize: ARROW_SIZE,
} satisfies Record<string, NumField>

// Every field Save checks.
export const ALL_FIELDS: NumField[] = [...Object.values(FIELDS), ...SOUNDS.map((s) => volumeField(s.id)), PORT]

// ---- Choices ----

export const ROTATIONS = [0, 90, 180, 270] as const
// Cell modes offered: Open 0 and Closed 2 (Alternate is removed, ADR 017 §12).
export const CELL_MODES = [0, 2] as const
export const ORDERS = [0, 1, 2, 3] as const
export const SIZES = [0, 1, 2] as const

// Rotation radio: a new angle recounts the cells, as Go does.
export function withRotation(d: Draft, deg: number): Draft {
  const out = copy(d)
  out.config.startRotation = deg
  if (heightInputsValid(out.config) && inRange(out.config.cellHeight, LIMITS.cellHeight)) {
    out.config = recount(out.config)
  }
  return out
}

// A copy of d with `edit` applied to the config.
export function withConfig(d: Draft, edit: (c: Config) => void): Draft {
  const out = copy(d)
  edit(out.config)
  return out
}

// arrowsPresence[i] on or off.
export function withArrow(d: Draft, i: number, on: boolean): Draft {
  return withConfig(d, (c) => {
    const p = [...(c.arrowsPresence ?? [false, true])]
    p[i] = on
    c.arrowsPresence = p
  })
}

export function withLanguage(d: Draft, l: Language): Draft {
  return isLanguage(l) ? {...copy(d), language: l} : d
}

export function withOverlay(d: Draft, o: Partial<OverlayForm>): Draft {
  return {...copy(d), overlay: {...d.overlay, ...o}}
}

// ---- Draft state ----

// A fresh draft of a form from Go.
export function draftOf(f: Form): Draft {
  return structuredClone(f)
}

// The form Save sends: the draft without the typed count.
export function formOf(d: Draft): Form {
  const f: Draft = structuredClone(d)
  delete f.cellCount
  return f
}

// Deep compare; NaN equals NaN.
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  return ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

// Unsaved: the draft differs from the last saved form.
export function isDirty(base: Form | null, draft: Draft | null): boolean {
  if (!base || !draft) return false
  return draft.cellCount !== undefined || !same(formOf(draft), base)
}

// Invalid fields: id → allowed range.
export type Errors = Record<string, readonly [number, number]>

export function validate(d: Draft | null): Errors {
  const out: Errors = {}
  if (!d) return out
  for (const f of ALL_FIELDS) {
    const v = f.get(d)
    const lim = LIMITS[f.limit]
    if (f === CELL_COUNT && d.cellCount === undefined) continue // derived, not typed
    if (!inRange(v, lim)) out[f.id] = lim
  }
  return out
}

// Save is enabled when dirty, valid and not saving.
export function canSave(base: Form | null, d: Draft | null, saving: boolean): boolean {
  return !saving && isDirty(base, d) && Object.keys(validate(d)).length === 0
}

// What a number field shows; empty for NaN.
export function shown(v: number): string {
  return Number.isFinite(v) ? String(v) : ''
}

// What a typed text becomes: digits only; empty is NaN.
export function parseDigits(raw: string): {text: string; value: number} {
  const text = raw.replace(/[^0-9]/g, '')
  return {text, value: text === '' ? NaN : Number(text)}
}

// ---- Leaving ----

// Pages that edit the draft (ADR 017 §7.6).
export const DRAFT_PAGES = ['settings', 'style', 'obs'] as const

// Leaving `from` for any other page drops unsaved edits (ADR 024):
// the draft and the work window go back to the saved form.
export function resetsOnLeave(from: string, to: string, dirty: boolean): boolean {
  return dirty && from !== to && (DRAFT_PAGES as readonly string[]).includes(from)
}
