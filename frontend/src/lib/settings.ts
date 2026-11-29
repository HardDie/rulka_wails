// Settings controls of tabs 0 and 5: number fields, switchers, toggles,
// colors and volumes. Pure functions: a control turns user input into a
// new Config; Go clamps it again and sends it back in the state.
// Sources: RouletteConfigurator, ImageRouletteConfigurator,
// RouletteArrowController, ContentSizeEditor, UIDataReader, EnumSwitcher.
import type {Config} from './model'
import type {GridButton} from './contentList'
import {colorHex} from './strip'
import buttonRegenerate from '../assets/icons/buttonRegenerate.png'
import cellModeAlternate from '../assets/icons/cellModeAlternate.png'
import cellModeDefault from '../assets/icons/cellModeDefault.png'
import cellModeHidden from '../assets/icons/cellModeHidden.png'
import changeDirection from '../assets/icons/changeDirection.png'
import filtrationOff from '../assets/icons/filtrationOff.png'
import filtrationOn from '../assets/icons/filtrationOn.png'
import imageFillFull from '../assets/icons/imageFillFull.png'
import imageFillNative from '../assets/icons/imageFillNative.png'
import imageFillPreserve from '../assets/icons/imageFillPreserve.png'
import modeAllRandom from '../assets/icons/modeAllRandom.png'
import modeRandomList from '../assets/icons/modeRandomList.png'
import modeRandomUniqueList from '../assets/icons/modeRandomUniqueList.png'
import modeUniqueScreen from '../assets/icons/modeUniqueScreen.png'
import pause from '../assets/icons/pause.png'
import removeSelectedElement from '../assets/icons/removeSelectedElement.png'
import rollButton from '../assets/icons/rollButton.png'

// Input limits as typed (percent for the arrow fields).
// They mirror internal/config/clamp.go; app_test.go checks the numbers.
export const LIMITS = {
  cellWidth: [1, 1600],
  cellHeight: [1, 900],
  cellGap: [0, 1600],
  moveSpeed: [1, 9999],
  acceleration: [0, 9999],
  evenMoveTimer: [0, 999],
  decceleration: [1, 9999],
  cellCount: [1, 99],
  arrowSize: [1, 100],
  arrowPivot: [0, 100],
  arrowAttach: [0, 1000],
  fieldSide: [0, 800],
  fieldTop: [0, 500],
  paddingSide: [0, 500],
  paddingTop: [0, 250],
} as const satisfies Record<string, readonly [number, number]>

// A TMP_InputField with integer validation.
export interface NumField {
  // GameObject name in Rulka.
  el: string
  // i18n key of the label (none for the padding arrows).
  label?: string
  // Label text that is not localized (the padding arrows).
  mark?: string
  // TMP character limit.
  chars: number
  min: number
  max: number
  // The field shows percent; the config holds value / 100.
  percent?: boolean
  get(c: Config): number
  set(c: Config, v: number): void
}

const field = (
  el: string,
  label: string,
  chars: number,
  [min, max]: readonly [number, number],
  get: (c: Config) => number,
  set: (c: Config, v: number) => void,
  percent = false,
): NumField => ({el, label, chars, min, max, get, set, percent})

// "Cell count" is not stored: it shows state.layout.count and calls SetCellCount.
export const CELL_COUNT = 'CellCount'

// MainWindow/NumericalBlock, top to bottom.
export const MAIN_FIELDS: NumField[] = [
  field('RollSpeed', 'SPEED', 4, LIMITS.moveSpeed, (c) => c.moveSpeed, (c, v) => (c.moveSpeed = v)),
  field('Acceleration', 'ACCELERATION', 4, LIMITS.acceleration, (c) => c.acceleration, (c, v) => (c.acceleration = v)),
  field('Decceleration', 'DECCELERATION', 4, LIMITS.decceleration, (c) => c.decceleration, (c, v) => (c.decceleration = v)),
  field('EvenTime', 'ROLL_TIME', 3, LIMITS.evenMoveTimer, (c) => c.evenMoveTimer, (c, v) => (c.evenMoveTimer = v)),
  field('CellWidth', 'WIDTH', 4, LIMITS.cellWidth, (c) => c.cellWidth, (c, v) => (c.cellWidth = v)),
  field('CellHeight', 'HEIGHT', 4, LIMITS.cellHeight, (c) => c.cellHeight, (c, v) => (c.cellHeight = v)),
  field('CellGap', 'GAP', 4, LIMITS.cellGap, (c) => c.cellGap, (c, v) => (c.cellGap = v)),
  // get/set unused: see CELL_COUNT.
  field(CELL_COUNT, 'CELL_COUNT', 2, LIMITS.cellCount, () => 0, () => {}),
]

// Customization tab, ArrowsConfiguration (1): size, pivot, attach in percent.
export const ARROW_FIELDS: NumField[] = [
  field('ArrowSize', 'TOOLTIP_ARROW_SIZE', 3, LIMITS.arrowSize,
    (c) => c.arrowConfig.cellCoverage, (c, v) => (c.arrowConfig.cellCoverage = v), true),
  field('ArrowPivot', 'TOOLTIP_ARROW_PIVOT', 3, LIMITS.arrowPivot,
    (c) => c.arrowConfig.pivot, (c, v) => (c.arrowConfig.pivot = v), true),
  field('ArrowAttach', 'TOOLTIP_ARROW_ATTACH', 4, LIMITS.arrowAttach,
    (c) => c.arrowConfig.cellAttachPoint, (c, v) => (c.arrowConfig.cellAttachPoint = v), true),
]

type Side = 'left' | 'right' | 'top' | 'bottom'
type Sizes = {left: number; right: number; top: number; bottom: number}

// Four ContentSizeEditor inputs, in Rulka's order; the arrow marks the side.
function sizeFields(pick: (c: Config) => Sizes, side: readonly [number, number], top: readonly [number, number]): NumField[] {
  const one = (s: Side, el: string, mark: string, lim: readonly [number, number]): NumField => ({
    el, mark, chars: 4, min: lim[0], max: lim[1],
    get: (c) => pick(c)[s],
    set: (c, v) => (pick(c)[s] = v),
  })
  return [
    one('left', 'Left', '→', side),
    one('right', 'Right', '←', side),
    one('top', 'Top', '↓', top),
    one('bottom', 'Bottom', '↑', top),
  ]
}

// FieldParameters: the work field inset (fieldSize).
export const FIELD_SIZE_FIELDS = sizeFields((c) => c.fieldSize, LIMITS.fieldSide, LIMITS.fieldTop)
// FieldParameters (1): the image padding inside a cell.
export const PADDING_FIELDS = sizeFields((c) => c.imageParameters.padding, LIMITS.paddingSide, LIMITS.paddingTop)

// TMP integer validation and character limit, as the user types.
export function sanitize(text: string, chars: number): string {
  const minus = text.startsWith('-') ? '-' : ''
  return (minus + text.replace(/[^0-9]/g, '')).slice(0, chars)
}

export interface Parsed {
  // Text the field shows after the change (SetTextWithoutNotify).
  text: string
  // New config value; null leaves the config as it is (empty field).
  value: number | null
}

// UIDataReader.ConfigValueChanged: empty keeps the value; a bad number
// counts as 0; the result is clamped; percent fields store value / 100.
export function parseInput(text: string, f: Pick<NumField, 'min' | 'max' | 'percent'>): Parsed {
  if (text === '') return {text: '', value: null}
  let n = Number(text)
  if (!Number.isFinite(n)) n = 0
  n = Math.min(f.max, Math.max(f.min, n))
  return {text: String(n), value: f.percent ? n / 100 : n}
}

// What a field shows for a config value (float.ToString of the shown number).
export function formatValue(v: number, percent = false): string {
  const shown = percent ? v * 100 : v
  return String(Math.round(shown * 1e4) / 1e4)
}

// A copy of c with `f` set to v.
export function withValue(c: Config, f: NumField, v: number): Config {
  const out = structuredClone(c)
  f.set(out, v)
  return out
}

// EnumSwitcher: an icon button that steps through `count` options.
export interface Switcher extends Omit<GridButton, 'icon' | 'tooltip'> {
  icons: string[]
  tooltips: string[]
  get(c: Config): number
  set(c: Config, v: number): void
}

// EnumSwitcher.Switch: next option, wrapping (Mathf.Repeat).
export function cycle(v: number, count: number): number {
  return (((Math.trunc(v) + 1) % count) + count) % count
}

// Option shown by a switcher; out-of-range values show option 0.
export function option(sw: Switcher, c: Config): number {
  const v = sw.get(c)
  return v >= 0 && v < sw.icons.length ? v : 0
}

// A copy of c with the switcher moved to its next option.
export function switched(sw: Switcher, c: Config): Config {
  const out = structuredClone(c)
  sw.set(out, cycle(option(sw, c), sw.icons.length))
  return out
}

export const SWITCHERS = {
  cellMode: {
    el: 'CellsModeSwitcher', col: 1, row: 1,
    icons: [cellModeDefault, cellModeAlternate, cellModeHidden],
    tooltips: ['TOOLTIP_CELL_MODE_DEFAULT', 'TOOLTIP_CELL_MODE_ALTERNATE', 'TOOLTIP_CELL_MODE_CLOSED'],
    get: (c) => c.cellMode,
    set: (c, v) => (c.cellMode = v),
  },
  randomMode: {
    el: 'RandomMode', col: 2, row: 1,
    icons: [modeAllRandom, modeUniqueScreen, modeRandomUniqueList, modeRandomList],
    tooltips: ['TOOLTIP_MODE_RANDOM_FULL', 'TOOLTIP_MODE_RANDOM_SCREEN', 'TOOLTIP_MODE_RANDOM_LIST', 'TOOLTIP_MODE_RANDOM_CYCLED_LIST'],
    get: (c) => c.allowDuplicates,
    set: (c, v) => (c.allowDuplicates = v),
  },
  imageFill: {
    el: 'ImageFillSwitcher', col: 3, row: 1,
    icons: [imageFillNative, imageFillPreserve, imageFillFull],
    tooltips: ['TOOLTIP_FILL_NATIVE', 'TOOLTIP_FILL_PRESERVE', 'TOOLTIP_FILL_FULL'],
    get: (c) => c.imageParameters.imageFill,
    set: (c, v) => (c.imageParameters.imageFill = v),
  },
} satisfies Record<string, Switcher>

// ToggleFiltration (ToggleImage on/off sprites).
export const FILTRATION = {el: 'ToggleFiltration', col: 4, row: 1, tooltip: 'TOOLTIP_FILTRATION', on: filtrationOn, off: filtrationOff}

export function withFiltration(c: Config, on: boolean): Config {
  const out = structuredClone(c)
  out.imageParameters.filtation = on
  return out
}

// MainWindow action buttons (Layout-Spec "MainWindow").
// DeleteCurrentElementButton is drawn inert until the winner flow (P3.6).
export const MAIN_BUTTONS = {
  remove: {el: 'DeleteCurrentElementButton', icon: removeSelectedElement, tooltip: 'TOOLTIP_REMOVE_WINNER', col: 2, row: 0},
  regenerate: {el: 'RegenerateButton', icon: buttonRegenerate, tooltip: 'TOOLTIP_REGENERATE', col: 3, row: 0},
  roll: {el: 'RollButton', icon: rollButton, tooltip: 'TOOLTIP_ROLL', col: 5, row: 0},
  rotate: {el: 'SwitchDireciton', icon: changeDirection, tooltip: 'TOOLTIP_ROTATE', col: 0, row: 1},
  stop: {el: 'StopButton', icon: pause, tooltip: 'TOOLTIP_STOP', col: 5, row: 1},
} satisfies Record<string, GridButton>

// Auto-roll timer fields at rest: days, hours, minutes, seconds.
// The timer has no backend yet; it is drawn inert (Mechanics §9).
export const TIMER_IDLE = ['00', '00', '00', '00']

// ---- Customization tab ----

// arrowsPresence index of each arrow toggle.
export const ARROW_LEFT = 0
export const ARROW_RIGHT = 1

export function withArrow(c: Config, i: number, on: boolean): Config {
  const out = structuredClone(c)
  const p = [...(out.arrowsPresence ?? [false, true])]
  p[i] = on
  out.arrowsPresence = p
  return out
}

type Rgba = {r: number; g: number; b: number; a: number}

// Config color from "#rrggbb"; alpha kept from `keep`.
export function hexToColor(hex: string, keep = 1): Rgba {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error(`bad color: ${hex}`)
  const n = parseInt(m[1], 16)
  return {r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: keep}
}

// "#rrggbb" of a config color, alpha dropped (for <input type=color>).
export function colorInput(c: Rgba): string {
  return colorHex({...c, a: 1})
}

export type ColorPart = 'innerColor' | 'outerColor'

// Current color of a sprite entry; white when the entry is missing.
export function spriteColor(c: Config, id: string, part: ColorPart): Rgba {
  return c.customSprites?.find((s) => s.elementID === id)?.[part] ?? {r: 1, g: 1, b: 1, a: 1}
}

// CustomImageEditor.SetInnerColor / SetOuterColor.
export function withColor(c: Config, id: string, part: ColorPart, hex: string): Config {
  const out = structuredClone(c)
  const s = out.customSprites?.find((x) => x.elementID === id)
  if (s) s[part] = hexToColor(hex, s[part].a)
  return out
}

// Volume of a sound entry; 1 when the entry is missing (CustomAudioEditor default).
export function soundVolume(c: Config, id: string): number {
  return c.customSounds?.find((s) => s.elementID === id)?.volume ?? 1
}

// CustomAudioEditor.ChangeVolume; adds the entry if the config lacks it.
export function withVolume(c: Config, id: string, v: number): Config {
  const out = structuredClone(c)
  const vol = Math.min(1, Math.max(0, v))
  const s = out.customSounds?.find((x) => x.elementID === id)
  if (s) s.volume = vol
  else out.customSounds = [...(out.customSounds ?? []), {elementID: id, filePath: '', showElement: false, volume: vol}]
  return out
}

// ClearSprite / ClearSound: back to the built-in file.
export function withDefaultFile(c: Config, kind: 'customSprites' | 'customSounds', id: string): Config {
  const out = structuredClone(c)
  const s = (out[kind] as {elementID: string; filePath: string}[] | undefined)?.find((x) => x.elementID === id)
  if (s) s.filePath = ''
  return out
}

// Unity Slider (VolumeSlider, 64x14): fill and handle boxes for value v.
// Fill Area insets 5 left, 15 right; Fill grows 5 px past each side.
// Handle Slide Area insets 10 each side; the handle is 18 wide.
export const SLIDER_W = 64

export function sliderBoxes(v: number): {fill: number; handle: number} {
  const t = Math.min(1, Math.max(0, v))
  return {fill: 44 * t + 10, handle: 10 + 44 * t - 9}
}

// Slider value for a pointer at `x` px from the slider's left edge.
export function sliderValue(x: number): number {
  return Math.min(1, Math.max(0, (x - 10) / 44))
}
