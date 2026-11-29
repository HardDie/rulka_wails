// Tab 5 (CustomizationWindowPrefab): rows, sizes and scroll of the two lists.
// Layout-Spec "CustomizationWindowPrefab"; editors in CustomImageEditor
// and CustomAudioEditor. Value changes are in lib/settings.ts.
import {SoundId} from './sound'
import type {GridButton} from './contentList'
import arrowLeft from '../assets/sprites/arrowLeft.png'
import arrowNew from '../assets/sprites/arrowNew.png'
import commonBorder from '../assets/sprites/commonBorder.png'
import loadButton from '../assets/icons/loadButton.png'
import removeSound from '../assets/icons/removeSound.png'
import saveButton from '../assets/icons/saveButton.png'
import enOn from '../assets/icons/ENOn.png'
import ruOn from '../assets/icons/RUOn.png'

// Theme buttons. Theme files (.rcf) are not ported yet: drawn inert.
export const THEME_BUTTONS = {
  save: {el: 'SaveTheme', icon: saveButton, tooltip: 'TOOLTIP_SAVE_THEME', col: 0, row: 0},
  load: {el: 'LoadTheme', icon: loadButton, tooltip: 'TOOLTIP_LOAD_THEME', col: 1, row: 0},
  reset: {el: 'DefaultTheme', icon: removeSound, tooltip: 'TOOLTIP_LOAD_DEFAULT', col: 2, row: 0},
} satisfies Record<string, GridButton>

// Language buttons: Rulka's ENToggle and RUToggle of its main-menu
// settings window (EN at x 0, RU at x 68). The port has no main menu,
// so they sit on the right of this window's top row (ADR 013).
// Both always show the "On" sprite, as in Rulka (OnImage = OffImage).
export const LANGUAGE_BUTTONS = {
  en: {el: 'ENToggle', icon: enOn, tooltip: 'TOOLTIP_EN', col: 4, row: 0},
  ru: {el: 'RUToggle', icon: ruOn, tooltip: 'TOOLTIP_RU', col: 5, row: 0},
} satisfies Record<string, GridButton>

// Rows of both lists are 60 tall, 10 apart (VerticalLayoutGroup spacing 10).
export const ROW_STEP = 70

// Images list: Viewport 374x426, Content 634.4 tall.
export const IMAGES_VIEW = 426
export const IMAGES_H = 634.4
// Audio list: Viewport 374x290, Content 410 tall.
export const AUDIO_VIEW = 290
export const AUDIO_H = 410

// Tops of the blocks after the five sprite rows.
export const ARROWS_TOP = 350
export const FIELD_TOP = 460
export const PADDING_TOP = 552.2

// Scroll that shows the top of a list (contentList's centre-pivot model).
export function topScroll(h: number, view: number): number {
  return -Math.max(0, (h - view) / 2)
}

export interface SpriteRow {
  // GameObject name in Rulka.
  el: string
  // CustomImageData.elementID in the config.
  id: string
  // i18n key of the row name.
  label: string
  // Built-in sprite shown as the sample.
  sample: string
  // arrowsPresence index for the arrow rows (they have a toggle, no inner color).
  arrow?: number
  // PreferedSize text, if shown.
  size?: string
}

export const SPRITE_ROWS: SpriteRow[] = [
  {el: 'SpriteElementEditor', id: 'SPRITE_BACKGROUND_IMG', label: 'SPRITE_BACKGROUND', sample: commonBorder, size: '1386x1040'},
  {el: 'SpriteElementEditor (3)', id: 'SPRITE_CELL_EVEN_IMG', label: 'SPRITE_CELL_EVEN', sample: commonBorder},
  {el: 'SpriteElementEditor (4)', id: 'SPRITE_CELL_ODD_IMG', label: 'SPRITE_CELL_ODD', sample: commonBorder},
  {el: 'SpriteElementEditor (5)', id: 'SPRITE_ARROW_LEFT_IMG', label: 'SPRITE_ARROW_LEFT', sample: arrowLeft, arrow: 0, size: '32x32'},
  {el: 'SpriteElementEditor (6)', id: 'SPRITE_ARROW_RIGHT_IMG', label: 'SPRITE_ARROW_RIGHT', sample: arrowNew, arrow: 1, size: '32x32'},
]

export interface SoundRow {
  el: string
  id: SoundId
  label: string
}

// AudioCustomizationPart rows, top to bottom.
export const SOUND_ROWS: SoundRow[] = [
  {el: 'BACKGROUND_MUSIC', id: SoundId.Music, label: 'BACKGROUND_MUSIC'},
  {el: 'ARROW_SOUND', id: SoundId.Arrow, label: 'ARROW_SOUND'},
  {el: 'ROLL_MUSIC', id: SoundId.Roll, label: 'ROLL_MUSIC'},
  {el: 'ROLL_WINNER', id: SoundId.Winner, label: 'ROLL_WINNER'},
  {el: 'STOP_BUTTON_CLICK', id: SoundId.StopClick, label: 'TOOLTIP_STOP'},
  {el: 'BUTTON_CLICK', id: SoundId.TimerStopClick, label: 'SOUND_TIMER_STOP'},
]

// Path field text: the file name, or "" for the built-in file (placeholder shows).
export function fileName(path: string | undefined): string {
  if (!path) return ''
  const base = path.split(/[\\/]/).pop() ?? ''
  return base.replace(/\.[^.]*$/, '')
}
