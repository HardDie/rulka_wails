import {describe, expect, it} from 'vitest'
import {
  ARROWS_TOP, AUDIO_H, AUDIO_VIEW, FIELD_TOP, IMAGES_H, IMAGES_VIEW, PADDING_TOP, ROW_STEP, SOUND_ROWS, SPRITE_ROWS,
  THEME_BUTTONS, fileName, topScroll,
} from './customization'
import {contentTop, handle} from './contentList'
import {DEFAULT_CLIPS} from './sound'
import {config} from '../../test/states'
import {text} from './i18n'

describe('customization rows', () => {
  it('list the five themed sprites in Rulka order', () => {
    expect(SPRITE_ROWS.map((r) => r.id)).toEqual([
      'SPRITE_BACKGROUND_IMG', 'SPRITE_CELL_EVEN_IMG', 'SPRITE_CELL_ODD_IMG', 'SPRITE_ARROW_LEFT_IMG', 'SPRITE_ARROW_RIGHT_IMG',
    ])
    expect(SPRITE_ROWS.map((r) => r.arrow)).toEqual([undefined, undefined, undefined, 0, 1])
    // Every row edits a sprite the default config has.
    const ids = config().customSprites.map((s) => s.elementID)
    for (const r of SPRITE_ROWS) expect(ids).toContain(r.id)
  })

  it('list the six sound editors in Rulka order, each with a clip entry', () => {
    expect(SOUND_ROWS.map((r) => r.el)).toEqual([
      'BACKGROUND_MUSIC', 'ARROW_SOUND', 'ROLL_MUSIC', 'ROLL_WINNER', 'STOP_BUTTON_CLICK', 'BUTTON_CLICK',
    ])
    for (const r of SOUND_ROWS) expect(r.id in DEFAULT_CLIPS).toBe(true)
  })

  it('have labels in the string table', () => {
    for (const r of [...SPRITE_ROWS, ...SOUND_ROWS]) expect(text(r.label)).not.toBe(r.label)
    for (const b of Object.values(THEME_BUTTONS)) expect(text(b.tooltip)).not.toBe(b.tooltip)
  })

  it('stack like the VerticalLayoutGroup (spacing 10)', () => {
    expect(ARROWS_TOP).toBe(5 * ROW_STEP)
    expect(FIELD_TOP).toBe(ARROWS_TOP + 100 + 10)
    expect(PADDING_TOP).toBeCloseTo(FIELD_TOP + 82.2 + 10)
    expect(IMAGES_H).toBeCloseTo(PADDING_TOP + 82.2)
    expect(AUDIO_H).toBe(6 * 60 + 5 * 10)
  })
})

describe('list scroll', () => {
  it('starts at the top of each list', () => {
    expect(contentTop(topScroll(IMAGES_H, IMAGES_VIEW), IMAGES_H, IMAGES_VIEW)).toBeCloseTo(0)
    expect(contentTop(topScroll(AUDIO_H, AUDIO_VIEW), AUDIO_H, AUDIO_VIEW)).toBeCloseTo(0)
    expect(topScroll(100, 400)).toBe(-0)
  })

  it('draws the handles of the reference (anchors 0.33 and 0.29)', () => {
    const img = handle(topScroll(IMAGES_H, IMAGES_VIEW), IMAGES_H, IMAGES_VIEW, IMAGES_VIEW)
    expect(img.top).toBe(0)
    expect(img.height).toBeCloseTo(293, 0)
    const aud = handle(topScroll(AUDIO_H, AUDIO_VIEW), AUDIO_H, AUDIO_VIEW, AUDIO_VIEW)
    expect(aud.height).toBeCloseTo(211, 0)
  })
})

describe('fileName', () => {
  it('is the file name without folder and extension', () => {
    expect(fileName('')).toBe('')
    expect(fileName(undefined)).toBe('')
    expect(fileName('C:\\x\\my song.mp3')).toBe('my song')
    expect(fileName('/a/b/arrow.png')).toBe('arrow')
  })
})
