// The 68 px button grid of Rulka's old windows (GridButton).
// The scroll rule went with the lists that used it (P6.4, P6.5);
// the OBS window still uses the grid until P6.6 (ADR 017 §13).

// A 64x64 button on the 68 px window grid (ObsWindow).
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
