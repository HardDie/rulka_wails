// Sprite tints of the default theme (Layout-Spec "Runtime colors").
// The config's customSprites override the themed ones (strip.spriteColors).

export interface BorderColors {
  // Sprite tint (Image.color of the border).
  outer: string
  // Flat fill under the border.
  inner: string
}

export interface Theme {
  background: BorderColors // SPRITE_BACKGROUND_IMG
  cellEven: BorderColors // SPRITE_CELL_EVEN_IMG
  cellOdd: BorderColors // SPRITE_CELL_ODD_IMG
}

export const DEFAULT_THEME: Theme = {
  background: {outer: '#26b633', inner: '#121212'},
  cellEven: {outer: '#34873b', inner: '#121212'},
  cellOdd: {outer: '#34873b', inner: '#121212'},
}

// Fixed colors, not part of a theme.
export const PANEL_BORDER = '#387ccd' // ControlPanel frame
export const SAVE_BORDER = '#397ccd' // HighlightedButton._baseColor
export const SAVE_BORDER_HOT = '#c71f29' // HighlightedButton._highlightedColor
export const SAVE_FILL = '#121212'
// Tab 1 (ContentViewerWindow), set in the prefab, not themed.
export const VIEWER_BORDER = '#25b632' // Viewer/Border
export const VIEWER_FILL = '#121212' // Viewer/RouletterBackground
export const ROW_BORDER = '#133b17' // ContentElementView
export const LIST_NAME_BORDER = '#a9af47' // FileName input

// Save button frame: red while the config has unsaved changes (HighlightedButton).
export function saveBorder(unsaved: boolean): string {
  return unsaved ? SAVE_BORDER_HOT : SAVE_BORDER
}
