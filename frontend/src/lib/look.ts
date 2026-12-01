// Rulka's look for the panel (ADR 020): 9-slice frames from Rulka's sprites.
// `installLook` sets one set of CSS variables per frame on the root:
//   --rk-<name>-src    url() of the sprite, tinted where Rulka tints it
//   --rk-<name>-slice  border-image-slice (Unity's border, plus `fill`)
//   --rk-<name>-width  border-image-width: 1 sprite px = 1 reference px
// styles/look.css draws every control from them. White sprites are
// tinted once in a canvas (lib/tint.ts); until then, or where baking
// fails (jsdom), the plain CSS border of look.css shows instead.
import commonBorder from '../assets/sprites/commonBorder.png'
import commonBorderFill from '../assets/sprites/commonBorderFill.png'
import commonBorderBookmark from '../assets/sprites/commonBorderBookmark.png'
import contorlWindow from '../assets/sprites/contorlWindow.png'
import uiCheckMark from '../assets/sprites/UICheckMark.png'
import {borderWidthCss, sliceCss, type SlicedSprite} from './sprites'
import {tinted} from './tint'

// Rulka's colors (wiki Layout-Spec, Assets).
export const LOOK_COLORS = {
  // Main menu frame and tabs: ControlPanel's commonBorder #387ccd.
  blue: '#387ccd',
  // Input fields and buttons: contorlWindow, sliderFill.
  olive: '#a9af47',
  // Scrollbar track: sliderShell.
  shell: '#212121',
  // Group frames: sliderShellYellow.
  oliveDark: '#62661a',
  // List rows: ContentElementView's commonBorder #133b17.
  row: '#133b17',
  // SaveButton's highlighted color: errors.
  red: '#c71f29',
} as const

export interface LookFrame {
  // CSS variable stem: --rk-<name>-*.
  name: string
  sprite: SlicedSprite
  // Unity Image.color; omitted: drawn as is.
  tint?: string
  // Paint the centre too (Unity's "Fill Center").
  fill?: boolean
}

export const CONTROL: SlicedSprite = {src: contorlWindow, slice: {l: 14, b: 13, r: 13, t: 13}}
export const BOOKMARK: SlicedSprite = {src: commonBorderBookmark, slice: {l: 14, b: 12, r: 14, t: 15}}
const RING: SlicedSprite = {src: commonBorder, slice: {l: 14, b: 14, r: 14, t: 14}}
const FILLED: SlicedSprite = {src: commonBorderFill, slice: {l: 14, b: 14, r: 14, t: 14}}

export const FRAMES: readonly LookFrame[] = [
  // Buttons, number fields, check boxes, the preview placeholder.
  {name: 'control', sprite: CONTROL},
  // Nav tabs; the dark centre covers the frame line under the open tab.
  {name: 'tab', sprite: BOOKMARK, fill: true},
  // The panel frame and the leave dialog.
  {name: 'window', sprite: RING, tint: LOOK_COLORS.blue},
  // Group cards.
  {name: 'group', sprite: RING, tint: LOOK_COLORS.oliveDark},
  // Image list rows.
  {name: 'row', sprite: RING, tint: LOOK_COLORS.row},
  // Invalid number fields.
  {name: 'danger', sprite: RING, tint: LOOK_COLORS.red},
  // Primary buttons: an olive plate.
  {name: 'primary', sprite: FILLED, tint: LOOK_COLORS.olive, fill: true},
]

// The check box mark, drawn as a mask in the text color.
export const CHECK_MARK = uiCheckMark

export type Baker = (src: string, tint: string) => Promise<string>

export const cssUrl = (u: string) => `url("${u}")`

// The variables of one frame, with the sprite url `src`.
export function frameVars(f: LookFrame, src: string): Record<string, string> {
  return {
    [`--rk-${f.name}-src`]: cssUrl(src),
    [`--rk-${f.name}-slice`]: sliceCss(f.sprite.slice) + (f.fill ? ' fill' : ''),
    [`--rk-${f.name}-width`]: borderWidthCss(f.sprite.slice),
  }
}

/**
 * Sets the frame variables on `root` (the <html> element).
 * Untinted frames at once; tinted ones when baked. `data-look` is
 * "ready" when every frame is set, "partial" when some bake failed.
 */
export async function installLook(root: HTMLElement, bake: Baker = tinted): Promise<void> {
  const set = (vars: Record<string, string>) => {
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  }
  root.style.setProperty('--rk-check-src', cssUrl(CHECK_MARK))
  const results = await Promise.all(
    FRAMES.map(async (f) => {
      if (!f.tint) return set(frameVars(f, f.sprite.src)), true
      try {
        set(frameVars(f, await bake(f.sprite.src, f.tint)))
        return true
      } catch {
        return false
      }
    }),
  )
  root.dataset.look = results.every(Boolean) ? 'ready' : 'partial'
}
