// Geometry of the roulette strip: what RouletteStrip.svelte draws and where.
// Pure; the component only maps these numbers to CSS.
//
// Frame: the work window's own box before its rotation ("local"), in
// reference px, CSS-like (origin top-left, y down). At 90° and 270° it is
// the work window with width and height swapped (Mechanics §8).
// Cell positions come from spin.ts (y up, 0 = field centre line).
import {cellY, step, top} from './spin'
import type {Config, Entry, State} from './model'
import {DEFAULT_THEME, type BorderColors} from './theme'

export interface Size {
  w: number
  h: number
}

// Box with its top-left corner.
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Sides {
  left: number
  right: number
  top: number
  bottom: number
}

// RouletteConfig.CellWidth / CellHeight floors.
export const CELL_WIDTH_FLOOR = 100
export const CELL_HEIGHT_FLOOR = 30

// ImageCell prefab: CellBackground and CellCover are inset by sizeDelta/2.
export const CELL_INSET = {x: 14.63 / 2, y: 14.6 / 2}

// Arrow prefab box (sizeDelta 133×99); SetupArrow keeps its aspect.
export const ARROW_BOX: Size = {w: 133, h: 99}

export const CellMode = {Default: 0, Alternate: 1, Closed: 2} as const
export const ImageFill = {NativeSize: 0, PreserveAspect: 1, Full: 2} as const

// Rotation in degrees, 0 ≤ r < 360.
export function rotation(deg: number): number {
  return ((deg % 360) + 360) % 360
}

// Rulka's `z % 180 != 0`: the view turns a quarter (90°, 270°).
export const sideways = (deg: number) => rotation(deg) % 180 !== 0

// Work window in the local frame: the cell area plus fieldSize.
export function workSize(field: Size, pad: Sides): Size {
  return {w: field.w + pad.left + pad.right, h: field.h + pad.top + pad.bottom}
}

// CellsContainer in the local frame (offsetMin/offsetMax = fieldSize).
export function fieldRect(field: Size, pad: Sides): Rect {
  return {x: pad.left, y: pad.top, w: field.w, h: field.h}
}

// Cell size: CellWidth × CellHeight with their floors.
export function cellSize(c: Config): Size {
  return {w: Math.max(c.cellWidth, CELL_WIDTH_FLOOR), h: Math.max(c.cellHeight, CELL_HEIGHT_FLOOR)}
}

// Upright view of a cell (RouletteCell.AdjustSize): swapped at 90°/270°.
export function viewSize(cell: Size, deg: number): Size {
  return sideways(deg) ? {w: cell.h, h: cell.w} : cell
}

// Content box inside the view (ImageCell.SetContentSize, fit.Box).
// Deviation as in Go: a negative size is clamped to 0.
export function contentBox(view: Size, pad: Sides): Rect {
  const w = Math.max(view.w - pad.left - pad.right, 0)
  const h = Math.max(view.h - pad.top - pad.bottom, 0)
  const cx = view.w / 2 + (pad.left - pad.right) / 2
  const cy = view.h / 2 + (pad.top - pad.bottom) / 2
  return {x: cx - w / 2, y: cy - h / 2, w, h}
}

// Where the <img> goes in the view and its CSS object-fit.
export interface ImagePlace {
  rect: Rect
  fit: 'contain' | 'fill'
}

// ImageCell.ResizeImage in CSS terms. `img` is the entry size after
// Rulka's 1600 px cap, so NativeSize uses it, not the served file's size.
// Null when nothing is drawn.
export function placeImage(box: Rect, img: Size, fill: number): ImagePlace | null {
  if (img.w <= 0 || img.h <= 0 || box.w <= 0 || box.h <= 0) return null
  if (fill === ImageFill.Full) return {rect: box, fit: 'fill'}
  if (fill === ImageFill.NativeSize && img.w <= box.w && img.h <= box.h) {
    const rect = {x: box.x + (box.w - img.w) / 2, y: box.y + (box.h - img.h) / 2, w: img.w, h: img.h}
    return {rect, fit: 'fill'}
  }
  return {rect: box, fit: 'contain'}
}

// One cell to draw.
export interface CellView {
  // Strip index (first + k).
  index: number
  // Pivot y, up positive, 0 = field centre line.
  y: number
  // Box in the CellsContainer.
  rect: Rect
  // Shown entry, or null for an empty cell.
  entry: Entry | null
  // Uses SPRITE_CELL_ODD_IMG (Alternate mode).
  odd: boolean
  // Closed mode and the cover is not fully slid away.
  covered: boolean
  // Cover slide, 0 = covering, 1 = slid away (CellCover.Uncover).
  cover: number
}

// Entry lookup by ID over `items` and `retained`.
export function entries(st: State): Map<number, Entry> {
  const m = new Map<number, Entry>()
  for (const e of st.strip.retained ?? []) m.set(e.id, e)
  for (const e of st.items ?? []) m.set(e.id, e)
  return m
}

// Strip indexes [first, last] of the cells inside the field at `offset`
// (others are under the mask); first > last when none is inside.
// Only these numbers change while the strip moves, so the drawn cell set
// changes only when a cell enters or leaves the field.
export function visibleRange(st: State, offset: number): [number, number] {
  const l = st.layout
  const lim = st.field.h / 2 + cellSize(st.config).h / 2
  const s = step(l)
  const c = top(l) + offset
  // |c − i·s| < lim, widened by one and checked exactly below.
  let first = Math.max(st.strip.first, Math.ceil((c - lim) / s) - 1)
  let last = Math.min(st.strip.first + st.strip.cells.length - 1, Math.floor((c + lim) / s) + 1)
  while (first <= last && Math.abs(cellY(l, first, offset)) >= lim) first++
  while (last >= first && Math.abs(cellY(l, last, offset)) >= lim) last--
  return [first, last]
}

// Cells first..last with boxes at `offset`. The strip component places
// them at offset 0 and moves the whole track, so a frame repaints nothing.
// `covers` holds cover slides by cell index (the animator's); a missing
// cell's cover is at rest: slid away when the cell is open.
export function cellsInRange(
  st: State,
  first: number,
  last: number,
  offset = 0,
  covers?: Map<number, number>,
): CellView[] {
  const l = st.layout
  const cell = cellSize(st.config)
  const lookup = entries(st)
  const mode = st.config.cellMode
  const out: CellView[] = []
  for (let index = first; index <= last; index++) {
    const c = st.strip.cells[index - st.strip.first]
    const y = cellY(l, index, offset)
    const cover = mode === CellMode.Closed ? (covers?.get(index) ?? (c.open ? 1 : 0)) : 1
    out.push({
      index,
      y,
      rect: {x: st.field.w / 2 - cell.w / 2, y: st.field.h / 2 - y - cell.h / 2, w: cell.w, h: cell.h},
      entry: (c.item && lookup.get(c.item)) || null,
      odd: mode === CellMode.Alternate && c.odd,
      covered: cover < 1,
      cover,
    })
  }
  return out
}

// The cells inside the field at `offset`, with boxes at that offset.
export function stripCells(st: State, offset: number, covers?: Map<number, number>): CellView[] {
  const [first, last] = visibleRange(st, offset)
  return cellsInRange(st, first, last, offset, covers)
}

// One arrow in the local frame.
export interface ArrowView {
  side: 'left' | 'right'
  // Box before mirroring.
  rect: Rect
  // Pivot x from the box's left edge; the left arrow mirrors around it.
  pivot: number
  mirror: boolean
}

// RouletteArrowController.SetupArrow for the arrows in arrowsPresence.
// Both sit on the field's centre line, outside the mask.
export function arrows(c: Config, field: Rect): ArrowView[] {
  const cell = cellSize(c)
  const a = c.arrowConfig
  const h = cell.h * a.cellCoverage
  const w = (ARROW_BOX.w * h) / ARROW_BOX.h
  const reach = cell.w / 2 + w * (a.pivot - a.cellAttachPoint)
  const cx = field.x + field.w / 2
  const top = field.y + field.h / 2 - h / 2
  const out: ArrowView[] = []
  const add = (side: 'left' | 'right', x: number) =>
    out.push({side, rect: {x: x - a.pivot * w, y: top, w, h}, pivot: a.pivot * w, mirror: side === 'left'})
  if (c.arrowsPresence?.[0]) add('left', cx - reach)
  if (c.arrowsPresence?.[1]) add('right', cx + reach)
  return out
}

// RouletteArrow.maxAngle in Unity degrees (counter-clockwise).
export const ARROW_MAX_ANGLE = {left: 25, right: -25}

// CSS transform of an arrow at swing 0..1 (the animator's).
// Unity turns counter-clockwise, CSS clockwise; the turn applies after the
// mirror, like localRotation over a −1 x scale.
export function arrowTransform(a: ArrowView, swing: number): string | null {
  const deg = -ARROW_MAX_ANGLE[a.side] * swing
  const parts = [deg ? `rotate(${deg}deg)` : '', a.mirror ? 'scaleX(-1)' : ''].filter(Boolean)
  return parts.length ? parts.join(' ') : null
}

// CSS shift of a cover at slide k (CellCover.UncoverRoutine), in the local frame.
// It moves 2 × the view width along Unity's `cover.transform.right`, turned
// twice by Translate(Space.Self): left at 0°, down at 90°, right at 180°, up at 270°.
export function coverShift(view: Size, deg: number, k: number): {x: number; y: number} {
  const r = (rotation(deg) * Math.PI) / 180
  const d = 2 * view.w * k
  // Unity direction R(deg)·(−1, 0), y up; CSS y is down.
  return {x: round(-Math.cos(r) * d), y: round(Math.sin(r) * d)}
}

const round = (v: number) => Math.round(v * 1000) / 1000 + 0

// "#rrggbb" (or "#rrggbbaa") from a config color in 0..1.
export function colorHex(c: {r: number; g: number; b: number; a: number}): string {
  const hex = (v: number) =>
    Math.round(Math.min(Math.max(v, 0), 1) * 255)
      .toString(16)
      .padStart(2, '0')
  return '#' + hex(c.r) + hex(c.g) + hex(c.b) + (c.a >= 1 ? '' : hex(c.a))
}

// Tints of a themed sprite (CustomImageSource rule 1) from the config.
// Falls back to `fallback` when the config lacks the entry.
export function spriteColors(c: Config, id: string, fallback: BorderColors): BorderColors {
  const s = c.customSprites?.find((x) => x.elementID === id)
  if (!s) return fallback
  return {outer: colorHex(s.outerColor), inner: colorHex(s.innerColor)}
}

// Tints of everything the strip draws.
export interface StripColors {
  cellEven: BorderColors
  cellOdd: BorderColors
  arrowLeft: string
  arrowRight: string
}

export function stripColors(c: Config): StripColors {
  const white = {outer: '#ffffff', inner: '#ffffff'}
  return {
    cellEven: spriteColors(c, 'SPRITE_CELL_EVEN_IMG', DEFAULT_THEME.cellEven),
    cellOdd: spriteColors(c, 'SPRITE_CELL_ODD_IMG', DEFAULT_THEME.cellOdd),
    arrowLeft: spriteColors(c, 'SPRITE_ARROW_LEFT_IMG', white).outer,
    arrowRight: spriteColors(c, 'SPRITE_ARROW_RIGHT_IMG', white).outer,
  }
}
