// 9-slice sprites of the screen frame (docs/wiki/Assets.md, column "9-slice").
import commonBorder from '../assets/sprites/commonBorder.png'

// Border widths in sprite px; 1 sprite px = 1 reference px.
export interface Slice {
  l: number
  b: number
  r: number
  t: number
}

export interface SlicedSprite {
  src: string
  slice: Slice
}

export const COMMON_BORDER: SlicedSprite = {src: commonBorder, slice: {l: 14, b: 14, r: 14, t: 14}}

// CSS border-image-slice / border-width order: top right bottom left.
export function sliceCss(s: Slice): string {
  return `${s.t} ${s.r} ${s.b} ${s.l}`
}

export function borderWidthCss(s: Slice): string {
  return `${s.t}px ${s.r}px ${s.b}px ${s.l}px`
}
