// Sprite tints of the default theme (Layout-Spec "Runtime colors").
// The customization tab will override the themed ones later.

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
