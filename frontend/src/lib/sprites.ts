// 9-slice sprites of the screen frame (docs/wiki/Assets.md, column "9-slice").
import commonBorder from '../assets/sprites/commonBorder.png'
import commonBorderBookmark from '../assets/sprites/commonBorderBookmark.png'
import contorlWindow from '../assets/sprites/contorlWindow.png'
import sliderShell from '../assets/sprites/sliderShell.png'
import sliderFill from '../assets/sprites/sliderFill.png'
import sliderShellGreen from '../assets/sprites/sliderShellGreen.png'
import sliderfillGreen from '../assets/sprites/sliderfillGreen.png'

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
export const BOOKMARK: SlicedSprite = {src: commonBorderBookmark, slice: {l: 14, b: 12, r: 14, t: 15}}
export const CONTROL_WINDOW: SlicedSprite = {src: contorlWindow, slice: {l: 14, b: 13, r: 13, t: 13}}
// Scrollbars: track and handle of StoreWindow (olive) and the Viewer (green).
export const SLIDER_SHELL: SlicedSprite = {src: sliderShell, slice: {l: 2, b: 4, r: 2, t: 2}}
export const SLIDER_FILL: SlicedSprite = {src: sliderFill, slice: {l: 2, b: 2, r: 2, t: 2}}
export const SLIDER_SHELL_GREEN: SlicedSprite = {src: sliderShellGreen, slice: {l: 2, b: 2, r: 2, t: 2}}
export const SLIDER_FILL_GREEN: SlicedSprite = {src: sliderfillGreen, slice: {l: 2, b: 2, r: 2, t: 2}}

// CSS border-image-slice / border-width order: top right bottom left.
export function sliceCss(s: Slice): string {
  return `${s.t} ${s.r} ${s.b} ${s.l}`
}

export function borderWidthCss(s: Slice): string {
  return `${s.t}px ${s.r}px ${s.b}px ${s.l}px`
}
