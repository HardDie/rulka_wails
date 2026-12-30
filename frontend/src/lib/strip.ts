// Geometry of the roulette strip: what RouletteStrip.svelte draws and where.
// Pure; the component only maps these numbers to CSS.
//
// Frame: the work window's own box before its rotation ("local"), in
// reference px, CSS-like (origin top-left, y down). At 90° and 270° it is
// the work window with width and height swapped.
// Cell positions come from spin.ts (y up, 0 = field centre line).
import {cellY, step, top} from './spin'
import type {Config, Entry, State} from './model'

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

// Alternate (1) is removed (ADR 017); Go turns it into Default.
export const CellMode = {Default: 0, Closed: 2} as const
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

// The box the picture itself takes inside `place` (object-fit resolved),
// so rounded corners cut the picture, not the empty bars around it.
export function drawnRect(place: ImagePlace, img: Size): Rect {
  const r = place.rect
  if (place.fit === 'fill') return r
  const k = Math.min(r.w / img.w, r.h / img.h)
  const w = img.w * k
  const h = img.h * k
  return {x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h}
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

// How far the Switch frame reaches into the field on each side (ADR 026);
// 0 where the field padding already clears it. The frame is `edge.w` deep at
// the window's left and right, `edge.h` at its top and bottom. For an
// upright strip only: sideways the home screen masks the strip itself.
export function frameCut(pad: Sides, edge: Size): Sides {
  const cut = (e: number, v: number) => Math.max(e - v, 0)
  return {left: cut(edge.w, pad.left), right: cut(edge.w, pad.right), top: cut(edge.h, pad.top), bottom: cut(edge.h, pad.bottom)}
}

// Least gap between the pointer and the Switch frame.
export const POINTER_GAP = 12

// The Switch style's pointer (ADR 026): the cell box on the field's centre
// line, where the winner stops, in the local frame. Across the strip it
// stays inside the frame, which cuts `cut` off the field, even grown by `pop`.
export function pointerRect(c: Config, field: Rect, cut: Sides, pop = 1): Rect {
  const cell = cellSize(c)
  const h = cell.h
  const w = Math.max(Math.min(cell.w, (field.w - 2 * (Math.max(cut.left, cut.right) + POINTER_GAP)) / pop), 0)
  return {x: field.x + (field.w - w) / 2, y: field.y + (field.h - h) / 2, w, h}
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

// ---- Switch home screen (ADR 026) ----

// The state as the home screen draws it: the strip is scaled by `scale`, so
// the field grows to still fill `width`, and covers stay within `cell`.
export function homeState(st: State, width: number, scale: number, cell: number): State {
  const f = st.config.fieldSize
  return {
    ...st,
    field: {...st.field, h: Math.max(width / scale - f.top - f.bottom, 0)},
    config: {...st.config, cellWidth: Math.min(st.config.cellWidth, cell)},
  } as State
}

// A file name as a title: without a list number like "003 ".
export function gameTitle(name: string): string {
  return name.replace(/^(0\d+|\d{3})[\s._-]+(?=\S)/, '')
}

// Title of the game at rest in the centre; '' while spinning, for an empty
// cell and for one still covered (no spoiler).
export function centreTitle(st: State): string {
  if (st.spin) return ''
  const [a, b] = visibleRange(st, st.strip.offset)
  const c = cellsInRange(st, a, b, st.strip.offset).find((x) => Math.abs(x.y) < 2)
  return c?.entry && !c.covered ? gameTitle(c.entry.name) : ''
}
