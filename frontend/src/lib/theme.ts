// Sprite tints of the work window (Layout-Spec "Runtime colors").
// Colors are not configurable (ADR 017 §12): Go forces the default
// customSprites, so these constants are what Rulka draws by default.
// The arrows' default tint is white, so they are drawn untinted.

export interface BorderColors {
  // Sprite tint (Image.color of the border).
  outer: string
  // Flat fill under the border.
  inner: string
}

export interface Theme {
  background: BorderColors // SPRITE_BACKGROUND_IMG
  cellEven: BorderColors // SPRITE_CELL_EVEN_IMG
  cellOdd: BorderColors // SPRITE_CELL_ODD_IMG: the Closed-mode cover
}

export const DEFAULT_THEME: Theme = {
  background: {outer: '#26b633', inner: '#121212'},
  cellEven: {outer: '#34873b', inner: '#121212'},
  cellOdd: {outer: '#34873b', inner: '#121212'},
}
