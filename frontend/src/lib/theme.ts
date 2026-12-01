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
// HighlightedButton._highlightedColor; the old Save frame, now the error red.
export const SAVE_BORDER_HOT = '#c71f29'
// The old tab 1 Viewer's prefab colors, not themed; the OBS preview uses them.
export const VIEWER_BORDER = '#25b632' // Viewer/Border
export const VIEWER_FILL = '#121212' // Viewer/RouletterBackground
