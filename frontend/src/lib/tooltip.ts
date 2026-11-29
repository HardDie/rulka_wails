// Rulka's tooltips (Tooltip, TooltipManager): shown while left ALT is held
// and the pointer is over an element with a tooltip.
// Elements carry `data-tooltip` (an i18n key) or `data-tooltip-text`
// (plain text, e.g. an image cell's file name). The key wins, as in
// TooltipData.VisibleText.

// TooltipBody sizes (reference px) from Rulka's main scene (wiki: Localization).
export const TOOLTIP = {
  // Text width + 40, capped; longer text wraps (TooltipManager.maxWidth).
  maxWidth: 1300,
  padX: 40,
  // Text height + 30.
  padY: 30,
  // Left edge never closer than 40 screen px.
  minLeft: 40,
  // TooltipManager scales the body by Screen.width / 1920.
  refWidth: 1920,
} as const

export interface Point {
  x: number
  y: number
}

export interface TooltipBox {
  // Screen px of the body's top-left corner.
  left: number
  top: number
  // Scale of the body (reference px to screen px).
  scale: number
}

// TooltipManager.CalculatePosition in screen px with y down.
// `size` is the body size in reference px; the body's right edge ends at
// the pointer, its top sits `size.h` screen px above it (Unity adds the
// unscaled height), so at scale 1 the bottom-right corner is the pointer.
export function tooltipBox(mouse: Point, size: {w: number; h: number}, screenWidth: number): TooltipBox {
  const scale = screenWidth > 0 ? screenWidth / TOOLTIP.refWidth : 1
  return {
    left: Math.max(TOOLTIP.minLeft, mouse.x - size.w * scale),
    top: mouse.y - size.h,
    scale,
  }
}

// The element whose tooltip applies at `node`: the nearest one with a tooltip.
export function tooltipTarget(node: EventTarget | null): HTMLElement | null {
  const el = node as Element | null
  if (!el || typeof el.closest !== 'function') return null
  return el.closest<HTMLElement>('[data-tooltip], [data-tooltip-text]')
}

// The text the tooltip of `el` shows; empty: no tooltip.
export function tooltipText(el: HTMLElement | null, translate: (key: string) => string): string {
  if (!el) return ''
  const key = el.dataset.tooltip
  if (key) return translate(key)
  return el.dataset.tooltipText ?? ''
}

// Rulka listens to the left ALT key only (KeyCode.LeftAlt).
export function isTooltipKey(e: Pick<KeyboardEvent, 'code'>): boolean {
  return e.code === 'AltLeft'
}
