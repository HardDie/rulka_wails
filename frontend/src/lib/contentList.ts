// Unity ScrollRect rule and the 68 px button grid of Rulka's old windows.
// The tab 1 image list that first used them went in P6.4 (ImagesPage);
// CustomizationWindow, GridButton and the old settings and OBS windows still
// use them until P6.5-P6.7 (ADR 017 §13).

// Default view height of the rule (the old Viewer list area, reference px).
export const VIEW_H = 1010
// Scrollbar "Sliding Area" is the track minus 10 px at each end;
// the handle reaches 10 px past it on each side.
export const SLIDE_INSET = 10

// The Content's pivot is its centre, so Unity keeps the list centred on the view
// and grows or shrinks it around that point. `scroll` is the Content's
// anchoredPosition.y: how far the list is moved up from centred.
// ScrollRect (elastic) pulls it back so no gap shows; a list shorter than the
// view always sits centred.
export function settle(scroll: number, h: number, view = VIEW_H): number {
  const m = Math.max(0, (h - view) / 2)
  return Math.min(m, Math.max(-m, scroll))
}

// Top edge of the Content, from the view's top edge.
export function contentTop(scroll: number, h: number, view = VIEW_H): number {
  return (view - h) / 2 - scroll
}

// Scroll after a mouse wheel of `dy` px (down is positive).
export function wheel(scroll: number, dy: number, h: number, view = VIEW_H): number {
  return settle(scroll + dy, h, view)
}

export interface Handle {
  top: number
  height: number
}

// Scrollbar handle box inside a track of height `track` (Unity Scrollbar,
// bottom-to-top, size = view / content).
export function handle(scroll: number, h: number, track: number, view = VIEW_H): Handle {
  const slide = track - 2 * SLIDE_INSET
  const size = h > view ? view / h : 1
  const m = Math.max(0, (h - view) / 2)
  const t = m > 0 ? (settle(scroll, h, view) + m) / (2 * m) : 0
  return {top: t * (1 - size) * slide, height: size * slide + 2 * SLIDE_INSET}
}

// Scroll after dragging the handle by `dy` px from where `scroll` was.
export function drag(scroll: number, dy: number, h: number, track: number, view = VIEW_H): number {
  const slide = track - 2 * SLIDE_INSET
  const m = Math.max(0, (h - view) / 2)
  const free = (1 - (h > view ? view / h : 1)) * slide
  if (m === 0 || free <= 0) return 0
  return settle(scroll + (dy / free) * 2 * m, h, view)
}

// A 64x64 button on the 68 px window grid (MainSettings, ObsWindow).
export interface GridButton {
  // GameObject name in Rulka.
  el: string
  icon: string
  // i18n key of the tooltip.
  tooltip: string
  col: number
  row: number
}

export const BUTTON_STEP = 68

// Box of a grid button from the window's top-left corner.
export function gridBox(b: {col: number; row: number}): {left: number; top: number} {
  return {left: b.col * BUTTON_STEP, top: b.row * BUTTON_STEP}
}
