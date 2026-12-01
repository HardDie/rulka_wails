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
