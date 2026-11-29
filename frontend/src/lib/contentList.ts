// The image list of tab 1 (ContentViewerWindow, Layout-Spec "ContentElementView").
// Pure geometry and the Unity ScrollRect rule, so the component stays thin.
import loadImage from '../assets/icons/loadImage.png'
import openFolder from '../assets/icons/openFolder.png'
import buttonRemoveElement from '../assets/icons/buttonRemoveElement.png'
import saveButton from '../assets/icons/saveButton.png'

// Viewer/EditorBlock/ContentViewer/View: the visible list area (reference px).
export const VIEW_H = 1010
// StoreWindow (saved lists) height at 1080.
export const STORE_H = 754
// ContentElementView prefab: 1020 x 120, VerticalLayoutGroup spacing 5.
export const ROW_W = 1020
export const ROW_H = 120
export const ROW_GAP = 5
// Scrollbar "Sliding Area" is the track minus 10 px at each end;
// the handle reaches 10 px past it on each side.
export const SLIDE_INSET = 10

// Height of the list Content for `n` rows (ContentSizeFitter, preferred size).
export function listHeight(n: number): number {
  return n > 0 ? n * ROW_H + (n - 1) * ROW_GAP : 0
}

// Top of row `i` inside the Content.
export function rowTop(i: number): number {
  return i * (ROW_H + ROW_GAP)
}

// Row label: 1-based index (ContentElementView.Index).
export function rowNumber(i: number): string {
  return String(i + 1)
}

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

// Scroll after the list changes from `prev` to `next` entry IDs.
// Removing rows keeps the position (then settles); a new load starts centred,
// because Rulka empties the list before the picker opens.
export function nextScroll(prev: number[], next: number[], scroll: number, view = VIEW_H): number {
  const kept = new Set(prev)
  const load = next.some((id) => !kept.has(id))
  return load ? 0 : settle(scroll, listHeight(next.length), view)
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

// A 64x64 button on the 68 px window grid (MainWindow, ContentViewerWindow).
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

// MainWindow buttons owned by the content panel (Layout-Spec "MainWindow").
export const MAIN_LOAD_BUTTONS = {
  file: {el: 'OpenFileButton', icon: loadImage, tooltip: 'TOOLTIP_LOAD_IMAGE', col: 0, row: 0},
  folder: {el: 'OpenFolderButton', icon: openFolder, tooltip: 'TOOLTIP_LOAD_FOLDER', col: 1, row: 0},
} satisfies Record<string, GridButton>

// ContentViewerWindow buttons. `SaveButton` gets its window prefix: the screen
// has its own SaveButton. Rulka names the folder button "SaveFileButton"
// and gives it the TOOLTIP_SAVE tooltip; both kept as found.
export const VIEWER_BUTTONS = {
  file: {el: 'OpenFileButton', icon: loadImage, tooltip: 'TOOLTIP_OPEN', col: 0, row: 0},
  folder: {el: 'SaveFileButton', icon: openFolder, tooltip: 'TOOLTIP_SAVE', col: 1, row: 0},
  clear: {el: 'ClearButton', icon: buttonRemoveElement, tooltip: 'TOOLTIP_CLEAR', col: 5, row: 0},
  save: {el: 'ContentViewerWindow/SaveButton', icon: saveButton, tooltip: 'TOOLTIP_SAVE_LIST', col: 5, row: 1},
} satisfies Record<string, GridButton>

// List name input (FileName): 18 characters.
export const LIST_NAME_CHARS = 18
