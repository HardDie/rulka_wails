// Sprite tints of the work window (Rulka's default colors).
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

// Styles of the work window (config.Style in Go, ADR 026).
export const STYLES = ['rulka', 'switch'] as const
export type StyleId = (typeof STYLES)[number]

export function isSwitch(c: {style?: string} | null | undefined): boolean {
  return c?.style === 'switch'
}

// The Switch style: flat colors and lines, no sprites. Sizes in reference px.
export const SWITCH = {
  background: '#2d2d2d',
  // Left and right half of the outer frame.
  left: '#0ab9e6',
  right: '#ff3c28',
  // Dark band outside the frame: keeps it off the stream's own borders.
  margin: 28,
  // Width of the frame line.
  line: 10,
  // Outline around the winner place; it replaces the arrows.
  pointer: '#ffffff',
  // Closed-mode cover.
  cover: '#454545',
  // The outline grows by this much at full swing.
  pulse: 0.02,
} as const
